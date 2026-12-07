// Rotas do painel e da equipa (/api). O painel web entra com o telefone e a senha da igreja
// (POST /api/entrar) e passa a usar o cabecalho x-passe; os scripts usam x-chave = CHAVE_EQUIPA.
const path = require('path');
const fs = require('fs/promises');
const express = require('express');
const multer = require('multer');
const { consultar } = require('./bd');
const { normalizarTelefone } = require('./telefone');
const { enviarBroadcast } = require('./sms');
const { MAX_MENSAGEM } = require('./sms-partes');
const config = require('./config');

const { IDIOMAS } = require('./textos');
const { interpretarReferencia } = require('./biblia-livros');
const claude = require('./claude');
const holyrics = require('./holyrics');
const agente = require('./agente');
const igrejas = require('./igrejas');
const palavra = require('./palavra');
const agenda = require('./agenda');
const leitura = require('./leitura');

const TIPOS_DE_AUDIO = ['fixo', 'pregacao', 'versiculo', 'biblia', 'quiz', 'cantico', 'outro'];

const rotas = express.Router();

// Gravacoes carregadas pelo painel: ficam em public/audios e sao tocadas nas chamadas.
// MP3 e WAV tocam em qualquer chamada; M4A, OGG e AAC (gravador do telemovel) tocam no telefone
// simulado, mas a operadora de voz so garante MP3 e WAV.
const PASTA_AUDIOS = path.join(__dirname, '..', 'public', 'audios');
const EXTENSOES_DE_AUDIO = ['.mp3', '.wav', '.m4a', '.ogg', '.aac'];
const MAX_AUDIO_MB = 25;
const upload = multer({
  storage: multer.diskStorage({
    destination: PASTA_AUDIOS,
    filename: (pedido, ficheiro, terminar) => terminar(null, `${Date.now()}${path.extname(ficheiro.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: MAX_AUDIO_MB * 1024 * 1024 },
  fileFilter: (pedido, ficheiro, terminar) => {
    if (EXTENSOES_DE_AUDIO.includes(path.extname(ficheiro.originalname).toLowerCase())) return terminar(null, true);
    terminar(new Error('Formato nao aceite. Envia a gravacao em MP3 ou WAV.'));
  },
});

// Recebe o ficheiro do campo "ficheiro" e responde com um erro claro se for grande demais ou de outro formato
function receberAudio(pedido, resposta, seguinte) {
  upload.single('ficheiro')(pedido, resposta, (erro) => {
    if (!erro) return seguinte();
    const grande = erro.code === 'LIMIT_FILE_SIZE';
    resposta.status(grande ? 413 : 400).json({ ok: false, erro: grande ? `A gravacao passa dos ${MAX_AUDIO_MB} MB` : erro.message });
  });
}

// Protecao: sem a chave certa, 401
// Como a chave pode ser curta (4 digitos), quem errar 5 vezes seguidas fica 1 minuto
// sem poder tentar, para nao se adivinhar por tentativas.
const MAX_ERROS = 5;
const BLOQUEIO_MS = 60 * 1000;
const erros = new Map(); // endereco -> { total, ate }

const bloqueado = (pedido) => {
  const registo = erros.get(pedido.ip);
  return Boolean(registo && registo.ate > Date.now());
};
const contarErro = (pedido) => {
  const registo = erros.get(pedido.ip);
  const total = (registo && registo.ate === 0 ? registo.total : 0) + 1;
  erros.set(pedido.ip, { total, ate: total >= MAX_ERROS ? Date.now() + BLOQUEIO_MS : 0 });
};
const MUITAS_TENTATIVAS = { ok: false, erro: 'Muitas tentativas erradas. Espera 1 minuto.' };

// Entrada do painel web: a igreja da o telefone e a senha e recebe um passe (cabecalho x-passe)
rotas.post('/entrar', async (pedido, resposta) => {
  if (bloqueado(pedido)) return resposta.status(429).json(MUITAS_TENTATIVAS);
  const { telefone, senha } = pedido.body || {};
  const igreja = await igrejas.entrar(telefone, senha);
  if (!igreja) {
    contarErro(pedido);
    return resposta.status(401).json({ ok: false, erro: 'Telefone ou senha errados' });
  }
  erros.delete(pedido.ip);
  resposta.json({ ok: true, dados: { passe: igrejas.criarPasse(igreja.id), igreja: igreja.nome } });
});

// Todas as outras rotas: passe de uma igreja (painel) ou a chave da equipa (scripts e testes)
// Cada igreja so ve os seus registos: os admins que criou e as pessoas que esses admins registaram.
// "pedido.ambito" e o id da igreja, ou null para quem ve tudo (super admin e chave da equipa).
rotas.use(async (pedido, resposta, seguinte) => {
  if (bloqueado(pedido)) return resposta.status(429).json(MUITAS_TENTATIVAS);
  const igrejaId = igrejas.lerPasse(pedido.get('x-passe'));
  const igreja = igrejaId ? await igrejas.procurar(igrejaId) : null;
  if (igreja) {
    pedido.igreja = igreja;
    pedido.ambito = igreja.super ? null : igreja.id;
    return seguinte();
  }
  if (pedido.get('x-passe')) return resposta.status(401).json({ ok: false, erro: 'A sessao terminou. Entra outra vez.' });
  if (pedido.get('x-chave') !== config.chaveEquipa) {
    contarErro(pedido);
    return resposta.status(401).json({ ok: false, erro: 'Chave x-chave em falta ou errada' });
  }
  pedido.equipa = true; // entrou com a chave da equipa (scripts e testes)
  pedido.ambito = null;
  erros.delete(pedido.ip);
  seguinte();
});

// Pedaco de SQL que limita os contactos (alias "c") aos da igreja de quem pede. Vazio = todos.
const DA_IGREJA = ' AND c.registado_por IN (SELECT id FROM membros WHERE igreja_id = ?)';
const filtro = (pedido) => (pedido.ambito ? { sql: DA_IGREJA, valores: [pedido.ambito] } : { sql: '', valores: [] });

// ---------- Numeros do painel ----------
rotas.get('/resumo', async (pedido, resposta) => {
  const f = filtro(pedido);
  const [linha] = await consultar(
    `SELECT (SELECT COUNT(*) FROM contactos c WHERE c.estado = 'activo'${f.sql}) AS pessoas,
            (SELECT COUNT(*) FROM membros WHERE activo = 1${pedido.ambito ? ' AND igreja_id = ?' : ''}) AS membros,
            (SELECT COUNT(*) FROM sms_enviados s JOIN contactos c ON c.id = s.contacto_id WHERE s.estado = 'enviado'${f.sql}) AS sms,
            (SELECT COUNT(*) FROM chamadas ch JOIN contactos c ON c.id = ch.contacto_id WHERE 1 = 1${f.sql}) AS chamadas`,
    [...f.valores, ...(pedido.ambito ? [pedido.ambito] : []), ...f.valores, ...f.valores]
  );
  const igreja = pedido.igreja || null;
  resposta.json({ ok: true, dados: { ...linha, agente: agente.configurado(), ia: Boolean(config.claude.chave), igreja: igreja ? igreja.nome : null, super: Boolean(igreja && igreja.super), palavraHora: config.palavraHora, chamadaRepetirMin: config.chamadaRepetirMin } });
});

// ---------- Contas das igrejas (so o super admin e a equipa) ----------
async function soSuper(pedido, resposta, seguinte) {
  const igreja = pedido.igreja;
  if (!pedido.equipa && !(igreja && igreja.super)) return resposta.status(403).json({ ok: false, erro: 'So o super admin gere as igrejas' });
  seguinte();
}

rotas.get('/igrejas', soSuper, async (pedido, resposta) => {
  resposta.json({ ok: true, dados: await igrejas.listar() });
});

// { "nome": "Igreja ...", "telefone": "841234567", "senha": "..." }  Se o telefone ja existir, muda o nome e a senha.
rotas.post('/igrejas', soSuper, async (pedido, resposta) => {
  const { nome, telefone, senha } = pedido.body || {};
  try {
    const numero = await igrejas.guardar(String(nome || '').trim(), telefone, senha);
    resposta.status(201).json({ ok: true, dados: { telefone: numero } });
  } catch (erro) {
    resposta.status(400).json({ ok: false, erro: erro.message });
  }
});

// { "activo": false } tira o acesso ao painel; a conta super nao se desactiva por aqui
rotas.patch('/igrejas/:id', soSuper, async (pedido, resposta) => {
  if (typeof pedido.body.activo !== 'boolean') return resposta.status(400).json({ ok: false, erro: 'Envia "activo": true ou false' });
  await consultar('UPDATE igrejas SET activo = ? WHERE id = ? AND super = 0', [pedido.body.activo ? 1 : 0, pedido.params.id]);
  resposta.json({ ok: true, dados: {} });
});

// ---------- Chamada verdadeira com o agente de voz (ElevenLabs + Twilio) ----------
// { "contacto_id": 3, "mensagem": "resumo do culto..." }  Sem mensagem, usa o ultimo resumo aprovado.
rotas.post('/agente/ligar', async (pedido, resposta) => {
  const f = filtro(pedido);
  const [contacto] = await consultar(
    `SELECT c.id, c.nome, c.telefone, c.idioma, c.estado, c.aceita_chamadas FROM contactos c WHERE c.id = ?${f.sql}`,
    [pedido.body.contacto_id, ...f.valores]
  );
  if (!contacto) return resposta.status(404).json({ ok: false, erro: 'Pessoa nao encontrada' });
  if (contacto.estado !== 'activo' || !contacto.aceita_chamadas) {
    return resposta.status(409).json({ ok: false, erro: 'Esta pessoa saiu do servico ou nao quer chamadas' });
  }

  let mensagem = (pedido.body.mensagem || '').trim();
  if (!mensagem) {
    const [resumo] = await consultar("SELECT guiao FROM conteudos WHERE tipo = 'resumo' AND estado = 'aprovado' ORDER BY id DESC LIMIT 1");
    mensagem = resumo ? resumo.guiao : '';
  }

  try {
    const chamada = await agente.ligarComAgente(contacto, mensagem);
    await consultar("INSERT INTO chamadas (contacto_id, origem, destino, sessao_at, estado) VALUES (?, 'campanha', 'agente', ?, 'pedida')", [
      contacto.id,
      chamada.chamada || chamada.conversa,
    ]);
    resposta.status(202).json({ ok: true, dados: chamada });
  } catch (erro) {
    resposta.status(502).json({ ok: false, erro: erro.message });
  }
});

// ---------- Holyrics: o que esta no ecra da igreja, pronto para enviar por SMS ----------
rotas.post('/holyrics/actual', async (pedido, resposta) => {
  const url = (pedido.body.url || '').trim();
  const token = (pedido.body.token || '').trim();
  if (!url || !token) return resposta.status(400).json({ ok: false, erro: 'Falta o endereco ou o token do Holyrics' });

  try {
    const apresentacao = await holyrics.apresentacaoActual(url, token);
    if (!apresentacao) return resposta.json({ ok: true, dados: null });
    resposta.json({ ok: true, dados: { ...apresentacao, sms: await holyrics.sugerirSms(apresentacao) } });
  } catch (erro) {
    resposta.status(502).json({ ok: false, erro: `Nao foi possivel falar com o Holyrics: ${erro.message}` });
  }
});

// ---------- Membros ----------
rotas.post('/membros', async (pedido, resposta) => {
  const nome = (pedido.body.nome || '').trim();
  const telefone = normalizarTelefone(pedido.body.telefone);

  if (nome.length < 2) return resposta.status(400).json({ ok: false, erro: 'Nome invalido' });
  if (!telefone) return resposta.status(400).json({ ok: false, erro: 'Telefone invalido' });

  const existe = await consultar('SELECT id FROM membros WHERE telefone = ?', [telefone]);
  if (existe.length > 0) return resposta.status(409).json({ ok: false, erro: 'Ja existe um membro com este telefone' });

  // O admin fica a pertencer a igreja que o criou: as pessoas que ele registar sao dessa igreja
  const resultado = await consultar('INSERT INTO membros (nome, telefone, igreja_id) VALUES (?, ?, ?)', [nome, telefone, pedido.ambito]);
  resposta.status(201).json({ ok: true, dados: { id: resultado.insertId, nome, telefone } });
});

rotas.get('/membros', async (pedido, resposta) => {
  const membros = pedido.ambito
    ? await consultar('SELECT * FROM membros WHERE igreja_id = ? ORDER BY nome', [pedido.ambito])
    : await consultar('SELECT m.*, i.nome AS igreja FROM membros m LEFT JOIN igrejas i ON i.id = m.igreja_id ORDER BY m.nome');
  resposta.json({ ok: true, dados: membros });
});

rotas.patch('/membros/:id', async (pedido, resposta) => {
  if (typeof pedido.body.activo !== 'boolean') {
    return resposta.status(400).json({ ok: false, erro: 'Envia { "activo": true } ou false' });
  }
  await consultar(`UPDATE membros SET activo = ? WHERE id = ?${pedido.ambito ? ' AND igreja_id = ?' : ''}`, [
    pedido.body.activo ? 1 : 0,
    pedido.params.id,
    ...(pedido.ambito ? [pedido.ambito] : []),
  ]);
  resposta.json({ ok: true });
});

// ---------- Contactos ----------
rotas.get('/contactos', async (pedido, resposta) => {
  const f = filtro(pedido);
  const contactos = await consultar(
    `SELECT c.*, m.nome AS registado_por_nome
     FROM contactos c LEFT JOIN membros m ON m.id = c.registado_por
     WHERE 1 = 1${f.sql}
     ORDER BY c.criado_em DESC`,
    f.valores
  );
  resposta.json({ ok: true, dados: contactos });
});

// ---------- A Palavra de hoje, pronta para enviar a todos ----------
rotas.get('/versiculo-do-dia', async (pedido, resposta) => {
  const sms = await palavra.textoDeHoje();
  if (!sms) return resposta.status(404).json({ ok: false, erro: 'A Biblia ainda nao foi carregada' });
  resposta.json({ ok: true, dados: { sms } });
});

// ---------- Broadcast de SMS ----------
rotas.post('/broadcast', async (pedido, resposta) => {
  const mensagem = (pedido.body.mensagem || '').trim();
  if (!mensagem) return resposta.status(400).json({ ok: false, erro: 'A mensagem e obrigatoria' });
  // Ate 160 caracteres sai num SMS; mais do que isso sai em varios SMS numerados (1/3, 2/3...)
  if (mensagem.length > MAX_MENSAGEM) return resposta.status(400).json({ ok: false, erro: `Maximo ${MAX_MENSAGEM} caracteres` });

  // Opcional: "contacto_ids": [3, 8] envia so a esses membros. Sem isso, vai para todos os activos.
  let ids = null;
  if (pedido.body.contacto_ids !== undefined) {
    const lista = Array.isArray(pedido.body.contacto_ids) ? pedido.body.contacto_ids : [];
    ids = [...new Set(lista.map(Number).filter((id) => Number.isInteger(id) && id > 0))];
    if (ids.length === 0) return resposta.status(400).json({ ok: false, erro: 'Escolhe pelo menos um membro' });
  }

  // "tipo": broadcast (aviso da igreja, por omissao), resumo (resumo da pregacao) ou palavra (Palavra do dia)
  const resumo = await enviarBroadcast(mensagem, ids, pedido.ambito, pedido.body.tipo);
  resposta.json({ ok: true, dados: resumo });
});

// ---------- Actividade: SMS e chamadas por dia, nos ultimos 7 dias ----------
rotas.get('/actividade', async (pedido, resposta) => {
  const f = filtro(pedido);
  const sms = await consultar(
    `SELECT DATE_FORMAT(s.enviado_em, '%Y-%m-%d') AS dia, COUNT(*) AS total FROM sms_enviados s
     JOIN contactos c ON c.id = s.contacto_id
     WHERE s.enviado_em >= CURDATE() - INTERVAL 6 DAY${f.sql} GROUP BY dia`,
    f.valores
  );
  const chamadas = await consultar(
    `SELECT DATE_FORMAT(ch.criado_em, '%Y-%m-%d') AS dia, COUNT(*) AS total FROM chamadas ch
     JOIN contactos c ON c.id = ch.contacto_id
     WHERE ch.criado_em >= CURDATE() - INTERVAL 6 DAY${f.sql} GROUP BY dia`,
    f.valores
  );
  const porDia = (linhas) => Object.fromEntries(linhas.map((linha) => [linha.dia, Number(linha.total)]));
  resposta.json({ ok: true, dados: { sms: porDia(sms), chamadas: porDia(chamadas) } });
});

// ---------- Leitura biblica: ranking de leitores, pontos, conquistas e perguntas ----------
// /api/leitura?periodo=dia|semana|mes|geral  Cada igreja ve os seus membros; o super admin ve todos
// e ainda o ranking por igreja.
rotas.get('/leitura', async (pedido, resposta) => {
  const periodo = String(pedido.query.periodo || 'geral');
  if (!(periodo in leitura.PERIODOS)) return resposta.status(400).json({ ok: false, erro: 'Periodo invalido' });

  const [lista, geral, respostas] = await Promise.all([
    leitura.ranking(periodo, pedido.ambito),
    leitura.ranking('geral', pedido.ambito),
    leitura.respostasPorPessoa(),
  ]);
  const totalDe = Object.fromEntries(geral.map((leitor) => [leitor.id, leitor.decimos]));
  const leitores = lista.map((leitor, i) => {
    const conquista = leitura.conquistaActual(totalDe[leitor.id] || 0);
    return {
      lugar: i + 1,
      id: leitor.id,
      nome: leitor.nome,
      telefone: leitor.telefone,
      capitulos: leitor.capitulos,
      pontos: leitor.decimos / 10,
      pontosTotais: (totalDe[leitor.id] || 0) / 10,
      conquista: conquista ? leitura.nomeDaConquista(conquista, 'pt') : null,
      respostas: respostas[leitor.id] || { certas: 0, total: 0 },
    };
  });
  const igrejasDoPeriodo = pedido.ambito ? [] : (await leitura.rankingDeIgrejas(periodo)).map((igreja) => ({ ...igreja, pontos: igreja.decimos / 10 }));

  resposta.json({
    ok: true,
    dados: {
      periodo,
      leitores,
      igrejas: igrejasDoPeriodo,
      totais: { leitores: leitores.length, capitulos: leitores.reduce((soma, leitor) => soma + leitor.capitulos, 0) },
      conquistas: leitura.CONQUISTAS.map((conquista) => ({ pontos: conquista.pontos, nome: leitura.nomeDaConquista(conquista, 'pt'), descoberta: leitura.descobertaDaConquista(conquista, 'pt') })),
    },
  });
});

// ---------- Mensagens enviadas ----------
// As mais recentes primeiro. Um envio para varias pessoas no mesmo minuto conta como uma so linha.
rotas.get('/sms', async (pedido, resposta) => {
  const linhas = await consultar(
    `SELECT s.mensagem, s.tipo, MAX(s.enviado_em) AS enviado_em, COUNT(*) AS total,
            SUM(s.estado = 'enviado') AS enviados, MIN(c.nome) AS nome
     FROM sms_enviados s
     JOIN contactos c ON c.id = s.contacto_id
     WHERE 1 = 1${filtro(pedido).sql}
     GROUP BY s.mensagem, s.tipo, DATE(s.enviado_em), HOUR(s.enviado_em), MINUTE(s.enviado_em)
     ORDER BY enviado_em DESC
     LIMIT 100`,
    filtro(pedido).valores
  );
  resposta.json({ ok: true, dados: linhas.map((linha) => ({ ...linha, total: Number(linha.total), enviados: Number(linha.enviados) })) });
});

// ---------- Gravacoes da igreja (pregacoes, avisos, canticos) ----------
// Cada igreja carrega e ve as suas gravacoes. A equipa e o super admin veem todas.
const DO_DONO = (pedido) => (pedido.ambito ? { sql: ' AND igreja_id = ?', valores: [pedido.ambito] } : { sql: '', valores: [] });

// Uma gravacao carregada pelo painel (sem chave) que quem pede pode usar
async function gravacaoDe(pedido, id) {
  const dono = DO_DONO(pedido);
  const [audio] = await consultar(`SELECT * FROM audios WHERE id = ? AND chave IS NULL${dono.sql}`, [id, ...dono.valores]);
  return audio || null;
}

// form-data: "ficheiro" (a gravacao) e "titulo". Opcionais: "tipo" e "idioma".
// So a equipa pode enviar "chave": liga a gravacao a um conteudo do servico
// (ex.: chave "fixo-menu" e idioma "sena" = o menu falado, gravado por um falante de sena).
rotas.post('/audios', receberAudio, async (pedido, resposta) => {
  const titulo = (pedido.body.titulo || '').trim().slice(0, 150);
  if (!pedido.file) return resposta.status(400).json({ ok: false, erro: 'Escolhe a gravacao a enviar' });
  if (!titulo) {
    await fs.unlink(pedido.file.path).catch(() => {});
    return resposta.status(400).json({ ok: false, erro: 'O titulo e obrigatorio' });
  }

  const chave = pedido.ambito ? null : (pedido.body.chave || '').trim() || null;
  const idioma = IDIOMAS.includes(pedido.body.idioma) ? pedido.body.idioma : 'pt';
  const tipo = TIPOS_DE_AUDIO.includes(pedido.body.tipo) ? pedido.body.tipo : chave && chave.startsWith('fixo-') ? 'fixo' : 'outro';

  if (chave) await consultar('DELETE FROM audios WHERE chave = ? AND idioma = ?', [chave, idioma]);
  const resultado = await consultar('INSERT INTO audios (titulo, ficheiro, chave, idioma, tipo, igreja_id) VALUES (?, ?, ?, ?, ?, ?)', [
    titulo,
    pedido.file.filename,
    chave,
    idioma,
    tipo,
    pedido.ambito,
  ]);
  resposta.status(201).json({
    ok: true,
    dados: { id: resultado.insertId, titulo, chave, idioma, tipo, url: `/audios/${pedido.file.filename}` },
  });
});

// As gravacoes carregadas pelo painel, com quantas pessoas ja as ouviram numa chamada.
// ?todos=1 (so a equipa e o super admin) junta os audios que o servico gerou (menus, Biblia, quiz).
rotas.get('/audios', async (pedido, resposta) => {
  const dono = DO_DONO(pedido);
  const tudo = !pedido.ambito && pedido.query.todos === '1';
  const audios = await consultar(
    `SELECT a.*, (SELECT COUNT(DISTINCT ch.contacto_id) FROM chamadas ch WHERE ch.audio_id = a.id AND ch.estado = 'atendida') AS ouviram
     FROM audios a WHERE ${tudo ? '1 = 1' : 'a.chave IS NULL'}${dono.sql.replace('igreja_id', 'a.igreja_id')} ORDER BY a.id DESC LIMIT 200`,
    dono.valores
  );
  resposta.json({ ok: true, dados: audios.map((audio) => ({ ...audio, ouviram: Number(audio.ouviram), url: `/audios/${audio.ficheiro}` })) });
});

rotas.delete('/audios/:id', async (pedido, resposta) => {
  const audio = await gravacaoDe(pedido, pedido.params.id);
  if (!audio) return resposta.status(404).json({ ok: false, erro: 'Gravacao nao encontrada' });

  await agenda.cancelarDestino(`audio:${audio.id}`); // o que estava agendado com ela ja nao pode tocar
  await consultar('UPDATE chamadas SET audio_id = NULL WHERE audio_id = ?', [audio.id]);
  await consultar('DELETE FROM audios WHERE id = ?', [audio.id]);
  await fs.unlink(path.join(PASTA_AUDIOS, path.basename(audio.ficheiro))).catch(() => {});
  resposta.json({ ok: true, dados: {} });
});

// ---------- Chamadas ----------
// { "audio_id": 4 } liga agora, em fila, a todos os membros da igreja com essa gravacao.
// (E o mesmo que POST /api/agenda com "destino": "audio:4".)
rotas.post('/chamadas', async (pedido, resposta) => {
  const audio = await gravacaoDe(pedido, pedido.body.audio_id);
  if (!audio) return resposta.status(404).json({ ok: false, erro: 'Gravacao nao encontrada' });
  if (config.modoVoz === 'real' && !config.atNumeroVoz) return resposta.status(500).json({ ok: false, erro: 'Falta AT_NUMERO_VOZ no .env' });

  await agenda.agendar(null, `audio:${audio.id}`, null, pedido.ambito);
  resposta.status(202).json({ ok: true, mensagem: 'Chamadas a caminho. Ve o resultado em GET /api/chamadas', dados: {} });
});

// As ultimas chamadas e o que aconteceu a cada uma
rotas.get('/chamadas', async (pedido, resposta) => {
  const f = filtro(pedido);
  const chamadas = await consultar(
    `SELECT ch.id, ch.estado, ch.origem, ch.destino, ch.duracao_seg, ch.criado_em, c.nome, c.telefone, a.titulo AS audio
     FROM chamadas ch
     JOIN contactos c ON c.id = ch.contacto_id
     LEFT JOIN audios a ON a.id = ch.audio_id
     WHERE 1 = 1${f.sql}
     ORDER BY ch.id DESC LIMIT 200`,
    f.valores
  );
  resposta.json({ ok: true, dados: chamadas });
});

// ---------- Chamadas agendadas ----------
rotas.get('/agenda', async (pedido, resposta) => {
  resposta.json({ ok: true, dados: await agenda.listar(pedido.ambito) });
});

// { "destino": "versiculo", "quando": "2026-12-06T14:30", "contacto_ids": [3, 8], "repetir": "diario" }
// "destino": menu, versiculo, resumo, quiz, biblia, "audio:4" (uma gravacao) ou "resumo:7" (um resumo aprovado).
// "repetir": nunca (por omissao), diario ou semanal.
// Sem "quando" liga agora; sem "contacto_ids" liga para todos os membros que aceitam chamadas.
rotas.post('/agenda', async (pedido, resposta) => {
  const { destino, quando, contacto_ids: lista, repetir } = pedido.body || {};
  const ids = Array.isArray(lista) ? [...new Set(lista.map(Number).filter((id) => Number.isInteger(id) && id > 0))] : null;
  if (Array.isArray(lista) && ids.length === 0) return resposta.status(400).json({ ok: false, erro: 'Escolhe pelo menos um membro' });

  // Uma gravacao ou um resumo em particular: tem de existir e ser de quem agenda
  const [tipo, alvo] = String(destino || '').split(':');
  if (tipo === 'audio' && alvo && !(await gravacaoDe(pedido, alvo))) return resposta.status(404).json({ ok: false, erro: 'Gravacao nao encontrada' });
  if (tipo === 'resumo' && alvo) {
    const resumo = await conteudoDe(pedido, alvo);
    if (!resumo || resumo.tipo !== 'resumo') return resposta.status(404).json({ ok: false, erro: 'Resumo nao encontrado' });
    if (resumo.estado !== 'aprovado' || !resumo.guiao) return resposta.status(409).json({ ok: false, erro: 'Aprova o resumo (com o texto para a chamada) antes de ligar' });
  }
  try {
    await agenda.agendar(quando, destino, ids, pedido.ambito, repetir || 'nunca');
    resposta.status(201).json({ ok: true, dados: {} });
  } catch (erro) {
    resposta.status(400).json({ ok: false, erro: erro.message });
  }
});

rotas.delete('/agenda/:id', async (pedido, resposta) => {
  if (!(await agenda.cancelar(pedido.params.id, pedido.ambito))) return resposta.status(404).json({ ok: false, erro: 'Essa chamada ja foi feita ou cancelada' });
  resposta.json({ ok: true, dados: {} });
});

// ---------- Conteudos gerados (resumo do culto e versiculo do dia) ----------
// Tudo o que o Claude escreve nasce como rascunho. So o que for aprovado chega as pessoas.

// Um conteudo que quem pede pode ver e mudar (cada igreja so os seus)
async function conteudoDe(pedido, id) {
  const dono = DO_DONO(pedido);
  const [conteudo] = await consultar(`SELECT * FROM conteudos WHERE id = ?${dono.sql}`, [id, ...dono.valores]);
  return conteudo || null;
}

// Resumo do culto: rascunho com o SMS e o guiao (o texto que se ouve na chamada).
//   { "notas": "..." }           o Claude escreve o SMS e o guiao a partir das notas do culto
//   { "sms": "...", "guiao": "..." }  escrito a mao pela igreja (pelo menos um dos dois)
rotas.post('/conteudos/resumo', async (pedido, resposta) => {
  const notas = (pedido.body.notas || '').trim();
  const idioma = IDIOMAS.includes(pedido.body.idioma) ? pedido.body.idioma : 'pt';
  let sms = (pedido.body.sms || '').trim();
  let guiao = (pedido.body.guiao || '').trim();

  if (!sms && !guiao) {
    if (notas.length < 20) return resposta.status(400).json({ ok: false, erro: 'Escreve as notas do culto (ou o SMS e o texto da chamada)' });
    try {
      ({ sms, guiao } = await claude.gerarResumo(notas, idioma));
    } catch (erro) {
      return resposta.status(502).json({ ok: false, erro: `Nao foi possivel gerar o resumo: ${erro.message}` });
    }
  }
  if (sms.length > MAX_MENSAGEM) return resposta.status(400).json({ ok: false, erro: `O SMS tem no maximo ${MAX_MENSAGEM} caracteres` });

  const resultado = await consultar("INSERT INTO conteudos (tipo, idioma, dia, sms, guiao, igreja_id) VALUES ('resumo', ?, CURDATE(), ?, ?, ?)", [
    idioma,
    sms || null,
    guiao || null,
    pedido.ambito,
  ]);
  resposta.status(201).json({ ok: true, dados: { id: resultado.insertId, estado: 'rascunho', idioma, sms, guiao } });
});

// Versiculo do dia escolhido pela equipa, com reflexao escrita a mao ou gerada
rotas.post('/conteudos/versiculo', async (pedido, resposta) => {
  const referencia = interpretarReferencia(pedido.body.referencia);
  const idioma = IDIOMAS.includes(pedido.body.idioma) ? pedido.body.idioma : 'pt';
  if (!referencia) return resposta.status(400).json({ ok: false, erro: 'Referencia invalida. Exemplo: "Joao 3 16"' });

  const linhas = await consultar(
    "SELECT texto FROM biblia_versiculos WHERE idioma = 'pt' AND livro = ? AND capitulo = ? AND versiculo = ?",
    [referencia.livro.codigo, referencia.cap, referencia.vers]
  );
  if (!linhas[0]) return resposta.status(404).json({ ok: false, erro: 'Versiculo nao encontrado na Biblia carregada' });

  const textoRef = `${referencia.livro.nomes.pt} ${referencia.cap}:${referencia.vers}`;
  let reflexao = (pedido.body.reflexao || '').trim();
  if (!reflexao && pedido.body.gerar_reflexao) {
    try {
      reflexao = await claude.gerarReflexao(textoRef, linhas[0].texto, idioma);
    } catch (erro) {
      return resposta.status(502).json({ ok: false, erro: `Nao foi possivel gerar a reflexao: ${erro.message}` });
    }
  }

  const dia = /^\d{4}-\d{2}-\d{2}$/.test(pedido.body.dia || '') ? pedido.body.dia : new Date().toISOString().slice(0, 10);
  const resultado = await consultar("INSERT INTO conteudos (tipo, idioma, dia, referencia, guiao, igreja_id) VALUES ('versiculo', ?, ?, ?, ?, ?)", [
    idioma,
    dia,
    `${referencia.livro.codigo} ${referencia.cap} ${referencia.vers}`,
    reflexao || null,
    pedido.ambito,
  ]);
  resposta.status(201).json({
    ok: true,
    dados: { id: resultado.insertId, estado: 'rascunho', dia, referencia: textoRef, texto: linhas[0].texto, reflexao },
  });
});

rotas.get('/conteudos', async (pedido, resposta) => {
  // ?tipo=resumo ou versiculo. Cada igreja ve so os seus.
  const dono = DO_DONO(pedido);
  const tipo = ['resumo', 'versiculo'].includes(pedido.query.tipo) ? pedido.query.tipo : null;
  const conteudos = await consultar(
    `SELECT * FROM conteudos WHERE 1 = 1${tipo ? ' AND tipo = ?' : ''}${dono.sql} ORDER BY id DESC LIMIT 100`,
    [...(tipo ? [tipo] : []), ...dono.valores]
  );
  resposta.json({ ok: true, dados: conteudos });
});

// Aprovar (ou voltar a rascunho) e corrigir o texto antes de aprovar
rotas.patch('/conteudos/:id', async (pedido, resposta) => {
  const { estado, sms, guiao } = pedido.body;
  const conteudo = await conteudoDe(pedido, pedido.params.id);
  if (!conteudo) return resposta.status(404).json({ ok: false, erro: 'Conteudo nao encontrado' });
  const campos = [];
  const valores = [];

  if (estado !== undefined) {
    if (!['rascunho', 'aprovado'].includes(estado)) return resposta.status(400).json({ ok: false, erro: 'estado: rascunho ou aprovado' });
    campos.push('estado = ?');
    valores.push(estado);
  }
  if (sms !== undefined) {
    if (String(sms).length > MAX_MENSAGEM) return resposta.status(400).json({ ok: false, erro: `O SMS tem no maximo ${MAX_MENSAGEM} caracteres` });
    campos.push('sms = ?');
    valores.push(sms);
  }
  if (guiao !== undefined) {
    campos.push('guiao = ?');
    valores.push(guiao);
  }
  if (campos.length === 0) return resposta.status(400).json({ ok: false, erro: 'Envia estado, sms ou guiao' });

  await consultar(`UPDATE conteudos SET ${campos.join(', ')} WHERE id = ?`, [...valores, conteudo.id]);
  // O texto mudou: o audio antigo deixa de servir e e gerado de novo na proxima chamada
  if (guiao !== undefined) await consultar('DELETE FROM audios WHERE chave = ?', [`resumo-${conteudo.id}`]);
  resposta.json({ ok: true, dados: {} });
});

// Traduz um resumo para os outros idiomas (ingles, sena e ndau). Cada traducao nasce em rascunho,
// ligada ao resumo de onde veio, e so sai depois de alguem a ler e aprovar.
rotas.post('/conteudos/:id/traduzir', async (pedido, resposta) => {
  const original = await conteudoDe(pedido, pedido.params.id);
  if (!original || original.tipo !== 'resumo' || original.origem_id) return resposta.status(404).json({ ok: false, erro: 'Resumo nao encontrado' });

  const feitas = (await consultar('SELECT idioma FROM conteudos WHERE origem_id = ?', [original.id])).map((linha) => linha.idioma);
  const emFalta = IDIOMAS.filter((idioma) => idioma !== original.idioma && !feitas.includes(idioma));
  const criadas = [];
  try {
    for (const idioma of emFalta) {
      const { sms, guiao } = await claude.traduzirResumo(original.sms, original.guiao, idioma);
      await consultar("INSERT INTO conteudos (tipo, idioma, dia, sms, guiao, igreja_id, origem_id) VALUES ('resumo', ?, ?, ?, ?, ?, ?)", [
        idioma, original.dia, sms || null, guiao || null, original.igreja_id, original.id,
      ]);
      criadas.push(idioma);
    }
  } catch (erro) {
    return resposta.status(502).json({ ok: false, erro: `Nao foi possivel traduzir: ${erro.message}` });
  }
  resposta.status(201).json({ ok: true, dados: { criadas } });
});

// Envia o resumo por SMS: cada pessoa recebe-o no seu idioma se houver traducao aprovada; senao, o original.
rotas.post('/conteudos/:id/enviar', async (pedido, resposta) => {
  const original = await conteudoDe(pedido, pedido.params.id);
  if (!original || original.tipo !== 'resumo') return resposta.status(404).json({ ok: false, erro: 'Resumo nao encontrado' });
  if (original.estado !== 'aprovado' || !original.sms) return resposta.status(409).json({ ok: false, erro: 'Aprova o resumo (com o SMS escrito) antes de enviar' });

  const traducoes = await consultar("SELECT idioma, sms FROM conteudos WHERE origem_id = ? AND estado = 'aprovado' AND sms IS NOT NULL AND sms <> ''", [original.id]);
  const f = filtro(pedido);
  const pessoas = await consultar(`SELECT c.id, c.idioma FROM contactos c WHERE c.estado = 'activo' AND c.aceita_resumos = 1${f.sql}`, f.valores);
  const totais = { total: 0, enviados: 0, falhados: 0, idiomas: {} };
  const grupos = [...traducoes.map((t) => ({ idioma: t.idioma, sms: t.sms, ids: pessoas.filter((p) => p.idioma === t.idioma).map((p) => p.id) }))];
  const comTraducao = new Set(grupos.flatMap((grupo) => grupo.ids));
  grupos.push({ idioma: original.idioma, sms: original.sms, ids: pessoas.filter((p) => !comTraducao.has(p.id)).map((p) => p.id) });

  for (const grupo of grupos.filter((g) => g.ids.length)) {
    const feito = await enviarBroadcast(grupo.sms, grupo.ids, pedido.ambito, 'resumo');
    totais.total += feito.total; totais.enviados += feito.enviados; totais.falhados += feito.falhados;
    totais.idiomas[grupo.idioma] = (totais.idiomas[grupo.idioma] || 0) + feito.enviados;
  }
  resposta.json({ ok: true, dados: totais });
});

rotas.delete('/conteudos/:id', async (pedido, resposta) => {
  const conteudo = await conteudoDe(pedido, pedido.params.id);
  if (!conteudo) return resposta.status(404).json({ ok: false, erro: 'Conteudo nao encontrado' });
  await agenda.cancelarDestino(`resumo:${conteudo.id}`);
  await consultar('DELETE FROM audios WHERE chave = ?', [`resumo-${conteudo.id}`]);
  // As traducoes de um resumo saem com ele
  const traducoes = await consultar('SELECT id FROM conteudos WHERE origem_id = ?', [conteudo.id]);
  for (const traducao of traducoes) await consultar('DELETE FROM audios WHERE chave = ?', [`resumo-${traducao.id}`]);
  await consultar('DELETE FROM conteudos WHERE origem_id = ?', [conteudo.id]);
  await consultar('DELETE FROM conteudos WHERE id = ?', [conteudo.id]);
  resposta.json({ ok: true, dados: {} });
});

// ---------- Desafio biblico ----------
rotas.get('/quiz', async (pedido, resposta) => {
  const perguntas = await consultar('SELECT * FROM quiz_perguntas ORDER BY id DESC');
  resposta.json({ ok: true, dados: perguntas });
});

// Pede perguntas novas ao Claude; ficam em rascunho ate alguem as aprovar
rotas.post('/quiz/gerar', async (pedido, resposta) => {
  const quantidade = Math.min(Math.max(Number(pedido.body.quantidade) || 5, 1), 20);
  const idioma = IDIOMAS.includes(pedido.body.idioma) ? pedido.body.idioma : 'pt';

  let perguntas;
  try {
    perguntas = await claude.gerarPerguntas(quantidade, pedido.body.tema, idioma);
  } catch (erro) {
    return resposta.status(502).json({ ok: false, erro: `Nao foi possivel gerar perguntas: ${erro.message}` });
  }

  for (const p of perguntas) {
    const resultado = await consultar(
      'INSERT INTO quiz_perguntas (idioma, pergunta, opcao_a, opcao_b, opcao_c, certa, referencia) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [idioma, p.pergunta, p.opcao_a, p.opcao_b, p.opcao_c, p.certa, p.referencia]
    );
    p.id = resultado.insertId;
  }
  resposta.status(201).json({ ok: true, dados: perguntas });
});

rotas.patch('/quiz/:id', async (pedido, resposta) => {
  if (!['rascunho', 'aprovado'].includes(pedido.body.estado)) {
    return resposta.status(400).json({ ok: false, erro: 'Envia { "estado": "aprovado" } ou "rascunho"' });
  }
  await consultar('UPDATE quiz_perguntas SET estado = ? WHERE id = ?', [pedido.body.estado, pedido.params.id]);
  resposta.json({ ok: true });
});

module.exports = rotas;
