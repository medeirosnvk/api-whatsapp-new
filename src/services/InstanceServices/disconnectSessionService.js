const sessionsManager = require("../sessionsManager");
const clientDataStore = require("./clientDataStore");
const { removeSessionAuth } = require("./sessionAuthFiles");

/** Faz logout, apaga a autenticação, encerra o client e remove a sessão da memória e do clientData.json. */
const disconnectSession = async (sessionName) => {
  const session = sessionsManager.getSession(sessionName);

  if (!session || !session.client) {
    console.log(`Sessão ${sessionName} não encontrada.`);
    return;
  }

  if (session.client.info) {
    console.log(`Cliente ${sessionName} está ativo e pronto para logout.`);
  } else {
    console.log(`Cliente ${sessionName} não está inicializado ou já foi destruído.`);
  }

  try {
    try {
      await session.client.logout();
      console.log(`Logout da sessão ${sessionName} realizado com sucesso.`);
    } catch (logoutError) {
      // Se o logout falhar, segue com a limpeza
      console.error(`Erro ao realizar logout da sessão ${sessionName}. Prosseguindo com a limpeza...`, logoutError);
    }

    removeSessionAuth(sessionName);

    await session.client.destroy();
    sessionsManager.removeSession(sessionName);
    console.log(`Sessão ${sessionName} removida da memória com sucesso.`);

    clientDataStore.remove(sessionName);
    console.log(`Sessão ${sessionName} removida do clientData.json.`);
  } catch (error) {
    console.error(`Erro ao desconectar a sessão ${sessionName}:`, error);
    throw error;
  }
};

module.exports = { disconnectSession };
