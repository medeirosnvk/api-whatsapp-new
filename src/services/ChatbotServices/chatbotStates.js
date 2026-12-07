/**
 * Estados da conversa do chatbot com cada cliente.
 *
 * INICIO  -> mostra o menu e vai para MENU
 * MENU    -> 1) dívidas  2) acordos  3) linha digitável  4) PIX
 * CREDOR  -> cliente escolhe qual dívida (credor) negociar, quando há mais de uma
 * OFERTA  -> cliente escolhe a forma de pagamento e o acordo é gerado
 */
const STATES = Object.freeze({
  INICIO: "INICIO",
  MENU: "MENU",
  CREDOR: "CREDOR",
  OFERTA: "OFERTA",
});

module.exports = { STATES };
