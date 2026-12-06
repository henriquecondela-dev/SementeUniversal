// Os 66 livros da Biblia e as funcoes que nao precisam da base de dados:
// perceber uma referencia escrita pela pessoa ("joao 3 16") e montar um ecra de leitura.

// codigo (igual ao dos ficheiros do eBible) | capitulos | nome pt | abreviatura pt | nome en | abreviatura en
const TABELA = `
GEN|50|Génesis|Gn|Genesis|Gen
EXO|40|Êxodo|Ex|Exodus|Exod
LEV|27|Levítico|Lv|Leviticus|Lev
NUM|36|Números|Nm|Numbers|Num
DEU|34|Deuteronómio|Dt|Deuteronomy|Deut
JOS|24|Josué|Js|Joshua|Josh
JDG|21|Juízes|Jz|Judges|Judg
RUT|4|Rute|Rt|Ruth|Ruth
1SA|31|1 Samuel|1Sm|1 Samuel|1Sam
2SA|24|2 Samuel|2Sm|2 Samuel|2Sam
1KI|22|1 Reis|1Rs|1 Kings|1Kgs
2KI|25|2 Reis|2Rs|2 Kings|2Kgs
1CH|29|1 Crónicas|1Cr|1 Chronicles|1Chr
2CH|36|2 Crónicas|2Cr|2 Chronicles|2Chr
EZR|10|Esdras|Ed|Ezra|Ezra
NEH|13|Neemias|Ne|Nehemiah|Neh
EST|10|Ester|Et|Esther|Esth
JOB|42|Job|Job|Job|Job
PSA|150|Salmos|Sl|Psalms|Ps
PRO|31|Provérbios|Pv|Proverbs|Prov
ECC|12|Eclesiastes|Ec|Ecclesiastes|Eccl
SOL|8|Cantares|Ct|Song of Solomon|Song
ISA|66|Isaías|Is|Isaiah|Isa
JER|52|Jeremias|Jr|Jeremiah|Jer
LAM|5|Lamentações|Lm|Lamentations|Lam
EZE|48|Ezequiel|Ez|Ezekiel|Ezek
DAN|12|Daniel|Dn|Daniel|Dan
HOS|14|Oseias|Os|Hosea|Hos
JOE|3|Joel|Jl|Joel|Joel
AMO|9|Amós|Am|Amos|Amos
OBA|1|Obadias|Ob|Obadiah|Obad
JON|4|Jonas|Jn|Jonah|Jonah
MIC|7|Miqueias|Mq|Micah|Mic
NAH|3|Naum|Na|Nahum|Nah
HAB|3|Habacuque|Hc|Habakkuk|Hab
ZEP|3|Sofonias|Sf|Zephaniah|Zeph
HAG|2|Ageu|Ag|Haggai|Hag
ZEC|14|Zacarias|Zc|Zechariah|Zech
MAL|4|Malaquias|Ml|Malachi|Mal
MAT|28|Mateus|Mt|Matthew|Matt
MAR|16|Marcos|Mc|Mark|Mark
LUK|24|Lucas|Lc|Luke|Luke
JOH|21|João|Jo|John|John
ACT|28|Actos|At|Acts|Acts
ROM|16|Romanos|Rm|Romans|Rom
1CO|16|1 Coríntios|1Co|1 Corinthians|1Cor
2CO|13|2 Coríntios|2Co|2 Corinthians|2Cor
GAL|6|Gálatas|Gl|Galatians|Gal
EPH|6|Efésios|Ef|Ephesians|Eph
PHI|4|Filipenses|Fp|Philippians|Phil
COL|4|Colossenses|Cl|Colossians|Col
1TH|5|1 Tessalonicenses|1Ts|1 Thessalonians|1Thess
2TH|3|2 Tessalonicenses|2Ts|2 Thessalonians|2Thess
1TI|6|1 Timóteo|1Tm|1 Timothy|1Tim
2TI|4|2 Timóteo|2Tm|2 Timothy|2Tim
TIT|3|Tito|Tt|Titus|Titus
PHM|1|Filémon|Fm|Philemon|Phlm
HEB|13|Hebreus|Hb|Hebrews|Heb
JAM|5|Tiago|Tg|James|Jas
1PE|5|1 Pedro|1Pe|1 Peter|1Pet
2PE|3|2 Pedro|2Pe|2 Peter|2Pet
1JO|5|1 João|1Jo|1 John|1John
2JO|1|2 João|2Jo|2 John|2John
3JO|1|3 João|3Jo|3 John|3John
JUD|1|Judas|Jd|Jude|Jude
REV|22|Apocalipse|Ap|Revelation|Rev
`;

// Outras formas de escrever o nome de um livro (ja sem acentos nem espacos)
const OUTROS_NOMES = {
  PSA: ['salmo', 'psalm'],
  SOL: ['canticos', 'cantico', 'canticodoscanticos', 'cantaresdesalomao', 'songofsongs'],
  ACT: ['atos', 'actosdosapostolos', 'atosdosapostolos'],
  REV: ['apoc', 'revelacao', 'revelations'],
  PHM: ['filemom'],
  DEU: ['deuteronomio'],
};

// Tira acentos, maiusculas e espacos: "1 Coríntios" -> "1corintios"
function chaveDeNome(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const LIVROS = TABELA.trim()
  .split('\n')
  .map((linha, indice) => {
    const [codigo, caps, pt, abrevPt, en, abrevEn] = linha.split('|');
    return {
      codigo,
      numero: indice + 1, // 1 a 66: e o numero que se marca na chamada
      caps: Number(caps),
      testamento: indice < 39 ? 'AT' : 'NT',
      nomes: { pt, en },
      abreviaturas: { pt: abrevPt, en: abrevEn },
    };
  });

const POR_CODIGO = new Map(LIVROS.map((livro) => [livro.codigo, livro]));

// Nomes dos livros que ja existem em sena (os outros ficam com o nome portugues).
// "falado" e como o nome e dito numa chamada. RASCUNHO, POR REVER por um falante nativo.
const NOMES_SENA = {
  MAR: { nome: 'Marko', falado: 'Marko' },
  LUK: { nome: 'Luka', falado: 'Luka' },
  '1JO': { nome: '1 Jwau', falado: 'Tsamba yakutoma ya Jwau' },
  '2JO': { nome: '2 Jwau', falado: 'Tsamba yaciwiri ya Jwau' },
  '3JO': { nome: '3 Jwau', falado: 'Tsamba yacitatu ya Jwau' },
};
for (const [codigo, { nome, falado }] of Object.entries(NOMES_SENA)) {
  const livro = POR_CODIGO.get(codigo);
  livro.nomes.sena = nome;
  livro.falados = { sena: falado };
}

// Nome escrito -> livro. As formas exactas ganham sempre; depois tenta-se pelo inicio do nome.
const POR_NOME = new Map();
function juntarNome(nome, livro) {
  const chave = chaveDeNome(nome);
  if (chave && !POR_NOME.has(chave)) POR_NOME.set(chave, livro);
}
// Primeiro as abreviaturas e nomes em portugues, para "jo" ser Joao e nao Job
for (const livro of LIVROS) {
  juntarNome(livro.nomes.pt, livro);
  juntarNome(livro.abreviaturas.pt, livro);
}
for (const livro of LIVROS) {
  juntarNome(livro.nomes.en, livro);
  juntarNome(livro.abreviaturas.en, livro);
  juntarNome(livro.codigo, livro);
  for (const outro of OUTROS_NOMES[livro.codigo] || []) juntarNome(outro, livro);
}

function livroPorCodigo(codigo) {
  return POR_CODIGO.get(codigo);
}

function livroPorNumero(numero) {
  return LIVROS[numero - 1];
}

function livrosDoTestamento(testamento) {
  return LIVROS.filter((livro) => livro.testamento === testamento);
}

// Nome do livro no idioma da pessoa (sena e ndau usam o portugues por agora)
function nomeDoLivro(livro, idioma) {
  return livro.nomes[idioma] || livro.nomes.pt;
}

// Como o nome do livro e dito numa chamada ("1 Jwau" -> "Tsamba yakutoma ya Jwau")
function nomeFalado(livro, idioma) {
  return (livro.falados && livro.falados[idioma]) || nomeDoLivro(livro, idioma);
}

function abreviatura(livro, idioma) {
  return livro.abreviaturas[idioma] || livro.abreviaturas.pt;
}

function procurarLivro(nomeEscrito) {
  const chave = chaveDeNome(nomeEscrito);
  if (!chave) return null;
  if (POR_NOME.has(chave)) return POR_NOME.get(chave);

  // Inicio do nome: "apocal" -> Apocalipse, "1cor" -> 1 Corintios (minimo 2 letras)
  if (chave.replace(/\d/g, '').length < 2) return null;
  for (const idioma of ['pt', 'en']) {
    const encontrado = LIVROS.find((livro) => chaveDeNome(livro.nomes[idioma]).startsWith(chave));
    if (encontrado) return encontrado;
  }
  return null;
}

// "Joao 3 16", "jo 3:16", "1 cor 13", "sl 23", "1Jo4.8" -> { livro, cap, vers, temVersiculo }
// Devolve null se nao perceber ou se o capitulo nao existir.
function interpretarReferencia(textoEscrito) {
  const limpo = String(textoEscrito || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/([a-z])(\d)/g, '$1 $2') // "jo3" -> "jo 3"
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!limpo) return null;

  const palavras = limpo.split(' ');

  // Os numeros do fim sao capitulo e versiculo; o que sobra e o nome do livro
  const numeros = [];
  while (palavras.length > 1 && numeros.length < 2 && /^\d+$/.test(palavras[palavras.length - 1])) {
    numeros.unshift(Number(palavras.pop()));
  }

  const livro = procurarLivro(palavras.join(''));
  if (!livro) return null;

  let [cap = 1, vers = 1] = numeros;
  let temVersiculo = numeros.length === 2;

  // Livros de um so capitulo: "Judas 5" quer dizer o versiculo 5
  if (livro.caps === 1 && numeros.length === 1) {
    vers = cap;
    cap = 1;
    temVersiculo = true;
  }

  if (cap < 1 || cap > livro.caps || vers < 1 || vers > 176) return null;
  return { livro, cap, vers, temVersiculo };
}

// Capitulo a seguir ao indicado, passando para o livro seguinte. null no fim da Biblia.
function capituloSeguinte(codigo, cap) {
  const livro = livroPorCodigo(codigo);
  if (cap < livro.caps) return { livro: codigo, cap: cap + 1, vers: 1 };
  const seguinte = LIVROS[livro.numero]; // numero comeca em 1, por isso e o indice do proximo
  return seguinte ? { livro: seguinte.codigo, cap: 1, vers: 1 } : null;
}

// Monta o texto de um ecra de leitura.
//  versiculos: [{ versiculo, texto }] seguidos, a comecar no que se quer mostrar
//  prefixo:    "Jo 3:" (o numero do primeiro versiculo e juntado a seguir)
//  desloc:     quantos caracteres do primeiro versiculo ja foram mostrados no ecra anterior
//  orcamento:  quantos caracteres cabem
// Devolve { texto, usados, desloc }: "usados" versiculos couberam inteiros; se "desloc" > 0,
// o versiculo seguinte ficou a meio e continua nesse ponto.
function montarPagina(versiculos, prefixo, desloc, orcamento) {
  const primeiro = versiculos[0];
  const resto = primeiro.texto.slice(desloc);
  const cabeca = `${prefixo}${primeiro.versiculo} ${desloc > 0 ? '...' : ''}`;

  // O primeiro versiculo nao cabe inteiro: corta-se numa palavra e continua no ecra seguinte
  if (cabeca.length + resto.length > orcamento) {
    const espaco = orcamento - cabeca.length - 3;
    let corte = resto.lastIndexOf(' ', espaco);
    if (corte <= 0) corte = espaco;
    return { texto: `${cabeca}${resto.slice(0, corte)}...`, usados: 0, desloc: desloc + corte + 1 };
  }

  let texto = cabeca + resto;
  let usados = 1;
  for (const seguinte of versiculos.slice(1)) {
    const pedaco = ` ${seguinte.versiculo} ${seguinte.texto}`;
    if (texto.length + pedaco.length > orcamento) break;
    texto += pedaco;
    usados++;
  }
  return { texto, usados, desloc: 0 };
}

module.exports = {
  LIVROS,
  nomeFalado,
  livroPorCodigo,
  livroPorNumero,
  livrosDoTestamento,
  nomeDoLivro,
  abreviatura,
  procurarLivro,
  interpretarReferencia,
  capituloSeguinte,
  montarPagina,
  chaveDeNome,
};
