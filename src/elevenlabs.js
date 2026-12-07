// ElevenLabs: transforma texto em voz (MP3) e troca a voz de uma gravacao (Voice Changer).
const config = require('./config');

const API = 'https://api.elevenlabs.io/v1';
const FORMATO = 'mp3_22050_32'; // leve: uma chamada telefonica nao aproveita mais qualidade

function configurado() {
  return Boolean(config.elevenlabs.chave && config.elevenlabs.vozId);
}

async function pedir(caminho, opcoes) {
  const resposta = await fetch(`${API}${caminho}`, {
    ...opcoes,
    headers: { 'xi-api-key': config.elevenlabs.chave, ...opcoes.headers },
  });
  if (!resposta.ok) {
    const detalhe = (await resposta.text()).slice(0, 300);
    throw new Error(`ElevenLabs respondeu ${resposta.status}: ${detalhe}`);
  }
  return resposta;
}

// Texto -> MP3 (Buffer). O modelo depende do idioma (ver config.js).
async function gerarVoz(texto, idioma = 'pt') {
  const corpo = { text: texto, model_id: config.elevenlabs.modelos[idioma] || config.elevenlabs.modelos.pt };
  if (config.elevenlabs.linguas[idioma]) corpo.language_code = config.elevenlabs.linguas[idioma];

  const resposta = await pedir(`/text-to-speech/${config.elevenlabs.vozId}?output_format=${FORMATO}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  return Buffer.from(await resposta.arrayBuffer());
}

// Gravacao de uma pessoa -> a mesma fala com a voz do servico (para sena e ndau ditos por um falante nativo)
async function mudarVoz(gravacao, nomeDoFicheiro = 'gravacao.mp3') {
  const formulario = new FormData();
  formulario.append('audio', new Blob([gravacao]), nomeDoFicheiro);
  formulario.append('model_id', 'eleven_multilingual_sts_v2');
  formulario.append('remove_background_noise', 'true');

  const resposta = await pedir(`/speech-to-speech/${config.elevenlabs.vozId}?output_format=${FORMATO}`, {
    method: 'POST',
    body: formulario,
  });
  return Buffer.from(await resposta.arrayBuffer());
}

module.exports = { configurado, gerarVoz, mudarVoz };
