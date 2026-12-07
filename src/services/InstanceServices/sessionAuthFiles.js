/** Pastas de autenticação das sessões em .wwebjs_auth (uma pasta "session-<nome>" por sessão). */
const fs = require("fs");
const path = require("path");
const { AUTH_DIR } = require("../../config/paths");

const SESSION_PREFIX = "session-";

const getSessionAuthPath = (sessionName) => path.join(AUTH_DIR, `${SESSION_PREFIX}${sessionName}`);

/** Apaga a pasta de autenticação da sessão. Devolve true se ela existia. */
const removeSessionAuth = (sessionName) => {
  const sessionPath = getSessionAuthPath(sessionName);

  if (!fs.existsSync(sessionPath)) {
    return false;
  }

  fs.rmSync(sessionPath, { recursive: true, force: true });
  console.log(`Diretório de autenticação da sessão ${sessionName} excluído com sucesso!`);
  return true;
};

/** Nomes das sessões que têm pasta de autenticação. */
const listSessionAuthNames = () => {
  if (!fs.existsSync(AUTH_DIR)) {
    return [];
  }

  return fs
    .readdirSync(AUTH_DIR)
    .filter((entry) => entry.startsWith(SESSION_PREFIX) && fs.lstatSync(path.join(AUTH_DIR, entry)).isDirectory())
    .map((entry) => entry.slice(SESSION_PREFIX.length));
};

module.exports = { getSessionAuthPath, removeSessionAuth, listSessionAuthNames };
