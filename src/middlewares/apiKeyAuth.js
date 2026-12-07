const crypto = require("crypto");

const API_KEY_HEADER = "x-api-key";

/** Compara em tempo constante para não vazar a chave por diferença de tempo de resposta. */
const safeEqual = (a, b) => {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  return bufferA.length === bufferB.length && crypto.timingSafeEqual(bufferA, bufferB);
};

/**
 * Exige o header x-api-key igual à variável API_KEY.
 * Sem API_KEY configurada, recusa todas as chamadas (falha fechada).
 */
const apiKeyAuth = (req, res, next) => {
  const expectedKey = process.env.API_KEY;

  if (!expectedKey) {
    console.error("API_KEY não configurada no .env. Todas as chamadas estão sendo recusadas.");
    return res.status(503).json({ error: "API não configurada" });
  }

  const receivedKey = req.get(API_KEY_HEADER);

  if (!receivedKey || !safeEqual(receivedKey, expectedKey)) {
    return res.status(401).json({ error: "Não autorizado" });
  }

  return next();
};

module.exports = { apiKeyAuth, API_KEY_HEADER };
