// Base das URLs devolvidas pela API: PUBLIC_URL, ou o endereço pelo qual a requisição chegou (com ou sem proxy)
const first = (value) => (value || "").split(",")[0].trim();

const publicBaseUrl = (req) => {
  const configured = (process.env.PUBLIC_URL || "").trim();
  if (configured) return configured.replace(/\/+$/, "");

  const proto = first(req.get("x-forwarded-proto")) || req.protocol;
  const host = first(req.get("x-forwarded-host")) || req.get("host");
  return `${proto}://${host}`;
};

module.exports = { publicBaseUrl };
