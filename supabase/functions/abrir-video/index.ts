// Vídeos do plano PRO (documentários e aulas no quadro).
//
// Os arquivos ficam num bucket PRIVADO do Cloudflare R2, organizados em pastas
// do jeito que estão no computador do Pedro: ano / disciplina / arquivo.mp4
// (ex.: "5º ano/Ciências/O ciclo da água.mp4"). O app lê a lista direto do
// bucket, então basta enviar ou apagar arquivos lá: não há catálogo para
// manter à mão.
//
// Pedidos (POST, com o login da professora):
//   { acao: "listar" }          -> { ok, videos: [{ chave, tamanho }] }
//       Qualquer conta logada: quem não é PRO vê os títulos com cadeado.
//   { acao: "abrir", chave }    -> { ok, url }
//       Só PRO pago e admin. O link expira em 1 hora.
//   { acao: "curto", codigo }   -> { ok, url, chave }
//       Link curto mandado pelo WhatsApp (agilizaprof.app.br/v/<codigo>). Não
//       pede login: o código é a chave, e para de valer no prazo gravado em
//       public.video_links (o WhatsApp só manda para quem é PRO).
//
// Segredos (Supabase > Edge Functions > Secrets):
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { AwsClient } from "https://esm.sh/aws4fetch@1.0.20";
import { userIdFromAuthHeader } from "../_shared/ai-budget.ts";
import { corsHeaders } from "../_shared/sofia-router.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

// Os segredos são colados à mão no painel: tira espaços, quebras de linha e
// caracteres invisíveis que vêm junto na cópia e quebram a assinatura.
const segredo = (nome: string) => (Deno.env.get(nome) ?? "").replace(/[^\x21-\x7e]/g, "");

const CONTA = segredo("R2_ACCOUNT_ID");
const BUCKET = segredo("R2_BUCKET");
const CHAVE_ID = segredo("R2_ACCESS_KEY_ID");
const CHAVE_SECRETA = segredo("R2_SECRET_ACCESS_KEY");
const r2 =
  CONTA && BUCKET && CHAVE_ID && CHAVE_SECRETA
    ? new AwsClient({
        accessKeyId: CHAVE_ID,
        secretAccessKey: CHAVE_SECRETA,
        service: "s3",
        region: "auto",
      })
    : null;
const BASE = `https://${CONTA}.r2.cloudflarestorage.com/${encodeURIComponent(BUCKET)}`;

const VALIDADE_S = 60 * 60;
const EXTENSOES = /\.(mp4|m4v|webm|mov)$/i;

function json(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
const erro = (status: number, mensagem: string) => json(status, { ok: false, error: mensagem });

// A mesma regra de src/lib/plano/acessoPro.ts (temProPago), de abrir-ficha e
// da função SQL public.tem_pro_pago. Mudou aqui, mude lá.
async function podeAbrir(userId: string): Promise<boolean> {
  const { data: ehAdmin } = await admin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (ehAdmin === true) return true;
  const { data } = await admin
    .from("subscriptions")
    .select("plano, source, status, current_period_end")
    .eq("user_id", userId)
    .eq("plano", "pro");
  const agora = Date.now();
  return (data ?? []).some((s) => {
    if (s.current_period_end && new Date(s.current_period_end).getTime() <= agora) return false;
    if (s.source === "mercadopago") return s.status === "active" || s.status === "canceled";
    return false;
  });
}

function decodificarXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

// A lista muda pouco: guarda por 5 minutos em cada instância da função.
let cache: { em: number; videos: Array<{ chave: string; tamanho: number }> } | null = null;

async function listar(): Promise<Array<{ chave: string; tamanho: number }>> {
  if (cache && Date.now() - cache.em < 5 * 60 * 1000) return cache.videos;
  const videos: Array<{ chave: string; tamanho: number }> = [];
  let token: string | null = null;
  for (let i = 0; i < 20; i++) {
    const url = new URL(BASE);
    url.searchParams.set("list-type", "2");
    url.searchParams.set("max-keys", "1000");
    if (token) url.searchParams.set("continuation-token", token);
    const r = await r2!.fetch(url.toString());
    if (!r.ok) throw new Error(`R2 list ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const xml = await r.text();
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const chave = decodificarXml(/<Key>([\s\S]*?)<\/Key>/.exec(m[1])?.[1] ?? "");
      const tamanho = Number(/<Size>(\d+)<\/Size>/.exec(m[1])?.[1] ?? 0);
      if (chave && EXTENSOES.test(chave)) videos.push({ chave, tamanho });
    }
    const prox = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml)?.[1];
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml) || !prox) break;
    token = decodificarXml(prox);
  }
  cache = { em: Date.now(), videos };
  return videos;
}

async function linkTemporario(chave: string, segundos = VALIDADE_S): Promise<string> {
  const caminho = chave.split("/").map(encodeURIComponent).join("/");
  const url = new URL(`${BASE}/${caminho}`);
  url.searchParams.set("X-Amz-Expires", String(Math.max(60, Math.min(7 * 24 * 3600, Math.round(segundos)))));
  const assinado = await r2!.sign(url.toString(), { method: "GET", aws: { signQuery: true } });
  return assinado.url;
}

const EXPIROU = "Esse link expirou. Peça de novo à Sofia no WhatsApp ou assista no app, em Vídeos.";

async function abrirLinkCurto(codigo: unknown): Promise<Response> {
  if (typeof codigo !== "string" || !/^[A-Za-z0-9]{6,16}$/.test(codigo)) return erro(404, EXPIROU);
  if (!r2) return erro(503, "Os vídeos ainda estão sendo preparados.");
  try {
    const { data } = await admin
      .from("video_links")
      .select("chave, expira_em")
      .eq("codigo", codigo)
      .maybeSingle();
    const restam = data ? new Date(data.expira_em).getTime() - Date.now() : 0;
    if (!data || restam <= 0) return erro(410, EXPIROU);
    // O link do R2 vale o tempo que falta mais 1 hora (para terminar o vídeo), até 3 horas.
    const url = await linkTemporario(data.chave, Math.min(restam / 1000 + VALIDADE_S, 3 * VALIDADE_S));
    return json(200, { ok: true, url, chave: data.chave });
  } catch (e) {
    console.error("[abrir-video] curto", e);
    return erro(500, "Não consegui abrir o vídeo agora.");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return erro(405, "Pedido inválido.");

  let corpo: { acao?: unknown; chave?: unknown; codigo?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return erro(400, "Pedido inválido.");
  }

  if (corpo.acao === "curto") return abrirLinkCurto(corpo.codigo);

  const userId = await userIdFromAuthHeader(req.headers.get("Authorization"));
  if (!userId) return erro(401, "Sua sessão expirou. Entre de novo para ver os vídeos.");

  if (!r2) {
    // Diz só o tamanho de cada segredo (nunca o valor), para achar o que veio errado.
    const tam = (n: string) => `${n}=${(Deno.env.get(n) ?? "").length}/${segredo(n).length}`;
    console.error(
      "[abrir-video] faltam os segredos do R2",
      ["R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"].map(tam).join(" "),
    );
    return erro(503, "Os vídeos ainda estão sendo preparados.");
  }

  try {
    if (corpo.acao === "listar") {
      return json(200, { ok: true, videos: await listar() });
    }
    if (corpo.acao === "abrir") {
      const chave = typeof corpo.chave === "string" ? corpo.chave : "";
      if (!chave || !EXTENSOES.test(chave) || chave.includes("..")) return erro(404, "Não achei esse vídeo.");
      if (!(await podeAbrir(userId))) return erro(403, "Os vídeos fazem parte do plano PRO.");
      // Só abre o que está no bucket: a chave nunca vira caminho livre.
      const existe = (await listar()).some((v) => v.chave === chave);
      if (!existe) return erro(404, "Não achei esse vídeo.");
      return json(200, { ok: true, url: await linkTemporario(chave) });
    }
    return erro(400, "Pedido inválido.");
  } catch (e) {
    console.error("[abrir-video]", e);
    return erro(500, "Não consegui abrir os vídeos agora.");
  }
});
