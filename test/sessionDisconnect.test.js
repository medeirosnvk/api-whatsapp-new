// Dirige o handler "disconnected" do createSession com um whatsapp-web.js falso, para cada motivo.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { EventEmitter } = require("events");

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "wnew-test-"));
// Sessão que já conectou antes (restaurada): tem registro no clientData.json
// Cada teste usa o próprio nome (restaurada_N), pois o gerenciador guarda as sessões entre testes
const NAMES = Array.from({ length: 30 }, (_, i) => `restaurada_${i}`);
fs.writeFileSync(path.join(process.env.DATA_DIR, "clientData.json"), JSON.stringify(Object.fromEntries(NAMES.map((name) => [name, { sessionName: name, connectionState: "open" }]))));
let counter = 0;
const nextName = () => NAMES[counter++];

const created = [];
class FakeClient extends EventEmitter {
  constructor(options) {
    super();
    this.options = options;
    this.calls = [];
    created.push(this);
  }
  async initialize() {}
  async destroy() {
    this.calls.push("destroy");
    if (this.destroyDelay) await new Promise((resolve) => setTimeout(resolve, this.destroyDelay));
  }
  async logout() { this.calls.push("logout"); }
}
class FakeLocalAuth {}
const wwebPath = require.resolve("whatsapp-web.js");
require.cache[wwebPath] = { id: wwebPath, filename: wwebPath, loaded: true, exports: { Client: FakeClient, LocalAuth: FakeLocalAuth } };

const sessionsManager = require("../src/services/sessionsManager");
const { createSession, cancelRecovery, recoverSession, getRecoveryState } = require("../src/services/InstanceServices/createSessionService");
const authFiles = require("../src/services/InstanceServices/sessionAuthFiles");

const silence = () => {
  const originals = { log: console.log, error: console.error, warn: console.warn };
  console.log = console.error = console.warn = () => {};
  return () => Object.assign(console, originals);
};

const connect = async () => {
  const name = nextName();
  const client = await createSession(name);
  client.emit("ready");
  return { client, name };
};

for (const reason of ["LOGOUT", "UNPAIRED", "UNPAIRED_IDLE"]) {
  test(`reason ${reason}: encerra a sessão com logout`, async () => {
    const restore = silence();
    const { client, name: SESSION } = await connect();
    client.emit("disconnected", reason);
    await new Promise((resolve) => setImmediate(resolve));
    restore();
    assert.ok(client.calls.includes("logout"), "deve fazer logout");
    assert.ok(client.calls.includes("destroy"));
    assert.strictEqual(sessionsManager.listClients().find((s) => s.name === SESSION).connectionState, "disconnected");
    cancelRecovery(SESSION);
  });
}

for (const reason of ["NAVIGATION", "CONFLICT", "TIMEOUT", "DEPRECATED_VERSION", "UNKNOWN", undefined]) {
  test(`reason ${reason}: fecha o navegador, agenda recriação e NÃO faz logout nem apaga a autenticação`, async () => {
    const restore = silence();
    let authRemoved = false;
    const originalRemove = fs.rmSync;
    fs.rmSync = (target, ...args) => {
      if (String(target).includes(".wwebjs_auth")) authRemoved = true;
      return originalRemove(target, ...args);
    };
    const { client, name: SESSION } = await connect();
    client.emit("disconnected", reason);
    await new Promise((resolve) => setImmediate(resolve));
    fs.rmSync = originalRemove;
    restore();
    assert.ok(!client.calls.includes("logout"), "não pode fazer logout");
    assert.ok(client.calls.includes("destroy"), "deve fechar o navegador");
    assert.strictEqual(authRemoved, false, "não pode apagar o LocalAuth");
    const state = sessionsManager.listClients().find((s) => s.name === SESSION).connectionState;
    assert.strictEqual(state, "reconnecting");
    cancelRecovery(SESSION);
  });
}

test("auth_failure por erro de navegador não vira banned", async () => {
  const restore = silence();
  const { client, name: SESSION } = await connect();
  client.emit("auth_failure", "Target closed");
  restore();
  assert.strictEqual(sessionsManager.listClients().find((s) => s.name === SESSION).connectionState, "auth_failure");
});

test("auth_failure com aviso explícito de ban vira banned", async () => {
  const restore = silence();
  const { client, name: SESSION } = await connect();
  client.emit("auth_failure", "account banned");
  restore();
  assert.strictEqual(sessionsManager.listClients().find((s) => s.name === SESSION).connectionState, "banned");
});

test("sessão restaurada não ganha o prazo de 30 min/QR ao subir, mas ganha se o WhatsApp pedir QR", async () => {
  const restore = silence();
  const client = await createSession(nextName());
  assert.strictEqual(client.qrTimeout, undefined, "restaurada não arma o prazo ao subir");
  client.emit("qr", "codigo");
  restore();
  assert.ok(client.qrTimeout, "se pedir QR, o prazo passa a valer");
  clearTimeout(client.qrTimeout);
});

test("sessão nova (sem registro) arma o prazo do QR ao criar", async () => {
  const restore = silence();
  const client = await createSession("sessao_nova_qr");
  restore();
  assert.ok(client.qrTimeout);
  clearTimeout(client.qrTimeout);
});

test("opções do Chromium: protocolTimeout maior e flags de economia", async () => {
  const restore = silence();
  const client = await createSession("sessao_opcoes");
  restore();
  clearTimeout(client.qrTimeout);
  assert.ok(client.options.puppeteer.protocolTimeout >= 120000);
  for (const flag of ["--disable-gpu", "--disable-extensions", "--no-zygote"]) assert.ok(client.options.puppeteer.args.includes(flag), flag);
  assert.strictEqual(client.options.webVersionCache, undefined);
});

test("WWEBJS_WEB_VERSION fixa a versão do WhatsApp Web pelo cache remoto", async () => {
  process.env.WWEBJS_WEB_VERSION = "2.3000.1058283154-alpha";
  const restore = silence();
  const client = await createSession("sessao_versao");
  restore();
  delete process.env.WWEBJS_WEB_VERSION;
  clearTimeout(client.qrTimeout);
  assert.strictEqual(client.options.webVersion, "2.3000.1058283154-alpha");
  assert.strictEqual(client.options.webVersionCache.type, "remote");
});


const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("excluir a sessão enquanto o navegador fecha cancela a recriação (não ressuscita)", async () => {
  const restore = silence();
  const { client, name } = await connect();
  client.destroyDelay = 80;
  client.emit("disconnected", "NAVIGATION");
  await pause(10);
  cancelRecovery(name);
  await pause(150);
  restore();
  assert.deepStrictEqual(getRecoveryState(name), { attempts: 0, scheduled: false, recovering: false });
});

test("disconnected de um client antigo (já substituído) é ignorado", async () => {
  const restore = silence();
  const { client: antigo, name } = await connect();
  const novo = new FakeClient({});
  novo.connectionState = "open";
  sessionsManager.addSession(name, novo, { connectionState: "open" });
  antigo.emit("disconnected", "NAVIGATION");
  await pause(10);
  restore();
  assert.strictEqual(getRecoveryState(name).attempts, 0);
  assert.strictEqual(sessionsManager.listClients().find((s) => s.name === name).connectionState, "open");
  assert.ok(!novo.calls.includes("destroy"));
});

test("queda e watchdog ao mesmo tempo contam uma única tentativa", async () => {
  const restore = silence();
  const { client, name } = await connect();
  client.destroyDelay = 40;
  client.emit("disconnected", "TIMEOUT");
  await recoverSession(name, "WATCHDOG:CONFLICT");
  await pause(80);
  const state = getRecoveryState(name);
  restore();
  assert.strictEqual(state.attempts, 1);
  assert.strictEqual(state.scheduled, true);
  cancelRecovery(name);
});

test("depois de LOGOUT o nome fica livre para uma nova conexão (QR novo)", async () => {
  const restore = silence();
  const { client, name } = await connect();
  client.emit("disconnected", "LOGOUT");
  await pause(10);
  const novo = await createSession(name);
  restore();
  assert.ok(novo, "createSession não pode devolver null depois do logout");
  clearTimeout(novo.qrTimeout);
});
