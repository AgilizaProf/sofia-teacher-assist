// Tokens e custo de cada mensagem do chat da Sofia, gravados em `ai_usage`.
// Mesma tabela de preços das edge functions (supabase/functions/_shared/ai-budget.ts).

/** Preço por 1 milhão de tokens, em dólar. */
const PRECOS: Record<string, { in: number; out: number }> = {
  "gemini-2.5-flash": { in: 0.3, out: 2.5 },
  "gemini-2.5-flash-lite": { in: 0.1, out: 0.4 },
  "gemini-2.5-pro": { in: 1.25, out: 10.0 },
};

export type UsoTokens = { entrada: number; saida: number; estimado: boolean };

export function custoBrl(model: string, entrada: number, saida: number): number {
  const chave = model.replace(/^google\//, "");
  const p = PRECOS[chave] ?? PRECOS["gemini-2.5-flash"];
  const dolar = Number(process.env.USD_BRL_RATE ?? 5.3) || 5.3;
  const usd = (entrada * p.in + saida * p.out) / 1_000_000;
  return Number((usd * dolar).toFixed(6));
}

/** Lê o `usage` que o provedor manda (formato OpenAI). */
export function lerUso(j: unknown): { entrada: number; saida: number } | null {
  const u = (j as { usage?: Record<string, unknown> } | null)?.usage;
  if (!u || typeof u !== "object") return null;
  const entrada = Number(u.prompt_tokens);
  const saida = Number(u.completion_tokens);
  if (!Number.isFinite(entrada) || !Number.isFinite(saida) || entrada <= 0) return null;
  return { entrada: Math.round(entrada), saida: Math.round(saida) };
}

/** Sem `usage` do provedor: estima pelo tamanho do texto (~4 caracteres por token). */
export function estimarTokens(caracteres: number): number {
  return Math.ceil(Math.max(0, caracteres) / 4);
}

/** Tamanho em caracteres do que foi enviado à IA (texto; imagem conta como ~258 tokens). */
export function caracteresEnviados(
  messages: Array<{
    content: string | Array<{ type: string; text?: string }>;
  }>,
): number {
  let total = 0;
  for (const m of messages) {
    if (typeof m.content === "string") total += m.content.length;
    else for (const p of m.content) total += p.type === "text" ? (p.text ?? "").length : 258 * 4;
  }
  return total;
}
