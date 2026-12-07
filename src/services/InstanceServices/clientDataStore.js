/**
 * Único ponto de leitura e escrita do clientData.json (estado persistido das sessões).
 * A escrita é atômica (arquivo temporário + rename) para o JSON não corromper se o processo cair no meio.
 */
const fs = require("fs");
const { CLIENT_DATA_FILE } = require("../../config/paths");

const exists = () => fs.existsSync(CLIENT_DATA_FILE);

/**
 * Lê o arquivo. Devolve {} se ele não existir.
 * Se estiver inválido, devolve {} ou, com strict, lança o erro (para não apagar dados com base num arquivo corrompido).
 */
const load = ({ strict = false } = {}) => {
  try {
    if (exists()) {
      return JSON.parse(fs.readFileSync(CLIENT_DATA_FILE, "utf-8"));
    }
  } catch (error) {
    console.error("Erro ao ler o arquivo clientData.json:", error);
    if (strict) {
      throw error;
    }
  }
  return {};
};

const save = (clientData) => {
  const tmpFile = `${CLIENT_DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(clientData, null, 2), "utf8");
  fs.renameSync(tmpFile, CLIENT_DATA_FILE);
};

/** Lê, aplica a alteração e grava. A função recebe o objeto e pode alterá-lo no lugar. */
const update = (mutate) => {
  const clientData = load({ strict: true });
  mutate(clientData);
  save(clientData);
  return clientData;
};

const get = (sessionName) => load()[sessionName] || null;

const upsert = (sessionName, entry) =>
  update((clientData) => {
    clientData[sessionName] = entry;
  });

/** Remove a sessão. Devolve true se ela existia. */
const remove = (sessionName) => {
  let existed = false;
  update((clientData) => {
    existed = Object.prototype.hasOwnProperty.call(clientData, sessionName);
    delete clientData[sessionName];
  });
  return existed;
};

module.exports = { CLIENT_DATA_FILE, exists, load, save, update, get, upsert, remove };
