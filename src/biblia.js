// Biblia na base de dados: ler versiculos, montar ecras e blocos, guardar onde a pessoa ficou.
// Uma posicao e sempre { livro: 'JOH', cap: 3, vers: 16, desloc: 0 }.
const { consultar } = require('./bd');
const { tirarAcentos, aspasSimples } = require('./sms');
const { t } = require('./textos');
const { livroPorCodigo, nomeDoLivro, nomeFalado, abreviatura, interpretarReferencia, capituloSeguinte, montarPagina, LIVROS } = require('./biblia-livros');
const { numeroFalado } = require('./numeros');

// Versiculos conhecidos e curtos para o "versiculo do dia" (um por dia, em roda)
const VERSICULOS_DO_DIA = [
  'JOH 3 16', 'PSA 23 1', 'PHI 4 13', 'PRO 3 5', 'ISA 41 10', 'MAT 11 28', 'ROM 8 28', 'JOS 1 9',
  'PSA 46 1', 'JER 29 11', 'MAT 6 33', 'JOH 14 6', 'PSA 119 105', 'ISA 40 31', '1CO 13 13', 'ROM 12 12',
  'PSA 27 1', 'JOH 8 12', 'MAT 5 9', '2TI 1 7', 'PSA 121 2', 'JOH 15 5', 'GAL 5 22', 'EPH 2 8',
  'PSA 37 5', '1PE 5 7', 'HEB 11 1', 'PRO 16 3', 'JAM 1 5', 'PSA 34 8', 'REV 21 4',
];

// Em que idioma existe o texto de cada livro (guarda a resposta para nao perguntar sempre a BD)
const temTexto = new Map();

// Devolve o idioma pedido se esse livro existir nele; senao, portugues
async function idiomaDoLivro(idioma, codigo) {
  if (idioma === 'pt') return 'pt';
  const chave = `${idioma}:${codigo}`;
  if (!temTexto.has(chave)) {
    const linhas = await consultar('SELECT 1 FROM biblia_versiculos WHERE idioma = ? AND livro = ? LIMIT 1', [idioma, codigo]);
    temTexto.set(chave, linhas.length > 0);
  }
  return temTexto.get(chave) ? idioma : 'pt';
}

// Os livros que existem num idioma (em portugues e ingles sao os 66; em sena so alguns; em ndau nenhum)
const livrosPorIdioma = new Map();
async function livrosDisponiveis(idioma) {
  if (!livrosPorIdioma.has(idioma)) {
    const linhas = await consultar('SELECT DISTINCT livro FROM biblia_versiculos WHERE idioma = ?', [idioma]);
    const codigos = new Set(linhas.map((linha) => linha.livro));
    if (codigos.size === 0) return codigos; // nada carregado: nao fica em memoria, pode ser carregado depois
    livrosPorIdioma.set(idioma, codigos);
  }
  return livrosPorIdioma.get(idioma);
}

// A Biblia so e mostrada no idioma da pessoa. Diz o que falta: 'tudo' (nao ha Biblia nesse idioma),
// 'livro' (esse livro ainda nao existe nesse idioma) ou null (pode ler).
async function oQueFalta(idioma, codigoDoLivro) {
  const livros = await livrosDisponiveis(idioma);
  if (livros.size === 0) return 'tudo';
  return codigoDoLivro && !livros.has(codigoDoLivro) ? 'livro' : null;
}

// Nomes dos livros que existem nesse idioma, pela ordem da Biblia: "Marcos, Lucas, 1 Joao..."
async function nomesDisponiveis(idioma) {
  const livros = await livrosDisponiveis(idioma);
  return LIVROS.filter((livro) => livros.has(livro.codigo)).map((livro) => nomeDoLivro(livro, idioma)).join(', ');
}

// Versiculos para o dia quando o do calendario cai num livro que nao existe no idioma da pessoa
const VERSICULOS_ALTERNATIVOS = ['Lucas 6 31', 'Marcos 11 24', '1 Joao 4 19', 'Lucas 1 37', 'Marcos 9 23', '1 Joao 1 9', 'Lucas 11 9', 'Marcos 10 27', 'Lucas 12 31', '1 Joao 3 18'];

async function lerVersiculos(idioma, codigo, cap, desdeVers, limite) {
  return consultar(
    `SELECT versiculo, texto FROM biblia_versiculos
     WHERE idioma = ? AND livro = ? AND capitulo = ? AND versiculo >= ?
     ORDER BY versiculo LIMIT ?`,
    [idioma, codigo, cap, desdeVers, limite]
  );
}

// Texto pronto para USSD e SMS. O sena fica como esta (a licenca nao deixa mudar palavras);
// so se trocam as aspas curvas, que nao existem no alfabeto do USSD.
function paraEcra(texto, idioma) {
  const limpo = aspasSimples(texto).replace(/\s+/g, ' ').trim();
  return idioma === 'pt' || idioma === 'en' ? tirarAcentos(limpo) : limpo;
}

// Procura os versiculos a partir da posicao; se o capitulo ja acabou, passa ao seguinte.
// Devolve { pos, lingua, linhas } ou null se nao houver texto (fim da Biblia ou Biblia por carregar).
async function procurarTexto(idioma, pos, limite) {
  let actual = pos;
  for (let tentativa = 0; tentativa < 3 && actual; tentativa++) {
    const lingua = await idiomaDoLivro(idioma, actual.livro);
    const linhas = await lerVersiculos(lingua, actual.livro, actual.cap, actual.vers, limite);
    if (linhas.length > 0) return { pos: actual, lingua, linhas };
    actual = capituloSeguinte(actual.livro, actual.cap);
  }
  return null;
}

// Um ecra de leitura do USSD com o maximo de versiculos que couberem em "orcamento" caracteres.
// Devolve { texto, pos, proxima } ou null.
async function paginaLeitura(idioma, posPedida, orcamento) {
  const LIMITE = 6;
  const encontrado = await procurarTexto(idioma, posPedida, LIMITE);
  if (!encontrado) return null;

  const { pos, lingua, linhas } = encontrado;
  const livro = livroPorCodigo(pos.livro);
  const desloc = pos === posPedida ? pos.desloc || 0 : 0;
  const versiculos = linhas.map((linha) => ({ versiculo: linha.versiculo, texto: paraEcra(linha.texto, lingua) }));
  const prefixo = `${paraEcra(abreviatura(livro, idioma), 'pt')} ${pos.cap}:`;
  const pagina = montarPagina(versiculos, prefixo, desloc, orcamento);

  let proxima;
  if (pagina.desloc > 0) {
    proxima = { livro: pos.livro, cap: pos.cap, vers: versiculos[0].versiculo, desloc: pagina.desloc };
  } else if (pagina.usados < linhas.length) {
    proxima = { livro: pos.livro, cap: pos.cap, vers: versiculos[pagina.usados].versiculo };
  } else if (linhas.length === LIMITE) {
    proxima = { livro: pos.livro, cap: pos.cap, vers: versiculos[pagina.usados - 1].versiculo + 1 };
  } else {
    proxima = capituloSeguinte(pos.livro, pos.cap); // o capitulo acabou neste ecra
  }

  // "ate" = ultimo versiculo que apareceu neste ecra (serve para saber se o capitulo foi lido seguido)
  const ate = versiculos[Math.max(pagina.usados, 1) - 1].versiculo;
  return { texto: pagina.texto, pos: { livro: pos.livro, cap: pos.cap, vers: versiculos[0].versiculo }, ate, proxima };
}

// Varios versiculos seguidos do mesmo capitulo, ate "maxCaracteres" (para SMS e para o audio).
// Devolve { lingua, livro, cap, de, ate, versiculos: [{ versiculo, texto }], proxima } ou null.
async function blocoDeTexto(idioma, posPedida, maxCaracteres) {
  const encontrado = await procurarTexto(idioma, posPedida, 40);
  if (!encontrado) return null;

  const { pos, lingua, linhas } = encontrado;
  const versiculos = [];
  let tamanho = 0;
  for (const linha of linhas) {
    if (versiculos.length > 0 && tamanho + linha.texto.length > maxCaracteres) break;
    versiculos.push({ versiculo: linha.versiculo, texto: linha.texto.replace(/\s+/g, ' ').trim() });
    tamanho += linha.texto.length + 1;
  }

  const ate = versiculos[versiculos.length - 1].versiculo;
  const acabouCapitulo = versiculos.length === linhas.length && linhas.length < 40;
  const proxima = acabouCapitulo ? capituloSeguinte(pos.livro, pos.cap) : { livro: pos.livro, cap: pos.cap, vers: ate + 1 };

  return { lingua, livro: livroPorCodigo(pos.livro), cap: pos.cap, de: versiculos[0].versiculo, ate, versiculos, proxima };
}

// "Jo 3:16-18" (para ecras e SMS)
function referenciaCurta(bloco, idioma) {
  const intervalo = bloco.de === bloco.ate ? bloco.de : `${bloco.de}-${bloco.ate}`;
  return `${paraEcra(abreviatura(bloco.livro, idioma), 'pt')} ${bloco.cap}:${intervalo}`;
}

// Texto de um bloco para SMS, arrumado para se ler bem num ecra pequeno:
// o livro e o capitulo na primeira linha e depois um versiculo por linha.
//   Joao 3:16-17
//   16 Porque Deus amou o mundo...
//   17 Porque Deus enviou o seu Filho...
function blocoParaSms(bloco, idioma) {
  const intervalo = bloco.de === bloco.ate ? bloco.de : `${bloco.de}-${bloco.ate}`;
  const titulo = `${paraEcra(nomeDoLivro(bloco.livro, idioma), 'pt')} ${bloco.cap}:${intervalo}`;
  const varios = bloco.versiculos.length > 1;
  const linhas = bloco.versiculos.map((linha) => (varios ? `${linha.versiculo} ` : '') + paraEcra(linha.texto, bloco.lingua));
  return [titulo, ...linhas].join('\n');
}

// Texto de um bloco para ser lido em voz alta: "João, capítulo 3. Havia entre os fariseus..."
function blocoParaVoz(bloco, idioma) {
  const chave = bloco.de === 1 ? 'voz_capitulo_de' : 'voz_capitulo_versiculo';
  const abertura = t(bloco.lingua, chave, {
    livro: nomeFalado(bloco.livro, bloco.lingua),
    cap: numeroFalado(bloco.cap, bloco.lingua),
    vers: numeroFalado(bloco.de, bloco.lingua),
  });
  return `${abertura} ${bloco.versiculos.map((linha) => linha.texto).join(' ')}`;
}

// A Biblia ja foi carregada? (scripts/importar-biblia.js)
async function bibliaCarregada() {
  const linhas = await consultar("SELECT 1 FROM biblia_versiculos WHERE idioma = 'pt' LIMIT 1");
  return linhas.length > 0;
}

// ---------- Onde a pessoa ficou ----------
async function guardarPosicao(contactoId, pos) {
  await consultar(
    `INSERT INTO leituras (contacto_id, livro, capitulo, versiculo) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE livro = VALUES(livro), capitulo = VALUES(capitulo), versiculo = VALUES(versiculo), actualizado_em = NOW()`,
    [contactoId, pos.livro, pos.cap, pos.vers]
  );
}

async function obterPosicao(contactoId) {
  const linhas = await consultar('SELECT livro, capitulo, versiculo FROM leituras WHERE contacto_id = ?', [contactoId]);
  if (!linhas[0]) return null;
  return { livro: linhas[0].livro, cap: linhas[0].capitulo, vers: linhas[0].versiculo };
}

// ---------- Versiculo do dia ----------
// Usa o versiculo aprovado para hoje (tabela conteudos); se nao houver, um da lista, pelo dia do ano.
// Devolve { ref, texto, lingua, reflexao, pos } ou null se a Biblia nao estiver carregada.
async function versiculoDoDia(idioma) {
  const aprovados = await consultar(
    "SELECT referencia, guiao FROM conteudos WHERE tipo = 'versiculo' AND estado = 'aprovado' AND dia = CURDATE() ORDER BY id DESC LIMIT 1"
  );

  let referencia = aprovados[0] ? interpretarReferencia(aprovados[0].referencia) : null;
  if (!referencia) {
    const hoje = new Date();
    const diaDoAno = Math.floor((hoje - new Date(hoje.getFullYear(), 0, 0)) / 86400000);
    referencia = interpretarReferencia(VERSICULOS_DO_DIA[diaDoAno % VERSICULOS_DO_DIA.length]);
  }

  // O versiculo sai sempre no idioma da pessoa: se o do dia e de um livro que ainda nao existe
  // nesse idioma, escolhe-se outro dos livros que existem; sem Biblia nesse idioma, nao ha versiculo.
  const falta = await oQueFalta(idioma, referencia.livro.codigo);
  if (falta === 'tudo') return null;
  if (falta === 'livro') {
    const livros = await livrosDisponiveis(idioma);
    const opcoes = VERSICULOS_ALTERNATIVOS.map(interpretarReferencia).filter((ref) => ref && livros.has(ref.livro.codigo));
    if (opcoes.length === 0) return null;
    referencia = opcoes[Math.floor(Date.now() / 86400000) % opcoes.length];
    aprovados.length = 0; // a reflexao aprovada era do outro versiculo
  }

  const pos = { livro: referencia.livro.codigo, cap: referencia.cap, vers: referencia.vers };
  const lingua = await idiomaDoLivro(idioma, pos.livro);
  const linhas = await lerVersiculos(lingua, pos.livro, pos.cap, pos.vers, 1);
  if (!linhas[0] || linhas[0].versiculo !== pos.vers) return null;

  return {
    pos,
    lingua,
    livro: referencia.livro,
    ref: `${paraEcra(abreviatura(referencia.livro, idioma), 'pt')} ${pos.cap}:${pos.vers}`,
    texto: linhas[0].texto.replace(/\s+/g, ' ').trim(),
    reflexao: aprovados[0] ? aprovados[0].guiao : null,
  };
}

module.exports = {
  livrosDisponiveis,
  oQueFalta,
  nomesDisponiveis,
  idiomaDoLivro,
  paginaLeitura,
  blocoDeTexto,
  blocoParaSms,
  blocoParaVoz,
  referenciaCurta,
  paraEcra,
  bibliaCarregada,
  guardarPosicao,
  obterPosicao,
  versiculoDoDia,
};
