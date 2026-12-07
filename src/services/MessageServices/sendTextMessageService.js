const { getOpenSession, resolveRegisteredJid } = require("./whatsappRecipient");

const sendTextMessage = async (sessionName, phoneNumber, message) => {
  const session = getOpenSession(sessionName);
  const jid = await resolveRegisteredJid(session.client, phoneNumber);

  console.log(`Número processado: ${jid}`);

  try {
    await session.client.sendMessage(jid, message.text);
    console.log(`Mensagem de texto enviada para ${phoneNumber} na sessão ${sessionName}.`);
  } catch (error) {
    console.error(`Erro ao enviar mensagem: ${error.message}`);
    throw new Error(`Erro ao tentar enviar mensagem: ${error.message}`);
  }
};

module.exports = { sendTextMessage };
