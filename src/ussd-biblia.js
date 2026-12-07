// Ecras da Biblia e do versiculo do dia.
// Ideia: o USSD serve para ENCONTRAR a passagem; para ler muito ou ouvir, usa-se o SMS e a chamada.
// A posicao e guardada em cada ecra, por isso se a sessao cair a pessoa continua onde ficou.
const { LIMITE_ECRA, registarEcras, con, fim, tx, ir, opcaoInvalida } = require('./ussd-base');
const { livroPorCodigo, livrosDoTestamento, nomeDoLivro, interpretarReferencia } = require('./biblia-livros');
const biblia = require('./biblia');
const { enviarTexto } = require('./sms');
const { ligarPara } = require('./voz');
const leitura = require('./leitura');

const { NOMES_IDIOMA } = require('./textos');

// A Biblia so aparece no idioma da pessoa. Quando falta (tudo, ou so aquele livro), o ecra diz porque
// e, se houver, que livros ja existem. Devolve o ecra de aviso, ou null se pode ler.
async function avisoDeFalta(ctx, codigoDoLivro) {
  const falta = await biblia.oQueFalta(ctx.idioma, codigoDoLivro);
  if (!falta) return null;
  const lingua = NOMES_IDIOMA[ctx.idioma] || ctx.idioma;
  if (falta === 'tudo') return con(tx(ctx, 'biblia_indisponivel', { lingua }));
  const livros = biblia.paraEcra(await biblia.nomesDisponiveis(ctx.idioma), 'pt');
  return con(tx(ctx, 'biblia_livro_indisponivel', { lingua, livros }).slice(0, LIMITE_ECRA - 4));
}

const ORCAMENTO_LISTA = 150; // caracteres para a lista de livros num ecra
const TAMANHO_SMS_BIBLIA = 440; // cerca de 3 SMS seguidos

// Quantos caracteres sobram para o texto, tirando o "CON ", o rodape e a mudanca de linha
function orcamentoDeTexto(rodape) {
  return LIMITE_ECRA - 4 - rodape.length - 1;
}

// Lista numerada de livros a partir de "inicio", ate encher o ecra
function paginaDeLivros(ctx) {
  const { testamento, inicio } = ctx.sessao.dados;
  // So entram na lista os livros que existem no idioma da pessoa
  const existem = ctx.sessao.dados.existem;
  const livros = livrosDoTestamento(testamento).filter((livro) => !existem || existem.includes(livro.codigo));
  const linhas = [];
  let tamanho = 0;

  for (const livro of livros.slice(inicio, inicio + 8)) {
    const linha = `${linhas.length + 1}. ${biblia.paraEcra(nomeDoLivro(livro, ctx.idioma), 'pt')}`;
    if (tamanho + linha.length + 1 > ORCAMENTO_LISTA) break;
    linhas.push(linha);
    tamanho += linha.length + 1;
  }

  const mostrados = livros.slice(inicio, inicio + linhas.length);
  const haMais = inicio + linhas.length < livros.length;
  return { linhas, mostrados, haMais };
}

// ---------- Pecas do incentivo a leitura ----------
const pontos = (ctx, decimos) => leitura.formatarPontos(decimos, ctx.idioma);
const nomeDaConquista = (ctx, nivel) => biblia.paraEcra(leitura.nomeDaConquista(nivel, ctx.idioma), 'pt');
const primeiroNome = (nome) => biblia.paraEcra(String(nome || ''), 'pt').split(' ')[0].slice(0, 14);

// Volta a leitura no ponto seguinte (o capitulo a seguir ao que acabou)
function continuarLeitura(ctx) {
  const { proxima } = ctx.sessao.dados;
  return proxima ? ir(ctx, 'ler', { pos: proxima }) : con(tx(ctx, 'biblia_fim'));
}

// O texto de uma pergunta de fim de capitulo
function enunciado(ctx, pergunta) {
  const { livro, cap } = ctx.sessao.dados.concluido;
  if (pergunta.tipo === 'frase') return tx(ctx, 'cap_p_frase', { ref: leitura.nomeDoCapitulo(livro, cap, ctx.idioma) });
  return tx(ctx, 'cap_p_palavra', { frase: pergunta.frase });
}

async function abrirLivro(ctx, livro) {
  if (livro.caps === 1) return ir(ctx, 'ler', { pos: { livro: livro.codigo, cap: 1, vers: 1 } });
  return ir(ctx, 'b_capitulo', { livro: livro.codigo });
}

registarEcras({
  biblia: {
    // Sem Biblia no idioma da pessoa (ndau): o ecra explica porque, em vez de mostrar outra lingua
    mostrar: async (ctx) => (await avisoDeFalta(ctx)) || con(tx(ctx, 'biblia_menu')),
    tratar: async (ctx, entrada) => {
      if (entrada === '0') return ir(ctx, 'menu');
      if (await biblia.oQueFalta(ctx.idioma)) return opcaoInvalida(ctx);
      ctx.sessao.dados.existem = [...(await biblia.livrosDisponiveis(ctx.idioma))];
      if (entrada === '1') return ir(ctx, 'b_procurar');
      if (entrada === '2') {
        const pos = await biblia.obterPosicao(ctx.contacto.id);
        if (!pos) return con(`${tx(ctx, 'biblia_sem_leitura')}\n${tx(ctx, 'biblia_menu')}`);
        return ir(ctx, 'ler', { pos });
      }
      if (entrada === '3') return ir(ctx, 'b_livros', { testamento: 'AT', inicio: 0 });
      if (entrada === '4') return ir(ctx, 'b_livros', { testamento: 'NT', inicio: 0 });
      if (entrada === '5') return ir(ctx, 'l_pontos');
      if (entrada === '0') return ir(ctx, 'menu');
      return opcaoInvalida(ctx);
    },
  },

  // Caminho rapido: a pessoa escreve "Joao 3 16"
  b_procurar: {
    mostrar: (ctx) => con(tx(ctx, 'biblia_procurar')),
    tratar: (ctx, entrada) => {
      if (entrada === '0') return ir(ctx, 'biblia');
      const referencia = interpretarReferencia(entrada);
      if (!referencia) return con(tx(ctx, 'biblia_nao_encontrei', { texto: entrada.slice(0, 20) }));
      return ir(ctx, 'ler', { pos: { livro: referencia.livro.codigo, cap: referencia.cap, vers: referencia.vers } });
    },
  },

  // Caminho por menus: testamento -> livro -> capitulo
  b_livros: {
    mostrar: async (ctx) => {
      const { linhas, haMais } = paginaDeLivros(ctx);
      // Nenhum livro deste testamento no idioma da pessoa (ex.: Antigo Testamento em sena)
      if (linhas.length === 0) return avisoDeFalta(ctx, livrosDoTestamento(ctx.sessao.dados.testamento)[0].codigo);
      if (haMais) linhas.push(tx(ctx, 'mais'));
      linhas.push(tx(ctx, 'voltar'));
      return con(linhas.join('\n'));
    },
    tratar: (ctx, entrada) => {
      const { mostrados, haMais } = paginaDeLivros(ctx);
      const { inicio } = ctx.sessao.dados;
      if (entrada === '0') return inicio > 0 ? ir(ctx, 'b_livros', { inicio: 0 }) : ir(ctx, 'biblia');
      if (entrada === '9' && haMais) return ir(ctx, 'b_livros', { inicio: inicio + mostrados.length });
      const livro = mostrados[Number(entrada) - 1];
      return livro ? abrirLivro(ctx, livro) : opcaoInvalida(ctx);
    },
  },

  b_capitulo: {
    mostrar: (ctx) => {
      const livro = livroPorCodigo(ctx.sessao.dados.livro);
      return con(tx(ctx, 'biblia_capitulo', { livro: biblia.paraEcra(nomeDoLivro(livro, ctx.idioma), 'pt'), caps: livro.caps }));
    },
    tratar: (ctx, entrada) => {
      const livro = livroPorCodigo(ctx.sessao.dados.livro);
      if (entrada === '0') return ir(ctx, 'biblia');
      const cap = Number(entrada);
      if (!Number.isInteger(cap) || cap < 1 || cap > livro.caps) return opcaoInvalida(ctx);
      return ir(ctx, 'ler', { pos: { livro: livro.codigo, cap, vers: 1 } });
    },
  },

  // Ecra de leitura: o maximo de versiculos que couber, com o rodape fixo
  ler: {
    mostrar: async (ctx) => {
      const aviso = await avisoDeFalta(ctx, ctx.sessao.dados.pos.livro);
      if (aviso) {
        ctx.sessao.dados.proxima = null;
        ctx.sessao.dados.actual = null;
        return aviso;
      }
      const rodape = tx(ctx, 'biblia_rodape');
      const pagina = await biblia.paginaLeitura(ctx.idioma, ctx.sessao.dados.pos, orcamentoDeTexto(rodape));
      if (!pagina) {
        ctx.sessao.dados.proxima = null;
        ctx.sessao.dados.actual = null;
        return con(tx(ctx, (await biblia.bibliaCarregada()) ? 'biblia_fim' : 'biblia_sem_texto'));
      }

      ctx.sessao.dados.actual = pagina.pos;
      ctx.sessao.dados.proxima = pagina.proxima;
      await biblia.guardarPosicao(ctx.contacto.id, pagina.pos);
      // Para os pontos: regista ate que versiculo a pessoa ja leu este capitulo
      await leitura.marcarProgresso(ctx.contacto.id, { livro: pagina.pos.livro, cap: pagina.pos.cap, de: pagina.pos.vers, ate: pagina.ate });
      return con(`${pagina.texto}\n${rodape}`);
    },
    tratar: async (ctx, entrada) => {
      const { actual, proxima } = ctx.sessao.dados;
      if (entrada === '0') return ir(ctx, 'biblia');
      if (!actual) return opcaoInvalida(ctx);

      if (entrada === '1') {
        // Fim do capitulo: quem o leu todo ganha os pontos (uma so vez) e pode responder a perguntas
        const acabouCapitulo = !proxima || proxima.livro !== actual.livro || proxima.cap !== actual.cap;
        if (acabouCapitulo) {
          const feito = await leitura.concluirCapitulo(ctx.contacto.id, ctx.idioma, actual.livro, actual.cap, 'ussd');
          if (feito && feito.novo) {
            const concluido = { livro: actual.livro, cap: actual.cap, ganho: feito.ganho, decimos: feito.decimos, conquista: feito.conquista ? feito.conquista.pontos : null };
            const ecra = await ir(ctx, 'cap_concluido', { concluido });
            if (feito.conquista) ecra.depois = () => leitura.enviarDescoberta(ctx.contacto, feito.conquista, ctx.idioma);
            return ecra;
          }
        }
        if (!proxima) return con(tx(ctx, 'biblia_fim'));
        return ir(ctx, 'ler', { pos: proxima });
      }

      // Texto mais longo por SMS, a comecar no versiculo que esta no ecra
      if (entrada === '2') {
        const bloco = await biblia.blocoDeTexto(ctx.idioma, actual, TAMANHO_SMS_BIBLIA);
        if (!bloco) return opcaoInvalida(ctx);
        const mensagem = biblia.blocoParaSms(bloco, ctx.idioma).slice(0, 480);
        return con(tx(ctx, 'biblia_sms_enviado', { ref: biblia.referenciaCurta(bloco, ctx.idioma) }), () =>
          enviarTexto(ctx.contacto, mensagem, 'biblia')
        );
      }

      // Ouvir: o USSD fecha e o servidor liga de volta a ler a partir deste versiculo
      if (entrada === '3') {
        const destino = `biblia:${actual.livro}:${actual.cap}:${actual.vers}`;
        return fim(tx(ctx, 'chamada_a_caminho'), () => ligarPara(ctx.contacto, destino));
      }

      return opcaoInvalida(ctx);
    },
  },

  // Versiculo do dia
  versiculo: {
    mostrar: async (ctx) => {
      const versiculo = await biblia.versiculoDoDia(ctx.idioma);
      if (!versiculo) return (await avisoDeFalta(ctx)) || con(tx(ctx, 'biblia_sem_texto'));

      const rodape = tx(ctx, 'versiculo_rodape');
      let texto = `${versiculo.ref} ${biblia.paraEcra(versiculo.texto, versiculo.lingua)}`;
      const espaco = orcamentoDeTexto(rodape);
      if (texto.length > espaco) texto = `${texto.slice(0, texto.lastIndexOf(' ', espaco - 3))}...`;
      return con(`${texto}\n${rodape}`);
    },
    tratar: async (ctx, entrada) => {
      if (entrada === '0') return ir(ctx, 'menu');
      if (entrada === '1') return fim(tx(ctx, 'chamada_a_caminho'), () => ligarPara(ctx.contacto, 'versiculo'));
      if (entrada === '2') {
        const versiculo = await biblia.versiculoDoDia(ctx.idioma);
        if (!versiculo) return opcaoInvalida(ctx);
        // A referencia numa linha e o versiculo na seguinte
        const mensagem = `${versiculo.ref}\n${biblia.paraEcra(versiculo.texto, versiculo.lingua)}`.slice(0, 480);
        return con(tx(ctx, 'versiculo_sms_enviado'), () => enviarTexto(ctx.contacto, mensagem, 'versiculo'));
      }
      return opcaoInvalida(ctx);
    },
  },

  // ---------- Incentivo a leitura: fim de capitulo, perguntas, pontos, ranking e conquistas ----------
  // Aparece quando a pessoa acaba um capitulo que leu todo e que ainda nao tinha pontuado
  cap_concluido: {
    mostrar: (ctx) => {
      const { livro, cap, ganho, decimos, conquista } = ctx.sessao.dados.concluido;
      const nova = leitura.CONQUISTAS.find((nivel) => nivel.pontos === conquista);
      return con(
        tx(ctx, 'cap_concluido', {
          ref: leitura.nomeDoCapitulo(livro, cap, ctx.idioma),
          ganho: pontos(ctx, ganho),
          pontos: pontos(ctx, decimos),
          conquista: nova ? tx(ctx, 'cap_nova_conquista', { nome: nomeDaConquista(ctx, nova) }) : '',
        })
      );
    },
    tratar: async (ctx, entrada) => {
      if (entrada === '0') return ir(ctx, 'biblia');
      if (entrada === '2') return continuarLeitura(ctx);
      if (entrada !== '1') return opcaoInvalida(ctx);
      const { livro, cap } = ctx.sessao.dados.concluido;
      const perguntas = await leitura.perguntasDoCapitulo(ctx.idioma, livro, cap);
      if (!perguntas.length) return continuarLeitura(ctx);
      return ir(ctx, 'cap_pergunta', { perguntas, indice: 0, certas: 0, antes: '' });
    },
  },

  // Uma pergunta sobre o capitulo lido. As respostas ficam guardadas; os pontos nao dependem delas.
  cap_pergunta: {
    mostrar: (ctx) => {
      const { perguntas, indice, antes } = ctx.sessao.dados;
      const pergunta = perguntas[indice];
      const opcoes = pergunta.opcoes.map((opcao, i) => `${i + 1}. ${opcao}`).join('\n');
      return con(`${antes}${enunciado(ctx, pergunta)}\n${opcoes}`);
    },
    tratar: async (ctx, entrada) => {
      const { perguntas, indice, certas, concluido } = ctx.sessao.dados;
      const pergunta = perguntas[indice];
      const escolha = Number(entrada);
      if (![1, 2, 3].includes(escolha)) return opcaoInvalida(ctx);

      const certa = escolha === pergunta.certa;
      await leitura.guardarResposta(ctx.contacto.id, concluido.livro, concluido.cap, enunciado(ctx, pergunta), pergunta.opcoes[escolha - 1], certa);
      const seguinte = {
        certas: certas + (certa ? 1 : 0),
        antes: certa ? tx(ctx, 'cap_certo') : tx(ctx, 'cap_errado', { n: pergunta.certa }),
      };
      if (indice + 1 < perguntas.length) return ir(ctx, 'cap_pergunta', { ...seguinte, indice: indice + 1 });
      return ir(ctx, 'cap_resultado', seguinte);
    },
  },

  cap_resultado: {
    mostrar: (ctx) => {
      const { antes, certas, perguntas } = ctx.sessao.dados;
      return con(tx(ctx, 'cap_resultado', { antes, certas, total: perguntas.length }));
    },
    tratar: (ctx, entrada) => {
      if (entrada === '1') return continuarLeitura(ctx);
      if (entrada === '0') return ir(ctx, 'biblia');
      return opcaoInvalida(ctx);
    },
  },

  // Os pontos da pessoa (Biblia > 5)
  l_pontos: {
    mostrar: async (ctx) => {
      const meu = await leitura.resumo(ctx.contacto.id);
      const proxima = leitura.proximaConquista(meu.decimos);
      const actual = leitura.conquistaActual(meu.decimos);
      const estado = proxima
        ? tx(ctx, 'pontos_falta', { falta: pontos(ctx, proxima.pontos * 10 - meu.decimos), nome: nomeDaConquista(ctx, proxima) })
        : tx(ctx, 'pontos_conquista', { nome: nomeDaConquista(ctx, actual) });
      return con(tx(ctx, 'pontos_menu', { pontos: pontos(ctx, meu.decimos), capitulos: meu.capitulos, estado }));
    },
    tratar: (ctx, entrada) => {
      if (entrada === '1') return ir(ctx, 'l_rank');
      if (entrada === '2') return ir(ctx, 'l_conquistas');
      if (entrada === '0') return ir(ctx, 'biblia');
      return opcaoInvalida(ctx);
    },
  },

  l_rank: {
    mostrar: (ctx) => con(tx(ctx, 'rank_menu')),
    tratar: (ctx, entrada) => {
      if (entrada === '0') return ir(ctx, 'l_pontos');
      const periodo = ['dia', 'semana', 'mes', 'geral', 'igreja'][Number(entrada) - 1];
      return periodo ? ir(ctx, 'l_rank_ver', { periodo }) : opcaoInvalida(ctx);
    },
  },

  // Os tres primeiros do periodo e o lugar de quem esta a ver. Dos outros so aparece o primeiro nome.
  l_rank_ver: {
    mostrar: async (ctx) => {
      const { periodo } = ctx.sessao.dados;
      let igrejaId = null;
      if (periodo === 'igreja') {
        igrejaId = await leitura.igrejaDoContacto(ctx.contacto.id);
        if (!igrejaId) return con(tx(ctx, 'rank_sem_igreja'));
      }
      const lista = await leitura.ranking(periodo === 'igreja' ? 'geral' : periodo, igrejaId);
      const linhas = [tx(ctx, `rank_${periodo}`)];
      lista.slice(0, 3).forEach((leitor, i) => linhas.push(`${i + 1}. ${primeiroNome(leitor.nome)} ${pontos(ctx, leitor.decimos)}`));

      const lugar = lista.findIndex((leitor) => leitor.id === ctx.contacto.id);
      if (!lista.length) linhas.push(tx(ctx, 'rank_vazio'));
      else if (lugar >= 0) linhas.push(tx(ctx, 'rank_tu', { lugar: lugar + 1, pontos: pontos(ctx, lista[lugar].decimos) }));
      else linhas.push(tx(ctx, 'rank_tu_fora'));
      linhas.push(tx(ctx, 'voltar'));
      return con(linhas.join('\n'));
    },
    tratar: (ctx, entrada) => (entrada === '0' ? ir(ctx, 'l_rank') : opcaoInvalida(ctx)),
  },

  // As cinco conquistas. As que ainda faltam mostram os pontos precisos entre parenteses.
  l_conquistas: {
    mostrar: async (ctx) => {
      const minhas = await leitura.conquistasDe(ctx.contacto.id);
      const linhas = leitura.CONQUISTAS.map(
        (nivel, i) => `${i + 1}. ${nomeDaConquista(ctx, nivel)}${minhas.includes(nivel.pontos) ? '' : ` (${nivel.pontos})`}`
      );
      return con([tx(ctx, 'conquistas_titulo'), ...linhas, tx(ctx, 'voltar')].join('\n'));
    },
    tratar: async (ctx, entrada) => {
      if (entrada === '0') return ir(ctx, 'l_pontos');
      const nivel = leitura.CONQUISTAS[Number(entrada) - 1];
      if (!nivel) return opcaoInvalida(ctx);
      const minhas = await leitura.conquistasDe(ctx.contacto.id);
      if (minhas.includes(nivel.pontos)) return ir(ctx, 'l_descoberta', { nivel: nivel.pontos });
      const meu = await leitura.resumo(ctx.contacto.id);
      return con(tx(ctx, 'conquista_falta', { falta: pontos(ctx, nivel.pontos * 10 - meu.decimos), nome: nomeDaConquista(ctx, nivel) }));
    },
  },

  // A descoberta biblica de uma conquista ja desbloqueada (fica sempre aqui para reler)
  l_descoberta: {
    mostrar: (ctx) => {
      const nivel = leitura.CONQUISTAS.find((conquista) => conquista.pontos === ctx.sessao.dados.nivel);
      const texto = biblia.paraEcra(leitura.descobertaDaConquista(nivel, ctx.idioma), 'pt');
      return con(`${nomeDaConquista(ctx, nivel)}\n${texto}\n${tx(ctx, 'voltar')}`);
    },
    tratar: (ctx, entrada) => (entrada === '0' ? ir(ctx, 'l_conquistas') : opcaoInvalida(ctx)),
  },
});
