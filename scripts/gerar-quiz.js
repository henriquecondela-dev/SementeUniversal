// Pede perguntas novas ao Claude para o desafio biblico. Ficam em RASCUNHO:
// alguem tem de as ler e aprovar (PATCH /api/quiz/:id) antes de chegarem as pessoas.
//
//   node scripts/gerar-quiz.js 10 "Vida de Jesus"        10 perguntas em portugues
//   node scripts/gerar-quiz.js 5 "Reis de Israel" en      5 perguntas em ingles
const { consultar, fechar } = require('../src/bd');
const { IDIOMAS } = require('../src/textos');
const claude = require('../src/claude');

async function principal() {
  const [quantidadeEscrita, tema, idiomaEscrito] = process.argv.slice(2);
  const quantidade = Math.min(Math.max(Number(quantidadeEscrita) || 5, 1), 20);
  const idioma = IDIOMAS.includes(idiomaEscrito) ? idiomaEscrito : 'pt';

  console.log(`A pedir ${quantidade} perguntas (${idioma})${tema ? ` sobre "${tema}"` : ''}...`);
  const perguntas = await claude.gerarPerguntas(quantidade, tema, idioma);

  for (const p of perguntas) {
    const resultado = await consultar(
      'INSERT INTO quiz_perguntas (idioma, pergunta, opcao_a, opcao_b, opcao_c, certa, referencia) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [idioma, p.pergunta, p.opcao_a, p.opcao_b, p.opcao_c, p.certa, p.referencia]
    );
    const opcoes = [p.opcao_a, p.opcao_b, p.opcao_c];
    console.log(`\n#${resultado.insertId} ${p.pergunta}`);
    opcoes.forEach((opcao, i) => console.log(`   ${i + 1}. ${opcao}${i + 1 === p.certa ? '   <- certa' : ''}`));
    console.log(`   ${p.referencia}`);
  }
  console.log(`\n${perguntas.length} perguntas guardadas como rascunho. Confirma cada uma na Biblia antes de aprovar.`);
}

principal()
  .catch((erro) => {
    console.error('Erro:', erro.message);
    process.exitCode = 1;
  })
  .finally(fechar);
