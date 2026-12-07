// Ligacao ao Holyrics (programa de projecao usado nas igrejas), pelo "API Server" do proprio programa.
// No Holyrics: Ficheiro > Configuracoes > API Server > activar, criar um token e dar-lhe permissao
// para a accao GetCurrentPresentation. O computador do Holyrics tem de estar na mesma rede do servidor.
const { interpretarReferencia } = require('./biblia-livros');
const { consultar } = require('./bd');
const { tirarAcentos, aspasSimples } = require('./sms');

const LIMITE_SMS = 160;

// Pergunta ao Holyrics o que esta a ser mostrado agora. Devolve { tipo, nome } ou null se nao ha nada.
async function apresentacaoActual(url, token) {
  const endereco = new URL('/api/GetCurrentPresentation', url);
  if (!['http:', 'https:'].includes(endereco.protocol)) throw new Error('Endereco invalido');
  endereco.searchParams.set('token', token);

  const resposta = await fetch(endereco, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(5000),
  });
  if (!resposta.ok) throw new Error(`O Holyrics respondeu ${resposta.status}`);

  const corpo = await resposta.json();
  if (corpo.status && corpo.status !== 'ok') throw new Error(corpo.error || 'O Holyrics recusou o pedido (ver o token e as permissoes)');
  const dados = corpo.data;
  if (!dados || !dados.name) return null;
  return { tipo: String(dados.type || ''), nome: String(dados.name) };
}

// Transforma o que esta no ecra da igreja num SMS pronto a enviar (sem acentos, ate 160 caracteres).
// Se for uma passagem biblica, junta o texto do versiculo a partir da nossa Biblia.
async function sugerirSms(apresentacao) {
  let texto = apresentacao.nome;
  const referencia = interpretarReferencia(apresentacao.nome);
  if (referencia) {
    const linhas = await consultar(
      "SELECT texto FROM biblia_versiculos WHERE idioma = 'pt' AND livro = ? AND capitulo = ? AND versiculo = ?",
      [referencia.livro.codigo, referencia.cap, referencia.vers]
    );
    if (linhas[0]) texto = `${referencia.livro.nomes.pt} ${referencia.cap}:${referencia.vers} ${linhas[0].texto}`;
  }
  texto = tirarAcentos(aspasSimples(texto)).replace(/\s+/g, ' ').trim();
  return texto.length > LIMITE_SMS ? `${texto.slice(0, LIMITE_SMS - 3).trimEnd()}...` : texto;
}

module.exports = { apresentacaoActual, sugerirSms };
