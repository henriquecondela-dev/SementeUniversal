// Audios das chamadas. Cada audio tem uma chave (o conteudo) e um idioma:
//   'fixo-menu' + 'pt', 'biblia-JOH-3-1' + 'en', 'quiz-4' + 'pt'...
// Se o audio ainda nao existir e houver ElevenLabs configurado, e gerado na hora e fica guardado.
const fs = require('fs/promises');
const path = require('path');
const { consultar } = require('./bd');
const elevenlabs = require('./elevenlabs');
const config = require('./config');

const PASTA = path.join(__dirname, '..', 'public', 'audios');

// Pedidos em curso, para dois pedidos iguais ao mesmo tempo nao gerarem (e pagarem) o mesmo audio
const aGerar = new Map();

function urlDoAudio(ficheiro) {
  return `${config.urlPublica}/audios/${ficheiro}`;
}

async function procurarAudio(chave, idioma) {
  const linhas = await consultar('SELECT * FROM audios WHERE chave = ? AND idioma = ?', [chave, idioma]);
  return linhas[0] || null;
}

// Guarda um MP3 na pasta e regista-o (substitui o que houver com a mesma chave e idioma)
async function guardarAudio({ chave, idioma, tipo = 'outro', titulo, mp3 }) {
  const ficheiro = `${chave.replace(/[^a-zA-Z0-9-]/g, '_')}_${idioma}.mp3`;
  await fs.mkdir(PASTA, { recursive: true });
  await fs.writeFile(path.join(PASTA, ficheiro), mp3);
  await consultar(
    `INSERT INTO audios (titulo, ficheiro, chave, idioma, tipo) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE titulo = VALUES(titulo), ficheiro = VALUES(ficheiro), tipo = VALUES(tipo)`,
    [titulo || chave, ficheiro, chave, idioma, tipo]
  );
  return procurarAudio(chave, idioma);
}

// Devolve o audio desta chave e idioma; se nao existir, tenta gera-lo a partir do texto.
// Devolve null quando nao ha audio nem forma de o gerar (a chamada le o texto com <Say>).
async function garantirAudio({ chave, idioma, texto, tipo, titulo }) {
  const existente = await procurarAudio(chave, idioma);
  if (existente) return existente;
  if (!elevenlabs.configurado() || !texto) return null;

  const emCurso = `${chave}|${idioma}`;
  if (!aGerar.has(emCurso)) {
    const tarefa = elevenlabs
      .gerarVoz(texto, idioma)
      .then((mp3) => guardarAudio({ chave, idioma, tipo, titulo, mp3 }))
      .catch((erro) => {
        console.error(`[audio] nao foi possivel gerar ${chave} (${idioma}):`, erro.message);
        return null;
      })
      .finally(() => aGerar.delete(emCurso));
    aGerar.set(emCurso, tarefa);
  }
  return aGerar.get(emCurso);
}

module.exports = { PASTA, urlDoAudio, procurarAudio, guardarAudio, garantirAudio };
