const fs = require("fs");
const { createSession } = require("./createSessionService");
const { startStaggered } = require("./sessionRecovery");

const { AUTH_DIR: authDir } = require("../../config/paths");

const restoreAllSessions = async () => {
  console.log("Diretório de autenticação:", authDir);

  if (fs.existsSync(authDir)) {
    const sessionFolders = fs.readdirSync(authDir);
    console.log("Pastas de sessão encontradas:", sessionFolders);

    // Uma sessão por vez, com intervalo (STARTUP_STAGGER_MS), para não abrir vários Chromium de uma vez
    const sessionNames = sessionFolders.map((sessionFolder) => sessionFolder.replace("session-", ""));
    startStaggered(sessionNames, (sessionName) => {
      console.log(`Restaurando sessão de ${sessionName}...`);
      return createSession(sessionName);
    });
  } else {
    console.error(`O diretório ${authDir} não existe.`);
  }
};

module.exports = { restoreAllSessions };
