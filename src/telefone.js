// Converte qualquer numero para o formato +258841234567. Devolve null se for invalido.
const config = require('./config');

const PREFIXOS_MZ = ['82', '83', '84', '85', '86', '87'];

function normalizarTelefone(entrada) {
  if (!entrada) return null;

  let numero = String(entrada).replace(/[\s\-()]/g, ''); // "84 123-4567" -> "841234567"
  if (numero.startsWith('00')) numero = '+' + numero.slice(2);
  if (/^8\d{8}$/.test(numero)) numero = '+258' + numero; // 841234567
  if (/^258\d{9}$/.test(numero)) numero = '+' + numero; // 258841234567

  if (/^\+258\d{9}$/.test(numero)) {
    return PREFIXOS_MZ.includes(numero.slice(4, 6)) ? numero : null;
  }

  // Numeros de outros paises so no modo "qualquer" (simulador)
  if (config.modoTelefone === 'qualquer' && /^\+\d{10,15}$/.test(numero)) return numero;

  return null;
}

module.exports = { normalizarTelefone };
