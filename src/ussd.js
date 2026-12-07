// Menu USSD. O codigo marcado escolhe o menu:
//   codigo dos membros (*199#)  -> menu de registo, so para membros activos
//   codigo de todos (*198#)     -> menu do utilizador (Biblia, versiculo, chamada, desafio, idioma, conta)
//   sem codigo (testes com curl) -> membro ve o menu de registo, os outros o menu do utilizador
// A Africa's Talking envia phoneNumber (quem marcou), sessionId e text (tudo o que escreveu, separado por *).
const { consultar } = require('./bd');
const { normalizarTelefone } = require('./telefone');
const { enviarBoasVindas } = require('./sms');
const { obterSessao, fecharSessao } = require('./sessoes');
const { ESCOLHER_IDIOMA, IDIOMAS } = require('./textos');
const contactos = require('./contactos');
const config = require('./config');
const { ligarPara } = require('./voz');
const { LIMITE_ECRA, registarEcras, con, fim, tx, ir, opcaoInvalida, tratarEntrada } = require('./ussd-base');

require('./ussd-biblia');
require('./ussd-quiz');

// Primeiro ecra: depende do codigo marcado e de quem marcou
async function abrir(ctx) {
  if (ctx.codigo === config.codigoMembros) {
    return ctx.membro ? ir(ctx, 'membro') : fim(tx(ctx, 'so_membros', { codigo: config.codigoUssd }));
  }
  if (ctx.codigo === config.codigoVoz) return ligarDeVolta(ctx);
  if (ctx.codigo === config.codigoUssd) return entrarNoMenuDoUtilizador(ctx);
  return ctx.membro ? ir(ctx, 'membro') : entrarNoMenuDoUtilizador(ctx);
}

// Codigo de voz, para quem nao ve ou nao le o ecra: nao ha menu escrito.
// O servico liga logo de volta e o menu e todo falado (escolhe-se com as teclas).
async function ligarDeVolta(ctx) {
  const novo = !ctx.contacto;
  if (novo) ctx.contacto = await contactos.criarContactoProprio(ctx.telefone, ctx.membro ? ctx.membro.nome : undefined);
  return fim(tx(ctx, 'chamada_a_caminho'), async () => {
    // Quem entra pela primeira vez por aqui tambem recebe as boas-vindas e a forma de cancelar
    if (novo) await enviarBoasVindas(ctx.contacto);
    await ligarPara(ctx.contacto, 'menu');
  });
}

async function entrarNoMenuDoUtilizador(ctx) {
  // Numero que nunca foi registado: passa a ser um contacto que entrou sozinho
  if (!ctx.contacto) {
    ctx.contacto = await contactos.criarContactoProprio(ctx.telefone, ctx.membro ? ctx.membro.nome : undefined);
    ctx.sessao.dados.novo = true;
  }
  // Na primeira vez pede o idioma; fica guardado para o USSD, os SMS e as chamadas
  if (!ctx.contacto.idioma) return ir(ctx, 'idioma');
  return ir(ctx, 'menu');
}

// "aceitaSms": a pessoa quer receber os resumos da pregacao?
// Quem disser que nao fica registado na mesma: recebe a Palavra do dia e os avisos, e usa a Biblia e o desafio.
async function registarContacto(ctx, nome, numeroEscrito, aceitaSms = true) {
  const telefone = normalizarTelefone(numeroEscrito);
  if (!telefone) return fim(tx(ctx, 'reg_numero_invalido'));

  const existente = await contactos.buscarContacto(telefone);
  if (existente && existente.estado === 'activo') return fim(tx(ctx, 'reg_ja_existe'));
  const sms = aceitaSms ? 1 : 0;

  let contactoId;
  if (existente) {
    // Saiu antes e foi registado de novo: volta a activo
    await consultar("UPDATE contactos SET estado = 'activo', saiu_em = NULL, nome = ?, aceita_resumos = ? WHERE id = ?", [nome, sms, existente.id]);
    contactoId = existente.id;
  } else {
    const resultado = await consultar('INSERT INTO contactos (nome, telefone, registado_por, aceita_resumos) VALUES (?, ?, ?, ?)', [
      nome,
      telefone,
      ctx.membro.id,
      sms,
    ]);
    contactoId = resultado.insertId;
  }

  return fim(tx(ctx, aceitaSms ? 'reg_feito' : 'reg_feito_sem_sms', { nome }), () =>
    enviarBoasVindas({ id: contactoId, nome, telefone, idioma: existente ? existente.idioma : null })
  );
}

async function meusRegistos(ctx) {
  const linhas = await consultar('SELECT nome, estado FROM contactos WHERE registado_por = ? ORDER BY id DESC', [ctx.membro.id]);
  const activos = linhas.filter((linha) => linha.estado === 'activo').length;
  const nomes = linhas.slice(0, 3).map((linha) => linha.nome.split(' ')[0]).join(', ');
  const ultimos = nomes ? tx(ctx, 'meus_registos_ultimos', { nomes }) : '';
  return fim(tx(ctx, 'meus_registos', { total: linhas.length, activos, ultimos }));
}

registarEcras({
  // ---------- Membro ----------
  membro: {
    mostrar: (ctx) => con(tx(ctx, 'membro_raiz')),
    tratar: (ctx, entrada) => {
      if (entrada === '1') return ir(ctx, 'reg_nome');
      if (entrada === '2') return meusRegistos(ctx);
      if (entrada === '0') return entrarNoMenuDoUtilizador(ctx);
      return opcaoInvalida(ctx);
    },
  },

  reg_nome: {
    mostrar: (ctx) => con(tx(ctx, 'reg_nome')),
    tratar: (ctx, entrada) => {
      if (entrada.length < 2 || entrada.length > 50) return fim(tx(ctx, 'reg_nome_invalido'));
      return ir(ctx, 'reg_numero', { nome: entrada });
    },
  },

  reg_numero: {
    mostrar: (ctx) => con(tx(ctx, 'reg_numero')),
    // O numero e confirmado ja aqui, para nao se fazer a pergunta seguinte em vao
    tratar: async (ctx, entrada) => {
      const telefone = normalizarTelefone(entrada);
      if (!telefone) return fim(tx(ctx, 'reg_numero_invalido'));
      const existente = await contactos.buscarContacto(telefone);
      if (existente && existente.estado === 'activo') return fim(tx(ctx, 'reg_ja_existe'));
      return ir(ctx, 'reg_sms', { numero: entrada });
    },
  },

  // A pessoa quer os resumos da pregacao? Se nao quiser, usa o resto na mesma.
  reg_sms: {
    mostrar: (ctx) => con(tx(ctx, 'reg_sms', { nome: ctx.sessao.dados.nome.split(' ')[0] })),
    tratar: (ctx, entrada) => {
      if (entrada !== '1' && entrada !== '2') return opcaoInvalida(ctx);
      return registarContacto(ctx, ctx.sessao.dados.nome, ctx.sessao.dados.numero, entrada === '1');
    },
  },

  // ---------- Idioma ----------
  idioma: {
    mostrar: () => con(ESCOLHER_IDIOMA),
    tratar: async (ctx, entrada) => {
      const idioma = IDIOMAS[Number(entrada) - 1];
      if (!idioma) return opcaoInvalida(ctx);

      await contactos.definirIdioma(ctx.contacto.id, idioma);
      ctx.contacto.idioma = idioma;

      const menu = await ir(ctx, 'menu');
      // Quem acabou de entrar sozinho recebe as boas-vindas ja no idioma que escolheu
      if (ctx.sessao.dados.novo) {
        ctx.sessao.dados.novo = false;
        menu.depois = () => enviarBoasVindas(ctx.contacto);
      }
      return menu;
    },
  },

  // ---------- Menu do utilizador ----------
  menu: {
    mostrar: (ctx) => {
      const activo = ctx.contacto.estado === 'activo';
      return con(`${tx(ctx, 'menu')}\n${tx(ctx, activo ? 'menu_sair' : 'menu_voltar_receber')}`);
    },
    tratar: async (ctx, entrada) => {
      const activo = ctx.contacto.estado === 'activo';
      if (entrada === '1') return ir(ctx, 'biblia');
      if (entrada === '2') return ir(ctx, 'versiculo');
      if (entrada === '3') return fim(tx(ctx, 'chamada_a_caminho'), () => ligarPara(ctx.contacto, 'menu'));
      if (entrada === '4') return ir(ctx, 'quiz');
      if (entrada === '5') return ir(ctx, 'idioma');
      if (entrada === '6') return ir(ctx, 'conta');
      if (entrada === '7' && activo) return ir(ctx, 'sair_confirmar');
      if (entrada === '7' && !activo) {
        await contactos.voltarAoServico(ctx.contacto.id);
        return fim(tx(ctx, 'voltou'));
      }
      return opcaoInvalida(ctx);
    },
  },

  // ---------- Minha conta ----------
  conta: {
    mostrar: (ctx) =>
      con(tx(ctx, 'conta', {
        estado: tx(ctx, ctx.contacto.aceita_chamadas ? 'ligadas' : 'desligadas'),
        sms: tx(ctx, ctx.contacto.aceita_resumos === 0 ? 'sms_desligados' : 'sms_ligados'),
      })),
    tratar: async (ctx, entrada) => {
      if (entrada === '1') {
        ctx.contacto.aceita_chamadas = ctx.contacto.aceita_chamadas ? 0 : 1;
        await contactos.definirAceitaChamadas(ctx.contacto.id, ctx.contacto.aceita_chamadas);
        return ir(ctx, 'conta');
      }
      if (entrada === '2') return ir(ctx, 'idioma');
      if (entrada === '3') return ir(ctx, 'sair_confirmar');
      if (entrada === '4') {
        ctx.contacto.aceita_resumos = ctx.contacto.aceita_resumos === 0 ? 1 : 0;
        await contactos.definirAceitaResumos(ctx.contacto.id, ctx.contacto.aceita_resumos);
        return ir(ctx, 'conta');
      }
      if (entrada === '0') return ir(ctx, 'menu');
      return opcaoInvalida(ctx);
    },
  },

  // ---------- Sair do servico: pergunta antes, para ninguem sair por engano ----------
  sair_confirmar: {
    mostrar: (ctx) => con(tx(ctx, 'sair_confirmar')),
    tratar: async (ctx, entrada) => {
      if (entrada === '1') return sair(ctx);
      if (entrada === '0') return ir(ctx, 'menu');
      return opcaoInvalida(ctx);
    },
  },
});

async function sair(ctx) {
  await contactos.sairDoServico(ctx.contacto.id);
  return fim(tx(ctx, 'saiu', { codigo: config.codigoUssd }));
}

// Trata um pedido USSD. Devolve { texto, depois: [funcoes para correr depois de responder] }.
async function tratarUssd({ sessionId, phoneNumber, text, serviceCode }) {
  const telefone = normalizarTelefone(phoneNumber) || String(phoneNumber || '');
  const partes = text ? String(text).split('*') : [];
  const sessao = obterSessao(sessionId, partes.length);

  const ctx = {
    telefone,
    codigo: String(serviceCode || '').trim(),
    sessao,
    membro: await contactos.buscarMembro(telefone),
    contacto: await contactos.buscarContacto(telefone),
    get idioma() {
      return (this.contacto && this.contacto.idioma) || 'pt';
    },
  };

  const depois = [];
  let resposta = null;

  if (!sessao.ecra) {
    resposta = await abrir(ctx);
    if (resposta.depois) depois.push(resposta.depois);
  }

  // Trata so as entradas novas (ou todas, se a sessao foi reconstruida)
  while (sessao.consumidas < partes.length && !(resposta && resposta.fim)) {
    const entrada = partes[sessao.consumidas].trim();
    sessao.consumidas++;
    resposta = await tratarEntrada(ctx, entrada);
    if (resposta.depois) depois.push(resposta.depois);
  }

  // Pedido repetido sem nada de novo: devolve o mesmo ecra
  if (!resposta) resposta = { texto: sessao.ultima || `END ${tx(ctx, 'erro')}` };

  sessao.ultima = resposta.texto;
  if (resposta.fim) fecharSessao(sessionId);

  // Seguranca: um ecra nunca passa do limite do USSD
  return { texto: resposta.texto.slice(0, LIMITE_ECRA), depois };
}

// Rota: POST /callbacks/:segredo/ussd
async function rotaUssd(pedido, resposta) {
  let resultado;

  try {
    resultado = await tratarUssd(pedido.body);
  } catch (erro) {
    console.error('[ussd] erro:', erro);
    resultado = { texto: 'END Erro temporario. Tenta mais tarde.', depois: [] };
  }

  resposta.type('text/plain').send(resultado.texto);

  for (const tarefa of resultado.depois) {
    Promise.resolve()
      .then(tarefa)
      .catch((erro) => console.error('[ussd] erro depois de responder:', erro));
  }
}

module.exports = { rotaUssd, tratarUssd };
