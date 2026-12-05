// Ecras do desafio biblico no USSD.
const { registarEcras, con, fim, tx, ir, opcaoInvalida } = require('./ussd-base');
const quiz = require('./quiz');
const { ligarPara } = require('./voz');
const { tirarAcentos, aspasSimples } = require('./sms');

const semAcentos = (texto) => tirarAcentos(aspasSimples(texto));

registarEcras({
  quiz: {
    mostrar: (ctx) => con(tx(ctx, 'quiz_menu')),
    tratar: (ctx, entrada) => {
      if (entrada === '1') return ir(ctx, 'q_pergunta');
      if (entrada === '2') return ir(ctx, 'q_pontos');
      if (entrada === '3') return fim(tx(ctx, 'chamada_a_caminho'), () => ligarPara(ctx.contacto, 'quiz'));
      if (entrada === '0') return ir(ctx, 'menu');
      return opcaoInvalida(ctx);
    },
  },

  q_pergunta: {
    mostrar: async (ctx) => {
      const pergunta = await quiz.proximaPergunta(ctx.contacto.id, ctx.idioma);
      ctx.sessao.dados.perguntaId = pergunta ? pergunta.id : null;
      if (!pergunta) return con(tx(ctx, 'quiz_sem_perguntas'));
      // As perguntas guardam-se com acentos (para a voz); no ecra saem sem eles
      return con(semAcentos(`${pergunta.pergunta}\n1. ${pergunta.opcao_a}\n2. ${pergunta.opcao_b}\n3. ${pergunta.opcao_c}`));
    },
    tratar: async (ctx, entrada) => {
      const { perguntaId } = ctx.sessao.dados;
      if (entrada === '0' || !perguntaId) return ir(ctx, 'quiz');
      if (!['1', '2', '3'].includes(entrada)) return opcaoInvalida(ctx);

      const pergunta = await quiz.buscarPergunta(perguntaId);
      const resultado = await quiz.responder(ctx.contacto.id, pergunta, Number(entrada));
      return ir(ctx, 'q_resultado', { resultado });
    },
  },

  q_resultado: {
    mostrar: (ctx) => {
      const { certa, resposta, referencia } = ctx.sessao.dados.resultado;
      return con(semAcentos(tx(ctx, certa ? 'quiz_certo' : 'quiz_errado', { resposta, ref: referencia })));
    },
    tratar: (ctx, entrada) => {
      if (entrada === '1') return ir(ctx, 'q_pergunta');
      if (entrada === '0') return ir(ctx, 'quiz');
      return opcaoInvalida(ctx);
    },
  },

  q_pontos: {
    mostrar: async (ctx) => con(tx(ctx, 'quiz_pontos', await quiz.pontuacao(ctx.contacto.id))),
    tratar: (ctx) => ir(ctx, 'quiz'),
  },
});
