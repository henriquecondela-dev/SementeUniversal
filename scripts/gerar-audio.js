// Gera os audios das chamadas com o ElevenLabs e regista-os na base de dados.
//
//   node scripts/gerar-audio.js fixos [idioma]              frases fixas do menu falado (pt por omissao)
//   node scripts/gerar-audio.js biblia "Salmos 23" [idioma]  um bloco da Biblia (fica em cache)
//   node scripts/gerar-audio.js texto <chave> <idioma> "Texto a dizer"
//   node scripts/gerar-audio.js gravacao <chave> <idioma> gravacao.mp3
//        -> pega na gravacao de um falante nativo e poe-lhe a voz do servico (Voice Changer).
//           E o caminho recomendado para sena e ndau. Ex.: gravacao fixo-menu sena menu-sena.m4a
//   node scripts/gerar-audio.js vozes                        lista as vozes da conta (para escolher o voice_id)
//
// Precisa de ELEVENLABS_CHAVE e ELEVENLABS_VOZ_ID no .env.
const fs = require('fs');
const path = require('path');
const config = require('../src/config');
const { fechar } = require('../src/bd');
const { textos, t, REVISTO, VOZ_ESCOLHER_IDIOMA, IDIOMAS } = require('../src/textos');
const { interpretarReferencia } = require('../src/biblia-livros');
const elevenlabs = require('../src/elevenlabs');
const audios = require('../src/audios');
const biblia = require('../src/biblia');

// Frases com {valores} dependem do conteudo e sao geradas na altura; as outras sao fixas
const FRASES_FIXAS = Object.keys(textos.pt).filter((chave) => chave.startsWith('voz_') && !textos.pt[chave].includes('{'));

async function gerar(chave, idioma, texto, tipo) {
  process.stdout.write(`  ${chave} (${idioma}) ... `);
  const mp3 = await elevenlabs.gerarVoz(texto, idioma);
  await audios.guardarAudio({ chave, idioma, tipo, titulo: texto.slice(0, 140), mp3 });
  console.log(`${Math.round(mp3.length / 1024)} KB`);
}

async function fixos(idioma = 'pt') {
  if (!REVISTO[idioma]) {
    console.log(`Os textos em ${idioma} ainda estao em rascunho (src/textos.js). Usa "gravacao" com um falante nativo.`);
    return;
  }
  // A escolha de idioma e uma so gravacao, igual para todos
  if (idioma === 'pt') await gerar('fixo-idioma', 'pt', VOZ_ESCOLHER_IDIOMA, 'fixo');

  for (const chaveDoTexto of FRASES_FIXAS) {
    if (textos[idioma][chaveDoTexto] === undefined) continue;
    const chave = `fixo-${chaveDoTexto.replace(/^voz_/, '').replace(/_/g, '-')}`;
    await gerar(chave, idioma, t(idioma, chaveDoTexto), 'fixo');
  }
}

async function passagem(referenciaEscrita, idioma = 'pt') {
  const referencia = interpretarReferencia(referenciaEscrita);
  if (!referencia) throw new Error(`Nao percebi a referencia "${referenciaEscrita}". Exemplo: "Joao 3" ou "Salmos 23"`);

  const bloco = await biblia.blocoDeTexto(idioma, { livro: referencia.livro.codigo, cap: referencia.cap, vers: referencia.vers }, 900);
  if (!bloco) throw new Error('Essa passagem nao esta na Biblia carregada');
  await gerar(`biblia-${bloco.livro.codigo}-${bloco.cap}-${bloco.de}`, bloco.lingua, biblia.blocoParaVoz(bloco), 'biblia');
}

async function gravacao(chave, idioma, ficheiro) {
  if (!chave || !IDIOMAS.includes(idioma) || !ficheiro) throw new Error('Uso: gravacao <chave> <idioma> <ficheiro>');
  process.stdout.write(`  ${chave} (${idioma}) a partir de ${path.basename(ficheiro)} ... `);
  const mp3 = await elevenlabs.mudarVoz(fs.readFileSync(ficheiro), path.basename(ficheiro));
  await audios.guardarAudio({ chave, idioma, tipo: chave.startsWith('fixo-') ? 'fixo' : 'outro', titulo: `${chave} (gravacao)`, mp3 });
  console.log(`${Math.round(mp3.length / 1024)} KB`);
}

async function vozes() {
  const resposta = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': config.elevenlabs.chave } });
  if (!resposta.ok) throw new Error(`ElevenLabs respondeu ${resposta.status}`);
  const dados = await resposta.json();
  for (const voz of dados.voices || []) {
    const etiquetas = voz.labels ? Object.values(voz.labels).join(', ') : '';
    console.log(`${voz.voice_id}  ${voz.name}  ${etiquetas}`);
  }
}

async function principal() {
  const [comando, ...resto] = process.argv.slice(2);

  if (!config.elevenlabs.chave) throw new Error('Falta ELEVENLABS_CHAVE no .env');
  if (comando === 'vozes') return vozes();
  if (!config.elevenlabs.vozId) throw new Error('Falta ELEVENLABS_VOZ_ID no .env (ver: node scripts/gerar-audio.js vozes)');

  if (comando === 'fixos') return fixos(resto[0]);
  if (comando === 'biblia') return passagem(resto[0], resto[1]);
  if (comando === 'gravacao') return gravacao(resto[0], resto[1], resto[2]);
  if (comando === 'texto') {
    const [chave, idioma, texto] = resto;
    if (!chave || !IDIOMAS.includes(idioma) || !texto) throw new Error('Uso: texto <chave> <idioma> "Texto a dizer"');
    return gerar(chave, idioma, texto, chave.startsWith('fixo-') ? 'fixo' : 'outro');
  }

  console.log('Comandos: fixos [idioma] | biblia "Salmos 23" [idioma] | texto <chave> <idioma> "..." | gravacao <chave> <idioma> <ficheiro> | vozes');
}

principal()
  .catch((erro) => {
    console.error('\nErro:', erro.message);
    process.exitCode = 1;
  })
  .finally(fechar);
