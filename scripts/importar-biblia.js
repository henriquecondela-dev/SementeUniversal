// Carrega o texto da Biblia para a base de dados, a partir dos ficheiros livres do eBible.org.
//
//   node scripts/importar-biblia.js pt            descarrega e carrega a Biblia em portugues
//   node scripts/importar-biblia.js en
//   node scripts/importar-biblia.js sena          so os livros que existem com licenca livre
//   node scripts/importar-biblia.js ndau ficheiro.txt   carrega um ficheiro nosso (quando houver autorizacao)
//
// Formato do ficheiro: um versiculo por linha, "JOH 3:16 Porque Deus amou o mundo..."
const fs = require('fs');
const zlib = require('zlib');
const { consultar, fechar } = require('../src/bd');
const { livroPorCodigo } = require('../src/biblia-livros');

// Traducoes que se podem usar e redistribuir (ver README, seccao "Biblia")
const FONTES = {
  pt: { id: 'porbr2018', nome: 'Bíblia Livre (CC BY 3.0 BR)' },
  en: { id: 'eng-kjv2006', nome: 'King James Version (dominio publico)' },
  sena: { id: 'seh', nome: 'Sena do Novo Testamento, (c) 1983 Wycliffe Bible Translators (CC BY-ND 4.0)' },
};

// Tira um ficheiro de dentro de um zip (o Node nao traz leitor de zip)
function tirarDoZip(zip, terminacao) {
  const fim = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])); // fim do directorio central
  if (fim < 0) throw new Error('O ficheiro descarregado nao e um zip');
  const total = zip.readUInt16LE(fim + 10);
  let posicao = zip.readUInt32LE(fim + 16);

  for (let i = 0; i < total; i++) {
    const metodo = zip.readUInt16LE(posicao + 10);
    const tamanhoComprimido = zip.readUInt32LE(posicao + 20);
    const tamanhoNome = zip.readUInt16LE(posicao + 28);
    const tamanhoExtra = zip.readUInt16LE(posicao + 30);
    const tamanhoComentario = zip.readUInt16LE(posicao + 32);
    const inicioLocal = zip.readUInt32LE(posicao + 42);
    const nome = zip.toString('utf8', posicao + 46, posicao + 46 + tamanhoNome);

    if (nome.endsWith(terminacao)) {
      const inicioDados = inicioLocal + 30 + zip.readUInt16LE(inicioLocal + 26) + zip.readUInt16LE(inicioLocal + 28);
      const dados = zip.subarray(inicioDados, inicioDados + tamanhoComprimido);
      return metodo === 0 ? dados : zlib.inflateRawSync(dados);
    }
    posicao += 46 + tamanhoNome + tamanhoExtra + tamanhoComentario;
  }
  throw new Error(`O zip nao tem nenhum ficheiro ${terminacao}`);
}

async function descarregar(idioma) {
  const fonte = FONTES[idioma];
  if (!fonte) throw new Error(`Nao ha fonte livre para "${idioma}". Indica um ficheiro: node scripts/importar-biblia.js ${idioma} ficheiro.txt`);

  const url = `https://ebible.org/Scriptures/${fonte.id}_vpl.zip`;
  console.log(`A descarregar ${fonte.nome}\n  ${url}`);
  const resposta = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!resposta.ok) throw new Error(`O eBible respondeu ${resposta.status}`);
  return tirarDoZip(Buffer.from(await resposta.arrayBuffer()), '_vpl.txt').toString('utf8');
}

function limpar(texto, idioma) {
  // ¶ marca paragrafos e [ ] marca palavras acrescentadas pelos tradutores: tiram-se os sinais, ficam as palavras
  return texto
    .replace(/[¶\[\]]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ ([,.;:!?])/g, '$1')
    .trim();
}

async function principal() {
  const [idioma, ficheiro] = process.argv.slice(2);
  if (!['pt', 'en', 'sena', 'ndau'].includes(idioma)) {
    console.error('Uso: node scripts/importar-biblia.js <pt|en|sena|ndau> [ficheiro.txt]');
    process.exit(1);
  }

  const conteudo = ficheiro ? fs.readFileSync(ficheiro, 'utf8') : await descarregar(idioma);

  const linhas = [];
  const livros = new Set();
  for (const linha of conteudo.split(/\r?\n/)) {
    const partes = linha.match(/^(\w{3}) (\d+):(\d+)\S* (.+)$/);
    if (!partes || !livroPorCodigo(partes[1])) continue;
    const texto = idioma === 'sena' ? partes[4].trim() : limpar(partes[4], idioma); // o sena nao se altera (licenca)
    if (!texto) continue;
    linhas.push([idioma, partes[1], Number(partes[2]), Number(partes[3]), texto]);
    livros.add(partes[1]);
  }
  if (linhas.length === 0) throw new Error('Nao encontrei versiculos no ficheiro');

  await consultar('DELETE FROM biblia_versiculos WHERE idioma = ?', [idioma]);
  for (let i = 0; i < linhas.length; i += 500) {
    await consultar('INSERT IGNORE INTO biblia_versiculos (idioma, livro, capitulo, versiculo, texto) VALUES ?', [linhas.slice(i, i + 500)]);
    process.stdout.write(`\r  ${Math.min(i + 500, linhas.length)} de ${linhas.length} versiculos`);
  }
  console.log(`\nFeito: ${idioma} com ${livros.size} livros (${[...livros].join(' ')}).`);
}

principal()
  .catch((erro) => {
    console.error('\nErro:', erro.message);
    process.exitCode = 1;
  })
  .finally(fechar);
