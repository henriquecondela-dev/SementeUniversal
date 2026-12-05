// Rotas da equipa (/api). Todas exigem o cabecalho x-chave com o valor de CHAVE_EQUIPA.
const path = require('path');
const express = require('express');
const multer = require('multer');
const { consultar } = require('./bd');
const { normalizarTelefone } = require('./telefone');
const { enviarBroadcast, tirarAcentos, LIMITE_BROADCAST } = require('./sms');
const { ligarParaTodos } = require('./voz');
const config = require('./config');

const rotas = express.Router();

// Upload dos MP3 para public/audios (maximo 5 MB)
const upload = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, '..', 'public', 'audios'),
    filename: (pedido, ficheiro, terminar) => terminar(null, `${Date.now()}.mp3`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// Protecao: sem a chave certa, 401
rotas.use((pedido, resposta, seguinte) => {
  if (pedido.get('x-chave') !== config.chaveEquipa) {
    return resposta.status(401).json({ ok: false, erro: 'Chave x-chave em falta ou errada' });
  }
  seguinte();
});

// ---------- Membros ----------
rotas.post('/membros', async (pedido, resposta) => {
  const nome = (pedido.body.nome || '').trim();
  const telefone = normalizarTelefone(pedido.body.telefone);

  if (nome.length < 2) return resposta.status(400).json({ ok: false, erro: 'Nome invalido' });
  if (!telefone) return resposta.status(400).json({ ok: false, erro: 'Telefone invalido' });

  const existe = await consultar('SELECT id FROM membros WHERE telefone = ?', [telefone]);
  if (existe.length > 0) return resposta.status(409).json({ ok: false, erro: 'Ja existe um membro com este telefone' });

  const resultado = await consultar('INSERT INTO membros (nome, telefone) VALUES (?, ?)', [nome, telefone]);
  resposta.status(201).json({ ok: true, dados: { id: resultado.insertId, nome, telefone } });
});

rotas.get('/membros', async (pedido, resposta) => {
  const membros = await consultar('SELECT * FROM membros ORDER BY nome');
  resposta.json({ ok: true, dados: membros });
});

rotas.patch('/membros/:id', async (pedido, resposta) => {
  if (typeof pedido.body.activo !== 'boolean') {
    return resposta.status(400).json({ ok: false, erro: 'Envia { "activo": true } ou false' });
  }
  await consultar('UPDATE membros SET activo = ? WHERE id = ?', [pedido.body.activo ? 1 : 0, pedido.params.id]);
  resposta.json({ ok: true });
});

// ---------- Contactos ----------
rotas.get('/contactos', async (pedido, resposta) => {
  const contactos = await consultar(
    `SELECT c.*, m.nome AS registado_por_nome
     FROM contactos c JOIN membros m ON m.id = c.registado_por
     ORDER BY c.criado_em DESC`
  );
  resposta.json({ ok: true, dados: contactos });
});

// ---------- Pedidos de oracao (feitos no USSD) ----------
rotas.get('/pedidos-oracao', async (pedido, resposta) => {
  const pedidos = await consultar('SELECT * FROM pedidos_oracao ORDER BY criado_em DESC, id DESC');
  resposta.json({ ok: true, dados: pedidos });
});

// ---------- Resumo para a equipa (so leitura) ----------
rotas.get('/resumo', async (pedido, resposta) => {
  const contar = async (sql) => {
    const totais = {};
    for (const linha of await consultar(sql)) totais[linha.estado] = Number(linha.total);
    return totais;
  };
  const membros = await consultar('SELECT COUNT(*) AS total FROM membros WHERE activo = 1');
  const contactos = await contar('SELECT estado, COUNT(*) AS total FROM contactos GROUP BY estado');
  const oracoes = await contar('SELECT estado, COUNT(*) AS total FROM pedidos_oracao GROUP BY estado');
  const sms = await contar('SELECT estado, COUNT(*) AS total FROM sms_enviados GROUP BY estado');

  resposta.json({
    ok: true,
    dados: {
      membros_activos: Number(membros[0].total),
      contactos_activos: contactos.activo || 0,
      contactos_que_sairam: contactos.inactivo || 0,
      pedidos_oracao: { por_atender: oracoes.novo || 0, atendidos: oracoes.atendido || 0 },
      sms: { enviados: sms.enviado || 0, falhados: sms.falhou || 0 },
    },
  });
});

// ---------- Broadcast de SMS ----------
rotas.post('/broadcast', async (pedido, resposta) => {
  const mensagem = tirarAcentos(String(pedido.body.mensagem || '')).trim();
  if (!mensagem) return resposta.status(400).json({ ok: false, erro: 'A mensagem e obrigatoria' });
  // Emojis e outros simbolos fazem o limite do SMS cair para 70
  if (/[^\n\x20-\x7E]/.test(mensagem)) {
    return resposta.status(400).json({ ok: false, erro: 'A mensagem tem simbolos nao permitidos (ex.: emojis)' });
  }
  // O limite ja conta com o rodape "Sair: ..." que juntamos no fim
  if (mensagem.length > LIMITE_BROADCAST) {
    return resposta.status(400).json({
      ok: false,
      erro: `Maximo ${LIMITE_BROADCAST} caracteres (o resto do SMS diz como sair)`,
    });
  }

  const resumo = await enviarBroadcast(mensagem);
  resposta.json({ ok: true, dados: resumo });
});

// ---------- Audios ----------
rotas.post('/audios', upload.single('ficheiro'), async (pedido, resposta) => {
  const titulo = (pedido.body.titulo || '').trim();
  if (!pedido.file) return resposta.status(400).json({ ok: false, erro: 'Envia o MP3 no campo "ficheiro"' });
  if (!titulo) return resposta.status(400).json({ ok: false, erro: 'O titulo e obrigatorio' });

  const resultado = await consultar('INSERT INTO audios (titulo, ficheiro) VALUES (?, ?)', [titulo, pedido.file.filename]);
  resposta.status(201).json({
    ok: true,
    dados: { id: resultado.insertId, titulo, url: `${config.urlPublica}/audios/${pedido.file.filename}` },
  });
});

rotas.get('/audios', async (pedido, resposta) => {
  const audios = await consultar('SELECT * FROM audios ORDER BY criado_em DESC');
  resposta.json({ ok: true, dados: audios });
});

// ---------- Chamadas ----------
rotas.post('/chamadas', async (pedido, resposta) => {
  const audios = await consultar('SELECT id FROM audios WHERE id = ?', [pedido.body.audio_id]);
  if (audios.length === 0) return resposta.status(404).json({ ok: false, erro: 'Audio nao encontrado' });
  if (!config.atNumeroVoz) return resposta.status(500).json({ ok: false, erro: 'Falta AT_NUMERO_VOZ no .env' });

  // As chamadas demoram: respondemos ja e elas continuam em segundo plano
  resposta.status(202).json({ ok: true, mensagem: 'Chamadas a caminho. Ve o resultado em GET /api/chamadas' });
  ligarParaTodos(audios[0].id).catch((erro) => console.error('[voz] erro:', erro));
});

rotas.get('/chamadas', async (pedido, resposta) => {
  const chamadas = await consultar(
    `SELECT ch.id, ch.estado, ch.duracao_seg, ch.criado_em, c.nome, c.telefone, a.titulo AS audio
     FROM chamadas ch
     JOIN contactos c ON c.id = ch.contacto_id
     JOIN audios a ON a.id = ch.audio_id
     ORDER BY ch.id DESC`
  );
  resposta.json({ ok: true, dados: chamadas });
});

module.exports = rotas;
