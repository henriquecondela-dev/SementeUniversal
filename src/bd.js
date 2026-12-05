// Ligacao ao MySQL. Usar sempre "?" nas queries: protege contra SQL injection.
const mysql = require('mysql2/promise');
const config = require('./config');

// BD_SSL=true liga com TLS (obrigatorio em bases de dados online, como o TiDB Cloud)
const ssl = process.env.BD_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined;

// As bases de dados online fecham as ligacoes paradas: mantemo-las vivas e largamos as que ficam sem uso
const bd = mysql.createPool({
  ...config.bd,
  ssl,
  connectionLimit: 10,
  charset: 'utf8mb4',
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  maxIdle: 4,
  idleTimeout: 30000,
});

// As bases de dados online trabalham em UTC. Cada ligacao passa a usar a hora deste computador,
// para as datas (hora dos SMS, "ultimos 90 segundos") baterem certo em qualquer base de dados.
const minutos = -new Date().getTimezoneOffset();
const fuso = `${minutos < 0 ? '-' : '+'}${String(Math.floor(Math.abs(minutos) / 60)).padStart(2, '0')}:${String(Math.abs(minutos) % 60).padStart(2, '0')}`;
bd.pool.on('connection', (ligacao) => ligacao.query(`SET time_zone = '${fuso}'`));

// Atalho: devolve so as linhas do resultado
// Se a ligacao tinha sido fechada do outro lado, tenta uma segunda vez com uma ligacao nova.
const LIGACAO_PERDIDA = ['ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'EPIPE', 'ETIMEDOUT'];

async function consultar(sql, valores = []) {
  try {
    const [linhas] = await bd.query(sql, valores);
    return linhas;
  } catch (erro) {
    if (!LIGACAO_PERDIDA.includes(erro.code)) throw erro;
    const [linhas] = await bd.query(sql, valores);
    return linhas;
  }
}

// Junta uma coluna a uma tabela que ja existe. Se a coluna ja la estiver, nao faz nada.
async function juntarColuna(sqlAlter) {
  try {
    await consultar(sqlAlter);
  } catch (erro) {
    if (erro.errno !== 1060) throw erro; // 1060 = a coluna ja existe
  }
}

// Fecha as ligacoes (para os scripts terminarem)
function fechar() {
  return bd.end();
}

module.exports = { consultar, juntarColuna, fechar };
