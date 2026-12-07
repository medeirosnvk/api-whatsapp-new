/**
 * Etapas da conversa do chatbot. Cada handler recebe o contexto da mensagem
 * e devolve o próximo estado do cliente.
 *
 * Contexto: { bot: StateMachine, user: estado do cliente, phoneNumber: string, text: string }
 */
const { MessageMedia } = require("whatsapp-web.js");
const requests = require("../requests");
const utils = require("../utils");
const { STATES } = require("./chatbotStates");
const MSG = require("./chatbotMessages");
const { gerarAcordo } = require("./acordoService");

const temErro = (resposta) => Boolean(resposta && Object.prototype.hasOwnProperty.call(resposta, "error"));

/** Lê a opção numérica digitada. Devolve NaN quando não é um número inteiro. */
const lerOpcao = (text) => {
  const opcao = (text || "").trim();
  return /^\d+$/.test(opcao) ? parseInt(opcao, 10) : NaN;
};

const opcaoValida = (opcao, total) => opcao >= 1 && opcao <= total;

// ---------------------------------------------------------------------------
// Menu

const mostrarMenu = async (ctx) => {
  const credor = ctx.user.credor || (await ctx.bot.loadCredor(ctx.phoneNumber));

  if (!credor) {
    console.log("Credor sem cadastro no banco de dados. Atendimento chatbot não iniciado para -", ctx.phoneNumber);
    return STATES.MENU;
  }

  await ctx.bot.send(ctx.user, MSG.menu(credor.nome));
  return STATES.MENU;
};

const handleInicio = (ctx) => mostrarMenu(ctx);

const handleMenu = async (ctx) => {
  switch ((ctx.text || "").trim()) {
    case "1":
      return listarCredores(ctx);
    case "2":
      return listarAcordos(ctx);
    case "3":
      return listarBoletos(ctx, {
        semAcordos: MSG.SEM_ACORDOS_BOLETO,
        indisponivel: MSG.BOLETO_INDISPONIVEL,
        formatar: utils.formatCodigoBoleto,
      });
    case "4":
      return listarBoletos(ctx, {
        semAcordos: MSG.SEM_ACORDOS_PIX,
        indisponivel: MSG.PIX_INDISPONIVEL,
        formatar: utils.formatCodigoPix,
      });
    default:
      await ctx.bot.send(ctx.user, MSG.OPCAO_MENU_INVALIDA);
      return STATES.MENU;
  }
};

// ---------------------------------------------------------------------------
// 1) Dívidas: escolha do credor e da oferta

const buscarCredores = async (ctx) => {
  const credores = await requests.getCredorInfo(ctx.user.credor.cpfcnpj);
  return Array.isArray(credores) ? credores : [];
};

const listarCredores = async (ctx) => {
  const credores = await buscarCredores(ctx);

  if (!credores.length) {
    await ctx.bot.send(ctx.user, MSG.SEM_DIVIDAS);
    return mostrarMenu(ctx);
  }

  ctx.user.credores = credores;
  await ctx.bot.send(ctx.user, MSG.listaCredores(utils.formatCredorInfo(credores), credores.length > 1));

  if (credores.length === 1) {
    return selecionarCredor(ctx, credores[0]);
  }

  return STATES.CREDOR;
};

const handleCredor = async (ctx) => {
  const credores = ctx.user.credores || (await buscarCredores(ctx));

  if (!credores.length) {
    await ctx.bot.send(ctx.user, MSG.SEM_INFORMACOES_DOCUMENTO);
    return mostrarMenu(ctx);
  }

  const opcao = lerOpcao(ctx.text);

  if (!opcaoValida(opcao, credores.length)) {
    await ctx.bot.send(ctx.user, MSG.CREDOR_INVALIDO);
    return STATES.CREDOR;
  }

  return selecionarCredor(ctx, credores[opcao - 1]);
};

const selecionarCredor = async (ctx, credor) => {
  ctx.user.credorSelecionado = credor;

  const [dividas, ofertas] = await Promise.all([
    requests.getCredorDividas(credor.iddevedor, utils.getCurrentDate()),
    requests.getCredorOfertas(credor.iddevedor),
  ]);

  await ctx.bot.send(ctx.user, MSG.dividasEOfertas(utils.formatCredorDividas(dividas), utils.formatCredorOfertas(ofertas)));
  return STATES.OFERTA;
};

/** Credor da negociação: o escolhido na conversa ou, se não houver, o primeiro do telefone na API. */
const credorDaNegociacao = async (ctx) => {
  if (ctx.user.credorSelecionado) {
    return ctx.user.credorSelecionado;
  }

  const [credorPorTelefone] = await requests.getCredorByPhoneNumber(ctx.phoneNumber);
  const [credor] = await requests.getCredorInfo(credorPorTelefone.cpfcnpj);
  return credor;
};

const handleOferta = async (ctx) => {
  const opcao = lerOpcao(ctx.text);

  if (Number.isNaN(opcao)) {
    await ctx.bot.send(ctx.user, MSG.OFERTA_INVALIDA);
    return STATES.OFERTA;
  }

  const credor = await credorDaNegociacao(ctx);
  const ofertas = await requests.getCredorOfertas(credor.iddevedor);

  if (!opcaoValida(opcao, ofertas.length)) {
    await ctx.bot.send(ctx.user, MSG.OFERTA_INVALIDA);
    return STATES.OFERTA;
  }

  await ctx.bot.send(ctx.user, MSG.AGUARDE_ACORDO);

  let acordo;
  let qrCode;

  try {
    acordo = await gerarAcordo({ credor, oferta: ofertas[opcao - 1] });
    qrCode = MessageMedia.fromFilePath(acordo.qrCodePath);
  } catch (error) {
    console.error(`Erro ao gerar acordo para o nº ${ctx.phoneNumber}:`, error.message, error.detalhe || "");
    await ctx.bot.send(ctx.user, MSG.ERRO_ACORDO);
    return STATES.INICIO;
  }

  try {
    await ctx.bot.send(ctx.user, MSG.acordoRealizado(acordo.idboleto));
    await ctx.bot.send(ctx.user, qrCode);
    await ctx.bot.send(ctx.user, MSG.RECIBO);

    const dataHora = utils.getBrazilTimeFormatted(new Date());
    console.log(`ACORDO FECHADO! IdDevedor - ${acordo.iddevedor} IdAcordo - ${acordo.idacordo} para o nº ${ctx.phoneNumber} em ${dataHora}`);

    await requests.getFecharAtendimentoHumano(ctx.user.ticketId);
  } catch (error) {
    console.error("Erro ao enviar as mensagens do acordo (texto, QR Code e recibo):", error);
  }

  return STATES.INICIO;
};

// ---------------------------------------------------------------------------
// 2) Acordos, 3) Linha digitável e 4) PIX

const buscarAcordos = async (ctx) => {
  const acordos = await requests.getAcordosFirmados(ctx.user.credor.cpfcnpj);
  return Array.isArray(acordos) ? acordos : [];
};

const listarAcordos = async (ctx) => {
  const acordos = await buscarAcordos(ctx);

  if (!acordos.length) {
    await ctx.bot.send(ctx.user, MSG.SEM_ACORDOS);
  } else {
    await ctx.bot.send(ctx.user, MSG.acordosFirmados(utils.formatCredorAcordos(acordos)));
  }

  return mostrarMenu(ctx);
};

const listarBoletos = async (ctx, { semAcordos, indisponivel, formatar }) => {
  const acordos = await buscarAcordos(ctx);

  if (!acordos.length) {
    await ctx.bot.send(ctx.user, semAcordos);
    return mostrarMenu(ctx);
  }

  const boletos = [];

  for (const { iddevedor } of acordos) {
    const resposta = await requests.getDataBoletoPix(iddevedor);

    if (temErro(resposta) || !Array.isArray(resposta)) {
      console.error(`Erro ao obter boleto/PIX para o iddevedor ${iddevedor}:`, resposta);
      continue;
    }

    boletos.push(...resposta.flat());
  }

  await ctx.bot.send(ctx.user, boletos.length ? formatar(boletos) : indisponivel);
  return mostrarMenu(ctx);
};

// ---------------------------------------------------------------------------

const HANDLERS = {
  [STATES.INICIO]: handleInicio,
  [STATES.MENU]: handleMenu,
  [STATES.CREDOR]: handleCredor,
  [STATES.OFERTA]: handleOferta,
};

module.exports = { HANDLERS, mostrarMenu };
