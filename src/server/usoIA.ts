// Tokens e custo de cada mensagem do chat da Sofia, gravados em `ai_usage`.
// Mesma tabela de preços das edge functions (supabase/functions/_shared/ai-budget.ts).

/**
 * Preço por 1 milhão de tokens, em dólar (tabela do Google conferida em
 * 28/12/2026). `cache` é o preço da parte da entrada que o Google reaproveitou
 * de um pedido recente (o começo do prompt, igual em toda mensagem): 10% do normal.
 */
const PRECOS: Record<string, { in: number; out: number; cache: number }> = {
  "gemini-2.5-flash": { in: 0.3, out: 2.5, cache: 0.03 },
  "gemini-2.5-flash-lite": { in: 0.1, out: 0.4, cache: 0.01 },
  "gemini-2.5-pro": { in: 1.25, out: 10.0, cache: 0.125 },
};

/** O que o provedor informou: entrada, saída e quanto da entrada veio do cache. */
export type UsoLido = { entrada: number; saida: number; emCache: number };
export type UsoTokens = UsoLido & { estimado: boolean };

/** `emCache` é a parte de `entrada` cobrada com desconto (não se soma a ela). */
export function custoBrl(model: string, entrada: number, saida: number, emCache = 0): number {
  const chave = model.replace(/^google\//, "");
  const p = PRECOS[chave] ?? PRECOS["gemini-2.5-flash"];
  const dolar = Number(process.env.USD_BRL_RATE ?? 5.3) || 5.3;
  const cache = Math.min(Math.max(0, emCache), entrada);
  const usd = ((entrada - cache) * p.in + cache * p.cache + saida * p.out) / 1_000_000;
  return Number((usd * dolar).toFixed(6));
}

/**
 * Lê o `usage` que o provedor manda (formato OpenAI).
 * - Saída: o Gemini cobra o raciocínio do modelo como resposta, mas não o
 *   conta em `completion_tokens`; ele só aparece em `total_tokens`. Por isso
 *   vale o maior entre `completion_tokens` e `total_tokens - prompt_tokens`.
 * - Cache: quando o provedor informa `prompt_tokens_details.cached_tokens`,
 *   essa parte da entrada sai com desconto.
 */
export function lerUso(j: unknown): UsoLido | null {
  const u = (j as { usage?: Record<string, unknown> } | null)?.usage;
  if (!u || typeof u !== "object") return null;
  const entrada = Number(u.prompt_tokens);
  let saida = Number(u.completion_tokens);
  if (!Number.isFinite(entrada) || !Number.isFinite(saida) || entrada <= 0) return null;
  const total = Number(u.total_tokens);
  if (Number.isFinite(total) && total - entrada > saida) saida = total - entrada;
  const detalhes = u.prompt_tokens_details as { cached_tokens?: unknown } | null | undefined;
  const cache = Number(detalhes?.cached_tokens);
  const emCache = Number.isFinite(cache) && cache > 0 ? Math.min(cache, entrada) : 0;
  return { entrada: Math.round(entrada), saida: Math.round(saida), emCache: Math.round(emCache) };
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
