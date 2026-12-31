// Acompanha, para uma chave, o estado mais novo que foi pedido e de onde ele
// veio: daqui (a professora mexeu) ou de fora (releitura do aparelho, outra tela
// com a mesma chave, cópia da conta).
//
// Só o que foi mudado aqui é guardado no aparelho e enviado para a conta. O que
// veio de fora já está guardado, e regravá-lo era o que fazia o aparelho achar
// que a cópia antiga dele era a mais nova.

export type Pedidos<T> = {
  /**
   * A professora mexeu. Devolve o valor novo; a função recebe o último valor
   * pedido, mesmo que ele ainda não tenha sido guardado.
   */
  mexer(acao: T | ((anterior: T) => T)): T;
  /** Chegou um valor de fora. */
  receber(valor: T): void;
  /** O efeito de guardar viu este estado. Diz se ele é uma mudança feita aqui. */
  guardar(estado: T): boolean;
  /** Há mudança feita aqui que o efeito de guardar ainda não viu? */
  mudancaACaminho(): boolean;
};

export function acompanharPedidos<T>(inicial: T): Pedidos<T> {
  let ultimo = { valor: inicial, daqui: false };
  let visto = inicial;
  return {
    mexer(acao) {
      const novo = typeof acao === "function" ? (acao as (anterior: T) => T)(ultimo.valor) : acao;
      // Pedir o mesmo valor de novo não muda nada, nem de onde ele veio.
      if (!Object.is(novo, ultimo.valor)) ultimo = { valor: novo, daqui: true };
      return novo;
    },
    receber(valor) {
      ultimo = { valor, daqui: false };
    },
    guardar(estado) {
      visto = estado;
      return ultimo.daqui && Object.is(estado, ultimo.valor);
    },
    mudancaACaminho() {
      return ultimo.daqui && !Object.is(ultimo.valor, visto);
    },
  };
}
