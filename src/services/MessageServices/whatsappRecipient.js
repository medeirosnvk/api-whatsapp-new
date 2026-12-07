/** Validações comuns aos envios: sessão conectada e número de destino com WhatsApp. */
const sessionsManager = require("../sessionsManager");

/** Devolve a sessão se ela existir e estiver conectada. Caso contrário lança erro. */
const getOpenSession = (sessionName) => {
  const session = sessionsManager.getSession(sessionName);

  if (!session || !session.client) {
    throw new Error(`Sessão ${sessionName} não encontrada.`);
  }

  if (session.connectionState !== "open") {
    throw new Error(`Sessão ${sessionName} não está conectada. Estado atual: ${session.connectionState}`);
  }

  return session;
};

/**
 * Normaliza o número (só dígitos, formato internacional 55 + DDD + número, 12 ou 13 dígitos),
 * confere se tem WhatsApp e devolve o JID ("<numero>@c.us").
 */
const resolveRegisteredJid = async (client, rawNumber) => {
  const number = String(rawNumber).replace(/\D/g, "");

  if (!number.startsWith("55") || number.length < 12 || number.length > 13) {
    throw new Error(`Número ${rawNumber} inválido. Deve estar no formato internacional começando com 55.`);
  }

  const jid = `${number}@c.us`;

  if (!(await client.isRegisteredUser(jid))) {
    throw new Error(`O número ${number} não está registrado no WhatsApp.`);
  }

  return jid;
};

module.exports = { getOpenSession, resolveRegisteredJid };
