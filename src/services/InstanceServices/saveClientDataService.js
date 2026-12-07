const clientDataStore = require("./clientDataStore");

/** Grava no clientData.json o estado atual do client da sessão. */
const addOrUpdateDataSession = (client) => {
  if (!client.sessionName) {
    console.error("Erro: 'sessionName' está indefinido no objeto client.");
    return;
  }

  const serverDateTime = new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" });
  const userId = client.info && client.info.wid ? client.info.wid.user : null;

  try {
    clientDataStore.upsert(client.sessionName, {
      sessionName: client.sessionName,
      connectionState: client.connectionState || "unknown",
      wid: { user: userId },
      connectionDateTime: serverDateTime,
      lastLoggedOut: client.lastLoggedOut || null,
    });
    console.log("Dados salvos com sucesso em clientData.json.");
  } catch (error) {
    console.error("Erro ao salvar os dados do cliente:", error);
  }
};

module.exports = { addOrUpdateDataSession };
