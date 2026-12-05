// Le o .env e junta todas as configuracoes num so sitio.
require('dotenv').config({ quiet: true });

const obrigatorias = ['BD_HOST', 'BD_UTILIZADOR', 'BD_NOME', 'AT_UTILIZADOR', 'AT_CHAVE', 'CHAVE_EQUIPA', 'SEGREDO_CALLBACK'];
const emFalta = obrigatorias.filter((nome) => !process.env[nome]);
if (emFalta.length > 0) {
  console.error('Faltam variaveis no .env:', emFalta.join(', '));
  process.exit(1);
}

module.exports = {
  porta: Number(process.env.PORTA) || 3000,
  urlPublica: (process.env.URL_PUBLICA || '').replace(/\/$/, ''),
    bd: {
    host: process.env.BD_HOST,
    port: Number(process.env.BD_PORTA) || 3306,
    user: process.env.BD_UTILIZADOR,
    password: process.env.BD_SENHA || '',
    database: process.env.BD_NOME,
    ssl: process.env.BD_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
  },
  atUtilizador: process.env.AT_UTILIZADOR,
  atChave: process.env.AT_CHAVE,
  atNumeroVoz: process.env.AT_NUMERO_VOZ || '',
  chaveEquipa: process.env.CHAVE_EQUIPA,
  segredoCallback: process.env.SEGREDO_CALLBACK,
  modoTelefone: process.env.MODO_TELEFONE === 'mz' ? 'mz' : 'qualquer',
  codigoUssd: process.env.CODIGO_USSD || '*384*123#',
  // Pagina de demonstracao "Semente Voz" (/demo): so existe com DEMO_ATIVA=true
  demoAtiva: process.env.DEMO_ATIVA === 'true',
  // Numero ficticio usado pela pagina. Fica aqui no servidor: o navegador nao escolhe outro.
  demoTelefone: '+258840000900',
};
