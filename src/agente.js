// Chamada VERDADEIRA com um agente de voz: o ElevenLabs liga (atraves de um numero Twilio) e,
// quando a pessoa atende, o agente comeca logo a falar e conversa com ela.
// Preparar uma vez, no painel do ElevenLabs (Agents):
//   1. criar o agente (voz, idioma e instrucoes; pode usar as variaveis {{nome}} e {{mensagem}});
//   2. em Phone Numbers, importar o numero Twilio (ou o proprio numero, verificado no Twilio);
//   3. copiar o id do agente e o id do numero para o .env.
const config = require('./config');

const configurado = () => Boolean(config.elevenlabs.chave && config.agente.id && config.agente.numeroId);

// Liga para o contacto. "mensagem" e o que o agente tem para transmitir (ex.: o resumo do culto).
async function ligarComAgente(contacto, mensagem = '') {
  if (!configurado()) throw new Error('Falta ELEVENLABS_CHAVE, ELEVENLABS_AGENTE_ID ou ELEVENLABS_NUMERO_ID no .env');

  const resposta = await fetch('https://api.elevenlabs.io/v1/convai/twilio/outbound-call', {
    method: 'POST',
    headers: { 'xi-api-key': config.elevenlabs.chave, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      agent_id: config.agente.id,
      agent_phone_number_id: config.agente.numeroId,
      to_number: contacto.telefone,
      conversation_initiation_client_data: {
        dynamic_variables: { nome: contacto.nome || '', idioma: contacto.idioma || 'pt', mensagem },
      },
    }),
    signal: AbortSignal.timeout(20000),
  });

  const corpo = await resposta.json().catch(() => ({}));
  if (!resposta.ok || corpo.success === false) {
    const motivo = corpo.message || (corpo.detail && (corpo.detail.message || JSON.stringify(corpo.detail))) || `resposta ${resposta.status}`;
    throw new Error(`O ElevenLabs nao iniciou a chamada: ${motivo}`);
  }
  return { conversa: corpo.conversation_id || null, chamada: corpo.callSid || null };
}

module.exports = { configurado, ligarComAgente };
