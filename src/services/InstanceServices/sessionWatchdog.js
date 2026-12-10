const sessionsManager = require("../sessionsManager");
const { createWatchdog, config } = require("./sessionRecovery");
const { recoverSession } = require("./createSessionService");

let timer = null;

const NOT_WATCHED = new Set(["connecting", "reconnecting", "disconnected", "error", "banned", "auth_failure", "expired", "removed"]);

/** Vigia as sessões "open" a cada WATCHDOG_INTERVAL_MS: navegador travado ou fora do ar é recuperado sem apagar o login. */
const startWatchdog = () => {
  if (timer) return;

  const watchdog = createWatchdog({
    // Só sessões que já ficaram prontas (client.info existe): subida e QR não são vigiados.
    // connection-state-changed troca "open" por CONNECTED/CONFLICT/TIMEOUT...: vigia tudo que não está em espera ou em estado final
    listOpenSessions: () => sessionsManager.listClients().filter((session) => session.client?.info && !NOT_WATCHED.has(session.connectionState)),
    getState: (client) => client.getState(),
    recover: (name, reason) => recoverSession(name, reason),
  });

  timer = setInterval(() => watchdog.tick().catch((error) => console.error("Erro no watchdog:", error.message)), config.watchdogIntervalMs());
  timer.unref();
};

module.exports = { startWatchdog };
