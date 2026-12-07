const { getOpenSession } = require("./whatsappRecipient");
const { validateAndFormatNumber } = require("./validateNumberService");

const checkWhatsappNumber = async (sessionName, phoneNumber) => {
  const session = getOpenSession(sessionName);

  const formattedNumber = await validateAndFormatNumber(phoneNumber);
  const isRegistered = await session.client.isRegisteredUser(formattedNumber);

  if (isRegistered === true) {
    console.log(`Número ${phoneNumber} existe no WhatsApp, isRegistered -`, isRegistered);
    return isRegistered;
  } else {
    console.log(`Número ${phoneNumber} NÃO existe no WhatsApp, isRegistered -`, isRegistered);
    return isRegistered;
  }
};

module.exports = { checkWhatsappNumber };
