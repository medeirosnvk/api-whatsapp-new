require("dotenv").config();
const fs = require("fs");
const https = require("https");
const express = require("express");
const cors = require("cors");
const path = require("path");
const fileRoutes = require("../src/routes/fileRoutes");
const instanceRoutes = require("../src/routes/instanceRoutes");
const messageRoutes = require("../src/routes/messageRoutes");
const qrCodeRoutes = require("../src/routes/qrCodeRoutes");
const { restoreAllSessions } = require("../src/services/InstanceServices/restoreAllSessionsService");

const qrCodeDir = path.join(__dirname, "qrcodes");
const mediaDir = path.join(__dirname, "media");
const clientDataFile = path.join(__dirname, "..", "clientData.json");

const port = process.env.PORT;
const environment = process.env.NODE_ENV;

const app = express();

const initializeDirectories = async () => {
  if (!fs.existsSync(qrCodeDir)) {
    console.log("Diretório 'qrcodes' não existe, criando...");
    fs.mkdirSync(qrCodeDir);
  }

  if (!fs.existsSync(mediaDir)) {
    console.log("Diretório 'media' não existe, criando...");
    fs.mkdirSync(mediaDir);
  }
};

const loadSessions = async () => {
  if (fs.existsSync(clientDataFile)) {
    const sessions = JSON.parse(fs.readFileSync(clientDataFile, "utf8"));
    Object.keys(sessions).forEach((instanceName) => {
      sessions[instanceName].connectionState = "disconnected";
    });
    console.log("Estado das sessões em clientData.json reiniciado como 'disconnected'.");
    fs.writeFileSync(clientDataFile, JSON.stringify(sessions, null, 2));
  }
};

const configureErrorHandlers = async () => {
  process.on("uncaughtException", (err) => {
    console.error("Exceção Não Tratada:", err);
    process.exit(1); // Encerra o processo
  });

  process.on("unhandledRejection", (reason) => {
    console.error("Rejeição de Promessa Não Tratada:", reason);
    handleRejectionError(reason);
  });
};

const handleRejectionError = async (reason) => {
  if (reason.code === "ENOTEMPTY") {
    console.error("Diretório não está vazio. Tentando nova operação...");
  } else if (reason instanceof TypeError && reason.message.includes("Cannot read properties of undefined (reading 'AppState')")) {
    console.error("Erro ao acessar propriedades indefinidas. Descartando operação...");
  } else if (reason instanceof Error && reason.message.includes("Failed to add page binding with name onQRChangedEvent")) {
    console.error("Erro: O nome 'onQRChangedEvent' já existe. Ignorando...");
  } else if (reason instanceof Error && reason.message.includes("window is not defined")) {
    console.error("Erro: O objeto 'window' não está disponível. Verifique o contexto de execução.");
  } else {
    fs.appendFileSync("error.log", `Rejeição de Promessa Não Tratada: ${reason}\n`);
  }
};

const startHttpServer = async () => {
  const server = app
    .listen(port)
    .on("error", (error) => {
      if (error.code === "EADDRINUSE") {
        console.error(`A porta ${port} já está em uso. Verifique se não há outra instância do servidor rodando.`);
        process.exit(1);
      } else {
        console.error("Erro ao iniciar o servidor:", error);
        process.exit(1);
      }
    })
    .on("listening", () => {
      console.log(`Servidor HTTP LOCALHOST iniciado na porta ${port}`);
      restoreAllSessions();
    });
};

const startHttpsServer = async () => {
  const privateKey = fs.readFileSync("/etc/letsencrypt/live/whatsapp.cobrance.online/privkey.pem", "utf8");
  const certificate = fs.readFileSync("/etc/letsencrypt/live/whatsapp.cobrance.online/fullchain.pem", "utf8");
  const ca = fs.readFileSync("/etc/letsencrypt/live/whatsapp.cobrance.online/chain.pem", "utf8");
  const credentials = { key: privateKey, cert: certificate, ca };
  const httpsServer = https.createServer(credentials, app);

  httpsServer.setTimeout(50000); // 50 segundos

  httpsServer
    .on("error", (error) => {
      if (error.code === "EADDRINUSE") {
        console.error(`A porta ${port} já está em uso. Verifique se não há outra instância do servidor rodando.`);
        process.exit(1);
      } else {
        console.error("Erro ao iniciar o servidor:", error);
        process.exit(1);
      }
    })
    .listen(port, async () => {
      console.log(`Servidor HTTPS iniciado na porta ${port}`);
      restoreAllSessions();
    });
};

const startServer = async () => {
  app.use(cors());
  app.use(express.json({ limit: "50mb" }));

  app.use(instanceRoutes);
  app.use(qrCodeRoutes);
  app.use(messageRoutes);
  app.use(fileRoutes);

  if (environment === "production") {
    startHttpsServer();
  } else {
    startHttpServer();
  }
};

initializeDirectories();
loadSessions();
configureErrorHandlers();
startServer();
