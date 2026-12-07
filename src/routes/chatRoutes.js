/**
 * Rotas do painel de atendimento: conversas, mensagens e eventos em tempo real.
 */
const express = require("express");
const { MessageMedia } = require("whatsapp-web.js");
const { getOpenSession } = require("../services/MessageServices/whatsappRecipient");
const { chatEvents, serializeMessage, withContactNames } = require("../services/chatEvents");
const { toVoiceNote, isOggOpus } = require("../services/voiceNoteService");

const chatRoutes = express.Router();

const avatarCache = new Map(); // `${sessionName}:${id}` -> { url, expires }
const AVATAR_TTL = 60 * 60 * 1000;

const clampLimit = (value, fallback, max) => Math.min(Math.max(Number(value) || fallback, 1), max);

/** Responde 409 para sessão ausente ou desconectada e 500 para o resto. */
const handleError = (res, error) => {
  const isSessionError = /Sessão .* (não encontrada|não está conectada)/.test(error.message);
  console.error("Erro na rota de chats:", error.message);
  res.status(isSessionError ? 409 : 500).json({ error: error.message });
};

/**
 * Lista as conversas lendo direto a coleção do WhatsApp Web, só com os campos do painel.
 * O client.getChats() da biblioteca monta o modelo completo de cada conversa (e busca os
 * dados de cada grupo na rede), o que leva minutos em números com muitas conversas.
 */
/* global window -- o corpo de listChats roda dentro do navegador do WhatsApp Web */
const listChats = (client, limit) =>
  client.pupPage.evaluate(async (max) => {
    const { Chat, Msg } = window.require("WAWebCollections");
    const MEDIA = ["image", "video", "audio", "ptt", "document", "sticker"];

    // Última mensagem: a carregada na conversa ou, se ainda não carregou, a da chave guardada na conversa
    const keyOf = (chat) => chat.lastReceivedKey?._serialized ?? chat.lastReceivedKey?.$1 ?? null;

    const lastOf = (chat, found) => {
      const key = keyOf(chat);
      const msg = chat.msgs?.last?.() ?? (key ? Msg.get(key) ?? found.get(key) : null);
      if (!msg?.id) return null;
      return {
        id: msg.id._serialized,
        chatId: chat.id._serialized,
        fromMe: Boolean(msg.id.fromMe),
        author: msg.author?._serialized ?? null,
        body: msg.type === "chat" ? msg.body ?? "" : msg.caption ?? "",
        type: msg.type,
        timestamp: msg.t ?? 0,
        hasMedia: MEDIA.includes(msg.type),
        mimetype: msg.mimetype ?? null,
        filename: msg.filename ?? null,
        ack: msg.ack ?? 0,
      };
    };

    const chats = Chat.getModelsArray()
      .filter((chat) => chat?.id?._serialized && chat.id._serialized !== "status@broadcast" && chat.id.server !== "newsletter")
      .sort((a, b) => (b.t ?? 0) - (a.t ?? 0))
      .slice(0, max);

    // Prévias que ainda não estão em memória: busca no armazenamento local do WhatsApp Web, no máximo 3 s
    const found = new Map();
    const missing = chats.filter((chat) => !chat.msgs?.last?.() && keyOf(chat) && !Msg.get(keyOf(chat))).map(keyOf);
    if (missing.length) {
      const lookup = Msg.getMessagesById(missing)
        .then((result) => (result?.messages ?? []).forEach((msg) => msg?.id && found.set(msg.id._serialized, msg)))
        .catch(() => undefined);
      await Promise.race([lookup, new Promise((resolve) => setTimeout(resolve, 3000))]);
    }

    return chats.map((chat) => ({
        id: chat.id._serialized,
        name: chat.formattedTitle || chat.name || chat.contact?.pushname || chat.id.user,
        isGroup: chat.id.server === "g.us" || Boolean(chat.isGroup),
        unreadCount: Math.max(chat.unreadCount ?? 0, 0),
        timestamp: chat.t ?? 0,
        archived: Boolean(chat.archive),
        pinned: Boolean(chat.pin),
        lastMessage: lastOf(chat, found),
      }));
  }, limit);

/** Eventos em tempo real (Server-Sent Events). Use fetch com o header x-api-key. */
chatRoutes.get("/events", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  res.write("retry: 3000\n\n");

  const send = (event) => res.write(`data: ${JSON.stringify(event)}\n\n`);
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 25000);

  chatEvents.on("event", send);
  req.on("close", () => {
    clearInterval(heartbeat);
    chatEvents.off("event", send);
  });
});

/** Conversas da sessão, das mais recentes para as mais antigas. */
chatRoutes.get("/chats/:sessionName", async (req, res) => {
  try {
    const { client } = getOpenSession(req.params.sessionName);
    const limit = clampLimit(req.query.limit, 100, 500);

    res.json(await listChats(client, limit));
  } catch (error) {
    handleError(res, error);
  }
});

/** Últimas mensagens da conversa, da mais antiga para a mais recente. */
chatRoutes.get("/chats/:sessionName/:chatId/messages", async (req, res) => {
  try {
    const { client } = getOpenSession(req.params.sessionName);
    const chat = await client.getChatById(req.params.chatId);
    const messages = await chat.fetchMessages({ limit: clampLimit(req.query.limit, 50, 500) });

    res.json(await withContactNames(client, messages.map(serializeMessage)));
  } catch (error) {
    handleError(res, error);
  }
});

/** Envia texto na conversa (atendimento humano pelo painel). */
chatRoutes.post("/chats/:sessionName/:chatId/messages", async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const quotedMessageId = typeof req.body?.quotedMessageId === "string" ? req.body.quotedMessageId : undefined;

  if (!text) {
    return res.status(400).json({ error: "text é obrigatório" });
  }

  try {
    const { client } = getOpenSession(req.params.sessionName);
    const message = await client.sendMessage(req.params.chatId, text, { quotedMessageId });
    res.json(serializeMessage(message));
  } catch (error) {
    handleError(res, error);
  }
});

const MEDIA_MODES = new Set(["auto", "document", "sticker", "voice"]);

/**
 * Envia um arquivo na conversa: foto, vídeo, áudio, documento ou figurinha.
 * Corpo: { base64, mimetype, filename?, caption?, as?: "auto" | "document" | "sticker" | "voice" }
 */
chatRoutes.post("/chats/:sessionName/:chatId/media", async (req, res) => {
  const { base64, mimetype, filename, caption } = req.body ?? {};
  const quotedMessageId = typeof req.body?.quotedMessageId === "string" ? req.body.quotedMessageId : undefined;
  const mode = req.body?.as ?? "auto";

  if (typeof base64 !== "string" || !base64 || typeof mimetype !== "string" || !mimetype) {
    return res.status(400).json({ error: "base64 e mimetype são obrigatórios" });
  }
  if (!MEDIA_MODES.has(mode)) {
    return res.status(400).json({ error: "as deve ser auto, document, sticker ou voice" });
  }
  if (mode === "sticker" && !mimetype.startsWith("image/")) {
    return res.status(400).json({ error: "Figurinha precisa ser uma imagem" });
  }
  if (mode === "voice" && !mimetype.startsWith("audio/")) {
    return res.status(400).json({ error: "Mensagem de voz precisa ser um áudio" });
  }

  try {
    const { client } = getOpenSession(req.params.sessionName);
    let data = base64.replace(/^data:[^;]+;base64,/, "");
    let type = mimetype;
    // Mensagem de voz precisa ser OGG/Opus (o navegador grava em webm ou mp4)
    if (mode === "voice" && !isOggOpus(mimetype)) {
      data = await toVoiceNote(data);
      type = "audio/ogg; codecs=opus";
    }
    const media = new MessageMedia(type, data, mode === "voice" ? "audio.ogg" : typeof filename === "string" && filename ? filename : undefined);
    const text = typeof caption === "string" && caption.trim() && mode !== "sticker" && mode !== "voice" ? caption.trim() : undefined;

    const message = await client.sendMessage(req.params.chatId, media, {
      caption: text,
      sendMediaAsDocument: mode === "document",
      sendMediaAsSticker: mode === "sticker",
      sendAudioAsVoice: mode === "voice",
      stickerAuthor: mode === "sticker" ? "WhatsappNew" : undefined,
      quotedMessageId,
    });

    res.json(serializeMessage(message));
  } catch (error) {
    handleError(res, error);
  }
});

/** Marca a conversa como lida. */
chatRoutes.post("/chats/:sessionName/:chatId/seen", async (req, res) => {
  try {
    const { client } = getOpenSession(req.params.sessionName);
    const chat = await client.getChatById(req.params.chatId);
    await chat.sendSeen();
    res.json({ success: true });
  } catch (error) {
    handleError(res, error);
  }
});

/** URL da foto de perfil do contato ou grupo (null quando não há ou é privada). */
chatRoutes.get("/chats/:sessionName/:chatId/avatar", async (req, res) => {
  const { sessionName, chatId } = req.params;
  const key = `${sessionName}:${chatId}`;
  const cached = avatarCache.get(key);

  if (cached && cached.expires > Date.now()) {
    return res.json({ url: cached.url });
  }

  try {
    const { client } = getOpenSession(sessionName);
    const url = (await client.getProfilePicUrl(chatId).catch(() => null)) || null;
    avatarCache.set(key, { url, expires: Date.now() + AVATAR_TTL });
    res.json({ url });
  } catch (error) {
    handleError(res, error);
  }
});

/** Conteúdo da mídia de uma mensagem (imagem, áudio, documento). */
chatRoutes.get("/chats/:sessionName/messages/:messageId/media", async (req, res) => {
  try {
    const { client } = getOpenSession(req.params.sessionName);
    const message = await client.getMessageById(req.params.messageId);

    if (!message || !message.hasMedia) {
      return res.status(404).json({ error: "Mídia não encontrada" });
    }

    const media = await message.downloadMedia();

    if (!media) {
      return res.status(404).json({ error: "Mídia não está mais disponível no WhatsApp" });
    }

    res.set("Content-Type", media.mimetype);
    res.set("Cache-Control", "private, max-age=86400");
    if (media.filename) {
      res.set("Content-Disposition", `inline; filename="${encodeURIComponent(media.filename)}"`);
    }
    res.send(Buffer.from(media.data, "base64"));
  } catch (error) {
    handleError(res, error);
  }
});

module.exports = chatRoutes;
