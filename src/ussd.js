// Menu USSD. Regra principal: so um membro activo pode registar contactos.
// A Africa's Talking envia phoneNumber (quem marcou) e text (tudo o que escreveu, separado por *).
const { consultar } = require('./bd');
const { normalizarTelefone } = require('./telefone');
const { enviarBoasVindas, tirarAcentos } = require('./sms');

async function buscarMembro(telefone) {
  const linhas = await consultar('SELECT * FROM membros WHERE telefone = ? AND activo = 1', [telefone]);
  return linhas[0];
}

async function buscarContacto(telefone) {
  const linhas = await consultar('SELECT * FROM contactos WHERE telefone = ?', [telefone]);
  return linhas[0];
}

async function sairDoServico(contactoId) {
  await consultar("UPDATE contactos SET estado = 'inactivo', saiu_em = NOW() WHERE id = ?", [contactoId]);
}

// O membro que sai deixa de poder registar. So a equipa o reactiva (PATCH /api/membros/:id).
async function desactivarMembro(membroId) {
  await consultar('UPDATE membros SET activo = 0 WHERE id = ?', [membroId]);
}

// Devolve { texto, depois }. "depois" corre so depois de responder, porque a sessao USSD fecha se demorarmos.
async function tratarUssd(numeroQueMarcou, textoRecebido) {
  const telefone = normalizarTelefone(numeroQueMarcou) || numeroQueMarcou;
  const partes = textoRecebido ? textoRecebido.split('*') : [];

  const membro = await buscarMembro(telefone);
  const contacto = await buscarContacto(telefone);

  // ---------- Membro ----------
  if (membro) {
    if (partes.length === 0) {
      return { texto: 'CON Semente Universal\n1. Registar contacto\n9. Sair do servico' };
    }

    const [opcao, nome, numero, aceitou] = partes;

    if (opcao === '9' && partes.length === 1) {
      await desactivarMembro(membro.id);
      if (contacto && contacto.estado === 'activo') await sairDoServico(contacto.id);
      return { texto: 'END Saiste da Semente Universal. Deus te abencoe.' };
    }

    if (opcao !== '1' || partes.length > 4) return { texto: 'END Opcao invalida. Tenta de novo.' };
    if (partes.length === 1) return { texto: 'CON Nome da pessoa:' };

    const nomeLimpo = nome.trim();
    if (nomeLimpo.length < 2 || nomeLimpo.length > 50) return { texto: 'END Nome invalido. Tenta de novo.' };
    if (partes.length === 2) return { texto: 'CON Numero da pessoa:' };

    const telefoneDaPessoa = normalizarTelefone(numero);
    if (!telefoneDaPessoa) return { texto: 'END Numero invalido. Usa o formato 84xxxxxxx.' };

    const existente = await buscarContacto(telefoneDaPessoa);
    if (existente && existente.estado === 'activo') return { texto: 'END Este numero ja esta registado.' };

    // Consentimento: so registamos quem aceitou receber as mensagens
    if (partes.length === 3) return { texto: 'CON A pessoa aceitou receber SMS e chamadas?\n1. Sim\n2. Nao' };
    if (aceitou === '2') return { texto: 'END Registo cancelado. So registamos quem aceita.' };
    if (aceitou !== '1') return { texto: 'END Opcao invalida. Tenta de novo.' };

    return registarContacto(membro, nomeLimpo, telefoneDaPessoa, existente);
  }

  // ---------- Contacto activo ----------
  if (contacto && contacto.estado === 'activo') {
    if (partes.length === 0) return { texto: 'CON Semente Universal\n9. Sair do servico' };
    if (partes.length === 1 && partes[0] === '9') {
      await sairDoServico(contacto.id);
      return { texto: 'END Saiste da Semente Universal. Deus te abencoe.' };
    }
    return { texto: 'END Opcao invalida. Tenta de novo.' };
  }

  // ---------- Numero desconhecido ----------
  return { texto: 'END Este numero nao esta registado na Semente Universal. Fala com a tua igreja.' };
}

// So chega aqui depois do consentimento. "existente" e o contacto que saiu antes (ou nada).
async function registarContacto(membro, nome, telefone, existente) {
  let contactoId;
  if (existente) {
    // Saiu antes e foi registado de novo: volta a activo
    await consultar("UPDATE contactos SET estado = 'activo', saiu_em = NULL, nome = ? WHERE id = ?", [nome, existente.id]);
    contactoId = existente.id;
  } else {
    const resultado = await consultar('INSERT INTO contactos (nome, telefone, registado_por) VALUES (?, ?, ?)', [
      nome,
      telefone,
      membro.id,
    ]);
    contactoId = resultado.insertId;
  }

  return {
    texto: `END ${nome} registado(a). Obrigado!`,
    depois: () => enviarBoasVindas({ id: contactoId, nome, telefone }),
  };
}

// Rota: POST /callbacks/:segredo/ussd
async function rotaUssd(pedido, resposta) {
  const { phoneNumber, text } = pedido.body;
  let resultado;

  try {
    resultado = await tratarUssd(phoneNumber, text || '');
  } catch (erro) {
    console.error('[ussd] erro:', erro);
    resultado = { texto: 'END Erro temporario. Tenta mais tarde.' };
  }

  // Sem acentos: o nome escrito pelo membro pode traze-los
  resposta.type('text/plain').send(tirarAcentos(resultado.texto));

  if (resultado.depois) {
    resultado.depois().catch((erro) => console.error('[ussd] erro depois do registo:', erro));
  }
}

module.exports = { rotaUssd };
