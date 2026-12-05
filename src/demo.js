// Pagina de demonstracao "Semente Voz" (/demo): um telefone desenhado que usa os MESMOS menus do USSD
// e os le em voz alta. E uma simulacao: nao faz chamadas reais e nunca envia SMS.
// So existe com DEMO_ATIVA=true no .env. Nao usa o segredo dos callbacks nem a chave da equipa.
const path = require('path');
const express = require('express');
const config = require('./config');
const { consultar } = require('./bd');
const { tratarUssd } = require('./ussd');
const { tirarAcentos } = require('./sms');
const { ecraParaFala } = require('./fala');

const rotas = express.Router();
const NOME_DEMO = 'Demonstracao';

// O numero ficticio tem de existir e estar activo para entrar nos menus.
// Corre no inicio de cada "chamada": se alguem escolheu Sair na demonstracao, volta a ficar activo.
async function prepararNumeroDemo() {
  const telefone = config.demoTelefone;

  const membros = await consultar('SELECT id, activo FROM membros WHERE telefone = ?', [telefone]);
  let membroId;
  if (membros.length === 0) {
    const novo = await consultar('INSERT INTO membros (nome, telefone) VALUES (?, ?)', [NOME_DEMO, telefone]);
    membroId = novo.insertId;
  } else {
    membroId = membros[0].id;
    if (!membros[0].activo) await consultar('UPDATE membros SET activo = 1 WHERE id = ?', [membroId]);
  }

  // Tambem como contacto, para o lugar na Biblia e a pontuacao ficarem guardados
  const contactos = await consultar('SELECT id, estado FROM contactos WHERE telefone = ?', [telefone]);
  if (contactos.length === 0) {
    await consultar('INSERT INTO contactos (nome, telefone, registado_por) VALUES (?, ?, ?)', [
      NOME_DEMO,
      telefone,
      membroId,
    ]);
  } else if (contactos[0].estado !== 'activo') {
    await consultar("UPDATE contactos SET estado = 'activo', saiu_em = NULL WHERE id = ?", [contactos[0].id]);
  }
}

// A pagina (um so ficheiro, sem bibliotecas)
rotas.get('/', (pedido, resposta) => {
  resposta.sendFile(path.join(__dirname, '..', 'public', 'demo', 'index.html'));
});

// O codigo a marcar (nao e segredo)
rotas.get('/info', (pedido, resposta) => {
  resposta.json({ ok: true, codigo: config.codigoUssd });
});

// Um passo do menu. Recebe { text, sessionId } como a Africa's Talking envia ao USSD.
// O numero e sempre o ficticio do servidor: o navegador nao pode escolher outro.
rotas.post('/ussd', async (pedido, resposta) => {
  const text = String(pedido.body.text || '').slice(0, 300);
  const sessionId = `demo-${String(pedido.body.sessionId || '').replace(/[^\w-]/g, '').slice(0, 40)}`;

  try {
    if (text === '') await prepararNumeroDemo();

    const resultado = await tratarUssd(config.demoTelefone, text, sessionId, { demo: true });
    const fim = resultado.texto.startsWith('END');
    const comAcentos = resultado.texto.slice(4); // sem "CON " / "END "
    const entrada = resultado.entrada || 'opcao'; // 'opcao' (uma tecla), 'numero' ou 'texto'

    resposta.json({
      ok: true,
      fim,
      entrada,
      ecra: tirarAcentos(comAcentos), // exactamente o que o USSD mostra
      fala: ecraParaFala(comAcentos, { fim, entrada }), // o mesmo ecra, para ser falado
    });
  } catch (erro) {
    console.error('[demo] erro:', erro);
    resposta.status(500).json({ ok: false, erro: 'Erro temporario. Tenta mais tarde.' });
  }
});

module.exports = rotas;
