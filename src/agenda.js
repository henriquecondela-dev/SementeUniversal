// Chamadas agendadas pelo painel: a igreja escolhe quem recebe, o que ouve, quando e se repete.
// De meio em meio minuto o servidor ve se chegou a hora de alguma e faz as chamadas.
//
// Regras para nao incomodar ninguem:
//  - as chamadas saem em fila, uma pessoa de cada vez;
//  - quem atende ouve a mensagem e nao volta a receber essa chamada;
//  - quem nao atende (ou rejeita) vai para o fim da fila e recebe UMA segunda chamada uns minutos
//    depois de todos terem sido chamados; se tambem nao atender, nao se insiste;
//  - quem nao atender duas chamadas no mesmo dia nao recebe mais nenhuma nesse dia.
const { consultar, juntarColuna } = require('./bd');
const { ligarPara } = require('./voz');
const config = require('./config');

// O que a pessoa ouve ao atender: os destinos do menu falado, uma gravacao da igreja ("audio:12")
// ou um resumo do culto em particular ("resumo:7")
const DESTINOS = ['menu', 'versiculo', 'resumo', 'quiz', 'biblia'];
const destinoValido = (destino) => DESTINOS.includes(destino) || /^(audio|resumo):\d+$/.test(String(destino));
const audioDoDestino = (destino) => (/^audio:\d+$/.test(destino) ? Number(destino.split(':')[1]) : null);
// De quanto em quanto tempo a chamada se repete
const REPETICOES = { nunca: null, diario: '1 DAY', semanal: '7 DAY' };
const MAX_SEM_ATENDER = 2; // chamadas por atender, por pessoa e por dia

const SQL_TABELA = `CREATE TABLE IF NOT EXISTS chamadas_agendadas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  quando DATETIME NOT NULL,
  destino VARCHAR(80) NOT NULL DEFAULT 'menu',
  contacto_ids TEXT NULL,
  igreja_id INT NULL,
  repetir VARCHAR(10) NOT NULL DEFAULT 'nunca',
  estado ENUM('pendente', 'feita', 'cancelada') NOT NULL DEFAULT 'pendente',
  total INT NULL,
  segunda_em DATETIME NULL,
  segunda_feita TINYINT(1) NOT NULL DEFAULT 0,
  segundas INT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

// "2026-12-06T14:30" (hora deste computador) -> "2026-12-06 14:30:00". Vazio = agora.
function lerQuando(texto) {
  if (!texto) return null;
  const partes = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(String(texto));
  if (!partes) throw new Error('Data ou hora invalida');
  return `${partes[1]} ${partes[2]}:00`;
}

// ids = null liga para todos os membros activos que aceitam chamadas.
// igrejaId = a igreja que agendou (null = super admin): so liga para as pessoas dessa igreja.
async function agendar(quando, destino, ids, igrejaId = null, repetir = 'nunca') {
  if (!destinoValido(destino)) throw new Error('Escolhe o que a pessoa vai ouvir');
  if (!(repetir in REPETICOES)) throw new Error('Repeticao invalida');
  const hora = lerQuando(quando);
  const lista = ids && ids.length ? JSON.stringify(ids) : null;
  await consultar(
    `INSERT INTO chamadas_agendadas (quando, destino, contacto_ids, igreja_id, repetir) VALUES (${hora ? '?' : 'NOW()'}, ?, ?, ?, ?)`,
    [...(hora ? [hora] : []), destino, lista, igrejaId, repetir]
  );
  if (!hora) verificar(); // "agora" nao espera pela proxima volta do relogio
}

function listar(igrejaId = null) {
  return consultar(
    `SELECT a.id, a.quando, a.destino, a.contacto_ids, a.repetir, a.estado, a.total, a.segunda_em, a.segunda_feita, a.segundas,
            (SELECT COUNT(DISTINCT ch.contacto_id) FROM chamadas ch WHERE ch.agendada_id = a.id AND ch.estado = 'atendida') AS atenderam
     FROM chamadas_agendadas a${igrejaId ? ' WHERE a.igreja_id = ?' : ''} ORDER BY a.quando DESC LIMIT 50`,
    igrejaId ? [igrejaId] : []
  );
}

async function cancelar(id, igrejaId = null) {
  const resultado = await consultar(
    `UPDATE chamadas_agendadas SET estado = 'cancelada' WHERE id = ? AND estado = 'pendente'${igrejaId ? ' AND igreja_id = ?' : ''}`,
    igrejaId ? [id, igrejaId] : [id]
  );
  return resultado.affectedRows > 0;
}

// As pessoas desta chamada agendada que ainda podem receber chamadas hoje.
// "soQuemNaoAtendeu" = segunda volta: so quem foi chamado na primeira e nao atendeu.
async function quemLigar(agendada, soQuemNaoAtendeu = false) {
  const ids = agendada.contacto_ids ? JSON.parse(agendada.contacto_ids) : null;
  return consultar(
    `SELECT c.* FROM contactos c
     WHERE c.estado = 'activo' AND c.aceita_chamadas = 1
       ${/^resumo/.test(agendada.destino) ? 'AND c.aceita_resumos = 1' : ''}
       ${ids ? 'AND c.id IN (?)' : ''}
       ${agendada.igreja_id ? 'AND c.registado_por IN (SELECT id FROM membros WHERE igreja_id = ?)' : ''}
       AND (SELECT COUNT(*) FROM chamadas ch
            WHERE ch.contacto_id = c.id AND ch.origem = 'campanha' AND ch.estado <> 'atendida'
              AND DATE(ch.criado_em) = CURDATE()) < ?
       ${
         soQuemNaoAtendeu
           ? `AND EXISTS (SELECT 1 FROM chamadas ch WHERE ch.contacto_id = c.id AND ch.agendada_id = ?)
              AND NOT EXISTS (SELECT 1 FROM chamadas ch WHERE ch.contacto_id = c.id AND ch.agendada_id = ? AND ch.estado = 'atendida')`
           : ''
       }`,
    [
      ...(ids ? [ids] : []),
      ...(agendada.igreja_id ? [agendada.igreja_id] : []),
      MAX_SEM_ATENDER,
      ...(soQuemNaoAtendeu ? [agendada.id, agendada.id] : []),
    ]
  );
}

async function ligarATodos(contactos, agendada) {
  const audioId = audioDoDestino(agendada.destino);
  for (const contacto of contactos) {
    await ligarPara(contacto, agendada.destino, { origem: 'campanha', audioId, agendadaId: agendada.id });
    if (config.modoVoz === 'real') await esperar(1000); // para nao passar o limite de chamadas ao mesmo tempo
  }
}

// Primeira volta: liga a todos, marca a segunda volta e, se for para repetir, agenda a proxima
async function fazer(agendada) {
  const contactos = await quemLigar(agendada);
  await ligarATodos(contactos, agendada);
  await consultar('UPDATE chamadas_agendadas SET total = ?, segunda_em = NOW() + INTERVAL ? MINUTE WHERE id = ?', [
    contactos.length,
    config.chamadaRepetirMin,
    agendada.id,
  ]);

  const intervalo = REPETICOES[agendada.repetir];
  if (intervalo) {
    await consultar(
      `INSERT INTO chamadas_agendadas (quando, destino, contacto_ids, igreja_id, repetir)
       SELECT quando + INTERVAL ${intervalo}, destino, contacto_ids, igreja_id, repetir FROM chamadas_agendadas WHERE id = ?`,
      [agendada.id]
    );
  }
  console.log(`[agenda] chamada agendada ${agendada.id}: ${contactos.length} chamada(s) pedida(s)`);
}

// Segunda volta: so quem nao atendeu a primeira. Depois desta, nao se liga mais por causa desta chamada.
async function fazerSegunda(agendada) {
  const contactos = await quemLigar(agendada, true);
  await ligarATodos(contactos, agendada);
  await consultar('UPDATE chamadas_agendadas SET segundas = ? WHERE id = ?', [contactos.length, agendada.id]);
  if (contactos.length) console.log(`[agenda] chamada agendada ${agendada.id}: segunda chamada a ${contactos.length} pessoa(s) que nao atenderam`);
}

let ocupado = false;

async function verificar() {
  if (ocupado) return;
  ocupado = true;
  try {
    const prontas = await consultar("SELECT * FROM chamadas_agendadas WHERE estado = 'pendente' AND quando <= NOW() ORDER BY quando");
    for (const agendada of prontas) {
      // Marca primeiro como feita: se o servidor reiniciar a meio, ninguem recebe a chamada duas vezes
      const marcada = await consultar("UPDATE chamadas_agendadas SET estado = 'feita' WHERE id = ? AND estado = 'pendente'", [agendada.id]);
      if (marcada.affectedRows > 0) await fazer(agendada);
    }

    const segundas = await consultar(
      "SELECT * FROM chamadas_agendadas WHERE estado = 'feita' AND segunda_feita = 0 AND segunda_em IS NOT NULL AND segunda_em <= NOW()"
    );
    for (const agendada of segundas) {
      const marcada = await consultar('UPDATE chamadas_agendadas SET segunda_feita = 1 WHERE id = ? AND segunda_feita = 0', [agendada.id]);
      if (marcada.affectedRows > 0) await fazerSegunda(agendada);
    }
  } catch (erro) {
    console.error('[agenda]', erro.message);
  } finally {
    ocupado = false;
  }
}

async function iniciar() {
  await consultar(SQL_TABELA);
  // Colunas que faltam a quem criou a tabela numa versao anterior
  await juntarColuna('ALTER TABLE chamadas_agendadas ADD COLUMN igreja_id INT NULL');
  await juntarColuna("ALTER TABLE chamadas_agendadas ADD COLUMN repetir VARCHAR(10) NOT NULL DEFAULT 'nunca'");
  await juntarColuna('ALTER TABLE chamadas_agendadas ADD COLUMN segunda_em DATETIME NULL');
  await juntarColuna('ALTER TABLE chamadas_agendadas ADD COLUMN segunda_feita TINYINT(1) NOT NULL DEFAULT 0');
  await juntarColuna('ALTER TABLE chamadas_agendadas ADD COLUMN segundas INT NULL');
  // Cada chamada fica ligada a chamada agendada que a pediu
  await juntarColuna('ALTER TABLE chamadas ADD COLUMN agendada_id INT NULL');
  verificar();
  setInterval(verificar, 30 * 1000).unref();
}

// Uma gravacao (ou um resumo) apagada deixa de poder ser tocada: cancela o que estava agendado com ela
function cancelarDestino(destino) {
  return consultar("UPDATE chamadas_agendadas SET estado = 'cancelada' WHERE destino = ? AND estado = 'pendente'", [destino]);
}

module.exports = { DESTINOS, REPETICOES, SQL_TABELA, agendar, listar, cancelar, cancelarDestino, iniciar };
