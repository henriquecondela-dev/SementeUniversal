// Envio de SMS: boas-vindas e textos para uma pessoa, e broadcast para todos os contactos activos.
const { sms } = require('./africastalking');
const { consultar } = require('./bd');
const { t } = require('./textos');
const config = require('./config');

const TAMANHO_LOTE = 100; // numeros por pedido a Africa's Talking
const CODIGOS_SUCESSO = [100, 101, 102]; // Processed, Sent, Queued
const { LIMITE_SMS, partirSms } = require('./sms-partes');

// Envia SMS verdadeiros pelo cartao SIM de um telefone Android na mesma rede
// Um pedido por numero, para se saber ao certo quais sairam. Duas aplicacoes servem:
//  - "Traccar SMS Gateway" (Play Store): so tem um codigo (token). E a usada quando nao ha utilizador.
//  - "SMS Gateway for Android" (modo servidor local): tem utilizador e senha.
async function enviarPeloPortao(numeros, mensagem) {
  const { url, utilizador, senha, sim } = config.portaoSms;
  const traccar = !utilizador;
  const resultado = {};

  for (const numero of numeros) {
    try {
      const resposta = await fetch(traccar ? `${url}/` : `${url}/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: traccar ? senha : `Basic ${Buffer.from(`${utilizador}:${senha}`).toString('base64')}`,
        },
        body: JSON.stringify(
          traccar
            ? { to: numero, message: mensagem, ...(sim ? { slot: sim - 1 } : {}) }
            : { textMessage: { text: mensagem }, phoneNumbers: [numero], ...(sim ? { simNumber: sim } : {}) }
        ),
        signal: AbortSignal.timeout(8000),
      });
      resultado[numero] = resposta.ok;
      if (!resposta.ok) console.error(`[sms portao] ${numero}: ${resposta.status} ${(await resposta.text()).slice(0, 200)}`);
    } catch (erro) {
      resultado[numero] = false;
      console.error(`[sms portao] ${numero}: ${erro.message}`);
    }
  }
  console.log(`[sms portao] ${Object.values(resultado).filter(Boolean).length} de ${numeros.length} entregues ao telefone`);
  return resultado;
}

// Envia uma mensagem para varios numeros e devolve { '+258...': true/false }
async function enviarSms(numeros, mensagem) {
  const resultado = {};

  // Telefone Android como portao: SMS verdadeiros para os numeros autorizados;
  // os restantes ficam so guardados (aparecem no simulador)
  if (config.portaoSms.url) {
    const autorizados = config.portaoSms.numeros;
    const reais = autorizados.length ? numeros.filter((numero) => autorizados.includes(numero)) : numeros;
    for (const numero of numeros) resultado[numero] = true;
    if (reais.length < numeros.length) console.log(`[sms simulado] ${numeros.length - reais.length} destinatario(s): ${mensagem}`);
    return { ...resultado, ...(await enviarPeloPortao(reais, mensagem)) };
  }

  // Sem conta na Africa's Talking: o SMS fica so guardado e aparece no telefone de /simulador
  if (!sms) {
    for (const numero of numeros) resultado[numero] = true;
    console.log(`[sms simulado] ${numeros.length} destinatario(s): ${mensagem}`);
    return resultado;
  }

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
  return texto.normalize('NFD').replace(/\p{M}/gu, '');
}

// Troca as aspas curvas por direitas: so as direitas existem no alfabeto dos SMS e do USSD
function aspasSimples(texto) {
  return texto.replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...');
}

async function enviarBoasVindas(contacto) {
  const idioma = contacto.idioma || 'pt';
  const texto = (nome) => t(idioma, 'sms_boas_vindas', { nome, codigo: config.codigoUssd });

  // Corta o nome se for preciso, para a mensagem caber num so SMS
  const espacoParaNome = LIMITE_SMS - texto('').length;
  const nome = tirarAcentos(contacto.nome).slice(0, espacoParaNome).trim();
  await enviarTexto(contacto, texto(nome), 'boas_vindas');
  // Segundo SMS: como aceder (codigo do menu, codigo de voz) e como parar de receber
  await enviarTexto(contacto, t(idioma, 'sms_como_usar', { codigo: config.codigoUssd, voz: config.codigoVoz }), 'boas_vindas');
}

// Envia um texto a uma so pessoa e guarda o envio. tipo: 'boas_vindas', 'biblia' ou 'versiculo'
async function enviarTexto(contacto, mensagem, tipo) {
  const resultado = await enviarSms([contacto.telefone], mensagem);
  const sucesso = resultado[contacto.telefone] === true;
  await guardarEnvio(contacto.id, mensagem, tipo, sucesso);
  return sucesso;
}

// Envia a mensagem a todos os contactos activos, em lotes. Devolve o resumo.
// Sem "ids", vai para todos os contactos activos; com "ids", so para esses (e so os activos).
// Com "igrejaId", so entram as pessoas registadas pelos admins dessa igreja.
// "tipo" diz o que e o envio: 'broadcast' (aviso da igreja), 'resumo' (resumo da pregacao) ou
// 'palavra' (Palavra do dia). Quem disse que nao quer os resumos da pregacao fica de fora desses.
const TIPOS_DE_ENVIO = ['broadcast', 'resumo', 'palavra'];
async function enviarBroadcast(mensagem, ids = null, igrejaId = null, tipo = 'broadcast') {
  if (!TIPOS_DE_ENVIO.includes(tipo)) tipo = 'broadcast';
  const contactos = await consultar(
    `SELECT c.id, c.telefone FROM contactos c WHERE c.estado = 'activo'${tipo === 'resumo' ? ' AND c.aceita_resumos = 1' : ''}${ids ? ' AND c.id IN (?)' : ''}${
      igrejaId ? ' AND c.registado_por IN (SELECT id FROM membros WHERE igreja_id = ?)' : ''
    }`,
    [...(ids ? [ids] : []), ...(igrejaId ? [igrejaId] : [])]
  );
  // Uma mensagem longa sai em varios SMS numerados (1/3, 2/3...). Conta como enviada a quem recebeu todas as partes.
  const partes = partirSms(mensagem);
  const falharam = new Set();

  for (const parte of partes) {
    for (let i = 0; i < contactos.length; i += TAMANHO_LOTE) {
      const lote = contactos.slice(i, i + TAMANHO_LOTE);
      const resultado = await enviarSms(
        lote.map((contacto) => contacto.telefone),
        parte
      );

      for (const contacto of lote) {
        const sucesso = resultado[contacto.telefone] === true;
        if (!sucesso) falharam.add(contacto.id);
        await guardarEnvio(contacto.id, parte, tipo, sucesso);
      }
    }
  }

  const enviados = contactos.length - falharam.size;
  console.log(`[sms] broadcast: ${enviados} de ${contactos.length} enviados (${partes.length} SMS cada)`);
  return { total: contactos.length, enviados, falhados: falharam.size, partes: partes.length };
}

module.exports = { enviarPeloPortao, enviarBoasVindas,enviarBroadcast, enviarTexto, tirarAcentos, aspasSimples };
