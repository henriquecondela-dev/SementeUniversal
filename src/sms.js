// Envio de SMS: boas-vindas (uma pessoa) e broadcast (todos os contactos activos).
const { sms } = require('./africastalking');
const { consultar } = require('./bd');
const config = require('./config');

const TAMANHO_LOTE = 100; // numeros por pedido a Africa's Talking
const CODIGOS_SUCESSO = [100, 101, 102]; // Processed, Sent, Queued

// Envia uma mensagem para varios numeros e devolve { '+258...': true/false }
async function enviarSms(numeros, mensagem) {
  const resultado = {};
  try {
    const resposta = await sms.send({ to: numeros, message: mensagem });
    for (const destinatario of resposta.SMSMessageData?.Recipients || []) {
      resultado[destinatario.number] = CODIGOS_SUCESSO.includes(Number(destinatario.statusCode));
    }
  } catch (erro) {
    console.error('[sms] erro ao enviar:', erro.message || erro);
  }
  return resultado;
}

async function guardarEnvio(contactoId, mensagem, tipo, sucesso) {
  await consultar('INSERT INTO sms_enviados (contacto_id, mensagem, tipo, estado) VALUES (?, ?, ?, ?)', [
    contactoId,
    mensagem,
    tipo,
    sucesso ? 'enviado' : 'falhou',
  ]);
}

async function enviarBoasVindas(contacto) {
  const mensagem = `Ola ${contacto.nome}, es bem-vindo(a) a Semente Universal. Vais receber a Palavra no teu telefone. Para sair marca ${config.codigoUssd} e escolhe 9.`;
  const resultado = await enviarSms([contacto.telefone], mensagem);
  await guardarEnvio(contacto.id, mensagem, 'boas_vindas', resultado[contacto.telefone] === true);
}

// Envia a mensagem a todos os contactos activos, em lotes. Devolve o resumo.
async function enviarBroadcast(mensagem) {
  const contactos = await consultar("SELECT id, telefone FROM contactos WHERE estado = 'activo'");
  let enviados = 0;

  for (let i = 0; i < contactos.length; i += TAMANHO_LOTE) {
    const lote = contactos.slice(i, i + TAMANHO_LOTE);
    const resultado = await enviarSms(
      lote.map((contacto) => contacto.telefone),
      mensagem
    );

    for (const contacto of lote) {
      const sucesso = resultado[contacto.telefone] === true;
      if (sucesso) enviados++;
      await guardarEnvio(contacto.id, mensagem, 'broadcast', sucesso);
    }
  }

  console.log(`[sms] broadcast: ${enviados} de ${contactos.length} enviados`);
  return { total: contactos.length, enviados, falhados: contactos.length - enviados };
}

module.exports = { enviarBoasVindas, enviarBroadcast };
