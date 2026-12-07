// Garante que os textos cabem nos limites do USSD e do SMS em todos os idiomas. Correr com: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { textos, t, IDIOMAS, ESCOLHER_IDIOMA } = require('../src/textos');

const LIMITE_ECRA = 182 - 4; // tirando o "CON " ou "END "
const temAcentos = (texto) => texto !== texto.normalize('NFD').replace(/\p{M}/gu, '');
const ehDeVoz = (chave) => chave.startsWith('voz_');

test('todos os idiomas usam so chaves que existem em portugues', () => {
  for (const idioma of IDIOMAS) {
    for (const chave of Object.keys(textos[idioma])) {
      assert.ok(textos.pt[chave] !== undefined, `${idioma}.${chave} nao existe em portugues`);
    }
  }
});

test('o ingles tem todos os textos', () => {
  for (const chave of Object.keys(textos.pt)) {
    assert.ok(textos.en[chave] !== undefined, `falta en.${chave}`);
  }
});

test('os textos de USSD e SMS nao tem acentos', () => {
  for (const idioma of IDIOMAS) {
    for (const [chave, texto] of Object.entries(textos[idioma])) {
      if (!ehDeVoz(chave)) assert.ok(!temAcentos(texto), `${idioma}.${chave} tem acentos`);
    }
  }
});

test('nenhum ecra fixo passa do limite do USSD', () => {
  assert.ok(ESCOLHER_IDIOMA.length <= LIMITE_ECRA);
  for (const idioma of IDIOMAS) {
    for (const [chave, texto] of Object.entries(textos[idioma])) {
      if (ehDeVoz(chave) || chave.startsWith('sms_')) continue;
      assert.ok(texto.length <= LIMITE_ECRA, `${idioma}.${chave} tem ${texto.length} caracteres`);
    }
    // O menu principal leva mais uma linha (sair ou voltar a receber)
    const menu = `${textos[idioma].menu || textos.pt.menu}\n${textos[idioma].menu_voltar_receber || textos.pt.menu_voltar_receber}`;
    assert.ok(menu.length <= LIMITE_ECRA, `menu em ${idioma} tem ${menu.length} caracteres`);
  }
});

test('o SMS de boas-vindas cabe num so SMS com um nome normal', () => {
  for (const idioma of ['pt', 'en']) {
    const sms = t(idioma, 'sms_boas_vindas', { nome: 'Maria Jose', codigo: '*384*123#' });
    assert.ok(sms.length <= 160, `${idioma}: ${sms.length} caracteres`);
  }
});

test('sena e ndau em rascunho saem em portugues ate serem revistos', () => {
  assert.equal(t('sena', 'menu'), textos.pt.menu);
  assert.equal(t('ndau', 'biblia_menu'), textos.pt.biblia_menu);
  assert.equal(t('en', 'voltar'), '0. Back');
});

test('os valores entram no texto', () => {
  assert.equal(t('pt', 'reg_feito', { nome: 'Maria' }), 'Maria registado(a). Obrigado!');
});
