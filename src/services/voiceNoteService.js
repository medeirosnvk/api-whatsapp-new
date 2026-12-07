/**
 * Converte um áudio qualquer (webm, mp4, mp3...) em mensagem de voz do WhatsApp: OGG com Opus,
 * mono, 48 kHz. Sem esse formato o áudio gravado no navegador não toca em parte dos celulares.
 */
const { spawn } = require("child_process");
const ffmpegPath = require("ffmpeg-static");

const TIMEOUT_MS = 60000;

const isOggOpus = (mimetype) => /^audio\/ogg/i.test(mimetype);

/** Recebe base64 e devolve base64 em OGG/Opus. */
const toVoiceNote = (base64) =>
  new Promise((resolve, reject) => {
    const ffmpeg = spawn(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-vn", "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", "-f", "ogg", "pipe:1"]);
    const chunks = [];
    let stderr = "";
    const timer = setTimeout(() => {
      ffmpeg.kill("SIGKILL");
      reject(new Error("Conversão do áudio demorou demais"));
    }, TIMEOUT_MS);

    ffmpeg.stdout.on("data", (chunk) => chunks.push(chunk));
    ffmpeg.stderr.on("data", (chunk) => (stderr += chunk));
    ffmpeg.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    ffmpeg.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && chunks.length) resolve(Buffer.concat(chunks).toString("base64"));
      else reject(new Error(`Não foi possível converter o áudio${stderr ? `: ${stderr.trim().split("\n").pop()}` : ""}`));
    });

    ffmpeg.stdin.on("error", () => undefined); // ffmpeg pode fechar a entrada antes do fim em arquivo inválido
    ffmpeg.stdin.end(Buffer.from(base64, "base64"));
  });

module.exports = { toVoiceNote, isOggOpus };
