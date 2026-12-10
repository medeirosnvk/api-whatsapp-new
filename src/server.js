require("dotenv").config();
const fs = require("fs");
const https = require("https");
const express = require("express");
const cors = require("cors");

const fileRoutes = require("./routes/fileRoutes");
const instanceRoutes = require("./routes/instanceRoutes");
const messageRoutes = require("./routes/messageRoutes");
const qrCodeRoutes = require("./routes/qrCodeRoutes");
const chatRoutes = require("./routes/chatRoutes");
const { restoreAllSessions } = require("./services/InstanceServices/restoreAllSessionsService");
const { startWatchdog } = require("./services/InstanceServices/sessionWatchdog");
const clientDataStore = require("./services/InstanceServices/clientDataStore");
const { apiKeyAuth } = require("./middlewares/apiKeyAuth");
const { QRCODES_DIR, MEDIA_DIR, WEB_DIST_DIR, ERROR_LOG_FILE } = require("./config/paths");

const port = process.env.PORT;
const environment = process.env.NODE_ENV;

const app = express();

const initializeDirectories = () => {
  for (const dir of [QRCODES_DIR, MEDIA_DIR]) {
    if (!fs.existsSync(dir)) {
      console.log(`Diretório ${dir} não existe, criando...`);
      fs.mkdirSync(dir, { recursive: true });
    }
  }
};

/** Na partida nenhuma sessão está conectada: marca todas como 'disconnected' até se reconectarem. */
const resetSessionsState = () => {
  if (!clientDataStore.exists()) {
    return;
  }

  clientDataStore.update((clientData) => {
    Object.values(clientData).forEach((session) => {
      session.connectionState = "disconnected";
    });
  });
  console.log("Estado das sessões em clientData.json reiniciado como 'disconnected'.");
};

const handleRejectionError = (reason) => {
  if (reason && reason.code === "ENOTEMPTY") {
    console.error("Diretório não está vazio. Tentando nova operação...");
  } else if (reason instanceof TypeError && reason.message.includes("Cannot read properties of undefined (reading 'AppState')")) {
    console.error("Erro ao acessar propriedades indefinidas. Descartando operação...");
  } else if (reason instanceof Error && reason.message.includes("Failed to add page binding with name onQRChangedEvent")) {
    console.error("Erro: O nome 'onQRChangedEvent' já existe. Ignorando...");
  } else if (reason instanceof Error && reason.message.includes("window is not defined")) {
    console.error("Erro: O objeto 'window' não está disponível. Verifique o contexto de execução.");
  } else {
    fs.appendFileSync(ERROR_LOG_FILE, `Rejeição de Promessa Não Tratada: ${reason}\n`);
  }
};

const configureErrorHandlers = () => {
  process.on("uncaughtException", (err) => {
    console.error("Exceção Não Tratada:", err);
    process.exit(1);
  });

  process.on("unhandledRejection", (reason) => {
    console.error("Rejeição de Promessa Não Tratada:", reason);
    handleRejectionError(reason);
  });
};

const onServerError = (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`A porta ${port} já está em uso. Verifique se não há outra instância do servidor rodando.`);
  } else {
    console.error("Erro ao iniciar o servidor:", error);
  }
  process.exit(1);
};

const startHttpServer = () => {
  app
    .listen(port)
    .on("error", onServerError)
    .on("listening", () => {
      console.log(`Servidor HTTP LOCALHOST iniciado na porta ${port}`);
      restoreAllSessions();
      startWatchdog();
    });
};

const startHttpsServer = () => {
  const certDir = process.env.SSL_CERT_DIR;
  if (!certDir) throw new Error("Defina SSL_CERT_DIR (pasta do certificado) para rodar com NODE_ENV=production.");
  const credentials = {
    key: fs.readFileSync(`${certDir}/privkey.pem`, "utf8"),
    cert: fs.readFileSync(`${certDir}/fullchain.pem`, "utf8"),
    ca: fs.readFileSync(`${certDir}/chain.pem`, "utf8"),
  };

  const httpsServer = https.createServer(credentials, app);
  httpsServer.setTimeout(50000);

  httpsServer.on("error", onServerError).listen(port, () => {
    console.log(`Servidor HTTPS iniciado na porta ${port}`);
    restoreAllSessions();
    startWatchdog();
  });
};

const startServer = () => {
  if (!process.env.API_KEY) {
    console.error("ATENÇÃO: API_KEY não configurada no .env. Todas as rotas vão responder 503 até ela ser definida.");
  }

  app.use(cors());
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Front (build de web/): /docs e /painel. Público: só HTML/JS/CSS, a API key é digitada na própria página.
  if (fs.existsSync(WEB_DIST_DIR)) {
    app.get("/", (req, res) => res.redirect("/painel/"));
    app.use(express.static(WEB_DIST_DIR));
  } else {
    console.warn("Front não encontrado em web/dist. Gere com: npm run build:web");
  }

  // Todas as rotas abaixo exigem o header x-api-key
  app.use(apiKeyAuth);

  // Mídias recebidas, salvas por telefone
  app.use("/media", express.static(MEDIA_DIR));

  app.use(instanceRoutes);
  app.use(qrCodeRoutes);
  app.use(messageRoutes);
  app.use(fileRoutes);
  app.use(chatRoutes);

  // TLS=proxy: o HTTPS fica no proxy reverso na frente da API
  if (environment === "production" && process.env.TLS !== "proxy") {
    startHttpsServer();
  } else {
    startHttpServer();
  }
};

initializeDirectories();
resetSessionsState();
configureErrorHandlers();
startServer();
