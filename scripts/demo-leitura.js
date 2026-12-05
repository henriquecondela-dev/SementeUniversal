// Prepara um membro para a demonstracao do incentivo a leitura.
// As conquistas so abrem aos 5 pontos (25 capitulos), o que nao da para ler ao vivo; este script
// marca capitulos como lidos para a pessoa ficar perto de uma conquista e a desbloquear na demo.
//
//   npm run demo-leitura -- 841234567 24     marca 24 capitulos (4,8 pontos): o proximo abre a Primeira Semente
//   npm run demo-leitura -- 841234567 0      apaga o que este script marcou para essa pessoa
//
// So mexe em linhas com modalidade 'demo'. Os capitulos lidos de verdade nunca sao tocados.
// ATENCAO: sao pontos de demonstracao e entram no ranking. Usar so em contactos de teste.
const { consultar, fechar } = require('../src/bd');
const { normalizarTelefone } = require('../src/telefone');
const { LIVROS } = require('../src/biblia-livros');
const leitura = require('../src/leitura');

async function principal() {
  const [numero, quantos] = process.argv.slice(2);
  const total = Number(quantos);
  if (!numero || !Number.isInteger(total) || total < 0 || total > 600) {
    console.log('Uso: npm run demo-leitura -- <telefone> <capitulos>   (0 apaga os de demonstracao)');
    return;
  }

  const telefone = normalizarTelefone(numero);
  const [contacto] = await consultar('SELECT id, nome FROM contactos WHERE telefone = ?', [telefone]);
  if (!contacto) {
    console.log(`Nao ha nenhum membro com o numero ${telefone || numero}.`);
    return;
  }

  await leitura.prepararTabelas();
  await consultar("DELETE FROM capitulos_lidos WHERE contacto_id = ? AND modalidade = 'demo'", [contacto.id]);

  // Comeca no Genesis e segue a ordem da Biblia, saltando o que a pessoa ja leu de verdade
  let marcados = 0;
  for (const livro of LIVROS) {
    for (let cap = 1; cap <= livro.caps && marcados < total; cap++) {
      const gravado = await consultar(
        "INSERT IGNORE INTO capitulos_lidos (contacto_id, livro, capitulo, modalidade, decimos) VALUES (?, ?, ?, 'demo', ?)",
        [contacto.id, livro.codigo, cap, leitura.DECIMOS_POR_CAPITULO]
      );
      marcados += gravado.affectedRows;
    }
    if (marcados >= total) break;
  }

  // As conquistas acompanham os pontos que a pessoa tem agora
  const meu = await leitura.resumo(contacto.id);
  await consultar('DELETE FROM conquistas WHERE contacto_id = ?', [contacto.id]);
  for (const conquista of leitura.CONQUISTAS.filter((nivel) => nivel.pontos * 10 <= meu.decimos)) {
    await consultar('INSERT IGNORE INTO conquistas (contacto_id, pontos) VALUES (?, ?)', [contacto.id, conquista.pontos]);
  }

  const proxima = leitura.proximaConquista(meu.decimos);
  console.log(`${contacto.nome} (${telefone}): ${meu.capitulos} capitulos, ${leitura.formatarPontos(meu.decimos, 'pt')} pontos.`);
  if (proxima) {
    console.log(`Faltam ${leitura.formatarPontos(proxima.pontos * 10 - meu.decimos, 'pt')} pontos para "${leitura.nomeDaConquista(proxima, 'pt')}".`);
  }
}

principal()
  .catch((erro) => {
    console.error('Erro:', erro.message);
    process.exitCode = 1;
  })
  .finally(fechar);
