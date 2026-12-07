const test = require("node:test");
const assert = require("node:assert");
const { publicBaseUrl } = require("../src/services/FileServices/publicUrl");

const req = (headers) => ({ protocol: "http", get: (name) => headers[name] });

test("PUBLIC_URL vence os cabeçalhos e perde a barra final", () => {
  process.env.PUBLIC_URL = "https://exemplo.com/whats/";
  assert.strictEqual(publicBaseUrl(req({ host: "localhost:3000" })), "https://exemplo.com/whats");
  delete process.env.PUBLIC_URL;
});

test("sem PUBLIC_URL usa o host da requisição, com a porta dele", () => {
  assert.strictEqual(publicBaseUrl(req({ host: "localhost:3001" })), "http://localhost:3001");
});

test("atrás de proxy usa o primeiro valor de X-Forwarded-*", () => {
  const headers = { host: "api:3000", "x-forwarded-proto": "https, http", "x-forwarded-host": "exemplo.com" };
  assert.strictEqual(publicBaseUrl(req(headers)), "https://exemplo.com");
});
