const express = require("express");
const { sendTextMessage } = require("../services/MessageServices/sendTextMessageService");
const { sendMediaMessage } = require("../services/MessageServices/sendMediaMessageService");
const { checkWhatsappNumber } = require("../services/MessageServices/checkWhatsappNumberService");
const { sendBase64Message, sendAudioBase64Message } = require("../services/MessageServices/sendBase64MessageService");
const { sendMessageNewVoice } = require("../services/MessageServices/sendMessageNewVoice");

const COBRANCE_TOKEN_HEADER = "x-cobrance-token";

const messageRoutes = express.Router();

messageRoutes.post("/message/sendText/:instanceName", async (req, res) => {
  const { number, textMessage } = req.body;
  const { instanceName } = req.params;

  if (!instanceName || !number || !textMessage?.text) {
    return res.status(400).send("instanceName, number, e textMessage.text são obrigatórios");
  }

  try {
    await sendTextMessage(instanceName, number, textMessage);
    res.status(200).json({ status: "PENDING" });
  } catch (error) {
    console.error("Erro ao enviar mensagem:", error.message);
    res.status(500).json({ error: error.message });
  }
});

messageRoutes.post("/message/sendMedia/:instanceName", async (req, res) => {
  const { number, mediaMessage } = req.body;
  const { instanceName } = req.params;

  if (!instanceName || !number || !mediaMessage || !mediaMessage.media) {
    return res.status(400).send("instanceName, number, and mediaMessage.media are required");
  }

  try {
    await sendMediaMessage(instanceName, number, mediaMessage);
    res.status(200).json({ status: "PENDING" });
  } catch (error) {
    console.error("Erro ao enviar mensagem:", error.message);
    res.status(500).json({ error: error.message });
  }
});

messageRoutes.post("/message/sendBase64/:instanceName", async (req, res) => {
  const { number, mediaMessage } = req.body;
  const { instanceName } = req.params;

  if (!instanceName || !number || !mediaMessage || !mediaMessage.base64) {
    return res.status(400).send("instanceName, number, and mediaMessage.base64 are required");
  }

  try {
    await sendBase64Message(instanceName, number, mediaMessage);
    res.status(200).json({ status: "PENDING" });
  } catch (error) {
    console.error("Erro ao enviar mensagem:", error.message);
    res.status(500).json({ error: error.message });
  }
});

messageRoutes.post("/message/sendAudioBase64/:instanceName", async (req, res) => {
  const { number, mediaMessage } = req.body;
  const { instanceName } = req.params;

  if (!instanceName || !number || !mediaMessage || !mediaMessage.base64) {
    return res.status(400).send("instanceName, number, and mediaMessage.base64 are required");
  }

  try {
    await sendAudioBase64Message(instanceName, number, mediaMessage);
    res.status(200).json({ status: "PENDING" });
  } catch (error) {
    console.error("Erro ao enviar mensagem:", error.message);
    res.status(500).json({ error: error.message });
  }
});

messageRoutes.post("/chat/whatsappNumbers/:sessionName", async (req, res) => {
  const { sessionName } = req.params;
  const { numbers } = req.body;

  if (!Array.isArray(numbers) || !numbers[0]) {
    return res.status(400).json({ error: "numbers deve ser uma lista com ao menos um número" });
  }

  const number = numbers[0];

  try {
    const statusWhatsappNumber = await checkWhatsappNumber(sessionName, number);

    if (statusWhatsappNumber && statusWhatsappNumber === true) {
      return res.status(200).json([
        {
          exists: statusWhatsappNumber,
        },
      ]);
    } else {
      return res.status(404).json([
        {
          exists: statusWhatsappNumber,
        },
      ]);
    }
  } catch (error) {
    console.error(`Erro ao verificar o número ${number}:`, error.message);
    return res.status(500).json([
      {
        exists: false,
      },
    ]);
  }
});

messageRoutes.post("/acordo/newVoice/sendMessage", async (req, res) => {
  const { iddevedor, plano, telefone } = req.query;

  // O token da API Cobrance deve vir no header. A query string ainda é aceita para não quebrar quem já chama,
  // mas fica gravada em logs de acesso: migrar os clientes e depois remover este fallback.
  let token = req.get(COBRANCE_TOKEN_HEADER);

  if (!token && req.query.token) {
    token = req.query.token;
    console.warn(`/acordo/newVoice/sendMessage recebeu o token na URL. Envie no header ${COBRANCE_TOKEN_HEADER}.`);
  }

  if (!iddevedor || !plano || !telefone || !token) {
    return res.status(400).send(`iddevedor, plano, telefone e o token (header ${COBRANCE_TOKEN_HEADER}) são obrigatórios`);
  }

  try {
    await sendMessageNewVoice(iddevedor, plano, telefone, token);
    res.status(200).json({ status: "PENDING" });
  } catch (error) {
    console.error("Erro ao enviar mensagem:", error.message);
    res.status(500).json({ error: error.message });
  }
});

module.exports = messageRoutes;
