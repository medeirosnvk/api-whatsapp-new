const path = require("path");

/** Raiz do projeto. Todos os caminhos de dados partem daqui, independente do diretório de execução. */
const ROOT_DIR = path.resolve(__dirname, "..", "..");

module.exports = {
  ROOT_DIR,
  /** Autenticação das sessões (LocalAuth do whatsapp-web.js). */
  AUTH_DIR: path.join(ROOT_DIR, ".wwebjs_auth"),
  /** Estado persistido das sessões. */
  CLIENT_DATA_FILE: path.join(process.env.DATA_DIR || ROOT_DIR, "clientData.json"),
  /** Imagens de QR Code de pareamento das sessões. */
  QRCODES_DIR: path.join(ROOT_DIR, "qrcodes"),
  /** Mídias recebidas, servidas em /media. Fica em src/media para não perder os arquivos que já existem. */
  MEDIA_DIR: path.join(ROOT_DIR, "src", "media"),
  /** Build do front (web/): documentação em /docs e painel em /painel. */
  WEB_DIST_DIR: path.join(ROOT_DIR, "web", "dist"),
  /** Log de rejeições de Promise não tratadas. */
  ERROR_LOG_FILE: path.join(ROOT_DIR, "error.log"),
};
