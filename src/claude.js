// Claude gera os TEXTOS do servico: resumo do culto, reflexao do versiculo e perguntas do desafio.
// Regras da casa:
//  - o Claude so prepara rascunhos; uma pessoa aprova antes de qualquer coisa chegar aos contactos;
//  - o codigo confirma os tamanhos e os acentos, nao confia no modelo;
//  - os pedidos de oracao nunca passam por aqui (sao privados).
const Anthropic = require('@anthropic-ai/sdk');
const { zodOutputFormat } = require('@anthropic-ai/sdk/helpers/zod');
const { z } = require('zod');
const config = require('./config');
const { tirarAcentos, aspasSimples } = require('./sms');

const NOMES = { pt: 'portugues de Mocambique', en: 'ingles', sena: 'sena (Cisena)', ndau: 'ndau (Cindau)' };

const BASE =
  'Preparas conteudos de uma igreja evangelica em Mocambique para pessoas com telefones de teclas, ' +
  'muitas delas com pouca leitura. Escreve com palavras simples e frases curtas. ' +
  'Nao inventes factos nem citacoes biblicas: usa so o que te for dado e o que esta na Biblia.';

let cliente = null;
function obterCliente() {
  // Com ANTHROPIC_CHAVE no .env usa essa chave; sem ela, o SDK procura as credenciais do ambiente
  if (!cliente) cliente = config.claude.chave ? new Anthropic({ apiKey: config.claude.chave }) : new Anthropic();
  return cliente;
}

// Faz o pedido e devolve a resposta ja no formato pedido (o SDK valida contra o esquema)
async function pedir(sistema, mensagem, esquema) {
  let resposta;
  try {
    resposta = await obterCliente().messages.parse({
      model: config.claude.modelo,
      max_tokens: 16000,
      system: sistema,
      messages: [{ role: 'user', content: mensagem }],
      output_config: { format: zodOutputFormat(esquema) },
    });
  } catch (erro) {
    if (/authentication method/i.test(erro.message)) throw new Error('falta a chave do Claude (ANTHROPIC_CHAVE no .env).');
    throw erro;
  }

  if (resposta.stop_reason === 'refusal') throw new Error('O Claude recusou este pedido.');
  if (!resposta.parsed_output) throw new Error('O Claude nao devolveu uma resposta no formato pedido.');
  return resposta.parsed_output;
}

// Texto pronto para SMS e USSD: sem acentos e com aspas simples
const paraSms = (texto) => tirarAcentos(aspasSimples(texto)).replace(/\s+/g, ' ').trim();

// Notas do pastor -> { sms (ate 160, sem acentos), guiao (cerca de 1 minuto em voz alta) }
async function gerarResumo(notas, idioma = 'pt') {
  const esquema = z.object({ sms: z.string(), guiao: z.string() });
  const sistema =
    `${BASE} Escreve em ${NOMES[idioma]}. Recebes as notas de um culto e devolves duas coisas:\n` +
    '- sms: no maximo 150 caracteres, com o tema, o versiculo-chave e uma frase para a semana.\n' +
    '- guiao: 120 a 130 palavras para serem lidas em voz alta numa chamada (cerca de um minuto). ' +
    'Com acentos, sem abreviaturas, com os numeros por extenso e as referencias biblicas escritas ' +
    'como se dizem ("Mateus, capitulo dezassete, versiculo vinte").';

  // O limite do SMS e confirmado aqui; se o modelo passar, pede-se outra vez uma so vez
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    const resultado = await pedir(sistema, notas, esquema);
    const sms = paraSms(resultado.sms);
    if (sms.length <= 160) return { sms, guiao: resultado.guiao.trim() };
  }
  throw new Error('O resumo para SMS passou sempre dos 160 caracteres. Encurta as notas ou escreve o SMS a mao.');
}

// Resumo ja escrito -> o mesmo resumo noutro idioma (SMS e texto da chamada). Fica em rascunho, como tudo.
async function traduzirResumo(sms, guiao, idioma) {
  const esquema = z.object({ sms: z.string(), guiao: z.string() });
  const sistema =
    `${BASE} Traduz para ${NOMES[idioma]} o resumo de uma pregacao. Recebes "sms" e "guiao" e devolves os dois traduzidos. ` +
    'Nao acrescentes nem tires ideias. O sms fica curto (no maximo 300 caracteres). O guiao e para ser lido em voz alta numa chamada. ' +
    'Um campo que venha vazio fica vazio.';
  const resultado = await pedir(sistema, JSON.stringify({ sms: sms || '', guiao: guiao || '' }), esquema);
  return { sms: paraSms(resultado.sms).slice(0, 600), guiao: resultado.guiao.trim() };
}

// Versiculo -> reflexao curta para ser ouvida (2 ou 3 frases)
async function gerarReflexao(referencia, textoDoVersiculo, idioma = 'pt') {
  const esquema = z.object({ reflexao: z.string() });
  const sistema =
    `${BASE} Escreve em ${NOMES[idioma]}. Recebes um versiculo e devolves uma reflexao de 2 ou 3 frases ` +
    'para ser lida em voz alta depois do versiculo: o que ele diz e como vive-lo hoje. Nao repitas o versiculo.';
  const resultado = await pedir(sistema, `${referencia}: ${textoDoVersiculo}`, esquema);
  return resultado.reflexao.trim();
}

// Gera perguntas para o desafio biblico. Devolve so as que cabem num ecra USSD.
async function gerarPerguntas(quantidade, tema, idioma = 'pt') {
  const esquema = z.object({
    perguntas: z.array(
      z.object({
        pergunta: z.string(),
        opcao_a: z.string(),
        opcao_b: z.string(),
        opcao_c: z.string(),
        certa: z.number().int(),
        referencia: z.string(),
      })
    ),
  });
  const sistema =
    `${BASE} Escreve em ${NOMES[idioma]}. Crias perguntas de escolha multipla sobre a Biblia para um jogo por telefone.\n` +
    'Cada pergunta: no maximo 90 caracteres, com uma unica resposta certa que esteja claramente escrita na Biblia.\n' +
    'Tres opcoes de no maximo 18 caracteres cada. "certa" e 1, 2 ou 3 (varia a posicao). ' +
    '"referencia" e o livro, capitulo e versiculo onde esta a resposta, por exemplo "Genesis 6:14". ' +
    'Evita perguntas de opiniao, de doutrina discutida entre igrejas, ou com numeros dificeis de confirmar.';

  const resultado = await pedir(sistema, `Cria ${quantidade} perguntas. Tema: ${tema || 'historias conhecidas da Biblia'}.`, esquema);

  return resultado.perguntas
    .map((p) => ({ ...p, pergunta: p.pergunta.trim(), opcao_a: p.opcao_a.trim(), opcao_b: p.opcao_b.trim(), opcao_c: p.opcao_c.trim() }))
    .filter(
      (p) =>
        [1, 2, 3].includes(p.certa) &&
        p.pergunta.length <= 110 &&
        [p.opcao_a, p.opcao_b, p.opcao_c].every((opcao) => opcao.length > 0 && opcao.length <= 20) &&
        p.referencia.length <= 40
    );
}

// Perguntas do desafio ja aprovadas -> as mesmas perguntas noutro idioma (a resposta certa nao muda de lugar)
async function traduzirPerguntas(perguntas, idioma) {
  const esquema = z.object({
    perguntas: z.array(z.object({ id: z.number().int(), pergunta: z.string(), opcao_a: z.string(), opcao_b: z.string(), opcao_c: z.string() })),
  });
  const sistema =
    `${BASE} Traduz para ${NOMES[idioma]} perguntas de escolha multipla sobre a Biblia. Devolves cada pergunta com o mesmo "id" ` +
    'e as tres opcoes pela mesma ordem. Pergunta com no maximo 100 caracteres; cada opcao com no maximo 18. ' +
    'Nomes de pessoas e lugares da Biblia ficam como se dizem nesse idioma. Sem acentos.';
  const resultado = await pedir(sistema, JSON.stringify(perguntas), esquema);
  return resultado.perguntas.map((p) => ({
    id: p.id,
    pergunta: paraSms(p.pergunta).slice(0, 110),
    opcao_a: paraSms(p.opcao_a).slice(0, 20),
    opcao_b: paraSms(p.opcao_b).slice(0, 20),
    opcao_c: paraSms(p.opcao_c).slice(0, 20),
  }));
}

module.exports = { gerarResumo, traduzirResumo, gerarReflexao, gerarPerguntas, traduzirPerguntas };
