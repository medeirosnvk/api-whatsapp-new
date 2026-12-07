const sessionsManager = require("../sessionsManager");
const clientDataStore = require("./clientDataStore");
const { removeSessionAuth, listSessionAuthNames } = require("./sessionAuthFiles");

/**
 * Apaga as sessões que não estão conectadas ('open') e as pastas de autenticação
 * que não têm registro no clientData.json.
 */
const deleteUnusedSessions = async () => {
  try {
    clientDataStore.update((clientData) => {
      for (const sessionName of Object.keys(clientData)) {
        if (clientData[sessionName].connectionState !== "open") {
          removeSessionAuth(sessionName);
          delete clientData[sessionName];
        }
      }

      for (const sessionName of listSessionAuthNames()) {
        if (!clientData[sessionName]) {
          removeSessionAuth(sessionName);
          sessionsManager.removeSession(sessionName);
        }
      }
    });

    console.log("Dados das sessões atualizados no arquivo JSON.");
  } catch (error) {
    console.error("Erro ao limpar sessões não utilizadas:", error);
  }
};

module.exports = { deleteUnusedSessions };
