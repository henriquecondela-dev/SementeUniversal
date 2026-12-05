// Chamadas de voz: ligar para os contactos activos e tocar um audio quando atendem.
const { voz } = require('./africastalking');
const { consultar } = require('./bd');
const config = require('./config');

const esperar = (ms) => new Promise((terminar) => setTimeout(terminar, ms));

// Liga para cada contacto activo, um de cada vez (pausa de 1s entre chamadas)
async function ligarParaTodos(audioId) {
  const contactos = await consultar("SELECT id, telefone FROM contactos WHERE estado = 'activo'");

  for (const contacto of contactos) {
    let sessao = null;
    try {
      const respostaAt = await voz.call({ callFrom: config.atNumeroVoz, callTo: [contacto.telefone] });
      const entrada = respostaAt.entries?.[0];
      if (entrada && entrada.status === 'Queued') sessao = entrada.sessionId;
      else console.warn('[voz] chamada nao ficou em fila:', contacto.telefone, entrada || respostaAt.errorMessage);
    } catch (erro) {
      console.error('[voz] erro ao ligar para', contacto.telefone, erro.message || erro);
    }

    await consultar('INSERT INTO chamadas (contacto_id, audio_id, sessao_at, estado) VALUES (?, ?, ?, ?)', [
      contacto.id,
      audioId,
      sessao,
      sessao ? 'pedida' : 'falhou',
    ]);
    await esperar(1000);
  }

  console.log(`[voz] terminou: ${contactos.length} chamadas pedidas`);
}

// Rota: POST /callbacks/:segredo/voz
// isActive=1 -> a pessoa atendeu: respondemos com o audio a tocar
// isActive=0 -> a chamada acabou: guardamos o resultado
async function rotaVoz(pedido, resposta) {
  const { isActive, sessionId, durationInSeconds } = pedido.body;

  if (String(isActive) === '1') {
    const linhas = await consultar(
      'SELECT a.ficheiro FROM chamadas c JOIN audios a ON a.id = c.audio_id WHERE c.sessao_at = ?',
      [sessionId]
    );

    let xml;
    if (linhas[0]) {
      const urlAudio = `${config.urlPublica}/audios/${linhas[0].ficheiro}`;
      xml = `<?xml version="1.0" encoding="UTF-8"?><Response><Play url="${urlAudio}"/></Response>`;
    } else {
      xml =
        '<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="woman">Ola. Esta e uma mensagem da Semente Universal. Deus te abencoe.</Say></Response>';
    }
    return resposta.type('application/xml').send(xml);
  }

  if (sessionId) {
    const duracao = Number(durationInSeconds) || 0;
    await consultar('UPDATE chamadas SET estado = ?, duracao_seg = ? WHERE sessao_at = ?', [
      duracao > 0 ? 'atendida' : 'nao_atendida',
      duracao,
      sessionId,
    ]);
  }
  resposta.sendStatus(200);
}

module.exports = { ligarParaTodos, rotaVoz };
