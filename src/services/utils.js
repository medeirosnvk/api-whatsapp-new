/**
 * Mantém só os 8 últimos dígitos do telefone (ex.: "5551999998888@c.us" vira "99998888").
 * Usado para nomear a pasta das mídias recebidas.
 */
function formatPhoneNumber(phoneNumber) {
  if (!phoneNumber) {
    console.error("Phone number is undefined or null");
    return "";
  }

  if (typeof phoneNumber === "string") {
    return phoneNumber.replace(/[^\d]/g, "").replace(/^.*?(\d{8})$/, "$1");
  }

  console.error("Phone number is not a string");
  return "";
}

module.exports = {
  formatPhoneNumber,
};
