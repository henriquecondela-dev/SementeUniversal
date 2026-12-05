// Transforma QUALQUER ecra USSD em texto para ser falado. Nao conhece os menus:
// le o ecra linha a linha, por isso um menu novo e ouvido sem trabalho extra.
//   "1. Biblia"  ->  "Prima 1 para Bíblia."
// Os ecras USSD nao tem acentos; aqui voltamos a po-los (so na fala, o USSD fica igual).
// Uma palavra nova sem acento ouve-se na mesma; para soar melhor, junta-la a lista PALAVRAS.

// Frases inteiras onde uma palavra sem acento tem dois sentidos ("e" / "é", "esta" / "está")
const FRASES = [
  ['e so para membros', 'é só para membros'],
  ['idioma e Portugues', 'idioma é Português'],
  ['resposta certa e:', 'resposta certa é:'],
  ['nao esta registado', 'não está registado'],
  ['ja esta registado', 'já está registado'],
  ['quem esta registado', 'quem está registado'],
  ['formato 84xxxxxxx', 'formato 8 4, seguido de sete algarismos'],
  ['Aqui usa 1. Ler.', 'Aqui, prima 1 para ler.'],
  ['registado(a)', 'registado'],
  ['bem-vindo(a)', 'bem-vindo'],
  ['Tessalonic.', 'Tessalonicenses'],
];

// Palavras dos menus: sem acento -> com acento (maiusculas e minusculas tratadas a seguir)
const PALAVRAS = {
  biblia: 'bíblia', versiculo: 'versículo', versiculos: 'versículos', capitulo: 'capítulo', capitulos: 'capítulos',
  oracao: 'oração', evangelizacao: 'evangelização', pontuacao: 'pontuação', demonstracao: 'demonstração',
  sessao: 'sessão', opcao: 'opção', opcoes: 'opções', nao: 'não', ja: 'já', so: 'só', ate: 'até', ola: 'olá',
  numero: 'número', estatisticas: 'estatísticas', portugues: 'português', audio: 'áudio', pagina: 'página',
  invalida: 'inválida', invalido: 'inválido', temporario: 'temporário', disponivel: 'disponível',
  indisponivel: 'indisponível', possivel: 'possível', ultimo: 'último', esperanca: 'esperança',
  abencoe: 'abençoe', amanha: 'amanhã', parabens: 'parabéns', sairam: 'saíram', saiste: 'saíste',
  ninguem: 'ninguém', tambem: 'também', ecra: 'ecrã', cantico: 'cântico',
  // Livros da Biblia
  genesis: 'génesis', exodo: 'êxodo', levitico: 'levítico', numeros: 'números', deuteronomio: 'deuteronómio',
  josue: 'josué', juizes: 'juízes', cronicas: 'crónicas', jo: 'jó', proverbios: 'provérbios', isaias: 'isaías',
  lamentacoes: 'lamentações', joao: 'joão', corintios: 'coríntios', galatas: 'gálatas', efesios: 'efésios',
  timoteo: 'timóteo',
};

function porAcentos(texto) {
  let comAcentos = texto;
  for (const [semAcento, comAcento] of FRASES) comAcentos = comAcentos.split(semAcento).join(comAcento);

  // Troca palavra a palavra, mantendo a maiuscula inicial ("Biblia" -> "Bíblia")
  return comAcentos.replace(/[A-Za-z]+/g, (palavra, posicao, tudo) => {
    // Nao mexer em palavras que ja trazem acentos (ex.: versiculos vindos da base de dados)
    const vizinhos = (tudo[posicao - 1] || '') + (tudo[posicao + palavra.length] || '');
    if (/[À-ɏ]/.test(vizinhos)) return palavra;

    const certa = PALAVRAS[palavra.toLowerCase()];
    if (!certa) return palavra;
    return palavra[0] === palavra[0].toUpperCase() ? certa[0].toUpperCase() + certa.slice(1) : certa;
  });
}

// Coisas que a voz le mal se ficarem como estao no ecra
function prepararParaVoz(texto) {
  return (
    texto
      // "Joao 3:16" -> "João, capítulo 3, versículo 16"
      .replace(/ (\d+):(\d+)/g, ', capítulo $1, versículo $2')
      // numeros de telefone: algarismo a algarismo
      .replace(/\+?\d{7,}/g, (numero) => (numero[0] === '+' ? 'mais ' : '') + numero.replace('+', '').split('').join(' '))
      // "(1 a 21)" -> "de 1 a 21"
      .replace(/\((\d+) a (\d+)\)/g, 'de $1 a $2')
      .replace(/\.\.\.$/, '.')
  );
}

const comPonto = (frase) => (/[.!?:,;]$/.test(frase) ? frase : `${frase}.`);

// ecra = texto do ecra sem "CON " / "END ". opcoes.fim = a sessao acabou.
// opcoes.entrada = 'texto' ou 'numero' quando o ecra pede para escrever.
function ecraParaFala(ecra, opcoes = {}) {
  const frases = [];

  for (const linhaDoEcra of ecra.split('\n')) {
    const linha = linhaDoEcra.trim();
    if (!linha) continue;

    const opcao = linha.match(/^(\d+)\. (.+)$/);
    if (opcao) {
      const texto = prepararParaVoz(porAcentos(opcao[2]));
      frases.push(`Prima ${opcao[1]} para ${/^(Voltar|Sair|Mais|Sim|Seguinte|Anterior)\b/.test(texto) ? texto[0].toLowerCase() + texto.slice(1) : texto}.`);
      continue;
    }

    const item = linha.match(/^- (.+)$/); // linha de uma lista
    frases.push(comPonto(prepararParaVoz(porAcentos(item ? item[1] : linha))));
  }

  if (opcoes.entrada === 'texto') {
    // O "0. Voltar" ja foi lido; aqui o 0 tambem se escreve
    frases.push('Escreva no teclado e carregue em Enter. Aqui, os números e o asterisco também são texto.');
  } else if (opcoes.entrada === 'numero') {
    frases.push('Marque o número e termine com cardinal.');
  }
  if (opcoes.fim) frases.push('Fim da sessão.');

  return frases.join(' ');
}

module.exports = { ecraParaFala };
