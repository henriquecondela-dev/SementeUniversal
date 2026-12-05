// Telefone simulado (so existe com MODO_VOZ=simulado). Serve para desenvolver e para a demo
// sem depender do sandbox: a pagina /simulador marca o codigo USSD, recebe os SMS e atende as
// chamadas, usando as MESMAS funcoes que a Africa's Talking chama nos callbacks.
const express = require('express');
const { consultar } = require('./bd');
const { normalizarTelefone } = require('./telefone');
const { rotaUssd } = require('./ussd');
const { rotaVoz, rotaVozTecla } = require('./voz');
const config = require('./config');

const rotas = express.Router();

rotas.post('/ussd', (pedido, resposta, seguinte) => rotaUssd(pedido, resposta).catch(seguinte));
rotas.post('/voz', (pedido, resposta, seguinte) => rotaVoz(pedido, resposta).catch(seguinte));
rotas.post('/voz/tecla', (pedido, resposta, seguinte) => rotaVozTecla(pedido, resposta).catch(seguinte));

// Numeros prontos a usar no simulador: os membros e os ultimos contactos
rotas.get('/pessoas', async (pedido, resposta) => {
  // "membros" sao os admins (registam pessoas pelo telefone); quem ja aparece ai nao se repete nos contactos
  const membros = await consultar('SELECT nome, telefone FROM membros WHERE activo = 1 ORDER BY nome LIMIT 40');
  const contactos = await consultar(
    `SELECT nome, telefone, idioma, estado FROM contactos
     WHERE telefone NOT IN (SELECT telefone FROM membros WHERE activo = 1)
     ORDER BY id DESC LIMIT 80`
  );
  resposta.json({ codigoUssd: config.codigoUssd, codigoMembros: config.codigoMembros, membros, contactos });
});

// O que este telefone tem para mostrar: uma chamada a tocar e os SMS recebidos
rotas.get('/estado', async (pedido, resposta) => {
  const telefone = normalizarTelefone(pedido.query.telefone) || String(pedido.query.telefone || '');

  const chamadas = await consultar(
    `SELECT ch.sessao_at AS sessao, ch.destino FROM chamadas ch
     JOIN contactos c ON c.id = ch.contacto_id
     WHERE c.telefone = ? AND ch.estado = 'pedida' AND ch.sessao_at LIKE 'sim-%'
       AND ch.criado_em > NOW() - INTERVAL 90 SECOND
     ORDER BY ch.id DESC LIMIT 1`,
    [telefone]
  );
  const sms = await consultar(
    `SELECT s.id, s.mensagem, s.tipo, s.enviado_em FROM sms_enviados s
     JOIN contactos c ON c.id = s.contacto_id
     WHERE c.telefone = ? ORDER BY s.id DESC LIMIT 12`,
    [telefone]
  );
  const membro = await consultar('SELECT nome FROM membros WHERE telefone = ? AND activo = 1', [telefone]);
  const contacto = await consultar('SELECT nome, idioma, estado, aceita_chamadas FROM contactos WHERE telefone = ?', [telefone]);

  resposta.json({
    telefone,
    chamada: chamadas[0] || null,
    sms,
    membro: membro[0] || null,
    contacto: contacto[0] || null,
  });
});

module.exports = rotas;
