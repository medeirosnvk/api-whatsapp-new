const test = require("node:test");
const assert = require("node:assert");
const { classifyDisconnect, backoffDelay, isExplicitBan, startStaggered, createWatchdog, withTimeout } = require("../src/services/InstanceServices/sessionRecovery");

test("só LOGOUT e UNPAIRED encerram a sessão; os outros motivos são recuperáveis", () => {
  for (const reason of ["LOGOUT", "UNPAIRED", "UNPAIRED_IDLE", "logout"]) assert.strictEqual(classifyDisconnect(reason), "logout", reason);
  for (const reason of ["NAVIGATION", "CONFLICT", "TIMEOUT", "DEPRECATED_VERSION", "SMB_TOS_BLOCK", "TOS_BLOCK", "UNLAUNCHED", "UNKNOWN", "", undefined, null]) {
    assert.strictEqual(classifyDisconnect(reason), "recover", String(reason));
  }
});

test("espera cresce (5s, 15s, 60s, 5min) e a última se repete", () => {
  assert.deepStrictEqual([1, 2, 3, 4, 5, 20].map(backoffDelay), [5000, 15000, 60000, 300000, 300000, 300000]);
  assert.strictEqual(backoffDelay(0), 5000);
});

test("ban só quando o WhatsApp avisa; erro de navegador não é ban", () => {
  assert.strictEqual(isExplicitBan("Account banned"), true);
  assert.strictEqual(isExplicitBan("ban"), true);
  for (const text of ["Target closed", "Cannot read properties of undefined", "ENOTEMPTY", "urban", undefined, ""]) assert.strictEqual(isExplicitBan(text), false, String(text));
});

test("subida escalonada: uma sessão por vez, com intervalo entre elas", async () => {
  const events = [];
  const wait = async (ms) => events.push(`espera:${ms}`);
  await startStaggered(["a", "b", "c"], async (name) => events.push(`inicia:${name}`), 1234, wait);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepStrictEqual(events.filter((e) => e.startsWith("espera")), ["espera:1234", "espera:1234"]);
  assert.deepStrictEqual(events.filter((e) => e.startsWith("inicia")), ["inicia:a", "inicia:b", "inicia:c"]);
  assert.strictEqual(events.indexOf("inicia:b") > events.indexOf("espera:1234"), true);
});

test("erro ao iniciar uma sessão não impede as seguintes", async () => {
  const started = [];
  const original = console.error;
  console.error = () => {};
  await startStaggered(["a", "b"], async (name) => {
    started.push(name);
    if (name === "a") throw new Error("falhou");
  }, 0, async () => {});
  await new Promise((resolve) => setImmediate(resolve));
  console.error = original;
  assert.deepStrictEqual(started, ["a", "b"]);
});

test("watchdog recupera só depois de 3 verificações seguidas sem CONNECTED", async () => {
  const states = { s1: "CONNECTED", s2: "CONFLICT" };
  const recovered = [];
  const log = console.log;
  console.log = () => {};
  const { tick } = createWatchdog({
    listOpenSessions: () => Object.keys(states).map((name) => ({ name, client: name })),
    getState: async (client) => states[client],
    recover: async (name, reason) => recovered.push([name, reason]),
    strikesLimit: 3,
    checkTimeoutMs: 100,
  });
  await tick();
  await tick();
  assert.deepStrictEqual(recovered, []);
  await tick();
  console.log = log;
  assert.deepStrictEqual(recovered, [["s2", "WATCHDOG:CONFLICT"]]);
});

test("watchdog zera as falhas quando a sessão volta e trata getState que trava ou lança", async () => {
  let state = "TIMEOUT";
  const recovered = [];
  const log = console.log;
  console.log = () => {};
  const { tick, strikes } = createWatchdog({
    listOpenSessions: () => [{ name: "s", client: "s" }],
    getState: () => (state === "HANG" ? new Promise(() => {}) : state === "THROW" ? Promise.reject(new Error("Target closed")) : Promise.resolve(state)),
    recover: async (name, reason) => recovered.push(reason),
    strikesLimit: 3,
    checkTimeoutMs: 20,
  });
  await tick();
  await tick();
  state = "CONNECTED";
  await tick();
  assert.strictEqual(strikes.size, 0);
  state = "HANG";
  await tick();
  state = "THROW";
  await tick();
  state = "HANG";
  await tick();
  console.log = log;
  assert.strictEqual(recovered.length, 1);
  assert.match(recovered[0], /^WATCHDOG:ERRO/);
});

test("withTimeout rejeita quando a operação não responde", async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 10, "x"), /tempo esgotado/);
  assert.strictEqual(await withTimeout(Promise.resolve(7), 50), 7);
});
