// Operacoes sobre membros e contactos, usadas pelo USSD e pelas chamadas.
const { consultar } = require('./bd');

async function buscarMembro(telefone) {
  const linhas = await consultar('SELECT * FROM membros WHERE telefone = ? AND activo = 1', [telefone]);
  return linhas[0];
}

async function buscarContacto(telefone) {
  const linhas = await consultar('SELECT * FROM contactos WHERE telefone = ?', [telefone]);
  return linhas[0];
}

async function buscarContactoPorId(id) {
  const linhas = await consultar('SELECT * FROM contactos WHERE id = ?', [id]);
  return linhas[0];
}

// Pessoa que marcou o codigo (ou ligou) sem ter sido registada por um membro
async function criarContactoProprio(telefone, nome = 'Amigo') {
  await consultar("INSERT IGNORE INTO contactos (nome, telefone, origem) VALUES (?, ?, 'proprio')", [nome, telefone]);
  return buscarContacto(telefone);
}

async function definirIdioma(contactoId, idioma) {
  await consultar('UPDATE contactos SET idioma = ? WHERE id = ?', [idioma, contactoId]);
}

async function definirAceitaChamadas(contactoId, aceita) {
  await consultar('UPDATE contactos SET aceita_chamadas = ? WHERE id = ?', [aceita ? 1 : 0, contactoId]);
}

// Um contacto nunca e apagado: quando sai, fica inactivo e grava-se a data
async function sairDoServico(contactoId) {
  await consultar("UPDATE contactos SET estado = 'inactivo', saiu_em = NOW() WHERE id = ?", [contactoId]);
}

async function voltarAoServico(contactoId) {
  await consultar("UPDATE contactos SET estado = 'activo', saiu_em = NULL WHERE id = ?", [contactoId]);
}

// Liga ou desliga os resumos da pregacao (por SMS e por chamada). Os avisos e a Palavra do dia sao a parte.
async function definirAceitaResumos(contactoId, aceita) {
  await consultar('UPDATE contactos SET aceita_resumos = ? WHERE id = ?', [aceita ? 1 : 0, contactoId]);
}

module.exports = {
  definirAceitaResumos,
  buscarMembro,
  buscarContacto,
  buscarContactoPorId,
  criarContactoProprio,
  definirIdioma,
  definirAceitaChamadas,
  sairDoServico,
  voltarAoServico,
};
