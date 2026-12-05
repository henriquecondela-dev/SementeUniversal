const test = require('node:test');
const assert = require('node:assert');
const { partirSms, MAX_MENSAGEM, MAX_PARTES } = require('../src/sms-partes');

test('mensagem curta sai num SMS so, sem numeracao', () => {
  assert.deepStrictEqual(partirSms('Culto hoje as 18h.'), ['Culto hoje as 18h.']);
  assert.deepStrictEqual(partirSms('x'.repeat(160)), ['x'.repeat(160)]);
  assert.deepStrictEqual(partirSms('   '), []);
});

test('mensagem longa e partida em partes numeradas, sem cortar palavras', () => {
  const frase = 'O pastor falou sobre a fe que move montanhas e pediu a todos que orem em familia. ';
  const partes = partirSms(frase.repeat(5).trim());
  assert.ok(partes.length > 1);
  partes.forEach((parte, i) => {
    assert.ok(parte.length <= 160, `parte ${i + 1} tem ${parte.length} caracteres`);
    assert.ok(parte.startsWith(`${i + 1}/${partes.length} `));
  });
  const junto = partes.map((parte) => parte.replace(/^\d+\/\d+ /, '')).join(' ');
  assert.strictEqual(junto, frase.repeat(5).trim());
});

test('o maximo que o painel aceita cabe sempre no maximo de partes', () => {
  assert.ok(partirSms('a'.repeat(MAX_MENSAGEM)).length <= MAX_PARTES);
  assert.ok(partirSms('palavra '.repeat(75).trim().slice(0, MAX_MENSAGEM)).length <= MAX_PARTES);
});
