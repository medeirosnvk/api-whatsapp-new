/** Textos enviados pelo chatbot ao cliente. */

const menu = (nome) =>
  `Olá *${nome}*,\n\nPor favor, escolha uma opção:\n\n*1)* Ver Dívidas\n*2)* Ver Acordos\n*3)* Linha Digitável\n*4)* Pix Copia e Cola`;

const listaCredores = (credoresFormatados, maisDeUm) =>
  maisDeUm ? `${credoresFormatados}\n\n_Selecione o numero da divida a negociar._` : credoresFormatados;

const dividasEOfertas = (dividasFormatadas, ofertasFormatadas) =>
  `As seguintes dívidas foram encontradas para a empresa selecionada:\n\n${dividasFormatadas}\n\n*Escolha uma das opções abaixo para prosseguirmos no seu acordo:*\n\n${ofertasFormatadas}`;

const acordosFirmados = (acordosFormatados) => `*Os seguintes acordos firmados foram encontrados:*\n\n${acordosFormatados}`;

const acordoRealizado = (idboleto) =>
  `*ACORDO REALIZADO COM SUCESSO!*\n\nPague a primeira parcela através do QRCODE ou link do BOLETO abaixo:\n\nhttp://cobrance.com.br/acordo/boleto.php?idboleto=${idboleto}&email=2`;

module.exports = {
  menu,
  listaCredores,
  dividasEOfertas,
  acordosFirmados,
  acordoRealizado,
  RECIBO:
    "*ATENÇÃO! CONFIRA SEUS DADOS E VALOR NA HORA DO PAGAMENTO!*\n\nPor favor, nos envie o *comprovante* assim que possivel para registro! Atendimento finalizado, obrigado e bons negócios.",
  REDIRECIONANDO_HUMANO: "Estamos redirecionando seu atendimento para um atendente humano, por favor aguarde...",
  AGUARDE_ACORDO: "Aguarde, estamos gerando o seu acordo...",
  SEM_DIVIDAS: "Você não possui dívidas ou ofertas disponíveis.",
  SEM_INFORMACOES_DOCUMENTO: "Não foi possível encontrar informações para o documento fornecido.",
  SEM_ACORDOS: "Você não possui acordos efetuados a listar.",
  SEM_ACORDOS_BOLETO: "Você não possui acordos nem Linhas Digitáveis a listar.",
  SEM_ACORDOS_PIX: "Você não possui acordos nem Códigos PIX a listar.",
  BOLETO_INDISPONIVEL: "Boleto vencido ou não disponível.",
  PIX_INDISPONIVEL: "Código PIX vencido ou não disponível.",
  OPCAO_MENU_INVALIDA: "Opção inválida. Por favor, responda com um número de 1 a 4.",
  CREDOR_INVALIDO: "Resposta inválida. Por favor, tente novamente.",
  OFERTA_INVALIDA: "Resposta inválida. Por favor, escolha uma opção válida.",
  ERRO_ACORDO: "Não foi possível gerar o seu acordo agora. Por favor, tente novamente mais tarde.",
  ERRO_GENERICO: "Ocorreu um erro ao processar sua solicitação. Por favor, tente novamente.",
};
