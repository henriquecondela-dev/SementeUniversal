// Liga a Africa's Talking. Com o utilizador "sandbox" tudo vai para o ambiente de testes.
// Sem AT_CHAVE (modo simulado) ficam a null: os SMS e as chamadas aparecem so no /simulador.
const config = require('./config');

let sms = null;
let voz = null;

if (config.atChave) {
  const AfricasTalking = require('africastalking');
  const at = AfricasTalking({ username: config.atUtilizador, apiKey: config.atChave });
  sms = at.SMS;
  voz = at.VOICE;
}

module.exports = { sms, voz };
