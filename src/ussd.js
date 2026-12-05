// Menu USSD. Regra principal: so um membro activo pode registar contactos.
// A Africa's Talking envia phoneNumber (quem marcou), text (tudo o que escreveu, separado por *) e sessionId.
// Os textos dos ecras estao todos em textos.js. O menu Biblia esta em biblia.js.
const { consultar } = require('./bd');
const { normalizarTelefone } = require('./telefone');
const { enviarBoasVindas, enviarSmsPedido, tirarAcentos } = require('./sms');
const { ussd: textos, sms: textosSms } = require('./textos');
const {
  buscarVersiculoDoDia,
  buscarResumoCulto,
  buscarDesafioDoDia,
  buscarMensagemDeEsperanca,
} = require('./conteudo');
const { menuBiblia } = require('./biblia');

const MAX_PESSOAS_NO_ECRA = 5;
const MAX_ECRA = 160; // caracteres de um ecra USSD

// CON = a sessao continua (espera resposta); END = a sessao acaba
const continuar = (texto, depois) => ({ texto: `CON ${texto}`, depois });
const terminar = (texto, depois) => ({ texto: `END ${texto}`, depois });
// Ecra que pede para escrever: entrada = 'texto' (letras) ou 'numero' (varios algarismos).
// O USSD nao usa isto; serve para a voz explicar como se escreve.
const pedir = (texto, entrada) => ({ texto: `CON ${texto}`, entrada });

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

// No primeiro ecra o "0" e Sair: devolve true se a pessoa carregou 0 sem ter nada para voltar atras
function saiuNoPrimeiroEcra(partes) {
  let nivel = 0;
  for (const parte of partes) {
    if (parte !== '0') nivel++;
    else if (nivel === 0) return true;
    else nivel--;
  }
  return false;
}

// Corta o texto (com "...") para o ecra inteiro caber no telefone. "montar" faz o ecra a partir do texto.
function ecraComTexto(montar, texto) {
  const aMais = montar(texto).length - MAX_ECRA;
  if (aMais <= 0) return montar(texto);
  return montar(texto.slice(0, Math.max(0, texto.length - aMais - 3)).trimEnd() + '...');
}

// 05/12/2026
function formatarData(data) {
  const d = new Date(data);
  const doisDigitos = (n) => String(n).padStart(2, '0');
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()}`;
}

// Envia o SMS que a pessoa pediu e so diz "enviado" se a Africa's Talking o aceitou.
// Na pagina de demonstracao nunca se envia nada.
async function responderComSms(pessoa, mensagem) {
  if (pessoa.semSms) return terminar(textos.smsNaDemonstracao);
  const aceite = await enviarSmsPedido(pessoa.telefone, mensagem);
  return terminar(aceite ? textos.smsEnviado : textos.smsFalhou);
}

// Devolve { texto, depois }. "depois" corre so depois de responder, porque a sessao USSD fecha se demorarmos.
// opcoes.demo = true quando o pedido vem da pagina "Semente Voz": a opcao "Ouvir" funciona e nao ha SMS.
async function tratarUssd(numeroQueMarcou, textoRecebido, sessionId, opcoes = {}) {
  const telefone = normalizarTelefone(numeroQueMarcou) || numeroQueMarcou;
  const partesEscritas = textoRecebido ? textoRecebido.split('*') : [];
  const partes = aplicarVoltar(partesEscritas);

  const membro = await buscarMembro(telefone);
  const contacto = await buscarContacto(telefone);
  const contactoActivo = contacto && contacto.estado === 'activo' ? contacto : null;

  // ---------- Numero desconhecido ----------
  if (!membro && !contactoActivo) return terminar(textos.numeroDesconhecido);

  // ---------- Primeiro ecra: Ler, Ouvir ou Modo simples ----------
  if (saiuNoPrimeiroEcra(partesEscritas)) return terminar(textos.ateBreve);
  if (partes.length === 0) return continuar(textos.ecraInicial);

  // Quem esta a usar o menu. contactoId serve para guardar o lugar na Biblia e a pontuacao:
  // essas tabelas so aceitam contactos, por isso um membro que nao e contacto fica sem isso guardado.
  const pessoa = {
    telefone,
    membro,
    contactoActivo,
    conta: membro || contactoActivo,
    contactoId: contacto ? contacto.id : null,
    semSms: opcoes.demo === true,
  };

  const [modo, ...escolhas] = partes;
  let resultado;

  if (modo === '1') {
    resultado = await menuCompleto(pessoa, escolhas, sessionId);
  } else if (modo === '2') {
    // Ouvir: os mesmos menus. A voz e feita pela pagina; no simulador so ha texto.
    if (opcoes.demo) resultado = await menuCompleto(pessoa, escolhas, sessionId);
    else resultado = escolhas.length === 0 ? continuar(textos.audioSoNaPagina) : terminar(textos.opcaoInvalida);
  } else if (modo === '3') {
    resultado = await menuSimples(pessoa, escolhas, sessionId);
  } else if (modo === '9') {
    // Nao aparece no ecra, mas os SMS dizem "escolhe 9 para sair": continua a funcionar
    resultado = await menuSair(pessoa, escolhas);
  } else {
    resultado = terminar(textos.opcaoInvalida);
  }

  // O "depois" e o SMS de boas-vindas: na demonstracao nao se envia
  if (opcoes.demo) delete resultado.depois;
  return resultado;
}

// ---------- Modo simples: menos opcoes, os mesmos ecras por baixo ----------
async function menuSimples(pessoa, partes, sessionId) {
  if (partes.length === 0) return continuar(textos.menuSimples);

  const [opcao, ...resto] = partes;

  if (opcao === '1') return menuBiblia(resto, { contactoId: pessoa.contactoId, sessionId });
  if (opcao === '2') return menuVersiculo(pessoa, resto);
  if (opcao === '3') return menuOracao(pessoa, resto);
  if (opcao === '9') return menuSair(pessoa, resto);

  return terminar(textos.opcaoInvalida);
}

// ---------- Menu principal (modos Ler e Ouvir) ----------
async function menuCompleto(pessoa, partes, sessionId) {
  if (partes.length === 0) return continuar(textos.menuPrincipal);

  const { membro } = pessoa;
  const [opcao, ...resto] = partes;

  if (opcao === '1') return menuEvangelizacao(membro, resto);
  if (opcao === '2') return menuBiblia(resto, { contactoId: pessoa.contactoId, sessionId });
  if (opcao === '3') return menuVersiculo(pessoa, resto);
  if (opcao === '4') return menuMensagens(pessoa, resto);
  if (opcao === '5') return menuDesafios(pessoa, resto);
  if (opcao === '6') return menuOracao(pessoa, resto);
  if (opcao === '7') return menuIdioma(resto);
  if (opcao === '8') return menuMinhaConta(pessoa, resto);
  if (opcao === '9') return menuSair(pessoa, resto);

  return terminar(textos.opcaoInvalida);
}

// ---------- 1. Evangelizacao (so membros) ----------
async function menuEvangelizacao(membro, partes) {
  if (!membro) return partes.length === 0 ? continuar(textos.soParaMembros) : terminar(textos.opcaoInvalida);
  if (partes.length === 0) return continuar(textos.menuEvangelizacao);

  const [opcao, ...resto] = partes;

  if (opcao === '1') return passosDoRegisto(membro, resto);
  if (opcao === '2' && resto.length === 0) return pessoasQueAcompanho(membro);
  if (opcao === '3' && resto.length === 0) return estatisticas(membro);

  return terminar(textos.opcaoInvalida);
}

// Registar pessoa: nome -> numero -> consentimento -> registo
async function passosDoRegisto(membro, partes) {
  const [nome, numero, aceitou] = partes;

  if (partes.length > 3) return terminar(textos.opcaoInvalida);
  if (partes.length === 0) return pedir(textos.pedirNome, 'texto');

  const nomeLimpo = nome.trim();
  if (nomeLimpo.length < 2 || nomeLimpo.length > 50) return terminar(textos.nomeInvalido);
  if (partes.length === 1) return pedir(textos.pedirNumero, 'numero');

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

// As pessoas activas que este membro registou, com o numero para lhes ligar
async function pessoasQueAcompanho(membro) {
  const { activos } = await contarRegistos(membro.id);
  if (activos === 0) return continuar(textos.semPessoas);

  const pessoas = await consultar(
    "SELECT nome, telefone FROM contactos WHERE registado_por = ? AND estado = 'activo' ORDER BY criado_em DESC, id DESC LIMIT ?",
    [membro.id, MAX_PESSOAS_NO_ECRA]
  );
  const linhas = pessoas
    .map((pessoa) => `- ${pessoa.nome.slice(0, 12).trim()} ${pessoa.telefone.replace(/^\+258/, '')}`)
    .join('\n');

  return continuar(textos.pessoasQueAcompanho(activos, linhas));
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

// ---------- 3. Versiculo do dia ----------
async function menuVersiculo(pessoa, partes) {
  const { referencia, texto, sms } = await buscarVersiculoDoDia();

  if (partes.length === 0) return continuar(ecraComTexto((t) => textos.versiculo(referencia, t), texto.normalize('NFC')));
  if (partes.length === 1 && partes[0] === '1') {
    return responderComSms(pessoa, sms || textosSms.versiculoDoDia(referencia, texto));
  }
  return terminar(textos.opcaoInvalida);
}

// ---------- 4. Mensagens ----------
async function menuMensagens(pessoa, partes) {
  if (partes.length === 0) return continuar(textos.menuMensagens);

  const [opcao, ...resto] = partes;

  if (opcao === '1' && resto.length === 0) {
    const { resumo } = await buscarResumoCulto();
    return continuar(ecraComTexto(textos.resumoCulto, resumo.normalize('NFC')));
  }
  if (opcao === '2' && resto.length === 0) {
    const { resumo } = await buscarResumoCulto();
    return responderComSms(pessoa, textosSms.resumoCulto(resumo));
  }
  if (opcao === '3') {
    const mensagem = buscarMensagemDeEsperanca();
    if (resto.length === 0) return continuar(ecraComTexto(textos.mensagemDeEsperanca, mensagem.normalize('NFC')));
    if (resto.length === 1 && resto[0] === '1') {
      return responderComSms(pessoa, textosSms.mensagemDeEsperanca(mensagem));
    }
  }
  return terminar(textos.opcaoInvalida);
}

// ---------- 5. Desafios ----------
async function menuDesafios(pessoa, partes) {
  if (partes.length === 0) return continuar(textos.menuDesafios);

  const [opcao, ...resto] = partes;

  if (opcao === '1') return desafioDoDia(pessoa, resto);
  if (opcao === '2' && resto.length === 0) return minhaPontuacao(pessoa);

  return terminar(textos.opcaoInvalida);
}

// Uma pergunta por dia. A primeira resposta e a que conta (tabela quiz_respostas).
async function desafioDoDia(pessoa, partes) {
  const desafio = await buscarDesafioDoDia();
  const respostaCerta = desafio.opcoes[desafio.certa - 1];
  const podeGuardar = pessoa.contactoId && desafio.id;

  if (podeGuardar) {
    const anteriores = await consultar('SELECT certa FROM quiz_respostas WHERE contacto_id = ? AND pergunta_id = ?', [
      pessoa.contactoId,
      desafio.id,
    ]);
    if (anteriores.length > 0) {
      if (partes.length > 1) return terminar(textos.opcaoInvalida);
      return continuar(textos.desafioJaRespondido(Number(anteriores[0].certa) === 1, respostaCerta));
    }
  }

  if (partes.length === 0) return continuar(textos.desafio(desafio.pergunta, desafio.opcoes));

  const escolha = Number(partes[0]);
  if (partes.length > 1 || !Number.isInteger(escolha) || escolha < 1 || escolha > desafio.opcoes.length) {
    return terminar(textos.opcaoInvalida);
  }

  const acertou = escolha === desafio.certa;
  if (podeGuardar) {
    await consultar('INSERT IGNORE INTO quiz_respostas (contacto_id, pergunta_id, escolha, certa) VALUES (?, ?, ?, ?)', [
      pessoa.contactoId,
      desafio.id,
      escolha,
      acertou ? 1 : 0,
    ]);
  }
  return continuar(
    acertou ? textos.desafioCerto(desafio.referencia) : textos.desafioErrado(respostaCerta, desafio.referencia)
  );
}

async function minhaPontuacao(pessoa) {
  if (!pessoa.contactoId) return continuar(textos.pontuacaoSemRegisto);

  const linhas = await consultar('SELECT COUNT(*) AS total, SUM(certa) AS certas FROM quiz_respostas WHERE contacto_id = ?', [
    pessoa.contactoId,
  ]);
  return continuar(textos.pontuacao(Number(linhas[0].certas) || 0, Number(linhas[0].total) || 0));
}

// ---------- 6. Oracao: a pessoa pede para a equipa lhe ligar ----------
async function menuOracao(pessoa, partes) {
  if (partes.length === 0) return continuar(textos.menuOracao);

  const [opcao, ...resto] = partes;

  if (opcao === '1') {
    if (resto.length === 0) return continuar(textos.confirmarOracao);
    if (resto.length > 1 || resto[0] !== '1') return terminar(textos.opcaoInvalida);

    // Um pedido por atender de cada vez, para a equipa nao ver repetidos
    const porAtender = await consultar("SELECT id FROM pedidos_oracao WHERE telefone = ? AND estado = 'novo' LIMIT 1", [
      pessoa.telefone,
    ]);
    if (porAtender.length > 0) return terminar(textos.oracaoJaPedida);

    await consultar('INSERT INTO pedidos_oracao (nome, telefone) VALUES (?, ?)', [pessoa.conta.nome, pessoa.telefone]);
    return terminar(textos.oracaoGuardada);
  }

  if (opcao === '2' && resto.length === 0) {
    const pedidos = await consultar(
      'SELECT estado, criado_em FROM pedidos_oracao WHERE telefone = ? ORDER BY criado_em DESC, id DESC LIMIT 1',
      [pessoa.telefone]
    );
    if (pedidos.length === 0) return continuar(textos.semPedidosDeOracao);
    const estado = textos.estadosDaOracao[pedidos[0].estado] || pedidos[0].estado;
    return continuar(textos.estadoDaOracao(formatarData(pedidos[0].criado_em), estado));
  }

  return terminar(textos.opcaoInvalida);
}

// ---------- 7. Idioma (por agora so Portugues) ----------
function menuIdioma(partes) {
  if (partes.length === 0) return continuar(textos.menuIdioma);
  if (partes.length > 1) return terminar(textos.opcaoInvalida);
  if (partes[0] === '1') return continuar(textos.idiomaPortugues);
  if (['2', '3', '4'].includes(partes[0])) return continuar(textos.emBreve);
  return terminar(textos.opcaoInvalida);
}

// ---------- 8. Minha conta ----------
async function menuMinhaConta(pessoa, partes) {
  if (partes.length === 0) return continuar(textos.menuMinhaConta);

  const [opcao, ...resto] = partes;

  if (opcao === '1' && resto.length === 0) {
    const tipo = pessoa.membro ? textos.tipoMembro : textos.tipoContacto;
    return continuar(
      textos.minhaConta(pessoa.conta.nome.slice(0, 40), pessoa.telefone, tipo, formatarData(pessoa.conta.criado_em))
    );
  }
  if (opcao === '2') return menuSair(pessoa, resto); // cancelar a conta e o mesmo que sair

  return terminar(textos.opcaoInvalida);
}

// ---------- 9. Sair (com confirmacao) ----------
async function menuSair(pessoa, partes) {
  if (partes.length === 0) {
    return continuar(pessoa.membro ? textos.confirmarSairMembro : textos.confirmarSairContacto);
  }
  if (partes.length > 1 || partes[0] !== '1') return terminar(textos.opcaoInvalida);

  if (pessoa.membro) await desactivarMembro(pessoa.membro.id);
  if (pessoa.contactoActivo) await sairDoServico(pessoa.contactoActivo.id);
  return terminar(textos.saiu);
}

// Rota: POST /callbacks/:segredo/ussd
async function rotaUssd(pedido, resposta) {
  const { phoneNumber, text, sessionId } = pedido.body;
  let resultado;

  try {
    resultado = await tratarUssd(phoneNumber, text || '', sessionId);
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

module.exports = { rotaUssd, tratarUssd };
