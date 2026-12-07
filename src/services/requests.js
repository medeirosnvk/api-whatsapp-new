const { axiosApiInstance } = require("./api");

/**
 * Registra o acordo master na API Cobrance (usado por /acordo/newVoice/sendMessage).
 * Em caso de falha devolve { error } em vez de lançar exceção.
 */
async function inserirAcordoMaster(iddevedor, plano, token) {
  try {
    const { data } = await axiosApiInstance.post(
      "/registro-master-acordo",
      { iddevedor, plano },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return data;
  } catch (error) {
    const errorMessage = "Erro ao inserir dados do acordo master.";
    console.error(errorMessage, error);

    return { error: errorMessage };
  }
}

module.exports = {
  inserirAcordoMaster,
};
