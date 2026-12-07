// Numeros ditos por extenso nas chamadas, para o capitulo e o versiculo serem anunciados na lingua
// da pessoa. Em portugues e ingles a voz ja le bem os algarismos; em sena e ndau nao.
// RASCUNHO, POR REVER por um falante nativo (como os menus dessas linguas).
const PALAVRAS = {
  sena: {
    unidades: ['', 'ibodzi', 'piwiri', 'pitatu', 'pinai', 'pixanu', 'pitanthatu', 'pinomwe', 'pisere', 'pipfemba'],
    dez: 'khumi',
    dezenas: ['', '', 'makumi mawiri', 'makumi matatu', 'makumi manai', 'makumi maxanu', 'makumi matanthatu', 'makumi manomwe', 'makumi masere', 'makumi mapfemba'],
    cem: 'dzana',
    e: 'na',
  },
  ndau: {
    unidades: ['', 'posa', 'piri', 'tatu', 'rongomuna', 'shanu', 'tanhatu', 'nomwe', 'sere', 'pfumbamwe'],
    dez: 'gumi',
    dezenas: ['', '', 'makumi maviri', 'makumi matatu', 'makumi marongomuna', 'makumi mashanu', 'makumi matanhatu', 'makumi manomwe', 'makumi masere', 'makumi mapfumbamwe'],
    cem: 'zana',
    e: 'na',
  },
};

// numeroFalado(23, 'sena') -> "makumi mawiri na pitatu". Noutras linguas (ou fora de 1 a 199) devolve o algarismo.
function numeroFalado(numero, idioma) {
  const lingua = PALAVRAS[idioma];
  const n = Number(numero);
  if (!lingua || !Number.isInteger(n) || n < 1 || n > 199) return String(numero);

  const partes = [];
  if (n >= 100) partes.push(lingua.cem);
  const resto = n % 100;
  const dezena = Math.floor(resto / 10);
  if (dezena === 1) partes.push(lingua.dez);
  else if (dezena > 1) partes.push(lingua.dezenas[dezena]);
  if (resto % 10) partes.push(lingua.unidades[resto % 10]);
  return partes.join(` ${lingua.e} `);
}

module.exports = { numeroFalado };
