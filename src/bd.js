// Ligacao ao MySQL. Usar sempre "?" nas queries: protege contra SQL injection.
const mysql = require('mysql2/promise');
const config = require('./config');

const bd = mysql.createPool({ ...config.bd, connectionLimit: 10, charset: 'utf8mb4' });

// Atalho: devolve so as linhas do resultado
async function consultar(sql, valores = []) {
  const [linhas] = await bd.query(sql, valores);
  return linhas;
}

module.exports = { consultar };
