// Regras do incentivo a leitura da Biblia que nao precisam de base de dados:
// quanto vale um capitulo, as conquistas, e como se fazem as perguntas a partir do proprio texto.
// (O que mexe na base de dados esta em leitura.js.)

// Cada capitulo vale 0,2 pontos. Guardam-se decimos (2) para as contas darem sempre certas.
const DECIMOS_POR_CAPITULO = 2;

// Conquistas por pontos. Cada uma abre uma "descoberta biblica" que fica para consultar depois.
// Os textos das descobertas foram escritos pela equipa e devem ser revistos por um pastor.
const CONQUISTAS = [
  {
    pontos: 5,
    nome: { pt: 'Primeira Semente', en: 'First Seed' },
    descoberta: {
      pt: 'O Reino é como um grão de mostarda: a menor das sementes torna-se árvore onde as aves fazem ninho. (Mateus 13:31-32)',
      en: 'The Kingdom is like a mustard seed: the smallest seed becomes a tree where birds make nests. (Matthew 13:31-32)',
    },
  },
  {
    pontos: 10,
    nome: { pt: 'Explorador da Palavra', en: 'Explorer of the Word' },
    descoberta: {
      pt: 'Doze homens exploraram Canaã. Dez tiveram medo; Josué e Calebe confiaram em Deus. (Números 13-14)',
      en: 'Twelve men explored Canaan. Ten were afraid; Joshua and Caleb trusted God. (Numbers 13-14)',
    },
  },
  {
    pontos: 25,
    nome: { pt: 'Chave dos Mistérios', en: 'Key of Mysteries' },
    descoberta: {
      pt: 'José explicou os sonhos do Faraó, mas disse: não sou eu, é Deus quem dá a resposta. (Génesis 41:16)',
      en: 'Joseph explained Pharaoh’s dreams, but said: it is not me, God gives the answer. (Genesis 41:16)',
    },
  },
  {
    pontos: 50,
    nome: { pt: 'Mestre da Palavra', en: 'Master of the Word' },
    descoberta: {
      pt: 'Sadraque, Mesaque e Abede-Nego não adoraram a estátua. Lançados na fornalha, saíram sem queimaduras. (Daniel 3)',
      en: 'Shadrach, Meshach and Abednego did not worship the statue. Thrown into the furnace, they came out unharmed. (Daniel 3)',
    },
  },
  {
    pontos: 100,
    nome: { pt: 'Grande Leitor Bíblico', en: 'Great Bible Reader' },
    descoberta: {
      pt: 'Esdras leu a Lei desde a manhã até ao meio-dia, e todo o povo ouviu com atenção. (Neemias 8:3)',
      en: 'Ezra read the Law from morning until midday, and all the people listened closely. (Nehemiah 8:3)',
    },
  },
];

const noIdioma = (textos, idioma) => textos[idioma] || textos.pt;
const nomeDaConquista = (conquista, idioma) => noIdioma(conquista.nome, idioma);
const descobertaDaConquista = (conquista, idioma) => noIdioma(conquista.descoberta, idioma);

// 14 decimos -> "1,4" (ou "1.4" em ingles)
function formatarPontos(decimos, idioma) {
  const texto = (Number(decimos) / 10).toFixed(1);
  return idioma === 'en' ? texto : texto.replace('.', ',');
}

// A conquista mais alta ja alcancada com estes pontos (ou null)
function conquistaActual(decimos) {
  return [...CONQUISTAS].reverse().find((conquista) => conquista.pontos * 10 <= decimos) || null;
}

// A conquista que vem a seguir (ou null se ja tem todas)
function proximaConquista(decimos) {
  return CONQUISTAS.find((conquista) => conquista.pontos * 10 > decimos) || null;
}

// As conquistas que se abrem ao passar de "antes" para "depois" decimos
function conquistasNovas(antes, depois) {
  return CONQUISTAS.filter((conquista) => antes < conquista.pontos * 10 && conquista.pontos * 10 <= depois);
}

// ---------------------------------------------------------------- Perguntas
// As perguntas saem do proprio texto do capitulo, por isso existem para todos os capitulos e
// idiomas sem ninguem as escrever. "versos" sao os versiculos do capitulo lido; "outros" sao
// versiculos de outros livros, de onde saem as respostas erradas.

// Corta numa palavra e junta reticencias
function cortar(texto, maximo) {
  if (texto.length <= maximo) return texto;
  const corte = texto.lastIndexOf(' ', maximo - 3);
  return `${texto.slice(0, corte > 0 ? corte : maximo - 3).replace(/[\s,;:.!?"'-]+$/, '')}...`;
}

const escolher = (lista, aleatorio) => lista[Math.floor(aleatorio() * lista.length)];
const palavrasDe = (texto) => texto.match(/\p{L}{6,}/gu) || [];
const minusculas = (texto) => texto.toLowerCase();

// Mistura a resposta certa com as erradas. Devolve { opcoes, certa } com "certa" de 1 a 3.
function baralhar(certa, erradas, aleatorio) {
  const opcoes = [certa, ...erradas];
  for (let i = opcoes.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [opcoes[i], opcoes[j]] = [opcoes[j], opcoes[i]];
  }
  return { opcoes, certa: opcoes.indexOf(certa) + 1 };
}

// "Qual destas frases esta no capitulo?" Devolve { tipo, opcoes, certa } ou null.
function perguntaFrase(versos, outros, aleatorio = Math.random, maximo = 30) {
  const candidatos = versos.filter((texto) => texto.length >= 25);
  if (!candidatos.length) return null;
  const capitulo = minusculas(versos.join(' '));
  const certa = cortar(escolher(candidatos, aleatorio), maximo);

  const erradas = [];
  for (const texto of outros) {
    const frase = cortar(texto, maximo);
    const semReticencias = minusculas(frase.replace(/\.\.\.$/, ''));
    if (frase.length < 12 || capitulo.includes(semReticencias) || frase === certa || erradas.includes(frase)) continue;
    erradas.push(frase);
    if (erradas.length === 2) break;
  }
  if (erradas.length < 2) return null;
  return { tipo: 'frase', ...baralhar(certa, erradas, aleatorio) };
}

// Palavras de outros livros que nao aparecem no capitulo (para respostas erradas)
function palavrasDeFora(versos, outros, excepto) {
  const doCapitulo = new Set(palavrasDe(versos.join(' ')).map(minusculas));
  const erradas = [];
  for (const palavra of palavrasDe(outros.join(' '))) {
    const chave = minusculas(palavra);
    if (doCapitulo.has(chave) || chave === minusculas(excepto) || erradas.some((outra) => minusculas(outra) === chave)) continue;
    erradas.push(minusculas(palavra));
    if (erradas.length === 2) break;
  }
  return erradas;
}

// "Que palavra falta?" com um versiculo do capitulo. Devolve { tipo, frase, opcoes, certa } ou null.
function perguntaPalavra(versos, outros, aleatorio = Math.random, maximo = 68) {
  const candidatos = versos.map((texto) => cortar(texto, maximo)).filter((texto) => palavrasDe(texto).length > 0);
  if (!candidatos.length) return null;
  const verso = escolher(candidatos, aleatorio);
  const palavra = escolher(palavrasDe(verso), aleatorio);
  const erradas = palavrasDeFora(versos, outros, palavra);
  if (erradas.length < 2) return null;
  return { tipo: 'palavra', frase: verso.replace(palavra, '____'), ...baralhar(minusculas(palavra), erradas, aleatorio) };
}

// Para a chamada: "Qual destas palavras aparece no capitulo que ouviu?" Devolve { tipo, opcoes, certa } ou null.
function perguntaOuvida(versos, outros, aleatorio = Math.random) {
  const doCapitulo = palavrasDe(versos.join(' ')).filter((palavra) => palavra.length >= 7);
  if (!doCapitulo.length) return null;
  const palavra = escolher(doCapitulo, aleatorio);
  const erradas = palavrasDeFora(versos, outros, palavra);
  if (erradas.length < 2) return null;
  return { tipo: 'ouvida', ...baralhar(minusculas(palavra), erradas, aleatorio) };
}

module.exports = {
  DECIMOS_POR_CAPITULO,
  CONQUISTAS,
  nomeDaConquista,
  descobertaDaConquista,
  formatarPontos,
  conquistaActual,
  proximaConquista,
  conquistasNovas,
  cortar,
  perguntaFrase,
  perguntaPalavra,
  perguntaOuvida,
};
