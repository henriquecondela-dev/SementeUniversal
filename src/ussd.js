// Menu USSD. Regra principal: so um membro activo pode registar contactos.
// A Africa's Talking envia phoneNumber (quem marcou) e text (tudo o que escreveu, separado por *).
// Os textos dos ecras estao todos em textos.js.
const { consultar } = require('./bd');
const { normalizarTelefone } = require('./telefone');
const { enviarBoasVindas, enviarSmsPedido, tirarAcentos } = require('./sms');
const { ussd: textos, sms: textosSms, passagens } = require('./textos');
const { buscarVersiculoDoDia, buscarResumoCulto, buscarDesafioDoDia, buscarPassagem } = require('./conteudo');

const MAX_REGISTOS_NO_ECRA = 5;
const MAX_ECRA = 160; // caracteres de um ecra USSD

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

// Corta o texto (com "...") para o ecra inteiro caber no telefone. "montar" faz o ecra a partir do texto.
function ecraComTexto(montar, texto) {
  const aMais = montar(texto).length - MAX_ECRA;
  if (aMais <= 0) return montar(texto);
  return montar(texto.slice(0, Math.max(0, texto.length - aMais - 3)).trimEnd() + '...');
}

// Parte um texto comprido em bocados que cabem num ecra, sem cortar palavras
function partirEmPaginas(texto, tamanho) {
  const paginas = [];
  let actual = '';
  for (const palavra of texto.split(/\s+/)) {
    if (actual && (actual + ' ' + palavra).length > tamanho) {
      paginas.push(actual);
      actual = palavra;
    } else {
      actual = actual ? actual + ' ' + palavra : palavra;
    }
  }
  if (actual) paginas.push(actual);
  return paginas;
}

// 05/12/2026
function formatarData(data) {
  const d = new Date(data);
  const doisDigitos = (n) => String(n).padStart(2, '0');
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()}`;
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

  if (opcao === '2') return menuBiblia(resto);
  if (opcao === '3') return menuVersiculo(telefone, resto);
  if (opcao === '4') return menuMensagens(telefone, resto);
  if (opcao === '5') return menuDesafio(resto);
  if (opcao === '6') return menuOracao(telefone, membro || contactoActivo, resto);
  if (opcao === '7') return menuIdioma(resto);
  if (opcao === '8' && resto.length === 0) return minhaConta(telefone, membro, contactoActivo);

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

// ---------- 2. Biblia (poucas passagens; as compridas vao em varios ecras) ----------
async function menuBiblia(partes) {
  if (partes.length === 0) return continuar(textos.menuBiblia(passagens.map((passagem) => passagem.nome)));

  // Depois do numero da passagem, cada "1" e um "Mais" (ecra seguinte)
  const [escolha, ...mais] = partes;
  const passagem = passagens[Number(escolha) - 1];
  if (!/^\d+$/.test(escolha) || !passagem || mais.some((parte) => parte !== '1')) return terminar(textos.opcaoInvalida);

  const texto = await buscarPassagem(passagem);
  if (!texto) return mais.length === 0 ? continuar(textos.passagemIndisponivel) : terminar(textos.opcaoInvalida);

  const espaco = MAX_ECRA - textos.passagem(passagem.nome, '', true).length;
  const paginas = partirEmPaginas(tirarAcentos(texto), espaco);
  if (mais.length >= paginas.length) return terminar(textos.opcaoInvalida);

  return continuar(textos.passagem(passagem.nome, paginas[mais.length], mais.length < paginas.length - 1));
}

// ---------- 3. Versiculo do dia ----------
async function menuVersiculo(telefone, partes) {
  const { referencia, texto, sms } = await buscarVersiculoDoDia();

  if (partes.length === 0) return continuar(ecraComTexto((t) => textos.versiculo(referencia, t), tirarAcentos(texto)));
  if (partes.length === 1 && partes[0] === '1') {
    return terminar(textos.versiculoEnviado, () =>
      enviarSmsPedido(telefone, sms || textosSms.versiculoDoDia(referencia, texto))
    );
  }
  return terminar(textos.opcaoInvalida);
}

// ---------- 4. Mensagens ----------
async function menuMensagens(telefone, partes) {
  const { resumo } = await buscarResumoCulto();

  if (partes.length === 0) return continuar(textos.menuMensagens);
  if (partes.length === 1 && partes[0] === '1') return continuar(ecraComTexto(textos.resumoCulto, tirarAcentos(resumo)));
  if (partes.length === 1 && partes[0] === '2') {
    return terminar(textos.resumoEnviado, () => enviarSmsPedido(telefone, textosSms.resumoCulto(resumo)));
  }
  return terminar(textos.opcaoInvalida);
}

// ---------- 5. Desafio do dia ----------
async function menuDesafio(partes) {
  const { pergunta, opcoes, certa, referencia } = await buscarDesafioDoDia();

  if (partes.length === 0) return continuar(textos.desafio(pergunta, opcoes));

  const escolha = Number(partes[0]);
  if (partes.length > 1 || !Number.isInteger(escolha) || escolha < 1 || escolha > opcoes.length) {
    return terminar(textos.opcaoInvalida);
  }
  return continuar(
    escolha === certa ? textos.desafioCerto(referencia) : textos.desafioErrado(opcoes[certa - 1], referencia)
  );
}

// ---------- 6. Oracao: a pessoa pede para a equipa lhe ligar ----------
async function menuOracao(telefone, conta, partes) {
  if (partes.length === 0) return continuar(textos.confirmarOracao);
  if (partes.length > 1 || partes[0] !== '1') return terminar(textos.opcaoInvalida);

  // Um pedido por atender de cada vez, para a equipa nao ver repetidos
  const porAtender = await consultar("SELECT id FROM pedidos_oracao WHERE telefone = ? AND estado = 'novo' LIMIT 1", [
    telefone,
  ]);
  if (porAtender.length > 0) return terminar(textos.oracaoJaPedida);

  await consultar('INSERT INTO pedidos_oracao (nome, telefone) VALUES (?, ?)', [conta.nome, telefone]);
  return terminar(textos.oracaoGuardada);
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
function minhaConta(telefone, membro, contactoActivo) {
  const conta = membro || contactoActivo;
  const tipo = membro ? textos.tipoMembro : textos.tipoContacto;
  return continuar(textos.minhaConta(conta.nome.slice(0, 40), telefone, tipo, formatarData(conta.criado_em)));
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
