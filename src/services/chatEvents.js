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

/** Nomes já resolvidos por cliente (sessão): id do contato -> { name, phone, at }. */
const contactCache = new WeakMap();
const CONTACT_TTL_MS = 10 * 60 * 1000;

/* global window -- o corpo do evaluate roda dentro do navegador do WhatsApp Web */
/**
 * Resolve nome e telefone de contatos pelo WhatsApp Web, inclusive ids de privacidade (@lid)
 * que os grupos usam no lugar do número. Prioridade do nome: salvo na agenda, nome de perfil
 * (com "~", como no WhatsApp), nome comercial. Sem nome, retorna só o telefone (se conhecido).
 */
const resolveContacts = async (client, ids) => {
  if (!contactCache.has(client)) contactCache.set(client, new Map());
  const cache = contactCache.get(client);
  const now = Date.now();
  const result = {};
  const missing = [];

  for (const id of new Set(ids.filter(Boolean))) {
    const hit = cache.get(id);
    if (hit && now - hit.at < CONTACT_TTL_MS) result[id] = hit;
    else missing.push(id);
  }

  if (missing.length && client.pupPage) {
    try {
      const found = await client.pupPage.evaluate((list) => {
        const { Contact } = window.require("WAWebCollections");
        const { createWid } = window.require("WAWebWidFactory");
        const ApiContact = window.require("WAWebApiContact");
        const out = {};
        for (const id of list) {
          try {
            const wid = createWid(id);
            const phoneWid = wid.server === "lid" ? ApiContact.getPhoneNumber(wid) : wid;
            const phone = phoneWid?.user ?? null;
            const contact = Contact.get(id);
            const byPhone = phoneWid ? Contact.get(phoneWid._serialized ?? phoneWid) : null;
            const saved = byPhone?.name || contact?.name;
            const pushname = contact?.pushname || byPhone?.pushname;
            const business = contact?.verifiedName || byPhone?.verifiedName;
            out[id] = { name: saved || (pushname ? `~ ${pushname}` : business) || null, phone };
          } catch {
            out[id] = { name: null, phone: null };
          }
        }
        return out;
      }, missing);

      for (const [id, value] of Object.entries(found)) {
        const entry = { ...value, at: now };
        cache.set(id, entry);
        result[id] = entry;
      }
    } catch (error) {
      console.error("Erro ao resolver contatos:", error.message);
    }
  }

  return result;
};

/** Preenche authorName/authorPhone (e o nome de quem foi citado) nas mensagens de grupo. */
const withContactNames = async (client, messages) => {
  const ids = messages.flatMap((message) => [message.author, message.quoted?.participant]).filter((id) => id && !id.endsWith("@g.us"));
  if (!ids.length) return messages;
  const contacts = await resolveContacts(client, ids);
  return messages.map((message) => ({
    ...message,
    authorName: contacts[message.author]?.name ?? null,
    authorPhone: contacts[message.author]?.phone ?? null,
    quoted: message.quoted
      ? { ...message.quoted, participantName: contacts[message.quoted.participant]?.name ?? null, participantPhone: contacts[message.quoted.participant]?.phone ?? null }
      : message.quoted,
  }));
};

const emit = (event) => chatEvents.emit("event", event);

module.exports = { chatEvents, serializeMessage, withContactNames, emit };
