// Estado de cada sessao USSD, guardado em memoria enquanto o menu esta aberto.
// A Africa's Talking envia sempre TUDO o que a pessoa escreveu (text = "1*Maria*84..."),
// por isso guardamos quantas entradas ja tratamos e em que ecra a pessoa esta.
// Se o servidor reiniciar a meio, a sessao e reconstruida a partir do text.
// A rede corta uma sessao USSD ao fim de 180 segundos, esteja a pessoa onde estiver.
// Depois disso o que ficou a meio perde-se: so conta o que ja foi gravado na base de dados.
const VALIDADE_MS = 180 * 1000;

const sessoes = new Map();

function limparAntigas() {
  const limite = Date.now() - VALIDADE_MS;
  for (const [id, sessao] of sessoes) {
    if (sessao.criadaEm < limite) sessoes.delete(id);
  }
}

function novaSessao() {
  return { consumidas: 0, ecra: null, dados: {}, ultima: null, criadaEm: Date.now() };
}

// Devolve a sessao guardada ou cria uma nova. Sem id (teste com curl), a sessao nao fica guardada.
function obterSessao(id, totalDeEntradas) {
  limparAntigas();
  let sessao = id ? sessoes.get(id) : null;

  // Menos entradas do que as ja tratadas: e uma sessao nova com um id repetido
  if (!sessao || sessao.consumidas > totalDeEntradas) {
    sessao = novaSessao();
    if (id) sessoes.set(id, sessao);
  }

  return sessao;
}

function fecharSessao(id) {
  if (id) sessoes.delete(id);
}

module.exports = { obterSessao, fecharSessao };
