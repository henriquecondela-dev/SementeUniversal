// Conteudo que o USSD mostra: versiculo do dia, resumo do culto, desafio e passagens da Biblia.
// Le da base de dados (SO LEITURA). Se a tabela estiver vazia ou falhar, usa o que esta em textos.js.
const { consultar } = require('./bd');
const { conteudo: reserva } = require('./textos');

const IDIOMA = 'pt';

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

// Devolve { pergunta, opcoes: [a, b, c], certa: 1 a 3, referencia }. Muda todos os dias, pela ordem das perguntas.
async function buscarDesafioDoDia() {
  try {
    const perguntas = await consultar(
      "SELECT pergunta, opcao_a, opcao_b, opcao_c, certa, referencia FROM quiz_perguntas WHERE idioma = ? AND estado = 'aprovado' ORDER BY id",
      [IDIOMA]
    );
    if (perguntas.length > 0) {
      const dia = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
      const p = perguntas[dia % perguntas.length];
      return {
        pergunta: p.pergunta,
        opcoes: [p.opcao_a, p.opcao_b, p.opcao_c],
        certa: Number(p.certa),
        referencia: p.referencia || '',
      };
    }
  } catch (erro) {
    console.error('[conteudo] erro ao ler quiz_perguntas:', erro.message);
  }
  return { ...reserva.desafioDoDia, referencia: '' };
}

// Texto de um versiculo da Biblia, ou null se nao existir. passagem = { livro, capitulo, versiculo }
async function buscarPassagem(passagem) {
  try {
    const linhas = await consultar(
      'SELECT texto FROM biblia_versiculos WHERE idioma = ? AND livro = ? AND capitulo = ? AND versiculo = ?',
      [IDIOMA, passagem.livro, passagem.capitulo, passagem.versiculo]
    );
    return linhas[0] ? linhas[0].texto : null;
  } catch (erro) {
    console.error('[conteudo] erro ao ler biblia_versiculos:', erro.message);
    return null;
  }
}

module.exports = { buscarVersiculoDoDia, buscarResumoCulto, buscarDesafioDoDia, buscarPassagem };
