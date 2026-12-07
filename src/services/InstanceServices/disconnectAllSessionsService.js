const { disconnectSession } = require("./disconnectSessionService");
const { listSessionAuthNames } = require("./sessionAuthFiles");

/** Desconecta todas as sessões que têm pasta de autenticação. */
const disconnectAllSessions = async () => {
  try {
    for (const sessionName of listSessionAuthNames()) {
      await disconnectSession(sessionName);
    }
  } catch (error) {
    console.error("Erro ao ler o diretório de sessões:", error);
    throw error;
  }
};

module.exports = { disconnectAllSessions };
