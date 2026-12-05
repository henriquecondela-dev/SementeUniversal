// Todos os textos do USSD e dos SMS num so sitio, para ser facil mudar.
// Regras: sem acentos (um acento faz o limite do SMS cair de 160 para 70) e ecras curtos.
// "\n" muda de linha. Nos menus, "0" volta sempre ao ecra anterior.
const config = require('./config');

const VOLTAR = '0. Voltar';

module.exports = {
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
  },
};
