// Pedido de atividade escrito fora da página da Sofia (caixa da página inicial
// ou janelinha). Fica guardado até a página do Assistente abrir, para ela
// perguntar antes: atividade pronta ou criar do zero?

const CHAVE = "agz:sofia:pedido-pendente";

export type PedidoPendente = {
  /** O que a professora escreveu. */
  texto: string;
  /** A mensagem completa para a Sofia (com o contexto da turma, quando houver). */
  envio: string;
};

export function guardarPedidoPendente(p: PedidoPendente): boolean {
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export function verPedidoPendente(): PedidoPendente | null {
  try {
    const bruto = sessionStorage.getItem(CHAVE);
    if (!bruto) return null;
    const p = JSON.parse(bruto) as Partial<PedidoPendente>;
    if (typeof p.texto !== "string" || !p.texto.trim()) return null;
    return { texto: p.texto, envio: typeof p.envio === "string" && p.envio ? p.envio : p.texto };
  } catch {
    return null;
  }
}

export function limparPedidoPendente(): void {
  try {
    sessionStorage.removeItem(CHAVE);
  } catch {
    /* sem armazenamento: nada a limpar */
  }
}
