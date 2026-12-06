// Igrejas: as contas que entram no painel web (/admin) com numero de telefone e senha.
// A senha nunca fica guardada em claro: guarda-se o resultado do scrypt com um sal por igreja.
const crypto = require('crypto');
const { consultar, juntarColuna } = require('./bd');
const { normalizarTelefone } = require('./telefone');
const config = require('./config');

const VALIDADE_MS = 12 * 60 * 60 * 1000; // o passe do painel vale 12 horas
const segredo = crypto.createHash('sha256').update(`passe:${config.segredoCallback}:${config.chaveEquipa}`).digest();

const SQL_TABELA = `CREATE TABLE IF NOT EXISTS igrejas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  telefone VARCHAR(20) NOT NULL UNIQUE,
  senha VARCHAR(200) NOT NULL,
  super TINYINT(1) NOT NULL DEFAULT 0,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

function cifrarSenha(senha) {
  const sal = crypto.randomBytes(16);
  return `scrypt$${sal.toString('hex')}$${crypto.scryptSync(String(senha), sal, 32).toString('hex')}`;
}

function conferirSenha(senha, guardada) {
  const [tipo, sal, certa] = String(guardada).split('$');
  if (tipo !== 'scrypt' || !sal || !certa) return false;
  const dada = crypto.scryptSync(String(senha), Buffer.from(sal, 'hex'), 32);
  const esperada = Buffer.from(certa, 'hex');
  return dada.length === esperada.length && crypto.timingSafeEqual(dada, esperada);
}

// O passe e o que o painel guarda depois de entrar: "id.validade.assinatura"
const assinar = (texto) => crypto.createHmac('sha256', segredo).update(texto).digest('hex');

function criarPasse(igrejaId) {
  const corpo = `${igrejaId}.${Date.now() + VALIDADE_MS}`;
  return `${corpo}.${assinar(corpo)}`;
}

// Devolve o id da igreja, ou null se o passe for falso ou ja tiver passado da validade
function lerPasse(passe) {
  const [id, validade, assinatura] = String(passe || '').split('.');
  if (!id || !validade || !assinatura) return null;
  const esperada = Buffer.from(assinar(`${id}.${validade}`));
  const dada = Buffer.from(assinatura);
  if (dada.length !== esperada.length || !crypto.timingSafeEqual(dada, esperada)) return null;
  return Number(validade) > Date.now() ? Number(id) : null;
}

// Confere o telefone e a senha. Devolve { id, nome } ou null.
async function entrar(telefone, senha) {
  const numero = normalizarTelefone(telefone);
  if (!numero || !senha) return null;
  const [igreja] = await consultar('SELECT id, nome, senha FROM igrejas WHERE telefone = ? AND activo = 1', [numero]);
  if (!igreja || !conferirSenha(senha, igreja.senha)) return null;
  return { id: igreja.id, nome: igreja.nome };
}

async function procurar(id) {
  const [igreja] = await consultar('SELECT id, nome, telefone, super FROM igrejas WHERE id = ? AND activo = 1', [id]);
  return igreja || null;
}

// Cria a tabela se faltar, e junta-lhe a coluna "super" se vier de uma versao antiga
async function prepararTabela() {
  await consultar(SQL_TABELA);
  await juntarColuna('ALTER TABLE igrejas ADD COLUMN super TINYINT(1) NOT NULL DEFAULT 0');
  // Cada admin (tabela membros) pertence a igreja que o criou; NULL = ainda sem igreja
  await juntarColuna('ALTER TABLE membros ADD COLUMN igreja_id INT NULL');
  // As gravacoes e os resumos do culto sao de quem os carregou; NULL = da equipa (valem para todos)
  // Quem nao quer os resumos da pregacao continua a receber os avisos e a Palavra do dia e a usar o resto
  await juntarColuna('ALTER TABLE contactos ADD COLUMN aceita_resumos TINYINT(1) NOT NULL DEFAULT 1');
  await juntarColuna('ALTER TABLE audios ADD COLUMN igreja_id INT NULL');
  // O SMS de um resumo pode ser longo: sai partido em varios SMS
  await consultar('ALTER TABLE conteudos MODIFY sms VARCHAR(600) NULL');
  // Cada envio diz o que e: aviso da igreja (broadcast), resumo da pregacao ou Palavra do dia
  await consultar("ALTER TABLE sms_enviados MODIFY tipo ENUM('boas_vindas', 'broadcast', 'biblia', 'versiculo', 'resumo', 'palavra') NOT NULL");
  await juntarColuna('ALTER TABLE conteudos ADD COLUMN igreja_id INT NULL');
  // Um resumo traduzido aponta para o resumo de onde veio
  await juntarColuna('ALTER TABLE conteudos ADD COLUMN origem_id INT NULL');
}

function listar() {
  return consultar('SELECT id, nome, telefone, super, activo, criado_em FROM igrejas ORDER BY super DESC, nome');
}

// Cria a igreja, ou muda o nome e a senha se o telefone ja existir.
// "superAdmin" = conta da equipa Semente: ve e cria as contas das igrejas.
async function guardar(nome, telefone, senha, superAdmin = false) {
  const numero = normalizarTelefone(telefone);
  if (!numero) throw new Error('Telefone invalido');
  if (!nome || String(senha || '').length < 4) throw new Error('Falta o nome, ou a senha tem menos de 4 caracteres');
  await prepararTabela();
  await consultar(
    'INSERT INTO igrejas (nome, telefone, senha, super) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE nome = VALUES(nome), senha = VALUES(senha), super = VALUES(super), activo = 1',
    [nome, numero, cifrarSenha(senha), superAdmin ? 1 : 0]
  );
  return numero;
}

module.exports = { SQL_TABELA, cifrarSenha, conferirSenha, criarPasse, lerPasse, entrar, procurar, listar, guardar, prepararTabela };
