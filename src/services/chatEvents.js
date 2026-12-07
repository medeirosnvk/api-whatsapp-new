/**
 * Barramento de eventos das sessões para o painel (rota /events).
 * Tipos emitidos em "event": message, ack, session.
 */
const { EventEmitter } = require("events");

const chatEvents = new EventEmitter();
chatEvents.setMaxListeners(0); // um listener por aba do painel aberta

const widOf = (value) => (typeof value === "string" ? value : value?._serialized ?? null);

/** Mensagem citada (resposta). O id completo não vem junto: o painel localiza a original pelo stanzaId. */
const serializeQuoted = (data) => {
  const quoted = data?.quotedMsg;
  if (!quoted) return null;
  return {
    stanzaId: data.quotedStanzaID ?? null,
    participant: widOf(data.quotedParticipant),
    body: quoted.type === "chat" ? quoted.body ?? "" : quoted.caption ?? "",
    type: quoted.type ?? "chat",
  };
};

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
  quoted: serializeQuoted(message._data),
});

const emit = (event) => chatEvents.emit("event", event);

module.exports = { chatEvents, serializeMessage, emit };
