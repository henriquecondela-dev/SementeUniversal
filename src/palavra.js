// Palavra de hoje: o versiculo do dia, enviado sozinho a todos os membros activos a hora
// marcada em PALAVRA_HORA (.env). Sai uma vez por dia; se o servidor estava desligado a essa
// hora, sai assim que voltar a ligar, no mesmo dia.
const { consultar } = require('./bd');
const { versiculoDoDia, paraEcra } = require('./biblia');
const { enviarBroadcast, tirarAcentos } = require('./sms');
const config = require('./config');

// O texto do SMS de hoje (ate 160 caracteres), ou null se a Biblia ainda nao foi carregada
async function textoDeHoje() {
  const versiculo = await versiculoDoDia('pt');
  if (!versiculo) return null;
  // A referencia numa linha e o versiculo na seguinte
  const texto = tirarAcentos(`${versiculo.ref}\n${paraEcra(versiculo.texto, versiculo.lingua)}`);
  return texto.length > 160 ? texto.slice(0, 157).trimEnd() + '...' : texto;
}

// Os membros activos que ainda nao receberam a Palavra de hoje.
// Quem ja a recebeu (sozinha, ou enviada a mao pelo painel) nao a recebe segunda vez.
async function quemFalta(texto) {
  const linhas = await consultar(
    `SELECT c.id FROM contactos c
     WHERE c.estado = 'activo' AND NOT EXISTS (
       SELECT 1 FROM sms_enviados s
       WHERE s.contacto_id = c.id AND REPLACE(s.mensagem, '\\n', ' ') = ? AND DATE(s.enviado_em) = CURDATE()
     )`,
    // Compara sem olhar as quebras de linha: o mesmo versiculo conta como ja recebido
    [texto.replace(/\n/g, ' ')]
  );
  return linhas.map((linha) => linha.id);
}

let ocupado = false;

async function verificar() {
  if (ocupado || !config.palavraHora) return;
  const agora = new Date();
  const horaActual = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
  if (horaActual < config.palavraHora) return;

  ocupado = true;
  try {
    const texto = await textoDeHoje();
    const ids = texto ? await quemFalta(texto) : [];
    if (ids.length === 0) return;
    const resumo = await enviarBroadcast(texto, ids, null, 'palavra');
    console.log(`[palavra de hoje] enviada sozinha a ${resumo.enviados} de ${resumo.total} membro(s)`);
  } catch (erro) {
    console.error('[palavra de hoje]', erro.message);
  } finally {
    ocupado = false;
  }
}

// Olha para o relogio de minuto a minuto
function iniciar() {
  if (!config.palavraHora) return;
  console.log(`[palavra de hoje] envio automatico todos os dias as ${config.palavraHora}`);
  verificar();
  setInterval(verificar, 60 * 1000).unref();
}

module.exports = { textoDeHoje, iniciar };
