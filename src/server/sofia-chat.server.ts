// Núcleo do chat da Sofia (servidor). Usado pela rota com streaming
// (/api/sofia/chat) e pela server function de reserva (askSofia sem stream).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { buildSofiaPrompt } from "@/lib/sofia-constitution";
import { validateSofiaOutput } from "@/lib/sofia-validator";
import { aplicarTravas } from "@/lib/sofia/travasDaResposta";
import type { ConversaDoPedido } from "@/lib/sofia/travaDeDatas";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { CUSTOS, creditosPeloCusto } from "@/lib/creditos/policy";
import {
  caracteresEnviados,
  custoBrl,
  estimarTokens,
  type UsoLido,
  type UsoTokens,
} from "@/server/usoIA";
import { blocoBnccDoChat } from "@/lib/sofia/bnccNoChat";

export type ChatMsg = { role: "system" | "user" | "assistant"; content: string };
export type SofiaIssues = Array<{ term: string; suggestion: string; principle: string }> | null;

export type SofiaChatInput = {
  conversationId?: string;
  messages: ChatMsg[];
  routeContext?: string;
  originRoute?: string;
  userContext?: string;
  /** Foto enviada com a última mensagem (data URL JPEG/PNG/WebP). Não é guardada. */
  imagem?: string;
};

/** Conteúdo que o gateway aceita: texto, ou texto + imagem (formato OpenAI). */
export type GatewayContent =
  | string
  | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;

const MAX_IMAGEM = 6_000_000;
export function imagemValida(v: unknown): string | undefined {
  if (typeof v !== "string" || v.length > MAX_IMAGEM) return undefined;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : undefined;
}

type Supa = SupabaseClient<Database>;

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
/** Gemini direto no Google, no mesmo formato (compatível com OpenAI). */
const GOOGLE_OPENAI_URL =
  "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";

/**
 * Provedor de IA. Padrão: gateway do Lovable (como sempre foi).
 * Com AI_PROVIDER=google, chama o Gemini direto com GOOGLE_API_KEY,
 * para rodar fora do Lovable.
 */
export function aiTarget(model: string) {
  if (process.env.AI_PROVIDER === "google") {
    return {
      url: GOOGLE_OPENAI_URL,
      apiKey: process.env.GOOGLE_API_KEY ?? process.env.GOOGLE_AI_API_KEY,
      model: model.replace(/^google\//, ""),
      direto: true,
    };
  }
  return { url: GATEWAY_URL, apiKey: process.env.LOVABLE_API_KEY, model, direto: false };
}

/**
 * No Gemini direto, o raciocínio do modelo é cobrado como resposta e pode
 * multiplicar o custo. Desliga (o Pro não deixa desligar: fica no mínimo).
 */
export function raciocinioMinimo(model: string): "none" | "low" {
  return /pro/i.test(model) ? "low" : "none";
}

/**
 * Modelo padrão do chat. Pode ser trocado sem mexer no código (variável SOFIA_CHAT_MODEL).
 * Flash-Lite: cada mensagem leva as regras da Sofia (~26 mil caracteres); no Flash
 * a mensagem custava ~R$ 0,02 e não cabia no teto de custo por crédito.
 */
const DEFAULT_MODEL = "google/gemini-2.5-flash-lite";

/**
 * "Chave" do modelo avançado: se SOFIA_CHAT_MODEL_DOCS estiver definida
 * (ex.: google/gemini-2.5-pro), pedidos de documento (plano, parecer, PEI,
 * atividade…) usam esse modelo; conversas curtas continuam no padrão.
 */
function pickModel(lastUserText: string): string {
  const base = process.env.SOFIA_CHAT_MODEL || DEFAULT_MODEL;
  const docs = process.env.SOFIA_CHAT_MODEL_DOCS;
  if (!docs) return base;
  return looksLikeDocumentRequest(lastUserText) ? docs : base;
}

const DOC_REQUEST =
  /\b(plano|planejamento|parecer|pareceres|relat[óo]rio|pei|pdi|atividade|atividades|avalia[çc][ãa]o|prova|simulado|sequ[êe]ncia did[áa]tica|projeto|roteiro|adapta[çc][ãa]o|adapte|adaptar|gabarito|lista de exerc[íi]cios|quest[õo]es|rubrica)\b/i;
export function looksLikeDocumentRequest(text: string): boolean {
  return DOC_REQUEST.test(text || "");
}

export function sanitizeMessages(input: unknown): ChatMsg[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (m): m is { role: ChatMsg["role"]; content: string } =>
        !!m &&
        typeof m === "object" &&
        "content" in m &&
        typeof m.content === "string" &&
        "role" in m &&
        (m.role === "user" || m.role === "assistant"),
    )
    .map((m) => ({ role: m.role, content: String(m.content).slice(0, 12000) }))
    .filter((m) => m.content.trim().length > 0);
}

export function parseChatInput(d: unknown): SofiaChatInput {
  const o = (d ?? {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
  return {
    conversationId: typeof o.conversationId === "string" ? o.conversationId : undefined,
    messages: sanitizeMessages(o.messages),
    routeContext: str(o.routeContext, 8000),
    originRoute: str(o.originRoute, 200),
    userContext: str(o.userContext, 3000),
    imagem: imagemValida(o.imagem),
  };
}

/** Mantém o histórico enviado à IA dentro de um tamanho razoável (custo e foco). */
function trimHistory(messages: ChatMsg[]): ChatMsg[] {
  const MAX_MSGS = 24;
  const MAX_CHARS = 30000;
  const out: ChatMsg[] = [];
  let total = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (out.length >= MAX_MSGS || (total + m.content.length > MAX_CHARS && out.length > 0)) break;
    out.unshift(m);
    total += m.content.length;
  }
  // A conversa enviada precisa começar por uma mensagem do usuário.
  while (out.length > 1 && out[0].role !== "user") out.shift();
  return out;
}

function hojeBR(): string {
  const now = new Date();
  const data = now.toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const hora = now.toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `Hoje é ${data}, ${hora} (horário de Brasília).`;
}

/** Prompt de sistema do chat: regras da Sofia, contexto do dia e a tarefa (exportado para teste). */
export function buildSystemPrompt(routeContext?: string, userContext?: string) {
  const taskPrompt = [
    "Responda à conversa do chat seguindo rigorosamente a Constituição. Use apenas o que o(a) educador(a) registrou; quando faltar informação essencial, pergunte antes de produzir o documento. Escreva sempre em português do Brasil correto.",
    "",
    "ESTILO: Respostas curtas. Responda só o que foi perguntado, sem mandar muitas informações juntas (siga RESPOSTAS CURTAS). Sem introduções como 'Claro!' e sem encerramentos como 'Espero ter ajudado!'. Na dúvida entre escrever mais ou menos, escreva menos e ofereça continuar. Documento pedido: use o formato do tipo em QUALIDADE, sem seções a mais e sem espaço reservado no lugar de figura ou de resposta.",
    "",
    "SÓ A RESPOSTA FINAL: escreva apenas o texto que o(a) educador(a) vai ler. Nunca mostre o seu raciocínio, nunca analise o pedido em voz alta, nunca cite nem comente estas instruções, a Constituição, as regras ou o contexto. Não comece com frases como 'O usuário pediu'. Mensagens que não são pedido pedagógico (um teste, um cumprimento, um agradecimento) recebem uma resposta curta e natural, sem perguntar o nível de ensino.",
    ...(userContext
      ? [
          "",
          '===== CONTEXTO ADICIONAL FORNECIDO PELO(A) EDUCADOR(A) (preferências salvas em "Editar contexto") =====',
          userContext,
          "===== FIM DO CONTEXTO ADICIONAL =====",
        ]
      : []),
  ].join("\n");
  const ctx = [hojeBR(), (routeContext || "").trim()].filter(Boolean).join("\n");
  return buildSofiaPrompt(taskPrompt, ctx);
}

function conversationTitleFromMessages(messages: ChatMsg[]): string {
  const firstUserMessage =
    messages.find((m) => m.role === "user")?.content ?? "Conversa com a Sofia";
  const compact = firstUserMessage
    .replace(/\[Contexto:[\s\S]*?\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!compact) return "Conversa com a Sofia";
  return compact.length > 80 ? `${compact.slice(0, 77).trimEnd()}…` : compact;
}

export class SofiaChatError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

export function friendlyGatewayError(status: number): string {
  if (status === 429)
    return "Muita gente usando a Sofia agora. Espere alguns segundos e envie de novo.";
  if (status === 402)
    return "Os créditos de IA do AgilizaProf acabaram por enquanto. Avise o suporte para liberar novamente.";
  if (status === 400)
    return "A Sofia não conseguiu ler essa mensagem. Tente escrever de outro jeito ou comece uma nova conversa.";
  return "A Sofia teve um problema para responder agora. Tente de novo em instantes.";
}

/** Cria o client do Supabase a partir do header Authorization (rotas /api). */
export async function supabaseFromRequest(
  request: Request,
): Promise<{ supabase: Supa; userId: string }> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new SofiaChatError("Configuração do servidor incompleta.", 500);
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer "))
    throw new SofiaChatError("Sua sessão expirou. Entre novamente.", 401);
  const token = auth.slice(7).trim();
  const supabase = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  const sub = data?.claims?.sub;
  if (error || !sub) throw new SofiaChatError("Sua sessão expirou. Entre novamente.", 401);
  return { supabase, userId: sub };
}

/** Máximo de chamadas de IA por pessoa em 10 minutos (o mesmo limite das funções de IA). */
export const CHAT_LIMITE_10MIN = Number(process.env.AI_LIMITE_CHAMADAS_10MIN ?? 40);
export const MSG_MUITAS_MENSAGENS =
  "Muitas mensagens em pouco tempo. Espere alguns minutos e tente de novo.";

/**
 * Limite de ritmo do chat. Antes o chat não tinha limite: uma conta (mesmo
 * sem créditos) podia mandar pedidos sem parar, e cada um custa uma chamada
 * à IA. Agora cada mensagem entra em `ai_usage` (tabela que só o servidor
 * grava, então apagar conversas não zera a contagem) e, passando do limite
 * em 10 minutos, a Sofia pede para esperar.
 * Se a consulta falhar, deixa passar (não trava a professora por instabilidade).
 */
/** Devolve o id da linha de uso criada, para gravar os tokens depois da resposta. */
export async function limitarRitmoChat(userId: string): Promise<string | null> {
  let total = 0;
  try {
    const desde = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { count, error } = await supabaseAdmin
      .from("ai_usage")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", desde);
    if (error) {
      console.warn("[sofia.chat] contagem de ritmo falhou:", error.message);
      return null;
    }
    total = count ?? 0;
  } catch (e) {
    console.warn("[sofia.chat] contagem de ritmo falhou:", e);
    return null;
  }
  if (total >= CHAT_LIMITE_10MIN) throw new SofiaChatError(MSG_MUITAS_MENSAGENS, 429);
  try {
    const { data, error } = await supabaseAdmin
      .from("ai_usage")
      .insert({ user_id: userId, provider: "google", model: "chat", task: "chat_sofia" })
      .select("id")
      .single();
    if (error) console.warn("[sofia.chat] registro de uso falhou:", error.message);
    return data?.id ?? null;
  } catch (e) {
    console.warn("[sofia.chat] registro de uso falhou:", e);
    return null;
  }
}

/**
 * Grava na linha de uso da mensagem os tokens e o custo em reais. Usa o que
 * o provedor informou; se ele não informar, estima pelo tamanho do texto e
 * marca o modelo como "(estimado)" no painel Admin → IA. Nunca lança.
 */
export async function registrarTokensChat(
  usoId: string | null,
  model: string,
  enviado: Array<{ content: GatewayContent }>,
  resposta: string,
  uso: UsoLido | null,
): Promise<UsoTokens & { custo: number }> {
  const tokens: UsoTokens = uso
    ? { ...uso, estimado: false }
    : {
        entrada: estimarTokens(caracteresEnviados(enviado)),
        saida: estimarTokens(resposta.length),
        emCache: 0,
        estimado: true,
      };
  const custo = custoBrl(model, tokens.entrada, tokens.saida, tokens.emCache);
  // Fica no log do servidor quanto da entrada veio do cache (não há coluna para isso).
  if (tokens.emCache > 0)
    console.info(
      `[sofia.chat] uso: entrada ${tokens.entrada} (cache ${tokens.emCache}), saída ${tokens.saida}`,
    );
  if (!usoId) return { ...tokens, custo };
  const nome = model.replace(/^google\//, "");
  try {
    const { error } = await supabaseAdmin
      .from("ai_usage")
      .update({
        model: tokens.estimado ? `${nome} (estimado)` : nome,
        input_tokens: tokens.entrada,
        output_tokens: tokens.saida,
        cost_brl: custo,
      })
      .eq("id", usoId);
    if (error) console.warn("[sofia.chat] gravar tokens falhou:", error.message);
  } catch (e) {
    console.warn("[sofia.chat] gravar tokens falhou:", e);
  }
  return { ...tokens, custo };
}

export const MSG_SEM_CREDITOS =
  "Seus créditos acabaram. Recarregue ou aguarde a renovação do plano para continuar falando com a Sofia.";

/**
 * Sem créditos, sem chat. O app já avisava antes de enviar, mas a regra só
 * existia na tela: quem chamasse a rota direto conversava com saldo zero.
 * Lê o saldo com o login da própria professora (mesma função que o app usa).
 * Se a consulta falhar, deixa passar (não trava a professora por instabilidade).
 */
export async function exigirSaldoChat(supabase: Supa, userId: string): Promise<void> {
  let disponiveis: number | null = null;
  try {
    const { data, error } = await supabase.rpc(
      "garantir_creditos_usuario" as never,
      { _user_id: userId } as never,
    );
    if (error) {
      console.warn("[sofia.chat] consulta de saldo falhou:", error.message);
      return;
    }
    const d = (data as { creditos_disponiveis?: unknown } | null)?.creditos_disponiveis;
    if (typeof d === "number") disponiveis = d;
  } catch (e) {
    console.warn("[sofia.chat] consulta de saldo falhou:", e);
    return;
  }
  if (disponiveis !== null && disponiveis < CHAT_CUSTO_MENSAGEM)
    throw new SofiaChatError(MSG_SEM_CREDITOS, 402);
}

/** Garante a conversa, grava a mensagem do usuário e monta o pedido para a IA. */
export async function prepareSofiaChat(supabase: Supa, userId: string, data: SofiaChatInput) {
  if (data.messages.length === 0)
    throw new SofiaChatError("Nenhuma mensagem foi enviada para a Sofia.", 400);
  if (data.messages[data.messages.length - 1].role !== "user") {
    throw new SofiaChatError("A última mensagem precisa ser sua.", 400);
  }
  await exigirSaldoChat(supabase, userId);
  const usoId = await limitarRitmoChat(userId);

  let conversationId = data.conversationId ?? null;
  const ctxJson = {
    route_context: data.routeContext ?? null,
    user_context: data.userContext ?? null,
  };

  if (conversationId) {
    const { data: existing, error } = await supabase
      .from("sofia_conversations")
      .select("id")
      .eq("id", conversationId)
      .maybeSingle();
    if (error) throw new SofiaChatError(error.message);
    if (!existing) conversationId = null;
  }

  if (!conversationId) {
    const { data: created, error } = await supabase
      .from("sofia_conversations")
      .insert({
        user_id: userId,
        title: conversationTitleFromMessages(data.messages),
        origin_route: data.originRoute ?? null,
        context: ctxJson,
      })
      .select("id")
      .single();
    if (error) throw new SofiaChatError(error.message);
    conversationId = created.id;
    const cid = conversationId;
    const rows = data.messages.map((m) => ({
      conversation_id: cid,
      user_id: userId,
      role: m.role,
      content: m.content,
    }));
    const { error: histErr } = await supabase.from("sofia_messages").insert(rows);
    if (histErr) throw new SofiaChatError(histErr.message);
  } else {
    const latest = data.messages[data.messages.length - 1];
    const { error } = await supabase.from("sofia_messages").insert({
      conversation_id: conversationId,
      user_id: userId,
      role: "user",
      content: latest.content,
    });
    if (error) throw new SofiaChatError(error.message);
    await supabase
      .from("sofia_conversations")
      .update({
        origin_route: data.originRoute ?? null,
        context: ctxJson,
        updated_at: new Date().toISOString(),
      })
      .eq("id", conversationId);
  }

  const history = trimHistory(data.messages);
  const lastUser = history[history.length - 1]?.content ?? "";
  const model = pickModel(lastUser);
  // Habilidades oficiais da BNCC para o pedido (texto literal), para a Sofia
  // não descrever código de cabeça.
  const bncc = blocoBnccDoChat({
    ultimaMensagem: lastUser,
    pedidoDeDocumento: looksLikeDocumentRequest(lastUser),
    contexto: data.userContext,
  });
  const systemPrompt =
    buildSystemPrompt(data.routeContext, data.userContext) + (bncc ? `\n\n${bncc}` : "");
  const chatMessages: Array<{ role: "system" | "user" | "assistant"; content: GatewayContent }> = [
    { role: "system" as const, content: systemPrompt },
    ...history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content as GatewayContent,
    })),
  ];
  // A foto vai junto só da última pergunta (o histórico guarda só o texto).
  if (data.imagem && chatMessages.length > 1) {
    const ultima = chatMessages[chatMessages.length - 1];
    ultima.content = [
      { type: "text", text: String(ultima.content) },
      { type: "image_url", image_url: { url: data.imagem } },
    ];
  }
  // `pedido` e `conversa`: a última mensagem da professora e o que mais as
  // travas da resposta precisam saber (finalizeSofiaChat).
  return {
    conversationId: conversationId as string,
    chatMessages,
    model,
    usoId,
    pedido: lastUser,
    conversa: conversaDoPedido(systemPrompt, history, data.imagem),
  };
}

/**
 * O que as travas da resposta ficam sabendo da conversa: o que a professora
 * escreveu e tudo o que o modelo leu (regras, contexto e mensagens). Serve
 * para a trava de datas não mexer em data que veio de algum lugar.
 */
export function conversaDoPedido(
  systemPrompt: string,
  history: ChatMsg[],
  imagem: string | undefined,
): ConversaDoPedido {
  return {
    falas: history.filter((m) => m.role === "user").map((m) => m.content),
    visto: [systemPrompt, ...history.map((m) => m.content)].join("\n"),
    comImagem: Boolean(imagem),
  };
}

/**
 * `comUso`: pede ao provedor os tokens gastos no fim da resposta em tempo real
 * (`stream_options.include_usage`). Sem isso o Gemini não manda `usage` no
 * streaming e o custo da mensagem vira estimativa pelo tamanho do texto.
 */
export function gatewayBody(
  model: string,
  messages: Array<{ role: string; content: GatewayContent }>,
  stream: boolean,
  direto = false,
  comUso = false,
) {
  return JSON.stringify({
    model,
    messages,
    temperature: 0.6,
    max_tokens: 16000,
    stream,
    ...(stream && comUso ? { stream_options: { include_usage: true } } : {}),
    ...(direto ? { reasoning_effort: raciocinioMinimo(model) } : {}),
  });
}

/**
 * Se o provedor recusar `stream_options` (erro 400), o chat repete o pedido
 * sem ele e não pede mais enquanto este servidor estiver no ar: a conversa
 * nunca para por causa da medição.
 */
export const usoNoStream = { recusado: false };

/** Tempo máximo sem nenhum dado do gateway (início da resposta ou entre pedaços). */
export const GATEWAY_IDLE_TIMEOUT_MS = 90_000;
/** Sem streaming, a resposta inteira chega de uma vez: dá mais tempo. */
const GATEWAY_TOTAL_TIMEOUT_MS = 150_000;
/** Esperas antes de repetir a chamada quando o provedor responde 429 ou 503. */
export const ESPERAS_NOVA_TENTATIVA_MS = [3_000, 8_000];
/** Maior espera aceita quando o provedor informa o tempo (limite por minuto). */
const ESPERA_MAXIMA_MS = 40_000;
export const MSG_COTA_DIARIA =
  "A Sofia atingiu o limite de uso da IA por hoje. Avise o suporte do AgilizaProf para liberar mais uso.";

/**
 * Lê a recusa do provedor (429): limite por dia, por minuto ou de tokens, e
 * quanto tempo ele pede para esperar ("retryDelay": "34s").
 */
export function motivoDoLimite(corpo: string): {
  tipo: "dia" | "minuto" | "tokens" | "outro";
  gratis: boolean;
  esperaMs: number | null;
} {
  const t = corpo || "";
  const m = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(t) ?? /retry in (\d+(?:\.\d+)?)s/i.exec(t);
  const esperaMs = m ? Math.round(parseFloat(m[1]) * 1000) : null;
  const tipo = /PerDay|per day|daily/i.test(t)
    ? "dia"
    : /Tokens?PerMinute|InputTokens|tokens per minute/i.test(t)
      ? "tokens"
      : /PerMinute|per minute/i.test(t)
        ? "minuto"
        : "outro";
  return { tipo, gratis: /free[_ -]?tier/i.test(t), esperaMs };
}
export const MSG_TEMPO_ESGOTADO = "A Sofia demorou demais para responder. Tente de novo.";

/**
 * Chama o gateway de IA. Com `stream`, o tempo limite vale até chegar a
 * resposta (os pedaços seguintes são vigiados por `lerComTempoLimite`).
 * `signal` cancela a chamada (por exemplo, quando a professora para a
 * resposta ou fecha a página).
 */
export async function callGateway(
  model: string,
  messages: Array<{ role: string; content: GatewayContent }>,
  stream: boolean,
  signal?: AbortSignal,
) {
  const alvo = aiTarget(model);
  const apiKey = alvo.apiKey;
  if (!apiKey)
    throw new SofiaChatError("A Sofia está sem a chave de IA configurada no servidor.", 500);
  const ctrl = new AbortController();
  let estourou = false;
  const timer = setTimeout(
    () => {
      estourou = true;
      ctrl.abort();
    },
    stream ? GATEWAY_IDLE_TIMEOUT_MS : GATEWAY_TOTAL_TIMEOUT_MS,
  );
  const repassar = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener("abort", repassar, { once: true });
  }
  let res: Response;
  try {
    const pedirUso = stream && alvo.direto && !usoNoStream.recusado;
    let corpo = gatewayBody(alvo.model, messages, stream, alvo.direto, pedirUso);
    const chamar = () =>
      fetch(alvo.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: corpo,
        signal: ctrl.signal,
      });
    res = await chamar();
    if (res.status === 400 && pedirUso) {
      const detalhe = await res.text().catch(() => "");
      corpo = gatewayBody(alvo.model, messages, stream, alvo.direto, false);
      res = await chamar();
      if (res.ok) {
        usoNoStream.recusado = true;
        console.warn(
          `[sofia.chat] o provedor recusou stream_options; custo volta a ser estimado: ${detalhe.slice(0, 200)}`,
        );
      }
    }
    // Limite do provedor (429) ou instabilidade passageira (503): espera e
    // tenta de novo, em vez de mostrar o erro para a professora. Quando o
    // provedor diz quanto esperar, usa esse tempo. Cota diária não adianta repetir.
    for (const padrao of ESPERAS_NOVA_TENTATIVA_MS) {
      if (res.status !== 429 && res.status !== 503) break;
      const detalhe = await res.text().catch(() => "");
      const motivo = motivoDoLimite(detalhe);
      if (res.status === 429 && motivo.tipo === "dia") {
        console.error(`[sofia.chat] cota diária da IA esgotada: ${detalhe.slice(0, 300)}`);
        throw new SofiaChatError(MSG_COTA_DIARIA, 429);
      }
      const espera = motivo.esperaMs ? Math.min(motivo.esperaMs + 500, ESPERA_MAXIMA_MS) : padrao;
      console.warn(
        `[sofia.chat] gateway ${res.status} (${motivo.tipo}), nova tentativa em ${espera} ms: ${detalhe.slice(0, 200)}`,
      );
      await new Promise<void>((ok, falha) => {
        const t = setTimeout(ok, espera);
        ctrl.signal.addEventListener(
          "abort",
          () => {
            clearTimeout(t);
            falha(new Error("abortado"));
          },
          { once: true },
        );
      });
      res = await chamar();
    }
  } catch (err) {
    if (estourou) throw new SofiaChatError(MSG_TEMPO_ESGOTADO, 504);
    if (signal?.aborted) throw new SofiaChatError("Resposta interrompida.", 499);
    throw err;
  } finally {
    clearTimeout(timer);
  }
  // Depois que a resposta começou, `signal` continua ligado a `ctrl`:
  // cancelar também interrompe a leitura do corpo.
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error(`[sofia.chat] gateway ${res.status}: ${text.slice(0, 300)}`);
    if (res.status === 429 && motivoDoLimite(text).tipo === "dia")
      throw new SofiaChatError(MSG_COTA_DIARIA, 429);
    throw new SofiaChatError(friendlyGatewayError(res.status), res.status);
  }
  return res;
}

/**
 * A resposta parou antes do fim? O gateway (formato OpenAI) usa "length";
 * o Gemini pode mandar "MAX_TOKENS". Filtro de conteúdo também corta o texto.
 * Sem finish_reason não dá para saber: tratamos como completa.
 */
export function isTruncatedFinish(finish: string | null): boolean {
  if (!finish) return false;
  return /^(length|max_tokens|content_filter|safety|recitation)$/i.test(finish);
}

/**
 * O texto acabou em uma sequência enorme de espaços? (Gemini alinhando
 * colunas de tabela sem parar.) Nenhum texto útil tem 300 brancos seguidos.
 */
export function espacoEmBrancoDesgovernado(acumulado: string): boolean {
  return /\s{300,}$/.test(acumulado.slice(-600));
}

/**
 * Passa a resposta pelas travas, valida, grava no banco e devolve o que o app
 * mostra. `pedido` é a última mensagem da professora: a trava do texto para a
 * família usa o pedido quando a resposta vem sem título (um bilhete, por exemplo).
 */
export async function finalizeSofiaChat(
  supabase: Supa,
  userId: string,
  conversationId: string,
  rawContent: string,
  finishReason: string | null,
  pedido: string,
  conversa: ConversaDoPedido,
) {
  const bruto = (rawContent || "").trim();
  if (!bruto) {
    throw new SofiaChatError(
      "A Sofia não conseguiu montar uma resposta desta vez. Envie de novo ou escreva de outro jeito.",
      502,
    );
  }
  // Rascunho interno do modelo, bloco em texto para a família e data que não
  // bate com o dia da semana saem aqui, em código: o app troca o que apareceu
  // na digitação por este texto final.
  const travas = aplicarTravas(bruto, pedido, conversa);
  if (travas.aplicadas.length > 0) {
    console.info(
      `[sofia.chat] travas: ${travas.aplicadas.join(", ")} (${bruto.length} → ${travas.texto.length} caracteres)`,
    );
  }
  const validation = validateSofiaOutput(travas.texto);
  const issues: SofiaIssues = validation.issues.length > 0 ? validation.issues : null;
  if (validation.quality.length > 0) {
    console.info("[sofia.chat] quality:", validation.quality.map((q) => q.term).join(", "));
  }
  const { error } = await supabase.from("sofia_messages").insert({
    conversation_id: conversationId,
    user_id: userId,
    role: "assistant",
    content: validation.sanitized,
    issues: issues as unknown as Json,
  });
  if (error) console.error("[sofia.chat] falha ao salvar resposta:", error.message);
  return {
    conversationId,
    content: validation.sanitized,
    issues,
    truncated: isTruncatedFinish(finishReason),
  };
}

/** Mínimo por mensagem (e saldo mínimo para conversar). */
export const CHAT_CUSTO_MENSAGEM = CUSTOS.chat_sofia_mensagem;

/**
 * Cobrança do chat, feita no servidor: os créditos saem do custo real da
 * mensagem (tokens de entrada e saída × preço do modelo), no mínimo 1
 * (creditosPeloCusto). Sem saldo para o valor inteiro, cobra ao menos o
 * mínimo, porque a resposta já saiu.
 * Roda com o login da própria professora; as funções do banco conferem
 * auth.uid(). Nunca lança: uma falha fica no log e não apaga a resposta.
 */
export async function cobrarMensagemChat(
  supabase: Supa,
  userId: string,
  custo: number,
): Promise<void> {
  const quantidade = creditosPeloCusto(custo);
  const consumir = (q: number) =>
    supabase.rpc(
      "consumir_creditos" as never,
      { _user_id: userId, _quantidade: q, _descricao: "Chat com a Sofia" } as never,
    );
  try {
    const { error } = await consumir(quantidade);
    if (!error) return;
    console.warn("[sofia.chat] cobrança falhou:", error.message);
    if (quantidade > CHAT_CUSTO_MENSAGEM && /creditos_insuficientes/.test(error.message)) {
      const { error: e2 } = await consumir(CHAT_CUSTO_MENSAGEM);
      if (e2) console.warn("[sofia.chat] cobrança (mínimo) falhou:", e2.message);
    }
  } catch (e) {
    console.warn("[sofia.chat] cobrança falhou:", e);
  }
}
