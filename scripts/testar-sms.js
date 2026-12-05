// Envia um SMS verdadeiro de teste pelo telefone Android (SMS_PORTAO_* no .env).
// Serve para confirmar a ligacao ao telefone antes de usar o servico a serio.
//
//   npm run testar-sms -- 841234567
//   npm run testar-sms -- 841234567 "Outro texto"
const config = require('../src/config');
const { fechar } = require('../src/bd');
const { normalizarTelefone } = require('../src/telefone');
const { enviarPeloPortao, tirarAcentos } = require('../src/sms');

async function principal() {
  const numero = normalizarTelefone(process.argv[2]);
  const texto = tirarAcentos(process.argv[3] || 'Semente Universal: teste de SMS. Se leste isto, esta a funcionar.');

  if (!config.portaoSms.url) throw new Error('falta SMS_PORTAO_URL no .env (o endereco que a aplicacao mostra no telefone)');
  if (!numero) throw new Error('indica o numero de destino. Ex.: npm run testar-sms -- 841234567');

  console.log(`A enviar para ${numero} por ${config.portaoSms.url} ...`);
  const resultado = await enviarPeloPortao([numero], texto);
  if (!resultado[numero]) throw new Error('o telefone nao aceitou o SMS (ve a mensagem acima)');
  console.log('O telefone aceitou o SMS. Deve chegar dentro de segundos.');
}

principal()
  .catch((erro) => { console.error('Nao foi possivel:', erro.message); process.exitCode = 1; })
  .finally(fechar);
