// Parte uma mensagem longa em varios SMS. Sem acesso a base de dados: so texto.
// Uma mensagem ate 160 caracteres sai num SMS so. Uma mais longa sai em partes numeradas
// ("1/3 ...", "2/3 ..."), cortadas entre palavras, para cada parte se ler sozinha.
const LIMITE_SMS = 160; // caracteres de um SMS sem acentos
const MAX_PARTES = 4; // uma mensagem da igreja nao passa de 4 SMS
const MAX_MENSAGEM = 600; // caracteres que o painel aceita (cabem sempre em 4 partes)

// Corta o texto em pedacos de "tamanho" caracteres, sem partir palavras (so as maiores que um pedaco)
function cortarEmPedacos(texto, tamanho) {
  const pedacos = [];
  let resto = texto.trim();
  while (resto.length > tamanho) {
    let corte = Math.max(resto.lastIndexOf(' ', tamanho), resto.lastIndexOf('\n', tamanho));
    if (corte <= 0) corte = tamanho; // uma palavra sozinha maior que o SMS
    pedacos.push(resto.slice(0, corte).trimEnd());
    resto = resto.slice(corte).trimStart();
  }
  if (resto) pedacos.push(resto);
  return pedacos;
}

function partirSms(mensagem, limite = LIMITE_SMS) {
  const texto = String(mensagem || '').trim();
  if (texto.length <= limite) return texto ? [texto] : [];
  const pedacos = cortarEmPedacos(texto, limite - 4); // 4 = "1/3 "
  return pedacos.map((pedaco, i) => `${i + 1}/${pedacos.length} ${pedaco}`);
}

module.exports = { LIMITE_SMS, MAX_PARTES, MAX_MENSAGEM, partirSms };
