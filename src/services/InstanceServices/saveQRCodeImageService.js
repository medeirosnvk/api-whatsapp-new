const fs = require("fs");
const path = require("path");
const qrImage = require("qr-image");

const { QRCODES_DIR } = require("../../config/paths");

const qrCodePath = (sessionName) => path.join(QRCODES_DIR, `qrcode_${sessionName}.png`);

/**
 * Gera o PNG do QR Code, salva em QRCODES_DIR (sobrescrevendo o anterior)
 * e devolve a imagem como data URL.
 */
const saveQRCodeImage = (qr, sessionName) => {
  const png = qrImage.imageSync(qr, { type: "png", margin: 2, size: 8 });

  fs.mkdirSync(QRCODES_DIR, { recursive: true });
  fs.writeFileSync(qrCodePath(sessionName), png);

  return `data:image/png;base64,${png.toString("base64")}`;
};

/** Apaga o PNG do QR Code da sessão, se existir. */
const deleteQRCodeImage = (sessionName) => fs.rmSync(qrCodePath(sessionName), { force: true });

module.exports = { saveQRCodeImage, deleteQRCodeImage, qrCodePath };
