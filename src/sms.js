// Envio de SMS: boas-vindas (uma pessoa) e broadcast (todos os contactos activos).
const { sms } = require('./africastalking');
const { consultar } = require('./bd');
const { sms: textos } = require('./textos');

const TAMANHO_LOTE = 100; // numeros por pedido a Africa's Talking
const CODIGOS_SUCESSO = [100, 101, 102]; // Processed, Sent, Queued
const LIMITE_SMS = 160; // caracteres de um SMS sem acentos

// Vai no fim de cada broadcast, para a pessoa saber como sair
const RODAPE_SAIR = textos.rodapeSair;
const LIMITE_BROADCAST = LIMITE_SMS - RODAPE_SAIR.length; // o que sobra para o texto da equipa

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

// "João" -> "Joao": um acento faz o limite do SMS cair de 160 para 70
function tirarAcentos(texto) {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[\u201C\u201D\u00AB\u00BB]/g, '"') // aspas curvas e angulares
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, '-'); // travessoes
}

async function enviarBoasVindas(contacto) {
  // Corta o nome se for preciso, para a mensagem caber num so SMS
  const espacoParaNome = LIMITE_SMS - textos.boasVindas('').length;
  const nome = tirarAcentos(contacto.nome).slice(0, espacoParaNome).trim();
  const mensagem = textos.boasVindas(nome);
  const resultado = await enviarSms([contacto.telefone], mensagem);
  await guardarEnvio(contacto.id, mensagem, 'boas_vindas', resultado[contacto.telefone] === true);
}

// SMS que a propria pessoa pediu no USSD (versiculo, resumo do culto).
// Nao fica em sms_enviados: essa tabela so aceita os tipos boas_vindas e broadcast.
// Devolve true so se a Africa's Talking aceitou o SMS.
async function enviarSmsPedido(telefone, texto) {
  const mensagem = tirarAcentos(texto).slice(0, LIMITE_SMS);
  const resultado = await enviarSms([telefone], mensagem);
  const aceite = resultado[telefone] === true;
  console.log(`[sms] pedido por USSD para ${telefone}: ${aceite ? 'enviado' : 'falhou'}`);
  return aceite;
}

// Envia a mensagem a todos os contactos activos, em lotes. Devolve o resumo.
async function enviarBroadcast(texto) {
  const mensagem = texto + RODAPE_SAIR;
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

module.exports = { enviarBoasVindas, enviarBroadcast, enviarSmsPedido, tirarAcentos, LIMITE_BROADCAST };
