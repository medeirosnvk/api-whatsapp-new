/** Consultas ao banco usadas pelo chatbot. Todas parametrizadas (sem concatenar valores no SQL). */
const { executeQuery } = require("../../db/dbconfig");

const SQL_CREDORES_POR_TELEFONE = `
  select
    d.iddevedor,
    d.cpfcnpj,
    d.nome,
    t.telefone,
    t.idtelefones,
    d.idusuario
  from
    statustelefone s,
    telefones2 t,
    devedor d,
    credor c
  where
    right(t.telefone, 8) = ?
    and d.cpfcnpj = t.cpfcnpj
    and d.idusuario not in (11, 14)
    and s.idstatustelefone = t.idstatustelefone
    and s.fila = 's'
    and c.idcredor = d.idcredor
    and c.libera_api_acordo = 's'
`;

const SQL_INSERIR_MENSAGEM = `
  insert into bot_mensagens (de, para, mensagem, data_hora, bot_ticket_id, demim)
  values (?, ?, ?, ?, ?, ?)
`;

/**
 * Devedores cadastrados para o telefone (8 últimos dígitos) cujo credor libera acordo pela API.
 * @param {string} phoneNumber
 */
const findCredoresByPhone = (phoneNumber) => executeQuery(SQL_CREDORES_POR_TELEFONE, [phoneNumber]);

/** true quando a função libera_api do banco autoriza o devedor. */
const isApiLiberada = async (iddevedor) => {
  const rows = await executeQuery("select libera_api(?) as liberaApi", [iddevedor]);
  return Boolean(rows && rows.length && rows[0].liberaApi === "S");
};

/**
 * Registra uma mensagem da conversa em bot_mensagens.
 * @param {{ de: string, para: string, mensagem: string, dataHora: string, ticketId: number|null, demim: 0|1 }} dados
 */
const insertMensagem = ({ de, para, mensagem, dataHora, ticketId, demim }) =>
  executeQuery(SQL_INSERIR_MENSAGEM, [de, para, mensagem, dataHora, ticketId ?? null, demim]);

module.exports = {
  findCredoresByPhone,
  isApiLiberada,
  insertMensagem,
};
