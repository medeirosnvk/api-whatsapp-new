/**
 * Barramento de eventos das sessões para o painel (rota /events).
 * Tipos emitidos em "event": message, ack, session.
 */
const { EventEmitter } = require("events");

const chatEvents = new EventEmitter();
chatEvents.setMaxListeners(0); // um listener por aba do painel aberta

/** Converte uma Message do whatsapp-web.js no formato usado pelo painel. */
const serializeMessage = (message) => ({
  id: message.id._serialized,
  chatId: message.fromMe ? message.to : message.from,
  fromMe: message.fromMe,
  author: message.author || null,
  body: message.body,
  type: message.type,
  timestamp: message.timestamp,
  hasMedia: message.hasMedia,
  mimetype: message._data?.mimetype || null,
  filename: message._data?.filename || null,
  ack: message.ack,
});

const emit = (event) => chatEvents.emit("event", event);

module.exports = { chatEvents, serializeMessage, emit };
