const { getOpenSession, resolveRegisteredJid } = require("./whatsappRecipient");
const axios = require("axios");
const { MessageMedia } = require("whatsapp-web.js");

const sendMediaMessage = async (sessionName, phoneNumber, message) => {
  const session = getOpenSession(sessionName);
  const jid = await resolveRegisteredJid(session.client, phoneNumber);

  const { media, fileName, caption } = message;

  // Obter o arquivo de mídia
  let response;

  try {
    response = await axios.get(media, { responseType: "arraybuffer" });
  } catch (error) {
    if (error.response && error.response.status === 404) {
      console.error(`Mídia não encontrada na URL fornecida: ${media}`);
      throw new Error(`Mídia não encontrada na URL fornecida: ${media}`);
    } else {
      console.error(`Erro ao obter a mídia: ${error.message}`);
      throw new Error(`Erro ao obter a mídia: ${error.message}`);
    }
  }

  if (!response) throw new Error(`Erro ao obter resposta da mídia.`);

  const mimeType = response.headers["content-type"];
  const mediaData = Buffer.from(response.data, "binary").toString("base64");

  const messageMedia = new MessageMedia(mimeType, mediaData, fileName);

  try {
    await session.client.sendMessage(jid, messageMedia, {
      caption: caption,
    });
    console.log(`Mensagem de mídia enviada com sucesso ao número ${phoneNumber} pela instância ${sessionName} no horário ${new Date()}!`);
  } catch (error) {
    console.error(`Erro ao enviar mensagem de mídia: ${error.message}`);
    throw new Error(`Erro ao enviar mensagem de mídia: ${error.message}`);
  }
};

module.exports = { sendMediaMessage };
