require("dotenv").config();
const { Client, LocalAuth } = require("whatsapp-web.js");
const { saveQRCodeImage, deleteQRCodeImage } = require("./saveQRCodeImageService");
const { removeSessionAuth } = require("./sessionAuthFiles");
const clientDataStore = require("./clientDataStore");
const fs = require("fs");
const path = require("path");
const { MEDIA_DIR } = require("../../config/paths");
const saveClientDataService = require("../../services/InstanceServices/saveClientDataService");
const sessionsManager = require("../../services/sessionsManager");
const qrcode = require("qrcode-terminal");
const utils = require("../utils");
const { emit: emitChatEvent, serializeMessage, withContactNames } = require("../chatEvents");

const sessionsInProgress = new Set();

const emitSessionState = (sessionName, state) => emitChatEvent({ type: "session", sessionName, state });

/** Tempo para ler o QR Code. Passado esse prazo sem conectar, a sessão é descartada. */
const QR_TIMEOUT_MS = (Number(process.env.QR_TIMEOUT_MINUTES) || 5) * 60 * 1000;

/** Nome aceito pelo LocalAuth: letras, números, _ e -. */
const SESSION_NAME_PATTERN = /^[\w-]{1,50}$/;

/**
 * Descarta uma sessão que não foi conectada a tempo: fecha o navegador,
 * apaga a autenticação, o QR Code e o registro no clientData.json.
 */
const discardPendingSession = async (sessionName, client) => {
  console.log(`Sessão ${sessionName} não foi conectada em ${QR_TIMEOUT_MS / 60000} min. Descartando...`);
  client.connectionState = "expired";
  sessionsManager.removeSession(sessionName);

  await client.destroy().catch((error) => console.error(`Erro ao fechar o navegador da sessão ${sessionName}:`, error.message));

  try {
    removeSessionAuth(sessionName);
    deleteQRCodeImage(sessionName);
    if (clientDataStore.exists() && clientDataStore.get(sessionName)) clientDataStore.remove(sessionName);
  } catch (error) {
    console.error(`Erro ao limpar os arquivos da sessão ${sessionName}:`, error.message);
  }

  emitSessionState(sessionName, "expired");
};

const createSession = async (sessionName) => {
  if (typeof sessionName !== "string" || !SESSION_NAME_PATTERN.test(sessionName)) {
    const error = new Error("Nome da sessão inválido. Use de 1 a 50 letras, números, _ ou -.");
    error.status = 400;
    throw error;
  }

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

  let qrPrintedInTerminal = false;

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

    const qrExpiresAt = new Date(Date.now() + QR_TIMEOUT_MS).toISOString();

    // Atualiza a sessão no SessionManager
    sessionsManager.addSession(sessionName, client, { connectionState: "connecting", qr: null, qrExpiresAt });

    const qrTimeout = setTimeout(() => {
      if (client.connectionState !== "open" && client.connectionState !== "removed") discardPendingSession(sessionName, client);
    }, QR_TIMEOUT_MS);
    client.qrTimeout = qrTimeout;

    // O WhatsApp troca o QR Code a cada ~20 s: salva e avisa o front a cada troca
    client.on("qr", (qr) => {
      try {
        if (!qrPrintedInTerminal) {
          console.log(`QR Code para a sessão ${sessionName}:`);
          qrcode.generate(qr, { small: true });
          qrPrintedInTerminal = true;
        }

        const dataUrl = saveQRCodeImage(qr, sessionName);
        sessionsManager.updateSession(sessionName, { qr: dataUrl });
        emitChatEvent({ type: "qr", sessionName, qr: dataUrl, expiresAt: qrExpiresAt });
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
        deleteQRCodeImage(sessionName);

        // Salvar os dados do cliente no sessionManager
        saveClientDataService.addOrUpdateDataSession(client);
        sessionsManager.updateSession(sessionName, {
          client,
          connectionState: "open",
          qr: null,
          qrExpiresAt: null,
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
      // Exclusão pelo painel/API: a limpeza já foi feita, não regrava o registro
      if (client.connectionState === "removed" || client.connectionState === "expired") return;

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
    client.on("message_create", async (message) => {
      if (message.from === "status@broadcast") return;
      const [serialized] = await withContactNames(client, [serializeMessage(message)]);
      emitChatEvent({ type: "message", sessionName, message: serialized });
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
  QR_TIMEOUT_MS,
};
