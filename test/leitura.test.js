// Regras do incentivo a leitura que nao precisam de base de dados. Correr com: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const regras = require('../src/leitura-regras');
const { t } = require('../src/textos');

const semAcentos = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '');
const VERSOS = [
  'O Senhor e o meu pastor; nada me faltara.',
  'Deitar-me faz em verdes pastos, guia-me mansamente a aguas tranquilas.',
  'Refrigera a minha alma; guia-me pelas veredas da justica, por amor do seu nome.',
];
const OUTROS = [
  'No principio criou Deus os ceus e a terra.',
  'Porque Deus amou o mundo de tal maneira que deu o seu Filho unigenito.',
  'Bem-aventurados os pacificadores, porque eles serao chamados filhos de Deus.',
  'Tudo posso naquele que me fortalece.',
];

test('cada capitulo vale 0,2 pontos e os pontos escrevem-se com uma casa decimal', () => {
  assert.equal(regras.DECIMOS_POR_CAPITULO, 2);
  assert.equal(regras.formatarPontos(2, 'pt'), '0,2');
  assert.equal(regras.formatarPontos(14, 'pt'), '1,4');
  assert.equal(regras.formatarPontos(50, 'en'), '5.0');
});

test('as conquistas abrem aos 5, 10, 25, 50 e 100 pontos', () => {
  assert.deepEqual(regras.CONQUISTAS.map((conquista) => conquista.pontos), [5, 10, 25, 50, 100]);
  assert.equal(regras.conquistaActual(48), null);
  assert.equal(regras.conquistaActual(50).pontos, 5);
  assert.equal(regras.proximaConquista(50).pontos, 10);
  assert.equal(regras.proximaConquista(1000), null);
  // 24 capitulos = 4,8 pontos; o 25.o capitulo abre a Primeira Semente, e so uma vez
  assert.deepEqual(regras.conquistasNovas(48, 50).map((conquista) => conquista.pontos), [5]);
  assert.deepEqual(regras.conquistasNovas(50, 52), []);
});

test('a descoberta dos 50 pontos fala dos tres jovens em Daniel 3', () => {
  const texto = regras.descobertaDaConquista(regras.CONQUISTAS.find((conquista) => conquista.pontos === 50), 'pt');
  assert.match(texto, /Sadraque, Mesaque e Abede-Nego/);
  assert.match(texto, /Daniel 3/);
});

test('cada descoberta cabe num SMS e num ecra do USSD', () => {
  for (const conquista of regras.CONQUISTAS) {
    for (const idioma of ['pt', 'en']) {
      const nome = semAcentos(regras.nomeDaConquista(conquista, idioma));
      const texto = semAcentos(regras.descobertaDaConquista(conquista, idioma));
      assert.ok(t(idioma, 'sms_conquista', { nome, texto }).length <= 160, `SMS de ${nome} (${idioma})`);
      assert.ok(`${nome}\n${texto}\n0. Voltar`.length <= 178, `ecra de ${nome} (${idioma})`);
    }
  }
});

test('a lista de conquistas cabe num ecra', () => {
  for (const idioma of ['pt', 'en']) {
    const linhas = regras.CONQUISTAS.map((conquista, i) => `${i + 1}. ${semAcentos(regras.nomeDaConquista(conquista, idioma))} (${conquista.pontos})`);
    assert.ok([t(idioma, 'conquistas_titulo'), ...linhas, '0. Voltar'].join('\n').length <= 178);
  }
});

test('pergunta de frase: uma opcao e do capitulo e as outras nao', () => {
  for (let volta = 0; volta < 30; volta++) {
    const pergunta = regras.perguntaFrase(VERSOS, OUTROS);
    assert.equal(pergunta.opcoes.length, 3);
    const doCapitulo = (opcao) => VERSOS.some((verso) => verso.startsWith(opcao.replace(/\.\.\.$/, '')));
    assert.ok(doCapitulo(pergunta.opcoes[pergunta.certa - 1]));
    assert.equal(pergunta.opcoes.filter(doCapitulo).length, 1);
    assert.ok(pergunta.opcoes.every((opcao) => opcao.length <= 30));
  }
});

test('pergunta de palavra: a palavra tirada e a resposta certa e as erradas nao estao no capitulo', () => {
  for (let volta = 0; volta < 30; volta++) {
    const pergunta = regras.perguntaPalavra(VERSOS, OUTROS);
    assert.match(pergunta.frase, /____/);
    const certa = pergunta.opcoes[pergunta.certa - 1];
    const inteiro = pergunta.frase.replace('____', certa).toLowerCase().replace(/\.\.\.$/, '');
    assert.ok(VERSOS.some((verso) => verso.toLowerCase().startsWith(inteiro)));
    const capitulo = VERSOS.join(' ').toLowerCase();
    for (const [i, opcao] of pergunta.opcoes.entries()) if (i !== pergunta.certa - 1) assert.ok(!capitulo.includes(opcao));
  }
});

test('pergunta para a chamada: so a palavra certa aparece no capitulo', () => {
  const pergunta = regras.perguntaOuvida(VERSOS, OUTROS);
  const capitulo = VERSOS.join(' ').toLowerCase();
  assert.equal(pergunta.opcoes.filter((opcao) => capitulo.includes(opcao)).length, 1);
  assert.ok(capitulo.includes(pergunta.opcoes[pergunta.certa - 1]));
});

test('sem texto suficiente nao ha pergunta (em vez de uma pergunta estragada)', () => {
  assert.equal(regras.perguntaFrase(['Curto.'], OUTROS), null);
  assert.equal(regras.perguntaPalavra(VERSOS, []), null);
});
