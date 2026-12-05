// Testes das partes que nao precisam de base de dados. Correr com: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { LIVROS, interpretarReferencia, capituloSeguinte, montarPagina } = require('../src/biblia-livros');

function ref(texto) {
  const r = interpretarReferencia(texto);
  return r ? `${r.livro.codigo} ${r.cap}:${r.vers}` : null;
}

test('a Biblia tem 66 livros e 1189 capitulos', () => {
  assert.equal(LIVROS.length, 66);
  assert.equal(LIVROS.reduce((soma, livro) => soma + livro.caps, 0), 1189);
  assert.equal(LIVROS.filter((livro) => livro.testamento === 'AT').length, 39);
});

test('percebe referencias escritas de varias maneiras', () => {
  assert.equal(ref('Joao 3 16'), 'JOH 3:16');
  assert.equal(ref('joão 3:16'), 'JOH 3:16');
  assert.equal(ref('jo 3.16'), 'JOH 3:16');
  assert.equal(ref('JO3 16'), 'JOH 3:16');
  assert.equal(ref('1 cor 13'), '1CO 13:1');
  assert.equal(ref('1corintios 13 4'), '1CO 13:4');
  assert.equal(ref('sl 23'), 'PSA 23:1');
  assert.equal(ref('Salmos 119 105'), 'PSA 119:105');
  assert.equal(ref('salmo 23'), 'PSA 23:1');
  assert.equal(ref('genesis'), 'GEN 1:1');
  assert.equal(ref('apocalipse 22 21'), 'REV 22:21');
  assert.equal(ref('1 Jo 4 8'), '1JO 4:8');
  assert.equal(ref('job 1'), 'JOB 1:1');
  assert.equal(ref('John 3 16'), 'JOH 3:16');
  assert.equal(ref('1 Kings 8'), '1KI 8:1');
  assert.equal(ref('mat 5'), 'MAT 5:1');
});

test('num livro de um so capitulo, o numero e o versiculo', () => {
  assert.equal(ref('Judas 5'), 'JUD 1:5');
  assert.equal(ref('filemon 1 3'), 'PHM 1:3');
});

test('recusa o que nao existe', () => {
  assert.equal(ref(''), null);
  assert.equal(ref('3 16'), null);
  assert.equal(ref('xyz 1'), null);
  assert.equal(ref('Joao 22'), null); // Joao so tem 21 capitulos
  assert.equal(ref('Salmos 151'), null);
});

test('passa de capitulo e de livro, e para no fim da Biblia', () => {
  assert.deepEqual(capituloSeguinte('JOH', 3), { livro: 'JOH', cap: 4, vers: 1 });
  assert.deepEqual(capituloSeguinte('MAL', 4), { livro: 'MAT', cap: 1, vers: 1 });
  assert.equal(capituloSeguinte('REV', 22), null);
});

test('um ecra de leitura nunca passa do orcamento e nao perde texto', () => {
  const versiculos = [
    { versiculo: 16, texto: 'Porque Deus amou o mundo de tal maneira, que deu o seu Filho unigenito, para que todo aquele que nele cre nao pereca, mas tenha a vida eterna.' },
    { versiculo: 17, texto: 'Porque Deus enviou seu Filho ao mundo, nao para que condenasse o mundo.' },
  ];
  const ORCAMENTO = 144;

  // Primeiro ecra: o versiculo 16 nao cabe inteiro e fica a meio
  const primeira = montarPagina(versiculos, 'Jo 3:', 0, ORCAMENTO);
  assert.ok(primeira.texto.length <= ORCAMENTO);
  assert.equal(primeira.usados, 0);
  assert.ok(primeira.desloc > 0);
  assert.ok(primeira.texto.endsWith('...'));

  // Segundo ecra: continua onde ficou e ainda leva o versiculo seguinte
  const segunda = montarPagina(versiculos, 'Jo 3:', primeira.desloc, ORCAMENTO);
  assert.ok(segunda.texto.length <= ORCAMENTO);
  assert.equal(segunda.usados, 2);
  assert.equal(segunda.desloc, 0);

  // Juntando os dois ecras, o versiculo 16 esta completo
  const lido = primeira.texto.replace('Jo 3:16 ', '').replace(/\.\.\.$/, '') + ' ' + segunda.texto.replace('Jo 3:16 ...', '').split(' 17 ')[0];
  assert.equal(lido, versiculos[0].texto);
});

test('versiculos curtos vao juntos no mesmo ecra', () => {
  const pagina = montarPagina(
    [
      { versiculo: 1, texto: 'O SENHOR e meu pastor.' },
      { versiculo: 2, texto: 'Ele me faz deitar em verdes pastos.' },
      { versiculo: 3, texto: 'Ele restaura minha alma.' },
    ],
    'Sl 23:',
    0,
    70
  );
  assert.equal(pagina.texto, 'Sl 23:1 O SENHOR e meu pastor. 2 Ele me faz deitar em verdes pastos.');
  assert.equal(pagina.usados, 2);
});
