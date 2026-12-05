// Liga a Africa's Talking. Com o utilizador "sandbox" tudo vai para o ambiente de testes.
const AfricasTalking = require('africastalking');
const config = require('./config');

const at = AfricasTalking({ username: config.atUtilizador, apiKey: config.atChave });

module.exports = { sms: at.SMS, voz: at.VOICE };
