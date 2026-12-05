// Menu USSD. Regra principal: so um membro activo pode registar contactos.
// A Africa's Talking envia phoneNumber (quem marcou) e text (tudo o que escreveu, separado por *).
// Os textos dos ecras estao todos em textos.js.
const { consultar } = require('./bd');
const { normalizarTelefone } = require('./telefone');
const { enviarBoasVindas, tirarAcentos } = require('./sms');
const { ussd: textos } = require('./textos');

const MAX_REGISTOS_NO_ECRA = 5;

// CON = a sessao continua (espera resposta); END = a sessao acaba
const continuar = (texto, depois) => ({ texto: `CON ${texto}`, depois });
const terminar = (texto, depois) => ({ texto: `END ${texto}`, depois });

async function buscarMembro(telefone) {
  const linhas = await consultar('SELECT * FROM membros WHERE telefone = ? AND activo = 1', [telefone]);
  return linhas[0];
}

async function buscarContacto(telefone) {
  const linhas = await consultar('SELECT * FROM contactos WHERE telefone = ?', [telefone]);
  return linhas[0];
}

async function sairDoServico(contactoId) {
  await consultar("UPDATE contactos SET estado = 'inactivo', saiu_em = NOW() WHERE id = ?", [contactoId]);
}

// O membro que sai deixa de poder registar. So a equipa o reactiva (PATCH /api/membros/:id).
async function desactivarMembro(membroId) {
  await consultar('UPDATE membros SET activo = 0 WHERE id = ?', [membroId]);
}

// "0" volta ao ecra anterior: tira o ultimo passo. Ex.: "1*1*0" fica "1" (menu Evangelizacao).
function aplicarVoltar(partes) {
  const caminho = [];
  for (const parte of partes) {
    if (parte === '0') caminho.pop();
    else caminho.push(parte);
  }
  return caminho;
}

// Devolve { texto, depois }. "depois" corre so depois de responder, porque a sessao USSD fecha se demorarmos.
async function tratarUssd(numeroQueMarcou, textoRecebido) {
  const telefone = normalizarTelefone(numeroQueMarcou) || numeroQueMarcou;
  const partes = aplicarVoltar(textoRecebido ? textoRecebido.split('*') : []);

  const membro = await buscarMembro(telefone);
  const contacto = await buscarContacto(telefone);
  const contactoActivo = contacto && contacto.estado === 'activo' ? contacto : null;

  // ---------- Numero desconhecido ----------
  if (!membro && !contactoActivo) return terminar(textos.numeroDesconhecido);

  // ---------- Menu principal ----------
  if (partes.length === 0) return continuar(textos.menuPrincipal);

  const [opcao, ...resto] = partes;

  if (opcao === '1') return menuEvangelizacao(membro, resto);
  if (opcao === '9') return menuSair(membro, contactoActivo, resto);

  // 2 a 8: ainda por fazer
  if (['2', '3', '4', '5', '6', '7', '8'].includes(opcao) && resto.length === 0) return continuar(textos.emBreve);

  return terminar(textos.opcaoInvalida);
}

// ---------- 1. Evangelizacao (so membros) ----------
async function menuEvangelizacao(membro, partes) {
  if (!membro) return partes.length === 0 ? continuar(textos.soParaMembros) : terminar(textos.opcaoInvalida);
  if (partes.length === 0) return continuar(textos.menuEvangelizacao);

  const [opcao, ...resto] = partes;

  if (opcao === '1') return passosDoRegisto(membro, resto);
  if (opcao === '2' && resto.length === 0) return meusRegistos(membro);
  if (opcao === '3' && resto.length === 0) return estatisticas(membro);

  return terminar(textos.opcaoInvalida);
}

// Registar pessoa: nome -> numero -> consentimento -> registo
async function passosDoRegisto(membro, partes) {
  const [nome, numero, aceitou] = partes;

  if (partes.length > 3) return terminar(textos.opcaoInvalida);
  if (partes.length === 0) return continuar(textos.pedirNome);

  const nomeLimpo = nome.trim();
  if (nomeLimpo.length < 2 || nomeLimpo.length > 50) return terminar(textos.nomeInvalido);
  if (partes.length === 1) return continuar(textos.pedirNumero);

  const telefoneDaPessoa = normalizarTelefone(numero);
  if (!telefoneDaPessoa) return terminar(textos.numeroInvalido);

  const existente = await buscarContacto(telefoneDaPessoa);
  if (existente && existente.estado === 'activo') return terminar(textos.numeroJaRegistado);

  // Consentimento: so registamos quem aceitou receber as mensagens
  if (partes.length === 2) return continuar(textos.pedirConsentimento);
  if (aceitou === '2') return terminar(textos.registoCancelado);
  if (aceitou !== '1') return terminar(textos.opcaoInvalida);

  return registarContacto(membro, nomeLimpo, telefoneDaPessoa, existente);
}

// So chega aqui depois do consentimento. "existente" e o contacto que saiu antes (ou nada).
async function registarContacto(membro, nome, telefone, existente) {
  let contactoId;
  if (existente) {
    // Saiu antes e foi registado de novo: volta a activo
    await consultar("UPDATE contactos SET estado = 'activo', saiu_em = NULL, nome = ? WHERE id = ?", [nome, existente.id]);
    contactoId = existente.id;
  } else {
    const resultado = await consultar('INSERT INTO contactos (nome, telefone, registado_por) VALUES (?, ?, ?)', [
      nome,
      telefone,
      membro.id,
    ]);
    contactoId = resultado.insertId;
  }

  return terminar(textos.registado(nome), () => enviarBoasVindas({ id: contactoId, nome, telefone }));
}

// As ultimas pessoas que este membro registou
async function meusRegistos(membro) {
  const { total } = await contarRegistos(membro.id);
  if (total === 0) return continuar(textos.semRegistos);

  const ultimos = await consultar(
    'SELECT nome, estado FROM contactos WHERE registado_por = ? ORDER BY criado_em DESC, id DESC LIMIT ?',
    [membro.id, MAX_REGISTOS_NO_ECRA]
  );
  const linhas = ultimos
    .map((pessoa) => `- ${pessoa.nome.slice(0, 18)}${pessoa.estado === 'activo' ? '' : textos.marcaSaiu}`)
    .join('\n');

  return continuar(textos.meusRegistos(total, linhas));
}

async function estatisticas(membro) {
  const { total, activos } = await contarRegistos(membro.id);
  return continuar(textos.estatisticas(total, activos, total - activos));
}

async function contarRegistos(membroId) {
  const linhas = await consultar(
    "SELECT COUNT(*) AS total, SUM(estado = 'activo') AS activos FROM contactos WHERE registado_por = ?",
    [membroId]
  );
  return { total: Number(linhas[0].total) || 0, activos: Number(linhas[0].activos) || 0 };
}

// ---------- 9. Sair (com confirmacao) ----------
async function menuSair(membro, contactoActivo, partes) {
  if (partes.length === 0) {
    return continuar(membro ? textos.confirmarSairMembro : textos.confirmarSairContacto);
  }
  if (partes.length > 1 || partes[0] !== '1') return terminar(textos.opcaoInvalida);

  if (membro) await desactivarMembro(membro.id);
  if (contactoActivo) await sairDoServico(contactoActivo.id);
  return terminar(textos.saiu);
}

// Rota: POST /callbacks/:segredo/ussd
async function rotaUssd(pedido, resposta) {
  const { phoneNumber, text } = pedido.body;
  let resultado;

  try {
    resultado = await tratarUssd(phoneNumber, text || '');
  } catch (erro) {
    console.error('[ussd] erro:', erro);
    resultado = terminar(textos.erroTemporario);
  }

  // Sem acentos: o nome escrito pelo membro pode traze-los
  resposta.type('text/plain').send(tirarAcentos(resultado.texto));

  if (resultado.depois) {
    resultado.depois().catch((erro) => console.error('[ussd] erro depois do registo:', erro));
  }
}

module.exports = { rotaUssd };
