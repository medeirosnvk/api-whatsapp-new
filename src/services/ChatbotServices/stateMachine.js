/**
 * Máquina de estados do chatbot, uma por sessão do WhatsApp.
 *
 * Guarda o estado de cada cliente (por telefone) e encaminha cada mensagem para a etapa
 * da conversa correspondente (chatbotFlow). Os dados da conversa (ticket, chat e número
 * do bot) ficam no estado do cliente, e não na sessão, para que clientes simultâneos
 * não misturem tickets.
 */
const utils = require("../utils");
const repository = require("./chatbotRepository");
const MSG = require("./chatbotMessages");
const { STATES } = require("./chatbotStates");
const { HANDLERS, mostrarMenu } = require("./chatbotFlow");

class StateMachine {
  /** Máquinas de estado ativas, por nome de sessão. */
  static stateMachines = {};

  static getStateMachine(sessionName) {
    return StateMachine.stateMachines[sessionName] || null;
  }

  static deleteStateMachine(sessionName) {
    if (StateMachine.stateMachines[sessionName]) {
      delete StateMachine.stateMachines[sessionName];
      console.log(`StateMachine removida para a sessão: ${sessionName}`);
    } else {
      console.log(`Nenhuma StateMachine encontrada para a sessão: ${sessionName}`);
    }
  }

  constructor(client, sessionName) {
    this.client = client;
    this.sessionName = sessionName;
    /** Estado de cada cliente, pelo telefone (8 últimos dígitos). */
    this.users = new Map();

    StateMachine.stateMachines[sessionName] = this;
    console.log(`StateMachine criada e registrada para a sessão: ${sessionName}`);
  }

  /** Estado do cliente, criado na primeira mensagem. */
  getUser(phoneNumber) {
    if (!this.users.has(phoneNumber)) {
      this.users.set(phoneNumber, {
        phoneNumber,
        currentState: STATES.INICIO,
        credor: null, // devedor vinculado ao telefone (banco)
        credores: null, // dívidas listadas no menu 1
        credorSelecionado: null, // dívida escolhida para negociar
        ticketId: null,
        chatId: null, // remetente das mensagens (ex.: 5551...@c.us)
        botNumber: null, // número do WhatsApp da sessão
        redirectNotified: false, // já avisou que está com atendente humano
        queue: Promise.resolve(),
      });
    }

    return this.users.get(phoneNumber);
  }

  /** Volta o cliente ao início da conversa, mantendo os dados do chat e do ticket. */
  resetFlow(user) {
    user.currentState = STATES.INICIO;
    user.credores = null;
    user.credorSelecionado = null;
  }

  /**
   * Executa uma tarefa por vez para cada cliente, na ordem de chegada, para que duas
   * mensagens seguidas do mesmo cliente não processem o mesmo estado ao mesmo tempo.
   */
  enqueue(phoneNumber, task) {
    const user = this.getUser(phoneNumber);
    const run = user.queue.then(task, task);
    user.queue = run.catch(() => {});
    return run;
  }

  /**
   * Busca no banco o devedor do telefone com acordo liberado pela API e guarda no estado do cliente.
   * @returns {Promise<object|null>}
   */
  async loadCredor(phoneNumber) {
    const user = this.getUser(phoneNumber);

    try {
      const credores = await repository.findCredoresByPhone(phoneNumber);

      if (!credores || !credores.length) {
        console.log(`Nenhum credor encontrado para o número ${phoneNumber}.`);
        user.credor = null;
        return null;
      }

      for (const credor of credores) {
        if (await repository.isApiLiberada(credor.iddevedor)) {
          console.log(`Libera API encontrada para o número ${phoneNumber}.`);
          user.credor = credor;
          return credor;
        }
      }

      console.log(`Nenhuma liberação de API encontrada para o número ${phoneNumber}.`);
      user.credor = null;
      return null;
    } catch (error) {
      console.error(`Erro ao buscar credor para o número ${phoneNumber}:`, error);
      throw error;
    }
  }

  /** Registra uma mensagem da conversa em bot_mensagens. */
  async registerMessage({ from, to, text, ticketId, demim }) {
    await repository.insertMensagem({
      de: utils.formatPhoneNumber(from),
      para: utils.formatPhoneNumber(to),
      mensagem: text,
      dataHora: utils.getCurrentDateTime(),
      ticketId,
      demim,
    });
  }

  /** Envia uma mensagem ao cliente. Textos também são registrados no banco. */
  async send(user, body) {
    console.log(`Horário da mensagem ENVIADA ao cliente: ${new Date()}`);

    if (typeof body === "string") {
      try {
        await this.registerMessage({ from: user.botNumber, to: user.chatId, text: body, ticketId: user.ticketId, demim: 1 });
      } catch (error) {
        console.error(`Erro ao registrar mensagem enviada para ${user.phoneNumber}:`, error.message);
      }
    }

    await this.client.sendMessage(user.chatId, body);
  }

  /** Processa a mensagem do cliente conforme o estado atual e avança para o próximo estado. */
  async handleMessage(phoneNumber, text) {
    const user = this.getUser(phoneNumber);
    const currentState = user.currentState || STATES.INICIO;
    const handler = HANDLERS[currentState] || HANDLERS[STATES.INICIO];
    const ctx = { bot: this, user, phoneNumber, text };

    console.log(`[Sessão: ${this.sessionName} - Número: ${phoneNumber} - Estado: ${currentState}]`);

    try {
      const nextState = await handler(ctx);
      this._setState(user, nextState);
    } catch (error) {
      console.error(`Erro no estado ${currentState} para o número ${phoneNumber}:`, error);
      await this._recoverFromError(ctx);
    }
  }

  _setState(user, newState) {
    if (user.currentState !== newState) {
      console.log(`Estado de ${user.phoneNumber}: ${user.currentState} -> ${newState}`);
    }
    user.currentState = newState;
  }

  /** Avisa o cliente do erro e volta ao menu. */
  async _recoverFromError(ctx) {
    this.resetFlow(ctx.user);

    try {
      await this.send(ctx.user, MSG.ERRO_GENERICO);
      this._setState(ctx.user, await mostrarMenu(ctx));
    } catch (error) {
      console.error(`Erro ao avisar o número ${ctx.phoneNumber} sobre a falha:`, error);
    }
  }
}

module.exports = StateMachine;
