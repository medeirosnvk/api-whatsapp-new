/**
 * Regras de recuperação das sessões do WhatsApp, sem dependência do navegador (testáveis à parte).
 * - Só LOGOUT/UNPAIRED encerram a sessão de verdade; qualquer outra queda é recuperada sem apagar o LocalAuth.
 * - Espera crescente entre tentativas, subida escalonada e vigia (watchdog) do estado de cada sessão.
 */

/** Motivos de desconexão em que o WhatsApp encerrou o pareamento: aí a autenticação salva não serve mais. */
const LOGOUT_REASONS = new Set(["LOGOUT", "UNPAIRED", "UNPAIRED_IDLE"]);

const numberFromEnv = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const config = {
  /** Esperas entre tentativas de recriar a sessão; a última se repete. */
  backoffMs: [5000, 15000, 60000, 300000],
  maxAttempts: () => numberFromEnv("RECONNECT_MAX_ATTEMPTS", 10),
  startupStaggerMs: () => numberFromEnv("STARTUP_STAGGER_MS", 20000),
  watchdogIntervalMs: () => numberFromEnv("WATCHDOG_INTERVAL_MS", 60000),
  watchdogCheckTimeoutMs: () => numberFromEnv("WATCHDOG_CHECK_TIMEOUT_MS", 20000),
  watchdogStrikes: () => numberFromEnv("WATCHDOG_STRIKES", 3),
  protocolTimeoutMs: () => numberFromEnv("PROTOCOL_TIMEOUT_MS", 120000),
};

/** "logout" (sessão encerrada no WhatsApp) ou "recover" (queda recuperável: rede, navegador, conflito, navegação). */
const classifyDisconnect = (reason) => (LOGOUT_REASONS.has(String(reason || "").trim().toUpperCase()) ? "logout" : "recover");

/** Espera antes da tentativa `attempt` (1, 2, 3...). */
const backoffDelay = (attempt) => config.backoffMs[Math.min(Math.max(attempt, 1), config.backoffMs.length) - 1];

/** Ban só se o WhatsApp avisar de forma explícita na autenticação. Erro do navegador nunca conta como ban. */
const isExplicitBan = (data) => /\bban(ned)?\b/i.test(String(data || ""));

const timestamp = () => new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** Log com horário de Brasília e o motivo, para cruzar as quedas com o uso. */
const logSessionEvent = (sessionName, event, detail = "") => console.log(`[${timestamp()}] sessão=${sessionName} evento=${event}${detail ? ` ${detail}` : ""}`);

const withTimeout = (promise, ms, label = "operação") =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${label}: tempo esgotado (${ms / 1000} s)`)), ms))]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Inicia as sessões uma a uma, com intervalo, para não abrir vários Chromium ao mesmo tempo. */
const startStaggered = async (names, start, delayMs = config.startupStaggerMs(), wait = sleep) => {
  for (let index = 0; index < names.length; index += 1) {
    if (index > 0) await wait(delayMs);
    Promise.resolve()
      .then(() => start(names[index]))
      .catch((error) => console.error(`Erro ao restaurar a sessão ${names[index]}: ${error.message}`));
  }
};

/**
 * Vigia as sessões "open": se getState() falhar, estourar o tempo ou não for CONNECTED por `strikesLimit`
 * verificações seguidas, chama recover. Devolve tick() (uma verificação) para ser agendada e testada.
 */
const createWatchdog = ({ listOpenSessions, getState, recover, strikesLimit = config.watchdogStrikes(), checkTimeoutMs = config.watchdogCheckTimeoutMs() }) => {
  const strikes = new Map();

  const tick = async () => {
    const open = listOpenSessions();
    for (const name of [...strikes.keys()]) if (!open.some((session) => session.name === name)) strikes.delete(name);

    await Promise.all(
      open.map(async ({ name, client }) => {
        let state;
        try {
          state = await withTimeout(getState(client), checkTimeoutMs, "getState");
        } catch (error) {
          state = `ERRO: ${error.message}`;
        }

        if (state === "CONNECTED") {
          strikes.delete(name);
          return;
        }

        const count = (strikes.get(name) || 0) + 1;
        strikes.set(name, count);
        logSessionEvent(name, "watchdog", `estado=${state} falhas=${count}/${strikesLimit}`);

        if (count >= strikesLimit) {
          strikes.delete(name);
          await recover(name, `WATCHDOG:${state}`);
        }
      })
    );
  };

  return { tick, strikes };
};

module.exports = { LOGOUT_REASONS, config, classifyDisconnect, backoffDelay, isExplicitBan, logSessionEvent, withTimeout, startStaggered, createWatchdog };
