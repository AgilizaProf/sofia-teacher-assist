// Roteador central de modelos da Sofia.
// Gemini 2.5 Flash via Lovable AI Gateway (formato OpenAI-compatible).
// Flash → respostas rápidas e chat.
// Flash-Lite → tarefas simples (sugestões, chips, saudação).
// Mudança aqui faz o deploy publicar de novo todas as funções que usam o roteador.
import { isBudgetExceeded, muitasChamadasRecentes, recordUsage } from "./ai-budget.ts";
import { withConstitution } from "./sofia-constitution.ts";

export const MODELOS = {
  RAPIDO: "google/gemini-2.5-flash",
  LITE:   "google/gemini-2.5-flash-lite",
} as const;

export type SofiaTaskType =
  | "chat"
  | "sugestoes"
  | "chips"
  | "saudacao"
  | "atalhos"
  | "diario_analise"
  | "padroes"
  | "parecer"
  | "relatorio_bimestral"
  | "pei"
  | "pdi"
  | "trilha_geracao"
  | "trilha_semana"
  | "trilha_relatorio"
  | "trilha_progressao"
  | "trilha_defasagem"
  | "roteiro_ei"
  | "jogo_conteudo";

const TAREFAS_LITE: SofiaTaskType[] = [
  "sugestoes", "chips", "saudacao", "atalhos", "padroes",
];

export function rotear(tipo: SofiaTaskType): { provider: "google"; model: string } {
  const model = TAREFAS_LITE.includes(tipo) ? MODELOS.LITE : MODELOS.RAPIDO;
  return { provider: "google", model };
}

export type CallAIArgs = {
  tipo: SofiaTaskType;
  system: string;
  user: string;
  json?: boolean;
  maxTokens?: number;
  userId?: string | null;
  /** Custo em créditos desta operação. Se informado, o gate bloqueia quando o
   *  saldo for menor que o custo (e não apenas quando estiver zerado). */
  custoCreditos?: number;
};

export type CallAIResult = {
  ok: boolean;
  status: number;
  text: string;
  error?: string;
  provider: "google";
  model: string;
  usage?: { inputTokens: number; outputTokens: number; costBrl: number };
  blocked?: boolean;
  usedBrl?: number;
  limitBrl?: number;
  truncated?: boolean;
  finishReason?: string;
  /** A consulta de créditos falhou (instabilidade). Não é "sem créditos". */
  creditCheckFailed?: boolean;
};

const TOKEN_LIMITS: Record<SofiaTaskType, number> = {
  chat:           1000,
  sugestoes:      1000,
  chips:          1000,
  saudacao:       1000,
  atalhos:        1000,
  diario_analise: 1000,
  padroes:        1000,
  trilha_progressao: 2000,
  trilha_defasagem:  2000,
  trilha_semana:     2000,
  roteiro_ei:        2000,
  jogo_conteudo:     2000,
  parecer:            4000,
  relatorio_bimestral:4000,
  trilha_relatorio:   4000,
  trilha_geracao:     8000,
  pei: 8000,
  pdi: 8000,
};

export function maxTokensFor(tipo: SofiaTaskType): number {
  return TOKEN_LIMITS[tipo] ?? 2000;
}

/** Teto do texto enviado à IA por chamada (bem acima do uso normal). */
const MAX_CHARS_PEDIDO = 300_000;

export async function callAI(args: CallAIArgs): Promise<CallAIResult> {
  const route = rotear(args.tipo);
  const maxTokens = args.maxTokens ?? maxTokensFor(args.tipo);
  const systemPrompt = withConstitution(args.system);

  if (args.user.length > MAX_CHARS_PEDIDO) {
    return {
      ok: false,
      status: 413,
      text: "",
      error: "Pedido grande demais para a Sofia. Tente com menos informações de uma vez.",
      ...route,
    };
  }

  if (args.userId && (await muitasChamadasRecentes(args.userId))) {
    return { ok: false, status: 429, text: "", error: "Limite de pedidos por minuto atingido.", ...route };
  }

  if (args.userId) {
    const b = await isBudgetExceeded(args.userId);
    // Falha ao consultar os créditos NÃO é "saldo zero": responde como erro
    // temporário, sem falar em upgrade (N5).
    if (b.erro) {
      return {
        ok: false,
        status: 503,
        text: "",
        error: "Falha ao consultar créditos (garantir_creditos_usuario).",
        creditCheckFailed: true,
        ...route,
      };
    }
    // Bloqueia quando o saldo não cobre o custo desta operação.
    // Sem custoCreditos informado, custo = 1 → equivale ao comportamento antigo
    // (bloquear apenas quando o saldo está zerado).
    const custo = args.custoCreditos && args.custoCreditos > 0 ? args.custoCreditos : 1;
    if (b.creditos < custo) {
      return {
        ok: false,
        status: 402,
        text: "",
        error: `Créditos insuficientes para esta ação (precisa de ${custo}, você tem ${b.creditos}).`,
        blocked: true,
        usedBrl: b.usedBrl,
        limitBrl: b.limitBrl,
        ...route,
      };
    }
  }

  // Provedor de IA: gateway do Lovable (padrão) ou Gemini direto no Google
  // quando AI_PROVIDER=google (para rodar fora do Lovable).
  const direto = Deno.env.get("AI_PROVIDER") === "google";
  const KEY = direto ? Deno.env.get("GOOGLE_API_KEY") : Deno.env.get("LOVABLE_API_KEY");
  if (!KEY) {
    const nome = direto ? "GOOGLE_API_KEY" : "LOVABLE_API_KEY";
    return { ok: false, status: 500, text: "", error: `${nome} ausente.`, ...route };
  }

  const url = direto
    ? "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    : "https://ai.gateway.lovable.dev/v1/chat/completions";

  const body: Record<string, unknown> = {
    model: direto ? route.model.replace(/^google\//, "") : route.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: args.user },
    ],
    max_tokens: maxTokens,
    ...(args.json ? { response_format: { type: "json_object" } } : {}),
    // No Gemini direto, o raciocínio do modelo é cobrado como resposta e pode
    // passar do teto de custo. Desliga (o Pro não deixa: fica no mínimo).
    ...(direto ? { reasoning_effort: /pro/i.test(route.model) ? "low" : "none" } : {}),
  };

  const chamar = () =>
    fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${KEY}`,
      },
      body: JSON.stringify(body),
    });
  let resp = await chamar();
  // O Google responde 503 ("high demand") e 429 (limite por minuto) em picos
  // passageiros. No teste de 21/12/2026 a professora via "não conseguiu montar
  // a atividade" na primeira falha. Espera um pouco e tenta de novo, como o
  // chat já faz. Cota do dia esgotada não adianta repetir.
  for (const espera of ESPERAS_NOVA_TENTATIVA_MS) {
    if (resp.status !== 503 && resp.status !== 429 && resp.status !== 500) break;
    const detalhe = await resp.text().catch(() => "");
    if (resp.status === 429 && /PerDay|per day|daily/i.test(detalhe)) {
      resp = new Response(detalhe, { status: 429 });
      break;
    }
    console.warn(`[sofia-router] ${resp.status}, nova tentativa em ${espera} ms: ${detalhe.slice(0, 200)}`);
    await new Promise((ok) => setTimeout(ok, espera));
    resp = await chamar();
  }
  // Ainda sobrecarregado: o Flash-Lite costuma estar livre quando o Flash
  // não está (21/12/2026: Flash com 503 seguidos, Lite respondendo).
  // Melhor um plano do modelo menor do que a professora sem nada.
  if ((resp.status === 503 || resp.status === 500) && route.model !== MODELOS.LITE) {
    await resp.text().catch(() => "");
    console.warn(`[sofia-router] ${route.model} sobrecarregado; usando ${MODELOS.LITE}`);
    body.model = direto ? MODELOS.LITE.replace(/^google\//, "") : MODELOS.LITE;
    resp = await chamar();
  }

  if (!resp.ok) {
    const txt = await resp.text();
    console.error("[sofia-router] upstream Gateway error", {
      status: resp.status,
      model: route.model,
      task: args.tipo,
      body: txt?.slice(0, 1200),
    });
    return { ok: false, status: resp.status, text: "", error: txt, ...route };
  }

  const data = await resp.json();
  const choice = data?.choices?.[0];
  const text: string = choice?.message?.content || "";
  const finishReason: string = choice?.finish_reason || "";
  const truncated = finishReason === "length" || finishReason === "MAX_TOKENS";

  const inTok  = Number(data?.usage?.prompt_tokens ?? 0);
  const outTok = Number(data?.usage?.completion_tokens ?? 0);

  let costBrl = 0;
  if (args.userId) {
    costBrl = await recordUsage({
      userId: args.userId,
      provider: "google",
      model: route.model,
      task: args.tipo,
      inputTokens: inTok,
      outputTokens: outTok,
    });
  }

  return {
    ok: true,
    status: 200,
    text,
    usage: { inputTokens: inTok, outputTokens: outTok, costBrl },
    truncated,
    finishReason,
    ...route,
  };
}

/** Esperas antes de repetir a chamada à IA quando o provedor está sobrecarregado. */
export const ESPERAS_NOVA_TENTATIVA_MS = [2_000, 6_000];

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function aiErrorResponse(r: CallAIResult): Response {
  // Sempre devolvemos HTTP 200 com envelope { ok:false, error } para que o
  // cliente (supabase.functions.invoke) nunca dispare "Edge Function returned
  // a non-2xx status code". No app, use src/lib/sofia/invocarIA.ts, que confere
  // `data.ok === false` e mostra `error` (sempre em português simples).
  let mensagem = "A Sofia não conseguiu agora. Tente de novo em instantes.";
  if (r.creditCheckFailed) {
    mensagem = "Não consegui conferir seus créditos agora. Tente de novo em instantes.";
  } else if (r.blocked) {
    mensagem = r.error && /^Créditos insuficientes/.test(r.error)
      ? r.error
      : "Seus créditos acabaram. Eles renovam no próximo ciclo do seu plano.";
  } else if (r.status === 413) {
    mensagem = r.error || "Pedido grande demais para a Sofia.";
  } else if (r.status === 429) {
    mensagem = "A Sofia está com muitos pedidos agora. Tente de novo em instantes.";
  } else if (r.status === 402) {
    // 402 do gateway = saldo do provedor de IA, não da professora.
    mensagem = "A Sofia está temporariamente indisponível. Já fomos avisados.";
  } else if (r.status >= 500) {
    mensagem = "A Sofia está instável agora. Tente de novo em alguns segundos.";
  }
  return new Response(
    JSON.stringify({
      ok: false,
      error: mensagem,
      detail: r.error ? String(r.error).slice(0, 500) : undefined,
      blocked: r.blocked || undefined,
      creditCheckFailed: r.creditCheckFailed || undefined,
      usedBrl: r.usedBrl,
      limitBrl: r.limitBrl,
      upstreamStatus: r.status,
    }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

/** Resposta de erro simples (HTTP 200, { ok:false, error }) para os catch das funções. */
export function erroSimples(mensagem: string, detalhe?: unknown): Response {
  return new Response(
    JSON.stringify({
      ok: false,
      error: mensagem,
      detail: detalhe ? String((detalhe as Error)?.message || detalhe).slice(0, 500) : undefined,
    }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

/** Verdadeiro quando o objeto veio do parseAiJson como irrecuperável. */
export function jsonTruncado(v: unknown): boolean {
  return !!v && typeof v === "object" && (v as { _truncated?: boolean })._truncated === true;
}

// ---------------------------------------------------------------------------
// Helper: parseia JSON da IA tolerando truncamento por MAX_TOKENS.
// Tenta JSON.parse direto; se falhar, fecha aspas/colchetes/chaves abertos
// e tenta novamente; se ainda falhar, devolve { _raw, _truncated:true }.
// ---------------------------------------------------------------------------
export function parseAiJson<T = Record<string, unknown>>(raw: string): T {
  const txt = (raw || "").trim();
  if (!txt) return {} as T;
  try { return JSON.parse(txt) as T; } catch { /* tenta reparar */ }

  let s = txt;
  // remove vírgula final pendente
  s = s.replace(/,\s*$/, "");
  // se a última linha está cortada no meio de uma string, descarta tudo após a última vírgula segura
  // conta aspas não-escapadas para saber se estamos dentro de uma string
  let inStr = false;
  let esc = false;
  const stack: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (esc) { esc = false; continue; }
    if (c === "\\") { esc = true; continue; }
    if (c === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (c === "{" || c === "[") stack.push(c);
    else if (c === "}" && stack[stack.length - 1] === "{") stack.pop();
    else if (c === "]" && stack[stack.length - 1] === "[") stack.pop();
  }
  if (inStr) s += '"';
  // remove vírgulas finais antes de fechar
  s = s.replace(/,\s*$/, "");
  while (stack.length) {
    const o = stack.pop();
    s += o === "{" ? "}" : "]";
  }
  try { return JSON.parse(s) as T; } catch {
    return { _truncated: true, _raw: txt } as unknown as T;
  }
}
