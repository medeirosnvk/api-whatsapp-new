/**
 * Geração de acordo pelo chatbot: acordo, promessas, recibo, boleto e QR Code PIX.
 * Não envia mensagens: devolve os dados para o fluxo do chatbot montar a resposta.
 */
const path = require("path");
const requests = require("../requests");
const utils = require("../utils");

/** Pasta (relativa ao diretório de execução) onde utils.saveQRCodeImageToLocal grava o QR Code. */
const BOLETO_QRCODES_DIR = path.join("src", "qrcodes");

/** Erro de uma etapa da geração do acordo, com a resposta da API para o log. */
class AcordoError extends Error {
  constructor(etapa, detalhe) {
    super(`Falha ao gerar acordo na etapa "${etapa}"`);
    this.name = "AcordoError";
    this.etapa = etapa;
    this.detalhe = detalhe;
  }
}

const temErro = (resposta) => Boolean(resposta && Object.prototype.hasOwnProperty.call(resposta, "error"));

/** "CONTRATO1 / CONTRATO2", sem repetir contratos. */
const montarListaContratos = (dividas) => {
  let contratos = "";
  const contratosIncluidos = new Set();

  dividas.forEach(({ contrato }, index) => {
    if (!contratosIncluidos.has(contrato)) {
      contratos += contrato;
      contratosIncluidos.add(contrato);

      if (index !== dividas.length - 1) {
        contratos += " / ";
      }
    }
  });

  return contratos;
};

const mensagemPromessa = (parcela, plano, contratos) =>
  [
    `Parcela(s) ${parcela}/${plano} de acordo referente ao(s) título(s): ${contratos}`,
    "      Sr(a). Caixa:",
    "      Não receber após o vencimento.",
    "      Não receber valor inferior ao valor facial deste boleto, sem autorização do cedente.",
    "      Sr (a). Cliente:",
    "      A utilização deste boleto é obrigatória para adequada confirmação do pagamento.",
    "      Depósito na conta corrente, sem a devida autorização do cedente, não garante a quitação do débito.",
    "      ",
  ].join("\n");

/** Cria uma promessa por parcela, em sequência. Devolve as respostas da API. */
const criarPromessas = async ({ idacordo, iddevedor, plano, parcelas, contratos }) => {
  const dadosBase = utils.parseDadosPromessa({ idacordo, iddevedor, plano });
  const respostas = [];

  for (const [index, parcela] of parcelas.entries()) {
    const numeroParcela = index + 1;

    const resposta = await requests.postDadosPromessa({
      ...dadosBase,
      data: parcela.vencimento.toISOString().slice(0, 10),
      valor: parseFloat(parcela.valorParcelaAtual),
      parcela: numeroParcela,
      mensagem: mensagemPromessa(numeroParcela, plano, contratos),
    });

    respostas.push(resposta);
  }

  return respostas;
};

/**
 * Gera o acordo completo para a oferta escolhida.
 * @param {object} params
 * @param {object} params.credor - Credor selecionado (item de requests.getCredorInfo).
 * @param {object} params.oferta - Oferta escolhida (item de requests.getCredorOfertas).
 * @returns {Promise<{ idacordo: unknown, idboleto: number, iddevedor: number, qrCodePath: string }>}
 * @throws {AcordoError}
 */
const gerarAcordo = async ({ credor, oferta }) => {
  const { iddevedor, cpfcnpj, comissao_comercial, idcomercial, idgerente_comercial, chave, empresa } = credor;
  const { periodicidade, valor_parcela, plano, idcredor, total_geral } = oferta;

  const { parcelasArray, ultimaData } = utils.getUltimaDataParcela(periodicidade, valor_parcela, plano);
  const ultimaDataVencimento = ultimaData.toISOString().slice(0, 10);

  // 1. Dívidas e totais na data da última parcela
  const dividas = await requests.getCredorDividas(iddevedor, ultimaDataVencimento);
  const totais = await requests.getCredorDividasTotais(iddevedor, ultimaDataVencimento);
  const { juros_percentual, honorarios_percentual, multa_percentual, tarifa_boleto } = totais;

  // 2. Acordo
  const idacordo = await requests.postDadosAcordo(
    utils.parseDadosAcordo({
      currentTime: utils.getCurrentTime(),
      honorarios_percentual,
      idcredor,
      iddevedor,
      juros_percentual,
      multa_percentual,
      plano,
      responseDividasCredores: dividas,
      tarifa_boleto,
      total_geral,
      ultimaDataVencimento,
      parcelasArray,
    })
  );

  if (temErro(idacordo)) {
    throw new AcordoError("acordo", idacordo);
  }

  // 3. Promessas (uma por parcela)
  const contratos = montarListaContratos(dividas);
  const promessas = await criarPromessas({ idacordo, iddevedor, plano, parcelas: parcelasArray, contratos });
  const [ultimoIdPromessa] = promessas.slice(-1);

  // 4. Recibo
  const { percentual_comissao_cobrador, idoperacao, idempresa } = dividas[0];

  const recibo = await requests.postDadosRecibo(
    utils.parseDadosRecibo({
      comissao_comercial,
      cpfcnpj,
      honorarios_percentual,
      idacordo,
      iddevedor,
      idcredor,
      idcomercial,
      idgerente_comercial,
      juros_percentual,
      plano,
      ultimaDataVencimento,
      ultimoIdPromessa,
      chave,
      empresa,
      percentual_comissao_cobrador,
      idoperacao,
      idempresa,
    })
  );

  if (temErro(recibo)) {
    throw new AcordoError("recibo", recibo);
  }

  await requests.getAtualizarPromessas(idacordo);
  await requests.getAtualizarValores(idacordo);

  // 5. Boleto
  await requests.postBoletoFinal(
    [credor],
    idacordo,
    contratos,
    iddevedor,
    idcredor,
    plano,
    total_geral,
    valor_parcela,
    comissao_comercial,
    idcomercial,
    idgerente_comercial,
    tarifa_boleto
  );

  const boletos = await requests.getIdBoleto(idacordo);

  if (temErro(boletos) || !Array.isArray(boletos) || !boletos.length) {
    throw new AcordoError("busca do boleto", boletos);
  }

  const { idboleto, banco, convenio } = boletos[0];

  const valoresAtualizados = await requests.postAtualizarValores({ idboleto, banco, convenio });

  if (temErro(valoresAtualizados)) {
    throw new AcordoError("atualização de nossoNum e numDoc", valoresAtualizados);
  }

  // 6. Imagens do boleto e do QR Code PIX
  const imagemBoleto = await requests.getImagemBoleto(utils.parseDadosImagemBoleto({ idacordo, idboleto, banco }));
  const imagemQrCode = await requests.getImagemQrCode(utils.parseDadosImagemQrCode({ idboleto }));

  if (!imagemBoleto && !imagemQrCode) {
    throw new AcordoError("imagens do boleto e do QR Code");
  }

  const qrCodePath = path.join(BOLETO_QRCODES_DIR, `${idboleto}.png`);
  await utils.saveQRCodeImageToLocal(imagemQrCode && imagemQrCode.url, idboleto);

  return { idacordo, idboleto, iddevedor, qrCodePath };
};

module.exports = { gerarAcordo, AcordoError };
