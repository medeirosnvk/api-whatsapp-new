const express = require("express");
const fs = require("fs");
const { deleteAllQRCodeImages } = require("../services/QrCodeServices/deleteAllQrCodeService");
const { qrCodePath } = require("../services/InstanceServices/saveQRCodeImageService");
const sessionsManager = require("../services/sessionsManager");

const qrCodeRoutes = express.Router();

qrCodeRoutes.get("/instance/connect/:sessionName", async (req, res) => {
  const { sessionName } = req.params;
  const session = sessionsManager.getSession(sessionName);
  const status = { instance: sessionName, state: session?.connectionState ?? null, expiresAt: session?.qrExpiresAt ?? null };

  // QR Code atual em memória (troca a cada ~20 s); o arquivo fica como reserva
  if (session?.qr) {
    return res.json({ ...status, base64: session.qr });
  }

  const qrCodeFilePath = qrCodePath(sessionName);

  if (session && fs.existsSync(qrCodeFilePath)) {
    const image = fs.readFileSync(qrCodeFilePath, { encoding: "base64" });
    return res.json({ ...status, base64: `data:image/png;base64,${image}` });
  }

  res.status(404).json({ ...status, error: "QR code not found" });
});

qrCodeRoutes.get("/instance/connect/image/:sessionName", async (req, res) => {
  const { sessionName } = req.params;

  const qrCodeFilePath = qrCodePath(sessionName);

  if (fs.existsSync(qrCodeFilePath)) {
    // Define o tipo de conteúdo da resposta como imagem/png
    res.type("png");

    // Lê o arquivo de imagem e transmite como resposta
    fs.createReadStream(qrCodeFilePath).pipe(res);
  } else {
    res.status(404).json({ error: "QR code not found" });
  }
});

qrCodeRoutes.delete("/qrcodes", async (req, res) => {
  try {
    deleteAllQRCodeImages();
    res.json({
      success: true,
      message: "All QR code images deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      error: `Error deleting QR code images: ${error.message}`,
    });
  }
});

module.exports = qrCodeRoutes;
