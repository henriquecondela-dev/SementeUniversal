// Incentivo a leitura da Biblia: pontos por capitulo concluido, perguntas, conquistas e ranking.
// Nao muda a Biblia nem a forma de ler: so acompanha a leitura que ja existe (USSD e chamada).
//
// Regras:
//  - um capitulo conta como lido quando a pessoa o le seguido, do versiculo 1 ate ao fim;
//  - cada capitulo vale 0,2 pontos, uma so vez por pessoa, seja lido no ecra ou ouvido na chamada;
//  - os pontos sao sempre calculados aqui, a partir do que esta na base de dados.
const { consultar } = require('./bd');
const biblia = require('./biblia');
const { livroPorCodigo, nomeDoLivro } = require('./biblia-livros');
const { enviarTexto, tirarAcentos } = require('./sms');
const { t } = require('./textos');
const regras = require('./leitura-regras');

const SQL_TABELAS = [
  // Capitulos concluidos: a chave primaria garante que cada capitulo so pontua uma vez por pessoa
  `CREATE TABLE IF NOT EXISTS capitulos_lidos (
    contacto_id INT NOT NULL,
    livro CHAR(3) NOT NULL,
    capitulo SMALLINT NOT NULL,
    modalidade VARCHAR(10) NOT NULL DEFAULT 'ussd',
    decimos TINYINT NOT NULL DEFAULT 2,
    lido_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (contacto_id, livro, capitulo),
    KEY capitulos_lidos_quando (lido_em)
  )`,
  // Ate onde a pessoa ja leu, seguido e desde o versiculo 1, o capitulo em que esta
  `CREATE TABLE IF NOT EXISTS leitura_progresso (
    contacto_id INT PRIMARY KEY,
    livro CHAR(3) NOT NULL,
    capitulo SMALLINT NOT NULL,
    ate_vers SMALLINT NOT NULL,
    actualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  // Perguntas feitas no fim de cada capitulo e o que a pessoa respondeu
  `CREATE TABLE IF NOT EXISTS leitura_respostas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    contacto_id INT NOT NULL,
    livro CHAR(3) NOT NULL,
    capitulo SMALLINT NOT NULL,
    pergunta VARCHAR(255) NOT NULL,
    resposta VARCHAR(120) NOT NULL,
    certa TINYINT(1) NOT NULL,
    respondida_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY leitura_respostas_contacto (contacto_id)
  )`,
  // Conquistas desbloqueadas (pontos = o patamar: 5, 10, 25, 50 ou 100)
  `CREATE TABLE IF NOT EXISTS conquistas (
    contacto_id INT NOT NULL,
    pontos SMALLINT NOT NULL,
    desbloqueada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (contacto_id, pontos)
  )`,
];

async function prepararTabelas() {
  for (const sql of SQL_TABELAS) await consultar(sql);
}

// ------------------------------------------------------------ Acompanhar a leitura
// Chamado sempre que a pessoa ve (ou ouve) um pedaco: versiculos "de" a "ate" de um capitulo.
// So conta como leitura seguida se comecar no versiculo 1 ou continuar onde ia.
async function marcarProgresso(contactoId, { livro, cap, de, ate }) {
  if (de === 1) {
    await consultar(
      `INSERT INTO leitura_progresso (contacto_id, livro, capitulo, ate_vers) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         ate_vers = IF(livro = VALUES(livro) AND capitulo = VALUES(capitulo), GREATEST(ate_vers, VALUES(ate_vers)), VALUES(ate_vers)),
         livro = VALUES(livro), capitulo = VALUES(capitulo), actualizado_em = NOW()`,
      [contactoId, livro, cap, ate]
    );
    return;
  }
  await consultar(
    `UPDATE leitura_progresso SET ate_vers = GREATEST(ate_vers, ?), actualizado_em = NOW()
     WHERE contacto_id = ? AND livro = ? AND capitulo = ? AND ate_vers >= ?`,
    [ate, contactoId, livro, cap, de - 1]
  );
}

// Pontos e capitulos de uma pessoa
async function resumo(contactoId) {
  const linhas = await consultar('SELECT COUNT(*) AS capitulos, COALESCE(SUM(decimos), 0) AS decimos FROM capitulos_lidos WHERE contacto_id = ?', [
    contactoId,
  ]);
  return { capitulos: Number(linhas[0].capitulos), decimos: Number(linhas[0].decimos) };
}

// A pessoa chegou ao fim do capitulo. Se o leu todo e ainda nao tinha pontuado, ganha os pontos.
// Devolve { novo, ganho, decimos, capitulos, conquista } ("conquista" so se abriu uma agora),
// ou null se o capitulo nao foi lido seguido desde o inicio.
async function concluirCapitulo(contactoId, idioma, livro, cap, modalidade) {
  const lingua = await biblia.idiomaDoLivro(idioma, livro);
  const fim = await consultar('SELECT MAX(versiculo) AS ultimo FROM biblia_versiculos WHERE idioma = ? AND livro = ? AND capitulo = ?', [
    lingua,
    livro,
    cap,
  ]);
  const ultimo = Number(fim[0].ultimo);
  if (!ultimo) return null;

  const progresso = await consultar('SELECT ate_vers FROM leitura_progresso WHERE contacto_id = ? AND livro = ? AND capitulo = ?', [
    contactoId,
    livro,
    cap,
  ]);
  if (!progresso[0] || progresso[0].ate_vers < ultimo) return null;

  const antes = await resumo(contactoId);
  const gravado = await consultar('INSERT IGNORE INTO capitulos_lidos (contacto_id, livro, capitulo, modalidade, decimos) VALUES (?, ?, ?, ?, ?)', [
    contactoId,
    livro,
    cap,
    modalidade,
    regras.DECIMOS_POR_CAPITULO,
  ]);
  if (gravado.affectedRows === 0) return { novo: false, ganho: 0, ...antes, conquista: null };

  const depois = await resumo(contactoId);
  const novas = regras.conquistasNovas(antes.decimos, depois.decimos);
  for (const conquista of novas) {
    await consultar('INSERT IGNORE INTO conquistas (contacto_id, pontos) VALUES (?, ?)', [contactoId, conquista.pontos]);
  }
  return { novo: true, ganho: regras.DECIMOS_POR_CAPITULO, ...depois, conquista: novas[novas.length - 1] || null };
}

// SMS com a descoberta biblica, para a pessoa a guardar no telefone
function enviarDescoberta(contacto, conquista, idioma) {
  const mensagem = t(idioma, 'sms_conquista', {
    nome: regras.nomeDaConquista(conquista, idioma),
    texto: regras.descobertaDaConquista(conquista, idioma),
  });
  return enviarTexto(contacto, tirarAcentos(mensagem), 'biblia');
}

// Os patamares que a pessoa ja desbloqueou: [5, 10, ...]
async function conquistasDe(contactoId) {
  const linhas = await consultar('SELECT pontos FROM conquistas WHERE contacto_id = ? ORDER BY pontos', [contactoId]);
  return linhas.map((linha) => Number(linha.pontos));
}

// ---------------------------------------------------------------- Perguntas
// Versiculos do capitulo lido e alguns de outros livros (para as respostas erradas), ja prontos para o ecra
async function textosParaPerguntas(idioma, livro, cap) {
  const lingua = await biblia.idiomaDoLivro(idioma, livro);
  // As respostas erradas saem de outros capitulos do mesmo livro, para terem o mesmo tom;
  // so nos livros de um capitulo (ou muito curtos) se vai buscar a outros livros.
  const [doCapitulo, doLivro] = await Promise.all([
    consultar('SELECT texto FROM biblia_versiculos WHERE idioma = ? AND livro = ? AND capitulo = ? ORDER BY versiculo', [lingua, livro, cap]),
    consultar('SELECT texto FROM biblia_versiculos WHERE idioma = ? AND livro = ? AND capitulo <> ? ORDER BY RAND() LIMIT 8', [lingua, livro, cap]),
  ]);
  const deFora =
    doLivro.length >= 8
      ? doLivro
      : [...doLivro, ...(await consultar('SELECT texto FROM biblia_versiculos WHERE idioma = ? AND livro <> ? ORDER BY RAND() LIMIT 8', [lingua, livro]))];
  const limpar = (linha) => biblia.paraEcra(linha.texto, lingua);
  return { lingua, versos: doCapitulo.map(limpar), outros: deFora.map(limpar) };
}

// Uma ou duas perguntas sobre o capitulo, para o ecra: [{ tipo, frase?, opcoes, certa }]
async function perguntasDoCapitulo(idioma, livro, cap) {
  const { versos, outros } = await textosParaPerguntas(idioma, livro, cap);
  return [regras.perguntaFrase(versos, outros), regras.perguntaPalavra(versos, outros.slice(2))].filter(Boolean);
}

// Uma pergunta para a chamada (ou null)
async function perguntaParaVoz(idioma, livro, cap) {
  const { versos, outros } = await textosParaPerguntas(idioma, livro, cap);
  return regras.perguntaOuvida(versos, outros);
}

async function guardarResposta(contactoId, livro, cap, pergunta, resposta, certa) {
  await consultar('INSERT INTO leitura_respostas (contacto_id, livro, capitulo, pergunta, resposta, certa) VALUES (?, ?, ?, ?, ?, ?)', [
    contactoId,
    livro,
    cap,
    String(pergunta).slice(0, 255),
    String(resposta).slice(0, 120),
    certa ? 1 : 0,
  ]);
}

// "Joao 3", para ecras e SMS
function nomeDoCapitulo(livro, cap, idioma) {
  return `${biblia.paraEcra(nomeDoLivro(livroPorCodigo(livro), idioma), 'pt')} ${cap}`;
}

// ------------------------------------------------------------------ Ranking
const PERIODOS = {
  dia: 'AND cl.lido_em >= CURDATE()',
  semana: 'AND cl.lido_em >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)',
  mes: "AND cl.lido_em >= DATE_FORMAT(CURDATE(), '%Y-%m-01')",
  geral: '',
};
const DA_IGREJA = 'AND c.registado_por IN (SELECT id FROM membros WHERE igreja_id = ?)';

// Leitores por ordem de pontos no periodo. Em caso de empate, fica a frente quem chegou la primeiro.
// "igrejaId" limita aos membros dessa igreja. Devolve [{ id, nome, telefone, capitulos, decimos }].
async function ranking(periodo = 'geral', igrejaId = null, limite = 500) {
  if (!(periodo in PERIODOS)) throw new Error('Periodo invalido');
  const linhas = await consultar(
    `SELECT c.id, c.nome, c.telefone, COUNT(*) AS capitulos, SUM(cl.decimos) AS decimos, MAX(cl.lido_em) AS ultimo
     FROM capitulos_lidos cl JOIN contactos c ON c.id = cl.contacto_id
     WHERE c.estado = 'activo' ${PERIODOS[periodo]} ${igrejaId ? DA_IGREJA : ''}
     GROUP BY c.id, c.nome, c.telefone
     ORDER BY decimos DESC, ultimo ASC
     LIMIT ${Number(limite) || 500}`,
    igrejaId ? [igrejaId] : []
  );
  return linhas.map((linha) => ({ ...linha, capitulos: Number(linha.capitulos), decimos: Number(linha.decimos) }));
}

// A igreja de um membro (pela pessoa que o registou), ou null
async function igrejaDoContacto(contactoId) {
  const linhas = await consultar('SELECT m.igreja_id FROM contactos c JOIN membros m ON m.id = c.registado_por WHERE c.id = ?', [contactoId]);
  return linhas[0] ? linhas[0].igreja_id : null;
}

// Igrejas por ordem de pontos dos seus membros
async function rankingDeIgrejas(periodo = 'geral') {
  if (!(periodo in PERIODOS)) throw new Error('Periodo invalido');
  const linhas = await consultar(
    `SELECT i.id, i.nome, COUNT(*) AS capitulos, COUNT(DISTINCT cl.contacto_id) AS leitores, SUM(cl.decimos) AS decimos
     FROM capitulos_lidos cl
     JOIN contactos c ON c.id = cl.contacto_id
     JOIN membros m ON m.id = c.registado_por
     JOIN igrejas i ON i.id = m.igreja_id
     WHERE c.estado = 'activo' ${PERIODOS[periodo]}
     GROUP BY i.id, i.nome ORDER BY decimos DESC`
  );
  return linhas.map((linha) => ({ ...linha, capitulos: Number(linha.capitulos), leitores: Number(linha.leitores), decimos: Number(linha.decimos) }));
}

// Perguntas respondidas por cada pessoa: { [contacto_id]: { certas, total } }
async function respostasPorPessoa() {
  const linhas = await consultar('SELECT contacto_id, SUM(certa) AS certas, COUNT(*) AS total FROM leitura_respostas GROUP BY contacto_id');
  return Object.fromEntries(linhas.map((linha) => [linha.contacto_id, { certas: Number(linha.certas), total: Number(linha.total) }]));
}

module.exports = {
  ...regras,
  SQL_TABELAS,
  PERIODOS,
  prepararTabelas,
  marcarProgresso,
  resumo,
  concluirCapitulo,
  enviarDescoberta,
  conquistasDe,
  perguntasDoCapitulo,
  perguntaParaVoz,
  guardarResposta,
  nomeDoCapitulo,
  ranking,
  igrejaDoContacto,
  rankingDeIgrejas,
  respostasPorPessoa,
};
