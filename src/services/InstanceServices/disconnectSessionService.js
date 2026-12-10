const sessionsManager = require("../sessionsManager");
const clientDataStore = require("./clientDataStore");
const { removeSessionAuth } = require("./sessionAuthFiles");
const { deleteQRCodeImage } = require("./saveQRCodeImageService");
const { emit: emitChatEvent } = require("../chatEvents");
const { cancelRecovery } = require("./createSessionService");

const LOGOUT_TIMEOUT_MS = 15000;

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`tempo esgotado (${ms / 1000} s)`)), ms))]);

/**
 * Exclui a conexão em qualquer estado (conectada, aguardando QR Code ou desconectada):
 * faz logout no WhatsApp quando possível, fecha o navegador e apaga autenticação,
 * QR Code e registro no clientData.json. Devolve false se a sessão não existia.
 */
const disconnectSession = async (sessionName) => {
  cancelRecovery(sessionName);
  const session = sessionsManager.getSession(sessionName);
  const client = session?.client;
  const known = clientDataStore.exists() && Boolean(clientDataStore.get(sessionName));

  if (client) {
    // Evita que o prazo do QR Code tente descartar a sessão depois
    clearTimeout(client.qrTimeout);
    client.connectionState = "removed";
    sessionsManager.removeSession(sessionName);

    if (client.info) {
      try {
        await withTimeout(client.logout(), LOGOUT_TIMEOUT_MS);
        console.log(`Logout da sessão ${sessionName} realizado com sucesso.`);
      } catch (error) {
        console.error(`Erro no logout da sessão ${sessionName}. Prosseguindo com a limpeza...`, error.message);
      }
    }

    await withTimeout(client.destroy(), LOGOUT_TIMEOUT_MS).catch((error) =>
      console.error(`Erro ao fechar o navegador da sessão ${sessionName}:`, error.message)
    );
  }

  const hadAuth = removeSessionAuth(sessionName);
  deleteQRCodeImage(sessionName);
  if (known) clientDataStore.remove(sessionName);

  const existed = Boolean(client) || known || hadAuth;
  if (existed) {
    console.log(`Sessão ${sessionName} excluída.`);
    emitChatEvent({ type: "session", sessionName, state: "removed" });
  }

  return existed;
};

module.exports = { disconnectSession };
