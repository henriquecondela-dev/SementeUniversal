// Todos os textos do USSD e dos SMS num so sitio, para ser facil mudar.
// Regras: sem acentos (um acento faz o limite do SMS cair de 160 para 70) e ecras curtos.
// "\n" muda de linha. Nos menus, "0" volta sempre ao ecra anterior.
const config = require('./config');

const VOLTAR = '0. Voltar';
const POR_DEFINIR = 'texto por definir';

// =====================================================================
// CONTEUDO DO DIA: e aqui que a equipa troca os textos.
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
};

module.exports = {
  conteudo,

  ussd: {
    // ---------- Geral ----------
    menuPrincipal:
      'Semente Universal\n1. Evangelizacao\n2. Biblia\n3. Versiculo do dia\n4. Mensagens\n5. Desafios\n6. Oracao\n7. Idioma\n8. Minha conta\n9. Sair',
    numeroDesconhecido: 'Este numero nao esta registado na Semente Universal. Fala com a tua igreja.',
    opcaoInvalida: 'Opcao invalida. Tenta de novo.',
    erroTemporario: 'Erro temporario. Tenta mais tarde.',
    emBreve: `Disponivel em breve.\n${VOLTAR}`,

    // ---------- 1. Evangelizacao (so membros) ----------
    soParaMembros: `A Evangelizacao e so para membros. Fala com a tua igreja.\n${VOLTAR}`,
    menuEvangelizacao: `Evangelizacao\n1. Registar pessoa\n2. Meus registos\n3. Estatisticas\n${VOLTAR}`,
    pedirNome: `Nome da pessoa:\n${VOLTAR}`,
    pedirNumero: `Numero da pessoa:\n${VOLTAR}`,
    nomeInvalido: 'Nome invalido. Tenta de novo.',
    numeroInvalido: 'Numero invalido. Usa o formato 84xxxxxxx.',
    numeroJaRegistado: 'Este numero ja esta registado.',
    pedirConsentimento: `A pessoa aceitou receber SMS e chamadas?\n1. Sim\n2. Nao\n${VOLTAR}`,
    registoCancelado: 'Registo cancelado. So registamos quem aceita.',
    registado: (nome) => `${nome} registado(a). Obrigado!`,
    semRegistos: `Ainda nao registaste ninguem.\n${VOLTAR}`,
    // linhas = uma linha por pessoa, ja feita no ussd.js
    meusRegistos: (total, linhas) => `Meus registos (${total}):\n${linhas}\n${VOLTAR}`,
    marcaSaiu: ' (saiu)',
    estatisticas: (total, activos, sairam) =>
      `Estatisticas\nRegistaste: ${total}\nActivos: ${activos}\nSairam: ${sairam}\n${VOLTAR}`,

    // ---------- 3. Versiculo do dia ----------
    versiculo: (referencia, texto) => `Versiculo do dia\n${referencia}\n${texto}\n1. Receber por SMS\n${VOLTAR}`,
    versiculoEnviado: 'Vais receber o versiculo do dia por SMS.',

    // ---------- 4. Mensagens ----------
    menuMensagens: `Mensagens\n1. Ler resumo do ultimo culto\n2. Receber resumo por SMS\n${VOLTAR}`,
    resumoCulto: (resumo) => `Ultimo culto\n${resumo}\n${VOLTAR}`,
    resumoEnviado: 'Vais receber o resumo do ultimo culto por SMS.',

    // ---------- 5. Desafios ----------
    desafio: (pergunta, opcoes) =>
      `Desafio do dia\n${pergunta}\n${opcoes.map((opcao, i) => `${i + 1}. ${opcao}`).join('\n')}\n${VOLTAR}`,
    desafioCerto: `Certo! Parabens.\n${VOLTAR}`,
    desafioErrado: (respostaCerta) => `Errado. A resposta certa e: ${respostaCerta}\n${VOLTAR}`,

    // ---------- 8. Minha conta ----------
    minhaConta: (nome, numero, tipo, desde) =>
      `Minha conta\nNome: ${nome}\nNumero: ${numero}\nTipo: ${tipo}\nDesde: ${desde}\n${VOLTAR}`,
    tipoMembro: 'Membro',
    tipoContacto: 'Contacto',

    // ---------- 9. Sair ----------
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
  },
};
