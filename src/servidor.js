// Ponto de entrada: cria o servidor, liga as rotas e arranca.
const path = require('path');
const express = require('express');
const config = require('./config');
const { consultar } = require('./bd');
const { rotaUssd } = require('./ussd');
const { rotaVoz } = require('./voz');
const rotasEquipa = require('./equipa');

const app = express();

// A Africa's Talking envia formularios; a equipa envia JSON
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Pedido sem dados: o corpo fica vazio em vez de dar erro interno
app.use((pedido, resposta, seguinte) => {
  pedido.body = pedido.body || {};
  seguinte();
});

// Mostra cada pedido no terminal
app.use((pedido, resposta, seguinte) => {
  console.log(new Date().toLocaleTimeString(), pedido.method, pedido.path.replace(config.segredoCallback, '***'));
  seguinte();
});

// MP3 publicos (a Africa's Talking descarrega-os para tocar nas chamadas)
app.use('/audios', express.static(path.join(__dirname, '..', 'public', 'audios')));

app.get('/saude', (pedido, resposta) => resposta.json({ ok: true }));

// Callbacks da Africa's Talking: so funcionam com o segredo certo no caminho
app.post('/callbacks/:segredo/ussd', (pedido, resposta, seguinte) => {
  if (pedido.params.segredo !== config.segredoCallback) return resposta.sendStatus(404);
  rotaUssd(pedido, resposta).catch(seguinte);
});

app.post('/callbacks/:segredo/voz', (pedido, resposta, seguinte) => {
  if (pedido.params.segredo !== config.segredoCallback) return resposta.sendStatus(404);
  rotaVoz(pedido, resposta).catch(seguinte);
});

app.use('/api', rotasEquipa);

// Pagina de demonstracao "Semente Voz": so com DEMO_ATIVA=true no .env
if (config.demoAtiva) {
  app.use('/demo', require('./demo'));
  console.log('[demo] pagina Semente Voz ligada em /demo');
}

// Qualquer erro nao tratado acaba aqui
app.use((erro, pedido, resposta, seguinte) => {
  console.error('[erro]', erro);
  resposta.status(500).json({ ok: false, erro: 'Erro interno do servidor' });
});

async function arrancar() {
  try {
    await consultar('SELECT 1');
    console.log('[bd] ligado ao MySQL');
  } catch (erro) {
    console.error('[bd] nao foi possivel ligar ao MySQL:', erro.message);
    process.exit(1);
  }

  app.listen(config.porta, () => console.log(`Semente Universal a correr na porta ${config.porta}`));
}

arrancar();
