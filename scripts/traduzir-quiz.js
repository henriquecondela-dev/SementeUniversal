// Traduz as perguntas do desafio biblico aprovadas em portugues para outro idioma, com o Claude.
//
//   node scripts/traduzir-quiz.js en        fica aprovado (idioma ja revisto)
//   node scripts/traduzir-quiz.js sena      fica em rascunho, POR REVER por um falante nativo
//
// So traduz as que ainda nao existem nesse idioma (compara pela referencia biblica).
const { consultar, fechar } = require('../src/bd');
const { IDIOMAS, REVISTO } = require('../src/textos');
const claude = require('../src/claude');

async function principal() {
  const idioma = process.argv[2];
  if (!IDIOMAS.includes(idioma) || idioma === 'pt') {
    console.log('Uso: node scripts/traduzir-quiz.js <en|sena|ndau>');
    return;
  }

  const originais = await consultar(
    `SELECT id, pergunta, opcao_a, opcao_b, opcao_c, certa, referencia FROM quiz_perguntas
     WHERE idioma = 'pt' AND estado = 'aprovado'
       AND referencia NOT IN (SELECT referencia FROM quiz_perguntas WHERE idioma = ?)`,
    [idioma]
  );
  if (!originais.length) {
    console.log(`Nada para traduzir: todas as perguntas ja existem em ${idioma}.`);
    return;
  }

  const estado = REVISTO[idioma] ? 'aprovado' : 'rascunho';
  const traduzidas = await claude.traduzirPerguntas(
    originais.map(({ id, pergunta, opcao_a, opcao_b, opcao_c }) => ({ id, pergunta, opcao_a, opcao_b, opcao_c })),
    idioma
  );

  let guardadas = 0;
  for (const p of traduzidas) {
    const original = originais.find((linha) => linha.id === p.id);
    if (!original || !p.pergunta || !p.opcao_a || !p.opcao_b || !p.opcao_c) continue;
    await consultar(
      'INSERT INTO quiz_perguntas (idioma, pergunta, opcao_a, opcao_b, opcao_c, certa, referencia, estado) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [idioma, p.pergunta, p.opcao_a, p.opcao_b, p.opcao_c, original.certa, original.referencia, estado]
    );
    guardadas++;
    console.log(`${p.pergunta}\n   1. ${p.opcao_a}  2. ${p.opcao_b}  3. ${p.opcao_c}   (${original.referencia})`);
  }
  console.log(`\n${guardadas} perguntas guardadas em ${idioma} como ${estado}.`);
}

principal()
  .catch((erro) => {
    console.error('Erro:', erro.message);
    process.exitCode = 1;
  })
  .finally(fechar);
