// Ligacao ao MySQL. Usar sempre "?" nas queries: protege contra SQL injection.
const mysql = require('mysql2/promise');
const config = require('./config');

// BD_SSL=true liga com TLS (obrigatorio em bases de dados online, como o TiDB Cloud)
const ssl = process.env.BD_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined;

const bd = mysql.createPool({ ...config.bd, ssl, connectionLimit: 10, charset: 'utf8mb4' });

// Atalho: devolve so as linhas do resultado
async function consultar(sql, valores = []) {
  const [linhas] = await bd.query(sql, valores);
  return linhas;
}

module.exports = { consultar };
