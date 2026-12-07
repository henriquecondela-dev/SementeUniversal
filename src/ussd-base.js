// Pecas comuns a todos os ecras do USSD.
// Cada ecra tem duas funcoes:
//   mostrar(ctx)          -> devolve o texto do ecra
//   tratar(ctx, entrada)  -> recebe o que a pessoa escreveu nesse ecra e devolve o ecra seguinte
// ctx = { telefone, membro, contacto, idioma, sessao: { ecra, dados } }
const { t } = require('./textos');

const LIMITE_ECRA = 182; // caracteres que cabem num ecra USSD (a contar com o "CON ")

const ecras = {};

function registarEcras(novos) {
  Object.assign(ecras, novos);
}

// CON = o menu continua aberto; END = a sessao fecha.
// "depois" e uma funcao que corre so depois de responder (SMS, chamadas): a sessao fecha se demorarmos.
const con = (texto, depois) => ({ texto: `CON ${texto}`, depois });
const fim = (texto, depois) => ({ texto: `END ${texto}`, fim: true, depois });

// Texto no idioma da pessoa
const tx = (ctx, chave, valores) => t(ctx.idioma, chave, valores);

// Muda de ecra e mostra-o
async function ir(ctx, nome, dados) {
  ctx.sessao.ecra = nome;
  if (dados) ctx.sessao.dados = { ...ctx.sessao.dados, ...dados };
  return ecras[nome].mostrar(ctx);
}

// Entrada que nao existe: volta a mostrar o mesmo ecra com um aviso por cima
async function opcaoInvalida(ctx) {
  const ecra = await ecras[ctx.sessao.ecra].mostrar(ctx);
  if (ecra.fim) return ecra;
  const comAviso = `CON ${tx(ctx, 'opcao_invalida')}\n${ecra.texto.slice(4)}`;
  return comAviso.length <= LIMITE_ECRA ? { ...ecra, texto: comAviso } : ecra;
}

function tratarEntrada(ctx, entrada) {
  return ecras[ctx.sessao.ecra].tratar(ctx, entrada);
}

module.exports = { LIMITE_ECRA, registarEcras, con, fim, tx, ir, opcaoInvalida, tratarEntrada };
