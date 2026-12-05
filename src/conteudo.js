// Conteudo que o USSD mostra: versiculo do dia, resumo do culto, desafio e mensagem de esperanca.
// Le da base de dados (SO LEITURA). Se a tabela estiver vazia ou falhar, usa o que esta em textos.js.
const { consultar } = require('./bd');
const { conteudo: reserva } = require('./textos');

const IDIOMA = 'pt';

// Dias desde 1970: serve para escolher o conteudo "do dia"
const numeroDoDia = () => Math.floor(Date.now() / (24 * 60 * 60 * 1000));

// Tabela conteudos: o mais recente aprovado, ate hoje. tipo = 'versiculo' ou 'resumo'.
async function buscarConteudo(tipo) {
  try {
    const linhas = await consultar(
      "SELECT referencia, sms FROM conteudos WHERE tipo = ? AND idioma = ? AND estado = 'aprovado' AND dia <= CURDATE() AND sms IS NOT NULL ORDER BY dia DESC, id DESC LIMIT 1",
      [tipo, IDIOMA]
    );
    return linhas[0];
  } catch (erro) {
    console.error('[conteudo] erro ao ler conteudos:', erro.message);
    return undefined;
  }
}

// Devolve { referencia, texto, sms }. "sms" e o texto pronto a enviar (so quando vem da base de dados).
async function buscarVersiculoDoDia() {
  const linha = await buscarConteudo('versiculo');
  if (linha) return { referencia: linha.referencia || '', texto: linha.sms, sms: linha.sms };
  return { ...reserva.versiculoDoDia, sms: null };
}

// Devolve { resumo }
async function buscarResumoCulto() {
  const linha = await buscarConteudo('resumo');
  return linha ? { resumo: linha.sms } : { ...reserva.ultimoCulto };
}

// Devolve { id, pergunta, opcoes: [a, b, c], certa: 1 a 3, referencia }. Muda todos os dias, pela ordem das perguntas.
// id = id em quiz_perguntas, ou null quando a pergunta vem do textos.js.
async function buscarDesafioDoDia() {
  try {
    const perguntas = await consultar(
      "SELECT id, pergunta, opcao_a, opcao_b, opcao_c, certa, referencia FROM quiz_perguntas WHERE idioma = ? AND estado = 'aprovado' ORDER BY id",
      [IDIOMA]
    );
    if (perguntas.length > 0) {
      const p = perguntas[numeroDoDia() % perguntas.length];
      return {
        id: p.id,
        pergunta: p.pergunta,
        opcoes: [p.opcao_a, p.opcao_b, p.opcao_c],
        certa: Number(p.certa),
        referencia: p.referencia || '',
      };
    }
  } catch (erro) {
    console.error('[conteudo] erro ao ler quiz_perguntas:', erro.message);
  }
  return { ...reserva.desafioDoDia, id: null, referencia: '' };
}

// Mensagem de esperanca do dia (textos.js): uma por dia, pela ordem
function buscarMensagemDeEsperanca() {
  const mensagens = reserva.mensagensDeEsperanca;
  return mensagens[numeroDoDia() % mensagens.length];
}

module.exports = { buscarVersiculoDoDia, buscarResumoCulto, buscarDesafioDoDia, buscarMensagemDeEsperanca };
