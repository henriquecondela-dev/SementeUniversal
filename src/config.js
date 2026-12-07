// Le o .env e junta todas as configuracoes num so sitio.
require('dotenv').config({ quiet: true });

// "simulado": as chamadas nao saem para a Africa's Talking; atendem-se no telefone de /simulador
const modoVoz = process.env.MODO_VOZ === 'simulado' ? 'simulado' : 'real';

const obrigatorias = ['BD_HOST', 'BD_UTILIZADOR', 'BD_NOME', 'CHAVE_EQUIPA', 'SEGREDO_CALLBACK'];
// No modo simulado da para trabalhar sem conta na Africa's Talking
if (modoVoz === 'real') obrigatorias.push('AT_UTILIZADOR', 'AT_CHAVE');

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
  atUtilizador: process.env.AT_UTILIZADOR || 'sandbox',
  atChave: process.env.AT_CHAVE || '',
  atNumeroVoz: process.env.AT_NUMERO_VOZ || '',
  chaveEquipa: process.env.CHAVE_EQUIPA,
  segredoCallback: process.env.SEGREDO_CALLBACK,
  modoTelefone: process.env.MODO_TELEFONE === 'mz' ? 'mz' : 'qualquer',
  // Dois codigos: um para qualquer pessoa, outro para os membros que registam pessoas
  codigoUssd: process.env.CODIGO_USSD || '*198#',
  codigoMembros: process.env.CODIGO_USSD_MEMBROS || '*199#',
  // Codigo de voz (pessoas com dificuldade em ver ou ler): o servico liga de volta com o menu falado
  codigoVoz: process.env.CODIGO_USSD_VOZ || '*0#',
  modoVoz,

  // Hora (HH:MM) a que a Palavra de hoje sai sozinha para todos os membros. "nao" = so a mao, pelo painel.
  palavraHora: /^\d{2}:\d{2}$/.test(process.env.PALAVRA_HORA || '07:00') ? process.env.PALAVRA_HORA || '07:00' : '',

  // Minutos de espera antes da segunda chamada a quem nao atendeu uma chamada agendada
  chamadaRepetirMin: Math.max(1, Number(process.env.CHAMADA_REPETIR_MIN) || 5),

  // Telefone Android com a aplicacao "SMS Gateway for Android" (modo servidor local):
  // envia SMS verdadeiros pelo cartao SIM desse telefone. Vazio = nao se usa.
  portaoSms: {
    url: (process.env.SMS_PORTAO_URL || '').replace(/\/$/, ''),
    utilizador: process.env.SMS_PORTAO_UTILIZADOR || '',
    senha: process.env.SMS_PORTAO_SENHA || '',
    // Cartao SIM que envia (1 ou 2), em telefones com dois cartoes. 0 = o que o telefone escolher.
    sim: Number(process.env.SMS_PORTAO_SIM) || 0,
    // Numeros que podem receber SMS verdadeiros (separados por virgula). Vazio = todos.
    // Os numeros inventados no simulador sao de pessoas reais: durante os testes, lista so os da equipa.
    numeros: (process.env.SMS_PORTAO_NUMEROS || '').split(',').map((n) => n.trim()).filter(Boolean),
  },

  // ElevenLabs (texto -> voz). Sem chave, as chamadas leem o texto com <Say>.
  elevenlabs: {
    chave: process.env.ELEVENLABS_CHAVE || '',
    vozId: process.env.ELEVENLABS_VOZ_ID || '',
    // Modelo por idioma. O ndau e lido pelo modelo como shona e o sena como chichewa (linguas vizinhas).
    modelos: {
      pt: process.env.ELEVENLABS_MODELO || 'eleven_multilingual_v2',
      en: process.env.ELEVENLABS_MODELO || 'eleven_multilingual_v2',
      sena: process.env.ELEVENLABS_MODELO_SENA || 'eleven_v3',
      ndau: process.env.ELEVENLABS_MODELO_NDAU || 'eleven_v3',
    },
    // Codigo de lingua enviado ao modelo (vazio = o modelo adivinha pelo texto)
    linguas: {
      pt: process.env.ELEVENLABS_LINGUA_PT || '',
      en: process.env.ELEVENLABS_LINGUA_EN || '',
      sena: process.env.ELEVENLABS_LINGUA_SENA || '',
      ndau: process.env.ELEVENLABS_LINGUA_NDAU || '',
    },
  },

  // Agente de voz do ElevenLabs para chamadas verdadeiras (ver src/agente.js)
  agente: {
    id: process.env.ELEVENLABS_AGENTE_ID || '',
    numeroId: process.env.ELEVENLABS_NUMERO_ID || '',
  },

  // Claude (gera os textos: resumo do culto, reflexoes, perguntas do desafio)
  claude: {
    chave: process.env.ANTHROPIC_CHAVE || process.env.ANTHROPIC_API_KEY || '',
    modelo: process.env.CLAUDE_MODELO || 'claude-opus-5-5',
  },
};
