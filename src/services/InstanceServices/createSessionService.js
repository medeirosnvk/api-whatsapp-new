require("dotenv").config();
const { Client, LocalAuth } = require("whatsapp-web.js");
const { saveQRCodeImage, deleteQRCodeImage } = require("./saveQRCodeImageService");
const { removeSessionAuth } = require("./sessionAuthFiles");
const recovery = require("./sessionRecovery");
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
/** Tentativas seguidas de recriar cada sessão e a espera agendada (zeradas quando a sessão volta a "open"). */
const recoveryAttempts = new Map();
const recoveryTimers = new Map();
/** Sessões com recuperação em andamento (marcado de forma síncrona, antes de qualquer await). */
const recovering = new Set();
/** Muda quando a recuperação é cancelada (exclusão da sessão): quem estava esperando um await confere e desiste. */
const recoveryGeneration = new Map();
const generationOf = (sessionName) => recoveryGeneration.get(sessionName) || 0;

/** O client ainda é o da sessão? Eventos tardios de um client já substituído ou destruído são ignorados. */
const isCurrentClient = (sessionName, client) => sessionsManager.listClients().find((entry) => entry.name === sessionName)?.client === client;

/** updateSession lança se a sessão já saiu do gerenciador (ex.: excluída no meio da recuperação). */
const safeUpdateSession = (sessionName, updates) => {
  try {
    sessionsManager.updateSession(sessionName, updates);
  } catch (error) {
    console.warn(error.message);
  }
};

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

/** O WhatsApp encerrou o pareamento (LOGOUT/UNPAIRED): a autenticação salva não serve mais, então a sessão é encerrada. */
const handleLogout = async (sessionName, client) => {
  client.connectionState = "disconnected";
  safeUpdateSession(sessionName, { connectionState: "disconnected" });
  saveClientDataService.addOrUpdateDataSession(client);
  emitSessionState(sessionName, "disconnected");
  recoveryAttempts.delete(sessionName);
  sessionsInProgress.delete(sessionName);

  try {
    await recovery.withTimeout(client.logout(), 15000, "logout");
  } catch (error) {
    console.error(`Erro ao encerrar a sessão ${sessionName}:`, error.message);
  }
  await recovery.withTimeout(client.destroy(), 15000, "destroy").catch((error) => console.error(`Erro ao fechar o navegador da sessão ${sessionName}:`, error.message));
};

/**
 * Queda recuperável (rede, navegador, conflito, navegação): fecha o navegador SEM apagar o LocalAuth
 * e recria a sessão com espera crescente. Esgotadas as tentativas, a sessão fica em "error" (nunca "banned").
 */
const recoverSession = async (sessionName, reason, knownClient = null) => {
  if (recovering.has(sessionName) || recoveryTimers.has(sessionName)) return;

  const session = sessionsManager.getSession(sessionName);
  const client = knownClient || session?.client;
  if (client && !isCurrentClient(sessionName, client)) return; // evento de um client que já foi substituído
  if (client && (client.connectionState === "removed" || client.connectionState === "expired")) return;

  recovering.add(sessionName);
  const generation = generationOf(sessionName);
  try {
    const attempt = (recoveryAttempts.get(sessionName) || 0) + 1;
    recoveryAttempts.set(sessionName, attempt);

    if (client) {
      clearTimeout(client.qrTimeout);
      client.connectionState = "reconnecting";
    }
    safeUpdateSession(sessionName, { connectionState: "reconnecting" });
    if (client) saveClientDataService.addOrUpdateDataSession(client);
    emitSessionState(sessionName, "reconnecting");

    if (client) {
      await recovery.withTimeout(client.destroy(), 15000, "destroy").catch((error) => console.error(`Erro ao fechar o navegador da sessão ${sessionName}:`, error.message));
    }
    if (generationOf(sessionName) !== generation) return; // a sessão foi excluída enquanto o navegador fechava
    sessionsInProgress.delete(sessionName);

    if (attempt > recovery.config.maxAttempts()) {
      recoveryAttempts.delete(sessionName);
      safeUpdateSession(sessionName, { connectionState: "error" });
      if (client) {
        client.connectionState = "error";
        saveClientDataService.addOrUpdateDataSession(client);
      }
      emitSessionState(sessionName, "error");
      recovery.logSessionEvent(sessionName, "recuperacao_esgotada", `ultimo_motivo=${reason} tentativas=${attempt - 1}`);
      return;
    }

    const delay = recovery.backoffDelay(attempt);
    recovery.logSessionEvent(sessionName, "recuperando", `motivo=${reason} tentativa=${attempt}/${recovery.config.maxAttempts()} em=${delay / 1000}s`);

    const timer = setTimeout(async () => {
      recoveryTimers.delete(sessionName);
      if (generationOf(sessionName) !== generation) return;
      try {
        await createSession(sessionName);
      } catch (error) {
        console.error(`Erro ao recriar a sessão ${sessionName}:`, error.message);
      }
    }, delay);
    recoveryTimers.set(sessionName, timer);
  } finally {
    // Se a sessão foi excluída no meio, a marca já é de outra recuperação (ou de nenhuma): não mexe
    if (generationOf(sessionName) === generation) recovering.delete(sessionName);
  }
};

/**
 * Fixa a versão do WhatsApp Web só se WWEBJS_WEB_VERSION estiver definida (ex.: 2.3000.1058283154-alpha),
 * lida do cache remoto wppconnect-team/wa-version. Sem ela, usa a versão ao vivo (padrão da biblioteca).
 */
const webVersionOptions = () => {
  const webVersion = (process.env.WWEBJS_WEB_VERSION || "").trim();
  if (!webVersion) return {};
  return {
    webVersion,
    webVersionCache: { type: "remote", remotePath: "https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/{version}.html" },
  };
};

/** Já conectou antes (tem registro no clientData.json)? Nesse caso a autenticação salva é restaurada, sem esperar QR. */
const wasConnectedBefore = (sessionName) => {
  try {
    return clientDataStore.exists() && Boolean(clientDataStore.get(sessionName));
  } catch {
    return false;
  }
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

  let client = null;
  try {
    const localAuth = new LocalAuth({ clientId: sessionName });
    client = new Client({
      authStrategy: localAuth,
      ...webVersionOptions(),
      puppeteer: {
        headless: true,
        protocolTimeout: recovery.config.protocolTimeoutMs(),
        args: [
          "--no-default-browser-check",
          "--disable-session-crashed-bubble",
          "--disable-dev-shm-usage",
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-accelerated-2d-canvas",
          "--no-first-run",
          "--disable-gpu",
          "--disable-extensions",
          "--no-zygote",
        ],
      },
    });

    client.sessionName = sessionName;
    client.connectionState = "connecting";

    const qrExpiresAt = new Date(Date.now() + QR_TIMEOUT_MS).toISOString();

    // Atualiza a sessão no SessionManager
    sessionsManager.addSession(sessionName, client, { connectionState: "connecting", qr: null, qrExpiresAt });

    // O prazo do QR só vale para sessão nova. Sessão restaurada (já conectou antes) não é descartada por demorar a abrir:
    // o prazo só começa se o WhatsApp pedir um QR (autenticação salva recusada).
    const restoring = wasConnectedBefore(sessionName);
    let qrTimeout = null;
    const armQrTimeout = () => {
      if (qrTimeout) return;
      qrTimeout = setTimeout(() => {
        if (client.connectionState !== "open" && client.connectionState !== "removed") discardPendingSession(sessionName, client);
      }, QR_TIMEOUT_MS);
      client.qrTimeout = qrTimeout;
    };
    if (!restoring) armQrTimeout();

    // O WhatsApp troca o QR Code a cada ~20 s: salva e avisa o front a cada troca
    client.on("qr", (qr) => {
      try {
        armQrTimeout();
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
        recoveryAttempts.delete(sessionName);
        recovery.logSessionEvent(sessionName, "ready");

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

    client.on("disconnected", async (reason) => {
      // Exclusão pelo painel/API: a limpeza já foi feita, não regrava o registro
      if (client.connectionState === "removed" || client.connectionState === "expired") return;

      if (!isCurrentClient(sessionName, client)) return recovery.logSessionEvent(sessionName, "disconnected_ignorado", `reason=${reason} (client antigo)`);

      clearTimeout(qrTimeout);
      const kind = recovery.classifyDisconnect(reason);
      recovery.logSessionEvent(sessionName, "disconnected", `reason=${reason} acao=${kind === "logout" ? "encerrar" : "recuperar"}`);

      if (kind === "logout") {
        await handleLogout(sessionName, client);
      } else {
        await recoverSession(sessionName, String(reason), client);
      }
    });

    client.on("auth_failure", async (data) => {
      clearTimeout(qrTimeout);
      recovery.logSessionEvent(sessionName, "auth_failure", `motivo=${String(data).slice(0, 120)}`);

      client.connectionState = "auth_failure";
      sessionsManager.updateSession(sessionName, { connectionState: "auth_failure" });
      saveClientDataService.addOrUpdateDataSession(client);
      emitSessionState(sessionName, "auth_failure");

      // Só marca banida se o WhatsApp avisar de forma explícita; falha de navegador nunca vira ban
      if (recovery.isExplicitBan(data)) {
        console.error(`A sessão ${sessionName} foi banida.`);
        client.connectionState = "banned";
        sessionsManager.updateSession(sessionName, { connectionState: "banned" });
        saveClientDataService.addOrUpdateDataSession(client);
        emitSessionState(sessionName, "banned");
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
    // Sessão que já conectou antes e falhou ao abrir (ex.: Chromium caiu na subida): tenta de novo com espera, sem apagar a autenticação
    if (wasConnectedBefore(sessionName) && sessionsManager.getSession(sessionName)) {
      await recoverSession(sessionName, `INIT_FALHOU: ${String(error.message).slice(0, 80)}`);
      return;
    }
    if (client) await recovery.withTimeout(client.destroy(), 15000, "destroy").catch(() => {});
    sessionsManager.removeSession(sessionName);
  }
};

/** Cancela a recriação agendada (exclusão da sessão pelo painel/API). */
const cancelRecovery = (sessionName) => {
  recoveryGeneration.set(sessionName, generationOf(sessionName) + 1);
  recovering.delete(sessionName);
  clearTimeout(recoveryTimers.get(sessionName));
  recoveryTimers.delete(sessionName);
  recoveryAttempts.delete(sessionName);
};

module.exports = {
  createSession,
  recoverSession,
  cancelRecovery,
  getRecoveryState: (sessionName) => ({ attempts: recoveryAttempts.get(sessionName) || 0, scheduled: recoveryTimers.has(sessionName), recovering: recovering.has(sessionName) }),
  QR_TIMEOUT_MS,
};
