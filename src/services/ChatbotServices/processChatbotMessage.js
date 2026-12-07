/**
 * Entrada do chatbot para cada mensagem recebida: confere se o cliente tem cadastro,
 * respeita o atendimento humano, abre ou cria o ticket, registra a mensagem e
 * entrega para a máquina de estados.
 */
const requests = require("../requests");
const utils = require("../utils");
const StateMachine = require("./stateMachine");
const MSG = require("./chatbotMessages");

const BOT_STATUS_HUMANO = 2;

/** Status do atendimento do cliente: 2 = humano (sempre 2 quando o bot está desligado no host). */
const getBotStatus = async (phoneNumber, ativaBot) => {
  if (ativaBot === "N") {
    return BOT_STATUS_HUMANO;
  }

  const status = await requests.getStatusAtendimento(phoneNumber);
  return Array.isArray(status) ? status[0]?.bot_idstatus : undefined;
};

/** Reabre o ticket do telefone ou cria um novo. Devolve o id, ou null se não conseguir criar. */
const abrirTicket = async (phoneNumber) => {
  const tickets = await requests.getTicketStatusByPhoneNumber(phoneNumber);

  if (Array.isArray(tickets) && tickets.length > 0) {
    const ticketId = tickets[0].id;
    await requests.getAbrirAtendimentoBot(ticketId);
    console.log(`Iniciando atendimento Bot para ${phoneNumber} no Ticket - ${ticketId}`);
    return ticketId;
  }

  await requests.getInserirNumeroCliente(phoneNumber);
  const novoTicket = await requests.getInserirNovoTicket(phoneNumber);

  if (novoTicket && novoTicket.insertId) {
    console.log(`Iniciando atendimento Bot para ${phoneNumber} no Ticket - ${novoTicket.insertId} (NOVO)`);
    await requests.getAbrirAtendimentoBot(novoTicket.insertId);
    return novoTicket.insertId;
  }

  console.log("Erro ao criar novo número de Ticket no banco.");
  return null;
};

/**
 * @param {object} params
 * @param {string} params.sessionName
 * @param {import("whatsapp-web.js").Message} params.message
 * @param {"S"|"N"|undefined} params.ativaBot - Flag ativa_bot do host em codechat_hosts.
 */
const processChatbotMessage = async ({ sessionName, message, ativaBot }) => {
  const stateMachine = StateMachine.getStateMachine(sessionName);

  if (!stateMachine) {
    console.error(`StateMachine não encontrada para a sessão ${sessionName}`);
    return;
  }

  const phoneNumber = utils.formatPhoneNumber(message.from);

  if (!phoneNumber) {
    console.log("Mensagem inválida recebida", message.body);
    return;
  }

  await stateMachine.enqueue(phoneNumber, async () => {
    try {
      const credor = await stateMachine.loadCredor(phoneNumber);

      if (!credor) {
        console.log("Credor sem cadastro no banco de dados. Atendimento chatbot não iniciado para -", phoneNumber);
        return;
      }

      const user = stateMachine.getUser(phoneNumber);
      const botStatus = await getBotStatus(phoneNumber, ativaBot);

      if (botStatus === BOT_STATUS_HUMANO) {
        console.log("Usuário em atendimento humano -", botStatus);

        if (!user.redirectNotified) {
          await stateMachine.client.sendMessage(message.from, MSG.REDIRECIONANDO_HUMANO);
          user.redirectNotified = true;
        }
        return;
      }

      user.redirectNotified = false;

      if (!botStatus) {
        console.log("Status de atendimento não encontrado para o usuário -", phoneNumber);
      } else {
        console.log("Usuário em atendimento automático -", botStatus);
      }

      const ticketId = await abrirTicket(phoneNumber);

      if (!ticketId) {
        return;
      }

      user.ticketId = ticketId;
      user.chatId = message.from;
      user.botNumber = message.to;

      await stateMachine.registerMessage({ from: message.from, to: message.to, text: message.body, ticketId, demim: 0 });
      await stateMachine.handleMessage(phoneNumber, message.body);
    } catch (error) {
      console.error("Erro ao processar a mensagem:", error);
    }
  });
};

module.exports = { processChatbotMessage };
