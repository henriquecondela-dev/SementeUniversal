// Todos os textos do USSD e dos SMS num so sitio, para ser facil mudar.
// Regras: sem acentos (um acento faz o limite do SMS cair de 160 para 70) e ecras ate 160 caracteres.
// "\n" muda de linha. Nos menus, "0" volta sempre ao ecra anterior.
const config = require('./config');

const VOLTAR = '0. Voltar';
const POR_DEFINIR = 'texto por definir';

// =====================================================================
// CONTEUDO DO DIA: e aqui que a equipa troca os textos.
// O versiculo, o resumo e o desafio so sao usados quando a base de dados nao tem
// conteudo aprovado (tabelas conteudos e quiz_perguntas).
// No ecra do telefone cabem cerca de 100 caracteres de texto; o que passar e cortado com "...".
// No SMS cabem 160 caracteres no total.
// =====================================================================
const conteudo = {
  versiculoDoDia: {
    referencia: POR_DEFINIR, // ex.: 'Joao 3:16'
    texto: POR_DEFINIR,
  },
  ultimoCulto: {
    resumo: POR_DEFINIR,
  },
  desafioDoDia: {
    pergunta: POR_DEFINIR,
    opcoes: [POR_DEFINIR, POR_DEFINIR, POR_DEFINIR],
    certa: 1, // numero da opcao certa: 1, 2 ou 3
  },
  // Uma por dia, pela ordem. Juntar mais linhas a vontade.
  mensagensDeEsperanca: [POR_DEFINIR],
};

module.exports = {
  conteudo,

  ussd: {
    // ---------- Primeiro ecra: como a pessoa quer usar o servico ----------
    ecraInicial: 'Semente Universal\n1. Ler (texto)\n2. Ouvir (audio)\n3. Modo simples\n0. Sair',
    // No simulador da Africa's Talking nao ha som
    audioSoNaPagina: `O audio demonstra-se na pagina Semente Voz. Aqui usa 1. Ler.\n${VOLTAR}`,
    menuSimples: `Modo simples\n1. Biblia\n2. Versiculo do dia\n3. Oracao\n9. Sair\n${VOLTAR}`,
    ateBreve: 'Ate breve. Deus te abencoe.',
    smsNaDemonstracao: 'Na demonstracao nao se enviam SMS.',

    // ---------- Geral ----------
    menuPrincipal:
      'Semente Universal\n1. Evangelizacao\n2. Biblia\n3. Versiculo do dia\n4. Mensagens\n5. Desafios\n6. Oracao\n7. Idioma\n8. Minha conta\n9. Sair',
    numeroDesconhecido: 'Este numero nao esta registado na Semente Universal. Fala com a tua igreja.',
    opcaoInvalida: 'Opcao invalida. Tenta de novo.',
    erroTemporario: 'Erro temporario. Tenta mais tarde.',
    emBreve: `Disponivel em breve.\n${VOLTAR}`,
    smsEnviado: 'SMS enviado. Deus te abencoe.',
    smsFalhou: 'Nao foi possivel enviar o SMS agora. Tenta mais tarde.',

    // ---------- 1. Evangelizacao (so membros) ----------
    soParaMembros: `A Evangelizacao e so para membros. Fala com a tua igreja.\n${VOLTAR}`,
    menuEvangelizacao: `Evangelizacao\n1. Registar pessoa\n2. Pessoas que acompanho\n3. Estatisticas\n${VOLTAR}`,
    pedirNome: `Nome da pessoa:\n${VOLTAR}`,
    pedirNumero: `Numero da pessoa:\n${VOLTAR}`,
    nomeInvalido: 'Nome invalido. Tenta de novo.',
    numeroInvalido: 'Numero invalido. Usa o formato 84xxxxxxx.',
    numeroJaRegistado: 'Este numero ja esta registado.',
    pedirConsentimento: `A pessoa aceitou receber SMS e chamadas?\n1. Sim\n2. Nao\n${VOLTAR}`,
    registoCancelado: 'Registo cancelado. So registamos quem aceita.',
    registado: (nome) => `${nome} registado(a). Obrigado!`,
    semPessoas: `Nao tens pessoas activas para acompanhar.\n${VOLTAR}`,
    // linhas = uma linha por pessoa (nome e numero), ja feita no ussd.js
    pessoasQueAcompanho: (total, linhas) => `Acompanho ${total}:\n${linhas}\n${VOLTAR}`,
    estatisticas: (total, activos, sairam) =>
      `Estatisticas\nRegistaste: ${total}\nActivos: ${activos}\nSairam: ${sairam}\n${VOLTAR}`,

    // ---------- 2. Biblia ----------
    menuBiblia: (referencia) => `Biblia\n1. Continuar: ${referencia}\n2. Escolher livro\n${VOLTAR}`,
    menuTestamento: `Biblia\n1. Antigo Testamento\n2. Novo Testamento\n${VOLTAR}`,
    listaDeLivros: (nomes, haMais) =>
      `${nomes.map((nome, i) => `${i + 1}. ${nome}`).join('\n')}\n${haMais ? '8. Mais\n' : ''}${VOLTAR}`,
    pedirCapitulo: (livro, total) => `${livro}\nEscreve o capitulo (1 a ${total}):\n${VOLTAR}`,
    pedirVersiculo: (livro, capitulo, total) => `${livro} ${capitulo}\nEscreve o versiculo (1 a ${total}):\n${VOLTAR}`,
    capituloInvalido: 'Capitulo invalido. Tenta de novo.',
    versiculoInvalido: 'Versiculo invalido. Tenta de novo.',
    leitura: (referencia, texto) => `${referencia}\n${texto}\n1. Seguinte\n2. Anterior\n${VOLTAR}`,
    bibliaIndisponivel: 'Biblia indisponivel de momento. Tenta mais tarde.',

    // ---------- 3. Versiculo do dia ----------
    versiculo: (referencia, texto) => `Versiculo do dia\n${referencia}\n${texto}\n1. Receber por SMS\n${VOLTAR}`,

    // ---------- 4. Mensagens ----------
    menuMensagens: `Mensagens\n1. Resumo do ultimo culto\n2. Receber resumo por SMS\n3. Mensagem de esperanca\n${VOLTAR}`,
    resumoCulto: (resumo) => `Ultimo culto\n${resumo}\n${VOLTAR}`,
    mensagemDeEsperanca: (mensagem) => `Mensagem de esperanca\n${mensagem}\n1. Receber por SMS\n${VOLTAR}`,

    // ---------- 5. Desafios ----------
    menuDesafios: `Desafios\n1. Desafio do dia\n2. Minha pontuacao\n${VOLTAR}`,
    desafio: (pergunta, opcoes) =>
      `Desafio do dia\n${pergunta}\n${opcoes.map((opcao, i) => `${i + 1}. ${opcao}`).join('\n')}\n${VOLTAR}`,
    // referencia = onde esta na Biblia (pode vir vazia)
    desafioCerto: (referencia) => `Certo! Parabens.${referencia ? `\n${referencia}` : ''}\n${VOLTAR}`,
    desafioErrado: (respostaCerta, referencia) =>
      `Errado. A resposta certa e: ${respostaCerta}${referencia ? `\n${referencia}` : ''}\n${VOLTAR}`,
    desafioJaRespondido: (acertou, respostaCerta) =>
      `Ja respondeste ao desafio de hoje: ${acertou ? 'certo' : 'errado'}.\nResposta certa: ${respostaCerta}\nVolta amanha!\n${VOLTAR}`,
    pontuacao: (certas, total) => `Minha pontuacao\nRespondidos: ${total}\nCertos: ${certas}\n${VOLTAR}`,
    pontuacaoSemRegisto: `A pontuacao so fica guardada para quem esta registado como contacto.\n${VOLTAR}`,

    // ---------- 6. Oracao ----------
    menuOracao: `Oracao\n1. Pedir que me liguem\n2. Estado do meu pedido\n${VOLTAR}`,
    confirmarOracao: `Queres que a equipa te ligue para orar contigo?\n1. Sim, liguem-me\n${VOLTAR}`,
    oracaoGuardada: 'Pedido guardado. A equipa vai ligar-te. Deus te abencoe.',
    oracaoJaPedida: 'Ja temos o teu pedido. A equipa vai ligar-te. Deus te abencoe.',
    semPedidosDeOracao: `Ainda nao fizeste nenhum pedido de oracao.\n${VOLTAR}`,
    estadoDaOracao: (data, estado) => `Pedido de oracao de ${data}\nEstado: ${estado}\n${VOLTAR}`,
    estadosDaOracao: { novo: 'por atender', atendido: 'atendido' },

    // ---------- 7. Idioma ----------
    menuIdioma: `Idioma\n1. Portugues\n2. English\n3. Sena\n4. Ndau\n${VOLTAR}`,
    idiomaPortugues: `O teu idioma e Portugues.\n${VOLTAR}`,

    // ---------- 8. Minha conta ----------
    menuMinhaConta: `Minha conta\n1. Ver os meus dados\n2. Cancelar a conta\n${VOLTAR}`,
    minhaConta: (nome, numero, tipo, desde) =>
      `Os meus dados\nNome: ${nome}\nNumero: ${numero}\nTipo: ${tipo}\nDesde: ${desde}\n${VOLTAR}`,
    tipoMembro: 'Membro',
    tipoContacto: 'Contacto',

    // ---------- 9. Sair / cancelar a conta ----------
    confirmarSairMembro: `Queres sair? Deixas de ser membro e de receber mensagens.\n1. Sim, sair\n${VOLTAR}`,
    confirmarSairContacto: `Queres sair? Deixas de receber mensagens.\n1. Sim, sair\n${VOLTAR}`,
    saiu: 'Saiste da Semente Universal. Deus te abencoe.',
  },

  sms: {
    boasVindas: (nome) =>
      `Ola ${nome}, es bem-vindo(a) a Semente Universal. Vais receber a Palavra no teu telefone. Para sair marca ${config.codigoUssd} e escolhe 9.`,
    // Vai no fim de cada SMS enviado a todos
    rodapeSair: ` Sair: marca ${config.codigoUssd} opcao 9`,
    // Pedidos pela propria pessoa no USSD
    versiculoDoDia: (referencia, texto) => `Versiculo do dia - ${referencia}: ${texto}`,
    resumoCulto: (resumo) => `Semente Universal, ultimo culto: ${resumo}`,
    mensagemDeEsperanca: (mensagem) => `Semente Universal: ${mensagem}`,
  },
};
