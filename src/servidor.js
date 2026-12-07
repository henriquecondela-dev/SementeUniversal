// Ponto de entrada: cria o servidor, liga as rotas e arranca.
const path = require('path');
const express = require('express');
const config = require('./config');
const { consultar } = require('./bd');
const { rotaUssd } = require('./ussd');
const { rotaVoz, rotaVozTecla } = require('./voz');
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

// Mostra cada pedido no terminal (menos as perguntas repetidas do simulador)
app.use((pedido, resposta, seguinte) => {
  if (pedido.path !== '/simulador/api/estado') {
    console.log(new Date().toLocaleTimeString(), pedido.method, pedido.path.replace(config.segredoCallback, '***'));
  }
  seguinte();
});

// MP3 publicos (a Africa's Talking descarrega-os para tocar nas chamadas)
app.use('/audios', express.static(path.join(__dirname, '..', 'public', 'audios')));

app.get('/saude', (pedido, resposta) => resposta.json({ ok: true, modoVoz: config.modoVoz }));

// Callbacks da Africa's Talking: so funcionam com o segredo certo no caminho
function comSegredo(rota) {
  return (pedido, resposta, seguinte) => {
    if (pedido.params.segredo !== config.segredoCallback) return resposta.sendStatus(404);
    rota(pedido, resposta).catch(seguinte);
  };
}

app.post('/callbacks/:segredo/ussd', comSegredo(rotaUssd));
app.post('/callbacks/:segredo/voz', comSegredo(rotaVoz));
app.post('/callbacks/:segredo/voz/tecla', comSegredo(rotaVozTecla));

app.use('/api', rotasEquipa);

// Painel da igreja (pede a chave da equipa ao entrar)
app.use('/admin', express.static(path.join(__dirname, '..', 'public', 'admin')));

// Telefone simulado: so no modo de desenvolvimento/demo, nunca no servidor real
if (config.modoVoz === 'simulado') {
  app.use('/simulador/api', require('./simulador'));
  app.use('/simulador', express.static(path.join(__dirname, '..', 'public', 'simulador')));
}

// Qualquer erro nao tratado acaba aqui
app.use((erro, pedido, resposta, seguinte) => {
  // Corpo mal formado (JSON invalido) ou grande demais: a culpa e do pedido, nao do servidor
  if (erro.type === 'entity.parse.failed') return resposta.status(400).json({ ok: false, erro: 'JSON invalido no corpo do pedido' });
  if (erro.type === 'entity.too.large') return resposta.status(413).json({ ok: false, erro: 'Pedido grande demais' });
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

  app.listen(config.porta, () => {
    console.log(`Semente Universal a correr na porta ${config.porta} (voz: ${config.modoVoz})`);
    if (config.modoVoz === 'simulado') console.log(`Telefone simulado: http://localhost:${config.porta}/simulador/`);
    require('./palavra').iniciar(); // envio automatico da Palavra de hoje
    require('./igrejas').prepararTabela().catch((erro) => console.error('[igrejas]', erro.message));
    require('./leitura').prepararTabelas().catch((erro) => console.error('[leitura]', erro.message)); // pontos e ranking
    require('./agenda').iniciar().catch((erro) => console.error('[agenda]', erro.message)); // chamadas agendadas
  });
}

arrancar();
