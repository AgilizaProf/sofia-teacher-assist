// Entrega só as páginas de uma ficha, em vez do caderno inteiro.
//
// Os cadernos ficam inteiros no Storage (bucket privado "cadernos"). Guardar
// cada ficha separada ocuparia cerca de 60% a mais e não cabe no plano atual,
// então a ficha é recortada na hora em que a professora abre.
//
// Pedido: POST { arquivo, pagina } com o login da professora.
// Resposta: um PDF só com as páginas daquela ficha.
// Quem pode: a mesma regra do bucket (admin sempre; professora com o plano
// PRO pago ou dado por um admin; o período grátis não abre).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";
import { userIdFromAuthHeader } from "../_shared/ai-budget.ts";
import { corsHeaders } from "../_shared/sofia-router.ts";
import { INDICE } from "./_gerado/indice.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

function erro(status: number, mensagem: string): Response {
  return new Response(JSON.stringify({ ok: false, error: mensagem }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// A mesma regra de src/lib/plano/acessoPro.ts (temProPago) e da função SQL
// public.tem_pro_pago (migração 20261227170000_pro_pago_cadernos_videos.sql).
async function podeAbrir(userId: string): Promise<boolean> {
  const { data: ehAdmin } = await admin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (ehAdmin === true) return true;
  const { data } = await admin
    .from("subscriptions")
    .select("plano, source, status, current_period_end, granted_by")
    .eq("user_id", userId)
    .eq("plano", "pro");
  const agora = Date.now();
  return (data ?? []).some((s) => {
    if (s.current_period_end && new Date(s.current_period_end).getTime() <= agora) return false;
    if (s.source === "mercadopago") return s.status === "active" || s.status === "canceled";
    if (s.source === "admin_grant") return s.status === "active" && !!s.granted_by;
    return false;
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return erro(405, "Pedido inválido.");

  const userId = await userIdFromAuthHeader(req.headers.get("Authorization"));
  if (!userId) return erro(401, "Sua sessão expirou. Entre de novo para abrir a ficha.");

  let corpo: { arquivo?: unknown; pagina?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return erro(400, "Pedido inválido.");
  }
  const arquivo = typeof corpo.arquivo === "string" ? corpo.arquivo : "";
  const pagina = Number(corpo.pagina);
  // Só abre o que está no índice: o nome do arquivo nunca vira caminho livre.
  const fichas = Object.hasOwn(INDICE, arquivo) ? INDICE[arquivo] : null;
  const quantas = fichas && Number.isInteger(pagina) ? fichas[String(pagina)] : undefined;
  if (!quantas) return erro(404, "Não achei essa ficha.");

  if (!(await podeAbrir(userId))) return erro(403, "Os cadernos prontos fazem parte do plano PRO.");

  const { data: blob, error } = await admin.storage.from("cadernos").download(arquivo);
  if (error || !blob) {
    console.error("[abrir-ficha] download:", arquivo, error?.message);
    return erro(404, "Esse caderno ainda não foi enviado.");
  }

  try {
    const origem = await PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false });
    const total = origem.getPageCount();
    const indices: number[] = [];
    for (let i = pagina - 1; i < pagina - 1 + quantas && i < total; i++) indices.push(i);
    if (!indices.length) return erro(404, "Não achei essa ficha.");

    const ficha = await PDFDocument.create();
    for (const p of await ficha.copyPages(origem, indices)) ficha.addPage(p);
    ficha.setTitle(`${arquivo.replace(/\.pdf$/i, "")} - página ${pagina}`);
    const bytes = await ficha.save();

    return new Response(new Uint8Array(bytes), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/pdf",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    console.error("[abrir-ficha] recorte:", arquivo, pagina, e);
    return erro(500, "Não consegui separar essa ficha agora.");
  }
});
