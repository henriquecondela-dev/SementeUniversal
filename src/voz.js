// Chamadas de voz com menu por teclas (IVR).
// Como funciona com a Africa's Talking:
//   1. Pedimos a chamada (ligarPara). Fica guardada com um "destino": o que tocar quando atenderem.
//   2. A pessoa atende -> a Africa's Talking faz POST a /callbacks/<segredo>/voz com isActive=1.
//      Respondemos com XML: <Play> toca um MP3, <Say> le um texto, <GetDigits> espera por teclas.
//   3. A pessoa marca uma tecla -> POST a /callbacks/<segredo>/voz/tecla?passo=... com dtmfDigits.
//   4. A chamada acaba -> POST a /callbacks/<segredo>/voz com isActive=0 e a duracao.
// No modo simulado (MODO_VOZ=simulado) a chamada nao sai: e atendida no telefone de /simulador,
// que chama exactamente estas mesmas funcoes.
const crypto = require('crypto');
const { voz } = require('./africastalking');
const { consultar } = require('./bd');
const config = require('./config');
const { t, idiomaDoTexto, IDIOMAS, NOMES_IDIOMA, VOZ_ESCOLHER_IDIOMA } = require('./textos');
const contactos = require('./contactos');
const audios = require('./audios');
const elevenlabs = require('./elevenlabs');
const biblia = require('./biblia');
const { numeroFalado } = require('./numeros');
const quiz = require('./quiz');
const leitura = require('./leitura');
const { livroPorNumero, nomeFalado } = require('./biblia-livros');

const TAMANHO_BLOCO_BIBLIA = 900; // caracteres lidos de cada vez (cerca de 1 minuto)
const PASSAGENS_CONHECIDAS = [
  { livro: 'PSA', cap: 23, vers: 1 },
  { livro: 'JOH', cap: 3, vers: 1 },
  { livro: 'MAT', cap: 5, vers: 1 },
  { livro: '1CO', cap: 13, vers: 1 },
  { livro: 'GEN', cap: 1, vers: 1 },
];

// ---------------------------------------------------------------- Pecas do XML
function escaparXml(texto) {
  return String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const tocar = (ficheiro) => `<Play url="${escaparXml(audios.urlDoAudio(ficheiro))}"/>`;
const ler = (texto) => `<Say voice="woman">${escaparXml(texto)}</Say>`;

// Espera por teclas enquanto toca o que estiver la dentro. A tecla vai para /voz/tecla?passo=...
function pedirTeclas(passo, parametros, filhos, opcoes = {}) {
  const consulta = new URLSearchParams({ passo, ...parametros }).toString();
  const url = `${config.urlPublica}/callbacks/${config.segredoCallback}/voz/tecla?${consulta}`;
  const atributos = opcoes.terminaCom
    ? `finishOnKey="${opcoes.terminaCom}" timeout="${opcoes.espera || 15}"`
    : `numDigits="1" timeout="${opcoes.espera || 8}"`;
  return `<GetDigits ${atributos} callbackUrl="${escaparXml(url)}">${filhos.join('')}</GetDigits>`;
}

// Diz um conteudo: toca o MP3 dessa chave (gerando-o se for possivel) ou, sem MP3, le o texto
async function dizer(idioma, chave, texto, tipo) {
  const audio = await audios.garantirAudio({ chave, idioma, texto, tipo, titulo: texto.slice(0, 140) });
  return audio ? tocar(audio.ficheiro) : ler(texto);
}

// Diz uma frase fixa do servico (textos.js, chaves "voz_...") no idioma da pessoa.
// Uma gravacao feita por um falante nativo (carregada com a chave "fixo-...") ganha sempre.
async function frase(idioma, chaveDoTexto) {
  const chave = `fixo-${chaveDoTexto.replace(/^voz_/, '').replace(/_/g, '-')}`;
  const gravado = await audios.procurarAudio(chave, idioma);
  if (gravado) return tocar(gravado.ficheiro);

  const lingua = idiomaDoTexto(idioma, chaveDoTexto); // idioma em que o texto existe (ou portugues)
  return dizer(lingua, chave, t(lingua, chaveDoTexto), 'fixo');
}

// ------------------------------------------------------------- Nos do menu falado
// Cada funcao devolve a lista de elementos XML a enviar. ctx = { chamada, contacto, idioma }.

// Primeira chamada: a pessoa fixa o idioma (cada frase e dita na sua propria lingua)
async function noIdioma() {
  const falas = [await frase('pt', 'voz_boas_vindas')];
  for (const idioma of IDIOMAS) {
    falas.push(await dizer(idioma, 'fixo-escolher-idioma', VOZ_ESCOLHER_IDIOMA[idioma], 'fixo'));
  }
  return [pedirTeclas('idioma', {}, falas)];
}

// Diz um texto que muda de pessoa para pessoa (pontos, perguntas): a chave vem do proprio texto,
// para a mesma frase nunca ser gerada duas vezes
function dizerVariavel(idioma, prefixo, texto) {
  const marca = crypto.createHash('md5').update(texto).digest('hex').slice(0, 12);
  return dizer(idioma, `${prefixo}-${marca}`, texto, 'fixo');
}

async function noMenu(ctx, comBoasVindas = false) {
  const falas = [];
  if (comBoasVindas) falas.push(await frase(ctx.idioma, 'voz_boas_vindas'));
  falas.push(await frase(ctx.idioma, 'voz_menu'));
  return [pedirTeclas('menu', {}, falas), await frase(ctx.idioma, 'voz_despedida')];
}

// Decide o que tocar a partir do destino da chamada
async function noDestino(ctx, destino) {
  const [tipo, ...partes] = String(destino || 'menu').split(':');

  if (tipo === 'audio') {
    // Gravacao carregada pela igreja no painel: toca e deixa ouvir outra vez
    const linhas = await consultar('SELECT ficheiro FROM audios WHERE id = ?', [partes[0]]);
    if (!linhas[0]) return [await frase(ctx.idioma, 'voz_sem_conteudo')];
    return comRepetir(ctx, tocar(linhas[0].ficheiro), destino);
  }
  if (tipo === 'resumo') return noResumo(ctx, partes[0]);
  if (tipo === 'versiculo') return noVersiculo(ctx);
  if (tipo === 'quiz') return noQuiz(ctx);
  if (tipo === 'biblia' && partes.length === 3) {
    return noLer(ctx, { livro: partes[0], cap: Number(partes[1]), vers: Number(partes[2]) });
  }
  if (tipo === 'biblia') return noBiblia(ctx);
  return noMenu(ctx, true);
}

async function comRepetir(ctx, elemento, destino) {
  return [
    elemento,
    pedirTeclas('repetir', { d: destino }, [await frase(ctx.idioma, 'voz_repetir')]),
    await frase(ctx.idioma, 'voz_despedida'),
  ];
}

// Mensagem da semana: um resumo do culto aprovado.
// Com "id" toca esse resumo (a igreja mandou ligar com ele). Sem "id" toca o mais recente da igreja
// da pessoa, no idioma dela ou em portugues; quem nao tem igreja ouve os resumos gerais.
async function noResumo(ctx, id = null) {
  let linhas;
  if (id) {
    // Se houver uma traducao aprovada no idioma da pessoa, ouve essa; senao, o resumo original
    linhas = await consultar(
      `SELECT id, idioma, guiao FROM conteudos
       WHERE (id = ? OR origem_id = ?) AND tipo = 'resumo' AND estado = 'aprovado' AND guiao IS NOT NULL AND guiao <> ''
       ORDER BY (idioma = ?) DESC, (id = ?) DESC LIMIT 1`,
      [id, id, ctx.idioma, id]
    );
  } else {
    const igrejaId = await leitura.igrejaDoContacto(ctx.contacto.id);
    linhas = await consultar(
      `SELECT id, idioma, guiao FROM conteudos
       WHERE tipo = 'resumo' AND estado = 'aprovado' AND guiao IS NOT NULL AND idioma IN (?, 'pt')
         AND (igreja_id IS NULL OR igreja_id = ?)
       ORDER BY (igreja_id IS NOT NULL) DESC, (idioma = ?) DESC, dia DESC, id DESC LIMIT 1`,
      [ctx.idioma, igrejaId || 0, ctx.idioma]
    );
  }
  if (!linhas[0]) return [await frase(ctx.idioma, 'voz_sem_conteudo'), ...(await noMenu(ctx))];

  const elemento = await dizer(linhas[0].idioma, `resumo-${linhas[0].id}`, linhas[0].guiao, 'pregacao');
  return comRepetir(ctx, elemento, id ? `resumo:${id}` : 'resumo');
}

// A Biblia so e lida no idioma da pessoa. Quando falta, a chamada diz porque (e que livros ja existem).
// Devolve os elementos a dizer, ou null se pode ler.
async function avisoDeFalta(ctx, codigoDoLivro) {
  const falta = await biblia.oQueFalta(ctx.idioma, codigoDoLivro);
  if (!falta) return null;
  const lingua = NOMES_IDIOMA[ctx.idioma] || ctx.idioma;
  const textoEm = idiomaDoTexto(ctx.idioma, 'voz_biblia_indisponivel');
  const texto = falta === 'tudo'
    ? t(textoEm, 'voz_biblia_indisponivel', { lingua })
    : t(textoEm, 'voz_livro_indisponivel', { lingua, livros: await biblia.nomesDisponiveis(ctx.idioma) });
  return [await dizer(textoEm, `fixo-biblia-falta-${falta}`, texto, 'fixo'), ...(await noMenu(ctx))];
}

async function noVersiculo(ctx) {
  const versiculo = await biblia.versiculoDoDia(ctx.idioma);
  if (!versiculo) return (await avisoDeFalta(ctx)) || [await frase(ctx.idioma, 'voz_sem_conteudo'), ...(await noMenu(ctx))];

  const lingua = versiculo.lingua;
  const onde = t(lingua, 'voz_capitulo_versiculo', {
    livro: nomeFalado(versiculo.livro, lingua),
    cap: numeroFalado(versiculo.pos.cap, lingua),
    vers: numeroFalado(versiculo.pos.vers, lingua),
  });
  const texto = [t(lingua, 'voz_versiculo_hoje'), onde, versiculo.texto, versiculo.reflexao || ''].join(' ').trim();
  const hoje = new Date().toISOString().slice(0, 10);
  const elemento = await dizer(lingua, `versiculo-${hoje}`, texto, 'versiculo');
  return comRepetir(ctx, elemento, 'versiculo');
}

async function noBiblia(ctx) {
  const aviso = await avisoDeFalta(ctx);
  if (aviso) return aviso;
  return [pedirTeclas('biblia', {}, [await frase(ctx.idioma, 'voz_biblia_menu')]), await frase(ctx.idioma, 'voz_despedida')];
}

// Le um bloco da Biblia a partir da posicao e guarda onde a pessoa ficou
async function noLer(ctx, pos) {
  const aviso = await avisoDeFalta(ctx, pos.livro);
  if (aviso) return aviso;
  const bloco = await biblia.blocoDeTexto(ctx.idioma, pos, TAMANHO_BLOCO_BIBLIA);
  if (!bloco) return [await frase(ctx.idioma, 'voz_biblia_sem_texto'), ...(await noMenu(ctx))];

  const inicio = { livro: bloco.livro.codigo, cap: bloco.cap, vers: bloco.de };
  await biblia.guardarPosicao(ctx.contacto.id, inicio);
  // Para os pontos: regista ate que versiculo a pessoa ja ouviu este capitulo
  await leitura.marcarProgresso(ctx.contacto.id, { livro: inicio.livro, cap: bloco.cap, de: bloco.de, ate: bloco.ate });

  const chave = `biblia-${inicio.livro}-${inicio.cap}-${inicio.vers}`;
  const elemento = await dizer(bloco.lingua, chave, biblia.blocoParaVoz(bloco), 'biblia');

  return [
    elemento,
    pedirTeclas('ler', { l: inicio.livro, c: inicio.cap, v: inicio.vers }, [await frase(ctx.idioma, 'voz_biblia_seguinte')]),
    await frase(ctx.idioma, 'voz_despedida'),
  ];
}

// A pessoa acabou de ouvir um capitulo inteiro que ainda nao tinha pontuado: diz os pontos,
// a conquista (se abriu alguma) e faz uma pergunta sobre o capitulo. Depois a leitura continua.
async function noCapituloConcluido(ctx, pos, feito, proxima) {
  const lingua = idiomaDoTexto(ctx.idioma, 'voz_cap_concluido');
  const valores = { ganho: leitura.formatarPontos(feito.ganho, lingua), pontos: leitura.formatarPontos(feito.decimos, lingua) };
  const falas = [await dizer(lingua, `leitura-pontos-${feito.decimos}`, t(lingua, 'voz_cap_concluido', valores), 'fixo')];

  if (feito.conquista) {
    const texto = t(lingua, 'voz_cap_conquista', {
      nome: leitura.nomeDaConquista(feito.conquista, lingua),
      texto: leitura.descobertaDaConquista(feito.conquista, lingua),
    });
    falas.push(await dizer(lingua, `leitura-conquista-${feito.conquista.pontos}`, texto, 'fixo'));
    await leitura.enviarDescoberta(ctx.contacto, feito.conquista, ctx.idioma); // fica tambem por SMS, para reler
  }

  const seguinte = proxima ? { nl: proxima.livro, nc: proxima.cap, nv: proxima.vers } : {};
  const pergunta = await leitura.perguntaParaVoz(ctx.idioma, pos.livro, pos.cap);
  if (!pergunta) return [...falas, ...(proxima ? await noLer(ctx, proxima) : [await frase(ctx.idioma, 'voz_despedida')])];

  const [a, b, c] = pergunta.opcoes;
  return [
    ...falas,
    pedirTeclas('cap-pergunta', { l: pos.livro, c: pos.cap, k: pergunta.certa, o: pergunta.opcoes.join('|'), ...seguinte }, [await dizerVariavel(lingua, 'leitura-pergunta', t(lingua, 'voz_cap_pergunta', { a, b, c }))], {
      espera: 12,
    }),
    await frase(ctx.idioma, 'voz_despedida'),
  ];
}

// Os pontos de leitura da pessoa e o lugar no ranking geral
async function noPontos(ctx) {
  const lingua = idiomaDoTexto(ctx.idioma, 'voz_pontos');
  const meu = await leitura.resumo(ctx.contacto.id);
  let texto = t(lingua, 'voz_pontos_zero');
  if (meu.decimos > 0) {
    const lista = await leitura.ranking('geral');
    const lugar = lista.findIndex((leitor) => leitor.id === ctx.contacto.id) + 1;
    texto = t(lingua, 'voz_pontos', { pontos: leitura.formatarPontos(meu.decimos, lingua), capitulos: meu.capitulos, lugar: lugar || lista.length + 1 });
  }
  return [await dizerVariavel(lingua, 'leitura-meus-pontos', texto), ...(await noBiblia(ctx))];
}

async function noQuiz(ctx) {
  const pergunta = await quiz.proximaPergunta(ctx.contacto.id, ctx.idioma);
  if (!pergunta) return [await frase(ctx.idioma, 'voz_quiz_fim'), ...(await noMenu(ctx))];

  const texto = t(pergunta.idioma, 'voz_quiz_pergunta', {
    pergunta: pergunta.pergunta,
    a: pergunta.opcao_a,
    b: pergunta.opcao_b,
    c: pergunta.opcao_c,
  });
  const elemento = await dizer(pergunta.idioma, `quiz-${pergunta.id}`, texto, 'quiz');
  return [pedirTeclas('quiz', { p: pergunta.id }, [elemento], { espera: 12 }), await frase(ctx.idioma, 'voz_despedida')];
}

// --------------------------------------------------------- O que fazer com cada tecla
// Devolve os elementos XML seguintes, ou null se a tecla nao serve nesse passo.
async function tratarTecla(ctx, passo, tecla, parametros) {
  if (passo === 'idioma') {
    const idioma = IDIOMAS[Number(tecla) - 1];
    if (!idioma) return noIdioma();
    await contactos.definirIdioma(ctx.contacto.id, idioma);
    ctx.contacto.idioma = idioma;
    ctx.idioma = idioma;
    const seguinte = await noDestino(ctx, ctx.chamada.destino);
    // Idioma sem Biblia (ndau): a pessoa fica a saber logo, na lingua dela, antes do menu
    const destino = String(ctx.chamada.destino || 'menu');
    if (!destino.startsWith('biblia') && destino !== 'versiculo' && (await biblia.oQueFalta(idioma)) === 'tudo') {
      const textoEm = idiomaDoTexto(idioma, 'voz_biblia_indisponivel');
      const texto = t(textoEm, 'voz_biblia_indisponivel', { lingua: NOMES_IDIOMA[idioma] || idioma });
      return [await dizer(textoEm, 'fixo-biblia-falta-tudo', texto, 'fixo'), ...seguinte];
    }
    return seguinte;
  }

  if (passo === 'menu') {
    if (tecla === '1') return noResumo(ctx);
    if (tecla === '2') return noVersiculo(ctx);
    if (tecla === '3') return noBiblia(ctx);
    if (tecla === '4') return noQuiz(ctx);
    if (tecla === '5') {
      await contactos.definirAceitaChamadas(ctx.contacto.id, false);
      return [await frase(ctx.idioma, 'voz_parar_chamadas')];
    }
    return null;
  }

  if (passo === 'repetir') {
    if (tecla === '1') return noDestino(ctx, parametros.d);
    if (tecla === '0') return noMenu(ctx);
    return null;
  }

  if (passo === 'biblia') {
    if (tecla === '1') return noLer(ctx, (await biblia.obterPosicao(ctx.contacto.id)) || { livro: 'JOH', cap: 1, vers: 1 });
    if (tecla === '2') return [pedirTeclas('conhecidas', {}, [await frase(ctx.idioma, 'voz_conhecidas')])];
    if (tecla === '3') return [pedirTeclas('livro', {}, [await frase(ctx.idioma, 'voz_livro')], { terminaCom: '#' })];
    if (tecla === '4') return noPontos(ctx);
    if (tecla === '0') return noMenu(ctx);
    return null;
  }

  if (passo === 'conhecidas') {
    const passagem = PASSAGENS_CONHECIDAS[Number(tecla) - 1];
    return passagem ? noLer(ctx, passagem) : null;
  }

  // A pessoa marca o numero do livro (1 a 66) e depois o capitulo, cada um terminado com #
  if (passo === 'livro') {
    const livro = livroPorNumero(Number(tecla));
    if (!livro) return null;
    if (livro.caps === 1) return noLer(ctx, { livro: livro.codigo, cap: 1, vers: 1 });
    return [pedirTeclas('capitulo', { n: livro.numero }, [await frase(ctx.idioma, 'voz_capitulo')], { terminaCom: '#' })];
  }

  if (passo === 'capitulo') {
    const livro = livroPorNumero(Number(parametros.n));
    const cap = Number(tecla);
    if (!livro || !Number.isInteger(cap) || cap < 1 || cap > livro.caps) return null;
    return noLer(ctx, { livro: livro.codigo, cap, vers: 1 });
  }

  if (passo === 'ler') {
    const pos = { livro: parametros.l, cap: Number(parametros.c), vers: Number(parametros.v) };
    if (tecla === '2') return noLer(ctx, pos);
    if (tecla === '0') return noMenu(ctx);
    if (tecla === '1') {
      const bloco = await biblia.blocoDeTexto(ctx.idioma, pos, TAMANHO_BLOCO_BIBLIA);
      if (!bloco) return [await frase(ctx.idioma, 'voz_despedida')];
      // Fim do capitulo: quem o ouviu todo ganha os pontos (uma so vez, mesmo que ja o tenha lido no ecra)
      const acabouCapitulo = !bloco.proxima || bloco.proxima.livro !== pos.livro || bloco.proxima.cap !== pos.cap;
      if (acabouCapitulo) {
        const feito = await leitura.concluirCapitulo(ctx.contacto.id, ctx.idioma, pos.livro, pos.cap, 'voz');
        if (feito && feito.novo) return noCapituloConcluido(ctx, pos, feito, bloco.proxima);
      }
      if (!bloco.proxima) return [await frase(ctx.idioma, 'voz_despedida')];
      return noLer(ctx, bloco.proxima);
    }
    return null;
  }

  // Resposta a pergunta de fim de capitulo; depois a leitura segue para o capitulo seguinte
  if (passo === 'cap-pergunta') {
    if (!['1', '2', '3'].includes(tecla)) return null;
    const lingua = idiomaDoTexto(ctx.idioma, 'voz_cap_pergunta');
    const opcoes = String(parametros.o || '').split('|');
    const [a, b, c] = opcoes;
    const certa = tecla === String(parametros.k);
    await leitura.guardarResposta(ctx.contacto.id, parametros.l, Number(parametros.c), t(lingua, 'voz_cap_pergunta', { a, b, c }), opcoes[Number(tecla) - 1] || tecla, certa);

    const falas = [await frase(ctx.idioma, certa ? 'voz_quiz_certo' : 'voz_quiz_errado')];
    if (!certa) falas.push(await dizerVariavel(lingua, 'leitura-resposta', t(lingua, 'voz_cap_resposta', { resposta: opcoes[Number(parametros.k) - 1] || '' })));
    const proxima = parametros.nl ? { livro: parametros.nl, cap: Number(parametros.nc), vers: Number(parametros.nv) } : null;
    return [...falas, ...(proxima ? await noLer(ctx, proxima) : [await frase(ctx.idioma, 'voz_despedida')])];
  }

  if (passo === 'quiz') {
    if (!['1', '2', '3'].includes(tecla)) return null;
    const pergunta = await quiz.buscarPergunta(parametros.p);
    if (!pergunta) return noQuiz(ctx);

    const resultado = await quiz.responder(ctx.contacto.id, pergunta, Number(tecla));
    const falas = [await frase(ctx.idioma, resultado.certa ? 'voz_quiz_certo' : 'voz_quiz_errado')];
    if (!resultado.certa) {
      const texto = t(pergunta.idioma, 'voz_quiz_resposta', { resposta: resultado.resposta, ref: resultado.referencia });
      falas.push(await dizer(pergunta.idioma, `quiz-${pergunta.id}-resposta`, texto, 'quiz'));
    }
    return [
      ...falas,
      pedirTeclas('quiz-seguinte', {}, [await frase(ctx.idioma, 'voz_quiz_seguinte')]),
      await frase(ctx.idioma, 'voz_despedida'),
    ];
  }

  if (passo === 'quiz-seguinte') {
    if (tecla === '1') return noQuiz(ctx);
    if (tecla === '0') return noMenu(ctx);
    return null;
  }

  return null;
}

// --------------------------------------------------------------- Pedir chamadas
// Liga para um contacto. "destino" diz o que tocar quando atender (ver noDestino).
// "agendadaId" e a chamada agendada (campanha) a que esta chamada pertence, para se saber quem atendeu.
async function ligarPara(contacto, destino = 'menu', { origem = 'pedido', audioId = null, agendadaId = null } = {}) {
  // Gera ja os audios que a chamada vai precisar, para a pessoa nao esperar depois de atender
  if (elevenlabs.configurado() && contacto.idioma) {
    await noDestino({ chamada: { destino }, contacto, idioma: contacto.idioma }, destino).catch((erro) =>
      console.error('[voz] erro a preparar o audio:', erro.message)
    );
  }

  let sessao = null;
  if (config.modoVoz === 'simulado') {
    sessao = `sim-${crypto.randomUUID()}`; // o telefone de /simulador vai tocar
  } else {
    try {
      const respostaAt = await voz.call({ callFrom: config.atNumeroVoz, callTo: [contacto.telefone] });
      const entrada = respostaAt.entries?.[0];
      if (entrada && entrada.status === 'Queued') sessao = entrada.sessionId;
      else console.warn('[voz] chamada nao ficou em fila:', contacto.telefone, entrada || respostaAt.errorMessage);
    } catch (erro) {
      console.error('[voz] erro ao ligar para', contacto.telefone, erro.message || erro);
    }
  }

  await consultar('INSERT INTO chamadas (contacto_id, audio_id, agendada_id, origem, destino, sessao_at, estado) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    contacto.id,
    audioId,
    agendadaId,
    origem,
    destino,
    sessao,
    sessao ? 'pedida' : 'falhou',
  ]);
  return sessao;
}

// ------------------------------------------------------------------------ Rotas
// Encontra a chamada e o contacto. Se a pessoa ligou ela propria para o numero, cria a chamada.
async function contextoDaChamada(sessionId, numeroDeQuemLiga) {
  let linhas = await consultar('SELECT * FROM chamadas WHERE sessao_at = ?', [sessionId]);

  if (!linhas[0] && numeroDeQuemLiga && sessionId) {
    const contacto =
      (await contactos.buscarContacto(numeroDeQuemLiga)) || (await contactos.criarContactoProprio(numeroDeQuemLiga));
    await consultar(
      "INSERT IGNORE INTO chamadas (contacto_id, origem, destino, sessao_at, estado) VALUES (?, 'recebida', 'menu', ?, 'atendida')",
      [contacto.id, sessionId]
    );
    linhas = await consultar('SELECT * FROM chamadas WHERE sessao_at = ?', [sessionId]);
  }
  if (!linhas[0]) return null;

  const contacto = await contactos.buscarContactoPorId(linhas[0].contacto_id);
  return { chamada: linhas[0], contacto, idioma: contacto.idioma || 'pt' };
}

function enviarXml(resposta, idioma, elementos) {
  resposta
    .set('X-Idioma', idioma) // o simulador usa isto para ler os <Say> na lingua certa
    .type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?><Response>${elementos.join('')}</Response>`);
}

// Rota: POST /callbacks/:segredo/voz
// isActive=1 -> a pessoa atendeu: respondemos com o que tocar
// isActive=0 -> a chamada acabou: guardamos o resultado
async function rotaVoz(pedido, resposta) {
  const { isActive, sessionId, durationInSeconds, callerNumber } = pedido.body;

  if (String(isActive) === '1') {
    const ctx = await contextoDaChamada(sessionId, callerNumber);
    if (!ctx) return enviarXml(resposta, 'pt', [ler(t('pt', 'voz_boas_vindas')), ler(t('pt', 'voz_despedida'))]);

    await consultar("UPDATE chamadas SET estado = 'atendida' WHERE id = ?", [ctx.chamada.id]);
    const elementos = ctx.contacto.idioma ? await noDestino(ctx, ctx.chamada.destino) : await noIdioma();
    return enviarXml(resposta, ctx.idioma, elementos);
  }

  if (sessionId) {
    const duracao = Number(durationInSeconds) || 0;
    await consultar('UPDATE chamadas SET estado = ?, duracao_seg = ? WHERE sessao_at = ?', [
      duracao > 0 ? 'atendida' : 'nao_atendida',
      duracao,
      sessionId,
    ]);
  }
  resposta.sendStatus(200);
}

// Rota: POST /callbacks/:segredo/voz/tecla?passo=...  (a pessoa marcou uma tecla)
async function rotaVozTecla(pedido, resposta) {
  const { sessionId, dtmfDigits, callerNumber } = pedido.body;
  const ctx = await contextoDaChamada(sessionId, callerNumber);
  if (!ctx) return enviarXml(resposta, 'pt', [ler(t('pt', 'voz_despedida'))]);

  const tecla = String(dtmfDigits || '').replace(/#/g, '');
  let elementos = await tratarTecla(ctx, pedido.query.passo, tecla, pedido.query);

  // Tecla que nao serve: avisa e volta ao menu
  if (!elementos) elementos = [await frase(ctx.idioma, 'voz_tecla_errada'), ...(await noMenu(ctx))];
  enviarXml(resposta, ctx.idioma, elementos);
}

module.exports = { ligarPara, rotaVoz, rotaVozTecla };
