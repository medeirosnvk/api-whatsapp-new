require("dotenv").config();
const { Client, LocalAuth } = require("whatsapp-web.js");
const { saveQRCodeImage } = require("./saveQRCodeImageService");
const fs = require("fs");
const path = require("path");
const { MEDIA_DIR } = require("../../config/paths");
const saveClientDataService = require("../../services/InstanceServices/saveClientDataService");
const sessionsManager = require("../../services/sessionsManager");
const qrcode = require("qrcode-terminal");
const utils = require("../utils");
const { emit: emitChatEvent, serializeMessage } = require("../chatEvents");

const sessionsInProgress = new Set();

const emitSessionState = (sessionName, state) => emitChatEvent({ type: "session", sessionName, state });

const createSession = async (sessionName) => {
  const session = sessionsManager.getSession(sessionName);

  // Verifica se a sessão já está sendo criada e não está conectada
  if (sessionsInProgress.has(sessionName)) {
    if (session && session.connectionState !== "open") {
      console.log(`A sessão ${sessionName} já está sendo criada. Aguardando...`);
      return null; // A sessão está sendo criada, aguardar
    }
  }

  // Marca a sessão como em criação
  sessionsInProgress.add(sessionName);

  // Se a sessão já existir, mas não estiver conectada, loga que está em processo
  if (session) {
    if (session.connectionState === "open") {
      console.log(`A sessão ${sessionName} já está conectada.`);
      return session; // Retorna a sessão se já estiver conectada
    }
    console.log(`A sessão ${sessionName} existe, mas não está conectada.`);
  }

  let isQRFunctionExposed = false;

  try {
    const localAuth = new LocalAuth({ clientId: sessionName });
    const client = new Client({
      authStrategy: localAuth,
      puppeteer: {
        headless: true,
        args: [
          "--no-default-browser-check",
          "--disable-session-crashed-bubble",
          "--disable-dev-shm-usage",
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-accelerated-2d-canvas",
          "--no-first-run",
        ],
      },
    });

    client.sessionName = sessionName;
    client.connectionState = "connecting";

    // Atualiza a sessão no SessionManager
    sessionsManager.addSession(sessionName, client, { connectionState: "connecting" });

    const qrTimeout = setTimeout(() => {
      if (client.connectionState !== "open") {
        client.connectionState = "disconnected";
        console.log(`Tempo esgotado para a sessão ${sessionName}. Desconectando...`);
        client.destroy();
        sessionsManager.removeSession(sessionName);
      }
    }, 30 * 60 * 1000);

    client.on("qr", async (qr) => {
      try {
        if (!isQRFunctionExposed) {
          console.log(`QR Code para a sessão ${sessionName}:`);
          qrcode.generate(qr, { small: true });
          await saveQRCodeImage(qr, sessionName);
          isQRFunctionExposed = true;
        }
      } catch (error) {
        console.error("Erro ao lidar com QR Code:", error.message);
      }
    });

    client.on("ready", async () => {
      try {
        if (qrTimeout) {
          clearTimeout(qrTimeout);
          console.log("Timeout de QR Code limpo com sucesso.");
        }

        client.connectionState = "open";

        // Salvar os dados do cliente no sessionManager
        saveClientDataService.addOrUpdateDataSession(client);
        sessionsManager.updateSession(sessionName, {
          client,
          connectionState: "open",
        });

        emitSessionState(sessionName, "open");
        console.log(`Sessão ${sessionName} foi salva como 'open' no sessionsManager.`);
        console.log(`Sessão ${sessionName} está pronta!`);
      } catch (error) {
        console.error(`Erro ao configurar a sessão "${sessionName}":`, error);
        sessionsManager.removeSession(sessionName);
      }
    });

    client.on("disconnected", async () => {
      try {
        clearTimeout(qrTimeout);
        console.error(`Sessão ${sessionName} foi desconectada.`);

        client.connectionState = "disconnected";
        sessionsManager.updateSession(sessionName, { connectionState: "disconnected" });
        saveClientDataService.addOrUpdateDataSession(client);
        emitSessionState(sessionName, "disconnected");

        await client.logout();
      } catch (error) {
        console.error("Erro ao lidar com desconexão:", error.message);

        if (
          error.message.includes("Cannot read properties of undefined") ||
          error.message.includes("ENOTEMPTY") ||
          error.message.includes("Protocol error (Runtime.callFunctionOn): Target closed")
        ) {
          console.error("Erro ao acessar propriedades indefinidas ou diretório não vazio durante a desconexão:", error.message);
          sessionsManager.updateSession(sessionName, { connectionState: "banned" });
          saveClientDataService.addOrUpdateDataSession(client);
        }
      }
    });

    client.on("auth_failure", async (data) => {
      clearTimeout(qrTimeout);
      console.error(`Sessão ${sessionName} falhou na autenticação.`);

      client.connectionState = "auth_failure";
      sessionsManager.updateSession(sessionName, { connectionState: "auth_failure" });
      saveClientDataService.addOrUpdateDataSession(client);
      emitSessionState(sessionName, "auth_failure");

      if (data.includes("ban")) {
        console.error(`A sessão ${sessionName} foi banida.`);
        sessionsManager.updateSession(sessionName, { connectionState: "banned" });
      }
    });

    client.on("connection-state-changed", async (state) => {
      console.log(`Estado da conexão mudou para ${sessionName}:`, state);
      sessionsManager.updateSession(sessionName, { connectionState: state });
      emitSessionState(sessionName, state);
    });

    // Painel de atendimento: mensagens recebidas e enviadas (pela API, pelo painel ou pelo celular)
    client.on("message_create", (message) => {
      if (message.from === "status@broadcast") return;
      emitChatEvent({ type: "message", sessionName, message: serializeMessage(message) });
    });

    client.on("message_ack", (message, ack) => {
      emitChatEvent({ type: "ack", sessionName, chatId: message.fromMe ? message.to : message.from, messageId: message.id._serialized, ack });
    });

    // Salva as mídias recebidas em MEDIA_DIR/<telefone> (listadas em /listAllFiles)
    client.on("message", async (message) => {
      if (!message.hasMedia || client.connectionState !== "open") return;

      try {
        const media = await message.downloadMedia();
        if (!media) return;

        const mediaPath = path.join(MEDIA_DIR, utils.formatPhoneNumber(message.from));
        fs.mkdirSync(mediaPath, { recursive: true });

        const fileName = `${Date.now()}.${media.mimetype.split("/")[1].split(";")[0]}`;
        fs.writeFileSync(path.join(mediaPath, fileName), media.data, "base64");
        console.log(`Sessão ${sessionName}: mídia recebida salva em ${path.join(mediaPath, fileName)}`);
      } catch (error) {
        console.error(`Erro ao salvar mídia recebida na sessão ${sessionName}:`, error.message);
      }
    });

    await client.initialize();

    return client;
  } catch (error) {
    console.error(`Erro ao criar a sessão ${sessionName}:`, error);
    sessionsManager.removeSession(sessionName);
  }
};

module.exports = {
  createSession,
};
