const clientDataStore = require("./clientDataStore");
const { removeSessionAuth } = require("./sessionAuthFiles");

/** Apaga uma sessão já desconectada: pasta de autenticação e registro no clientData.json. */
const deleteSession = (sessionName) => {
  const session = clientDataStore.get(sessionName);

  if (!session || session.connectionState !== "disconnected") {
    return { error: "Sessão não encontrada ou não está desconectada." };
  }

  try {
    removeSessionAuth(sessionName);
  } catch (error) {
    console.error(`Erro ao remover o diretório da sessão ${sessionName}:`, error);
    return { error: `Erro ao remover o diretório da sessão ${sessionName}.` };
  }

  try {
    clientDataStore.remove(sessionName);
    console.log("Dados das sessões atualizados no arquivo JSON.");
  } catch (error) {
    console.error("Erro ao salvar os dados do cliente:", error);
    return { error: "Erro ao salvar os dados do cliente." };
  }

  return { success: `Sessão ${sessionName} removida com sucesso.` };
};

module.exports = { deleteSession };
