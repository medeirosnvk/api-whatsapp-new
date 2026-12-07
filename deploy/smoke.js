// Roda dentro do container: a API_KEY nunca sai de lá nem é impressa. Não conecta número nenhum.
const puppeteer = require("puppeteer");

const base = "http://127.0.0.1:3000";
const check = async (path, expected, headers = {}) => {
  const { status } = await fetch(base + path, { headers });
  console.log(`${status === expected ? "ok" : "FALHOU"} ${path} ${status} (esperado ${expected})`);
  if (status !== expected) process.exitCode = 1;
};

(async () => {
  await check("/docs/", 200);
  await check("/painel/", 200);
  await check("/instance/getAllSessions", 401);
  await check("/instance/getAllSessions", 200, { "x-api-key": process.env.API_KEY });

  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  console.log(`ok chromium ${await browser.version()}`);
  await browser.close();

  require("child_process").execFileSync(require("ffmpeg-static"), ["-version"]);
  console.log("ok ffmpeg");
})().catch((error) => {
  console.error("FALHOU", error.message);
  process.exit(1);
});
