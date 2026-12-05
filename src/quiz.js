// Desafio biblico: a mesma logica serve o USSD e as chamadas.
const { consultar } = require('./bd');

// Proxima pergunta aprovada a que a pessoa ainda nao respondeu.
// Procura primeiro no idioma dela; se nao houver, em portugues.
async function proximaPergunta(contactoId, idioma) {
  for (const lingua of idioma === 'pt' ? ['pt'] : [idioma, 'pt']) {
    const linhas = await consultar(
      `SELECT p.* FROM quiz_perguntas p
       LEFT JOIN quiz_respostas r ON r.pergunta_id = p.id AND r.contacto_id = ?
       WHERE p.estado = 'aprovado' AND p.idioma = ? AND r.pergunta_id IS NULL
       ORDER BY p.id LIMIT 1`,
      [contactoId, lingua]
    );
    if (linhas[0]) return linhas[0];
  }
  return null;
}

async function buscarPergunta(id) {
  const linhas = await consultar('SELECT * FROM quiz_perguntas WHERE id = ?', [id]);
  return linhas[0];
}

// Guarda a resposta (so a primeira conta) e devolve { certa, resposta, referencia }
async function responder(contactoId, pergunta, escolha) {
  const certa = Number(escolha) === pergunta.certa;
  await consultar('INSERT IGNORE INTO quiz_respostas (contacto_id, pergunta_id, escolha, certa) VALUES (?, ?, ?, ?)', [
    contactoId,
    pergunta.id,
    escolha,
    certa ? 1 : 0,
  ]);
  const opcoes = [pergunta.opcao_a, pergunta.opcao_b, pergunta.opcao_c];
  return { certa, resposta: opcoes[pergunta.certa - 1], referencia: pergunta.referencia };
}

async function pontuacao(contactoId) {
  const linhas = await consultar('SELECT COUNT(*) AS total, COALESCE(SUM(certa), 0) AS certas FROM quiz_respostas WHERE contacto_id = ?', [
    contactoId,
  ]);
  return { total: Number(linhas[0].total), certas: Number(linhas[0].certas) };
}

module.exports = { proximaPergunta, buscarPergunta, responder, pontuacao };
