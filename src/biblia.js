// Menu Biblia do USSD: continuar onde ficou, ou escolher testamento -> livro -> capitulo -> versiculo.
// O texto vem da tabela biblia_versiculos (so leitura). O lugar fica na tabela leituras.
const { consultar } = require('./bd');
const { ussd: textos } = require('./textos');
const LIVROS = require('./livros');

const IDIOMA = 'pt';
const MAX_ECRA = 160; // caracteres de um ecra USSD
const LIVROS_POR_ECRA = 7; // 1 a 7 = livros, 8 = Mais
const PRIMEIRA_LEITURA = { livro: 'JOH', capitulo: 1, versiculo: 1 }; // para quem nunca leu
const VALIDADE_SESSAO_MS = 10 * 60 * 1000;

const continuar = (texto) => ({ texto: `CON ${texto}` });
// Ecra que pede um numero com varios algarismos (capitulo, versiculo)
const pedirNumero = (texto) => ({ texto: `CON ${texto}`, entrada: 'numero' });
const terminar = (texto) => ({ texto: `END ${texto}` });

// A Biblia nao muda: guardamos em memoria o que ja lemos, para nao repetir consultas
const capitulosLidos = new Map(); // 'JOH 3' -> [{ versiculo, texto }]
let capitulosPorLivro = null; // { JOH: 21, ... }
const inicioDasSessoes = new Map(); // sessionId -> { lugar, quando }

const buscarLivro = (codigo) => LIVROS.find((livro) => livro.codigo === codigo);
const referencia = (lugar) => `${buscarLivro(lugar.livro).nome} ${lugar.capitulo}:${lugar.versiculo}`;

async function totalDeCapitulos(codigo) {
  if (!capitulosPorLivro) {
    const linhas = await consultar(
      'SELECT livro, MAX(capitulo) AS capitulos FROM biblia_versiculos WHERE idioma = ? GROUP BY livro',
      [IDIOMA]
    );
    capitulosPorLivro = {};
    for (const linha of linhas) capitulosPorLivro[linha.livro] = Number(linha.capitulos);
  }
  return capitulosPorLivro[codigo] || 0;
}

// Todos os versiculos de um capitulo, por ordem: [{ versiculo, texto }]
async function lerCapitulo(codigo, capitulo) {
  const chave = `${codigo} ${capitulo}`;
  if (!capitulosLidos.has(chave)) {
    const linhas = await consultar(
      'SELECT versiculo, texto FROM biblia_versiculos WHERE idioma = ? AND livro = ? AND capitulo = ? ORDER BY versiculo',
      [IDIOMA, codigo, capitulo]
    );
    capitulosLidos.set(
      chave,
      // Fica com acentos (para a voz). Os acentos saem so no fim, quando o ecra vai para o USSD.
      linhas.map((linha) => ({ versiculo: Number(linha.versiculo), texto: linha.texto.normalize('NFC').trim() }))
    );
  }
  return capitulosLidos.get(chave);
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
  return paginas.length > 0 ? paginas : [''];
}

// Uma posicao de leitura e { livro, capitulo, indice, pagina }:
// indice = lugar do versiculo dentro do capitulo; pagina = bocado do versiculo (os compridos tem varios)
async function paginasDaPosicao(posicao) {
  const versiculos = await lerCapitulo(posicao.livro, posicao.capitulo);
  const actual = versiculos[posicao.indice];
  const lugar = { livro: posicao.livro, capitulo: posicao.capitulo, versiculo: actual.versiculo };
  const espaco = MAX_ECRA - textos.leitura(referencia(lugar), '').length;
  return { lugar, paginas: partirEmPaginas(actual.texto, espaco) };
}

async function posicaoSeguinte(posicao) {
  const { paginas } = await paginasDaPosicao(posicao);
  if (posicao.pagina < paginas.length - 1) return { ...posicao, pagina: posicao.pagina + 1 };

  const versiculos = await lerCapitulo(posicao.livro, posicao.capitulo);
  if (posicao.indice < versiculos.length - 1) return { ...posicao, indice: posicao.indice + 1, pagina: 0 };

  if (posicao.capitulo < (await totalDeCapitulos(posicao.livro))) {
    return { livro: posicao.livro, capitulo: posicao.capitulo + 1, indice: 0, pagina: 0 };
  }

  const livroSeguinte = LIVROS[LIVROS.indexOf(buscarLivro(posicao.livro)) + 1];
  if (!livroSeguinte) return posicao; // fim da Biblia
  return { livro: livroSeguinte.codigo, capitulo: 1, indice: 0, pagina: 0 };
}

async function posicaoAnterior(posicao) {
  if (posicao.pagina > 0) return { ...posicao, pagina: posicao.pagina - 1 };
  if (posicao.indice > 0) return { ...posicao, indice: posicao.indice - 1, pagina: 0 };

  let { livro, capitulo } = posicao;
  if (capitulo > 1) {
    capitulo -= 1;
  } else {
    const livroAnterior = LIVROS[LIVROS.indexOf(buscarLivro(livro)) - 1];
    if (!livroAnterior) return posicao; // inicio da Biblia
    livro = livroAnterior.codigo;
    capitulo = await totalDeCapitulos(livro);
  }
  const versiculos = await lerCapitulo(livro, capitulo);
  return { livro, capitulo, indice: Math.max(0, versiculos.length - 1), pagina: 0 };
}

// { livro, capitulo, versiculo } -> posicao. Devolve null se o versiculo nao existir.
async function posicaoDoLugar(lugar) {
  if (!buscarLivro(lugar.livro)) return null;
  const versiculos = await lerCapitulo(lugar.livro, lugar.capitulo);
  const indice = versiculos.findIndex((v) => v.versiculo === Number(lugar.versiculo));
  return indice < 0 ? null : { livro: lugar.livro, capitulo: Number(lugar.capitulo), indice, pagina: 0 };
}

// ---------- Lugar guardado (tabela leituras: uma linha por contacto) ----------
async function lerLugarGuardado(contactoId) {
  if (!contactoId) return null;
  const linhas = await consultar('SELECT livro, capitulo, versiculo FROM leituras WHERE contacto_id = ?', [contactoId]);
  return linhas[0] || null;
}

async function guardarLugar(contactoId, lugar) {
  if (!contactoId) return; // um membro que nao e contacto nao tem onde guardar
  await consultar(
    `INSERT INTO leituras (contacto_id, livro, capitulo, versiculo, actualizado_em) VALUES (?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE livro = VALUES(livro), capitulo = VALUES(capitulo), versiculo = VALUES(versiculo), actualizado_em = NOW()`,
    [contactoId, lugar.livro, lugar.capitulo, lugar.versiculo]
  );
}

// O "Continuar" tem de partir sempre do mesmo sitio durante a sessao, apesar de guardarmos o lugar a cada ecra.
// Por isso lembramos o lugar que estava guardado quando a sessao comecou.
function lugarNoInicioDaSessao(sessionId, lugarGuardado) {
  const agora = Date.now();
  for (const [id, sessao] of inicioDasSessoes) {
    if (agora - sessao.quando > VALIDADE_SESSAO_MS) inicioDasSessoes.delete(id);
  }
  if (!sessionId) return lugarGuardado;
  if (!inicioDasSessoes.has(sessionId)) inicioDasSessoes.set(sessionId, { lugar: lugarGuardado, quando: agora });
  return inicioDasSessoes.get(sessionId).lugar;
}

// ---------- Ecras ----------
// partes = o que a pessoa escolheu depois de "2. Biblia"
async function menuBiblia(partes, { contactoId, sessionId }) {
  const guardado = lugarNoInicioDaSessao(sessionId, await lerLugarGuardado(contactoId));
  const inicio = (guardado && (await posicaoDoLugar(guardado))) || (await posicaoDoLugar(PRIMEIRA_LEITURA));
  if (!inicio) return terminar(textos.bibliaIndisponivel);

  if (partes.length === 0) {
    const { lugar } = await paginasDaPosicao(inicio);
    return continuar(textos.menuBiblia(referencia(lugar)));
  }

  const [opcao, ...resto] = partes;
  if (opcao === '1') return ler(inicio, resto, contactoId);
  if (opcao === '2') return escolherLivro(resto, contactoId);
  return terminar(textos.opcaoInvalida);
}

// Testamento -> livro (7 por ecra, "8. Mais") -> capitulo -> versiculo -> leitura
async function escolherLivro(partes, contactoId) {
  if (partes.length === 0) return continuar(textos.menuTestamento);

  const [testamento, ...resto] = partes;
  if (testamento !== '1' && testamento !== '2') return terminar(textos.opcaoInvalida);
  const livros = LIVROS.filter((livro) => livro.testamento === Number(testamento));

  // Cada "8" avanca um ecra na lista de livros
  let primeiro = 0;
  while (resto[0] === '8' && primeiro + LIVROS_POR_ECRA < livros.length) {
    primeiro += LIVROS_POR_ECRA;
    resto.shift();
  }
  const noEcra = livros.slice(primeiro, primeiro + LIVROS_POR_ECRA);
  const haMais = primeiro + LIVROS_POR_ECRA < livros.length;

  if (resto.length === 0) return continuar(textos.listaDeLivros(noEcra.map((livro) => livro.nome), haMais));

  const [numeroDoLivro, capituloEscrito, versiculoEscrito, ...passos] = resto;
  const livro = /^[1-7]$/.test(numeroDoLivro) ? noEcra[Number(numeroDoLivro) - 1] : null;
  if (!livro) return terminar(textos.opcaoInvalida);

  const capitulos = await totalDeCapitulos(livro.codigo);
  if (capitulos === 0) return terminar(textos.bibliaIndisponivel);
  if (capituloEscrito === undefined) return pedirNumero(textos.pedirCapitulo(livro.nome, capitulos));

  const capitulo = Number(capituloEscrito);
  if (!/^\d+$/.test(capituloEscrito) || capitulo < 1 || capitulo > capitulos) return terminar(textos.capituloInvalido);

  const versiculos = await lerCapitulo(livro.codigo, capitulo);
  if (versiculos.length === 0) return terminar(textos.bibliaIndisponivel);
  if (versiculoEscrito === undefined) {
    return pedirNumero(textos.pedirVersiculo(livro.nome, capitulo, versiculos[versiculos.length - 1].versiculo));
  }

  const posicao = /^\d+$/.test(versiculoEscrito)
    ? await posicaoDoLugar({ livro: livro.codigo, capitulo, versiculo: Number(versiculoEscrito) })
    : null;
  if (!posicao) return terminar(textos.versiculoInvalido);

  return ler(posicao, passos, contactoId);
}

// Mostra o versiculo. Cada passo e "1" (seguinte) ou "2" (anterior).
async function ler(posicaoInicial, passos, contactoId) {
  let posicao = posicaoInicial;
  for (const passo of passos) {
    if (passo === '1') posicao = await posicaoSeguinte(posicao);
    else if (passo === '2') posicao = await posicaoAnterior(posicao);
    else return terminar(textos.opcaoInvalida);
  }

  const { lugar, paginas } = await paginasDaPosicao(posicao);
  await guardarLugar(contactoId, lugar).catch((erro) => console.error('[biblia] erro ao guardar o lugar:', erro.message));

  return continuar(textos.leitura(referencia(lugar), paginas[posicao.pagina]));
}

module.exports = { menuBiblia };
