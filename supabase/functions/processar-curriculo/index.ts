import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { userIdFromAuthHeader, isBudgetExceeded } from "../_shared/ai-budget.ts";
import { CUSTOS, cobrarCreditos, descricaoCobranca } from "../_shared/cobranca.ts";

const PREFIXO_COBRANCA = "Anexo de Rede";
const JANELA_REPROCESSO_DIAS = 7;
const MAX_REPROCESSOS_GRATIS = 3;

/**
 * Tentar de novo depois de um erro é grátis, mas só até 3 vezes nos 7 dias
 * seguintes a um envio pago. Fora disso, cada leitura custa CUSTOS.anexar_rede.
 * (O status do registro não serve para decidir: a professora pode alterá-lo.)
 */
async function reprocessoGratis(userId: string): Promise<boolean> {
  const desde = new Date(Date.now() - JANELA_REPROCESSO_DIAS * 86_400_000).toISOString();
  const { data: pago } = await admin
    .from("creditos_historico")
    .select("created_at")
    .eq("user_id", userId)
    .eq("tipo", "uso")
    .like("descricao", `${PREFIXO_COBRANCA}%`)
    .gte("created_at", desde)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!pago) return false;
  const { count } = await admin
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("task", "processar-curriculo-reprocesso")
    .gte("created_at", pago.created_at);
  return (count ?? 0) < MAX_REPROCESSOS_GRATIS;
}
import { corsHeaders as cors } from "../_shared/sofia-router.ts";
// Teto de resposta (~600 habilidades) e raciocínio desligado: mantém o custo de
// uma leitura dentro do que CUSTOS.anexar_rede cobre. JSON cortado é recuperado
// por recuperarHabilidadesTruncadas.
const GEN_CONFIG = {
  maxOutputTokens: 30000,
  responseMimeType: "application/json",
  thinkingConfig: { thinkingBudget: 0 },
};


// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const EdgeRuntime: { waitUntil: (p: Promise<unknown>) => void };

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_KEY   = Deno.env.get("GOOGLE_API_KEY")!;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

/**
 * Recupera habilidades completas de um JSON truncado (quando Gemini corta em MAX_TOKENS).
 * Procura o array "habilidades": [ ... e extrai cada objeto { ... } balanceado, ignorando o último incompleto.
 */
function recuperarHabilidadesTruncadas(raw: string): unknown[] {
  try {
    const txt = raw.replace(/```json|```/g, "");
    const idx = txt.search(/"habilidades"\s*:\s*\[/);
    if (idx < 0) return [];
    let i = txt.indexOf("[", idx) + 1;
    const out: unknown[] = [];
    while (i < txt.length) {
      // pula whitespace e vírgulas
      while (i < txt.length && /[\s,]/.test(txt[i])) i++;
      if (i >= txt.length || txt[i] !== "{") break;
      // varre objeto balanceado respeitando strings e escapes
      let depth = 0, start = i, inStr = false, esc = false;
      for (; i < txt.length; i++) {
        const c = txt[i];
        if (inStr) {
          if (esc) esc = false;
          else if (c === "\\") esc = true;
          else if (c === '"') inStr = false;
        } else {
          if (c === '"') inStr = true;
          else if (c === "{") depth++;
          else if (c === "}") { depth--; if (depth === 0) { i++; break; } }
        }
      }
      if (depth !== 0) break; // objeto incompleto → descarta
      const slice = txt.slice(start, i);
      try { out.push(JSON.parse(slice)); } catch { /* ignora item malformado */ }
    }
    return out;
  } catch { return []; }
}

async function processarComGemini(curriculo_id: string, arquivo_path: string, municipio: string, ordemValida: 1 | 2, userId: string) {
  try {
    console.log(`[processar-curriculo:bg] iniciando curriculo_id=${curriculo_id} ordem=${ordemValida}`);

    // 1. Baixar PDF
    const { data: fileData, error: fileErr } = await admin.storage
      .from("documentos-professor")
      .download(arquivo_path);
    if (fileErr || !fileData) {
      await admin.from("user_curriculo_municipal").update({ status: "erro", erro_msg: "Não foi possível ler o arquivo." }).eq("id", curriculo_id);
      return;
    }

    // 2. base64
    const buffer = await fileData.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    // 3. Escolher modelo e estratégia de envio
    const pdfSizeMB = bytes.length / (1024 * 1024);
    // Sem o Pro: ele passou a custar o dobro em jan/2027 e uma leitura de PDF
    // grande custava mais que os créditos cobrados. Acima de 2 MB usa o Flash.
    const initialModel = pdfSizeMB <= 2 ? "gemini-2.5-flash-lite" : "gemini-2.5-flash";
    console.log(`[processar-curriculo:bg] PDF size: ${pdfSizeMB.toFixed(2)} MB → modelo inicial: ${initialModel}`);

    const prompt = `Você é um assistente especializado em currículos educacionais brasileiros.

Analise este documento de currículo municipal e extraia APENAS as habilidades/objetivos de aprendizagem.
Ignore: apresentação, introdução, legislação, fundamentação teórica, glossários, referências bibliográficas.
Foque APENAS em: tabelas de habilidades, códigos de habilidades, descritores, objetivos de aprendizagem.

Retorne um JSON válido com este formato exato:
{
  "municipio": "${municipio}",
  "total_habilidades": número,
  "habilidades": [
    {
      "codigo": "código da habilidade (ex: EI01EO03, EF03MA07 ou similar)",
      "descricao": "descrição completa da habilidade",
      "ano": "ano/etapa escolar EXATAMENTE como aparece no documento",
      "disciplina": "nome da disciplina ou campo de experiência",
      "eixo": "eixo temático ou unidade (opcional)"
    }
  ]
}

REGRAS CRÍTICAS SOBRE O CAMPO "ano" (invioláveis):
1) Preserve EXATAMENTE o rótulo de ano/etapa mostrado no documento para cada habilidade. Se a tabela mostra "Berçário I", use "Berçário I" — NÃO agrupe com "Berçário II". Se mostra "Maternal I" e "Maternal II" separadamente, mantenha-os SEPARADOS. Se mostra "Pré I" e "Pré II", idem.
2) NUNCA invente faixas combinadas tipo "Berçário I e II" ou "Maternal I/II" a menos que o próprio documento use literalmente esse rótulo combinado.
3) Se a MESMA habilidade aparece em DOIS anos diferentes no documento, emita DUAS entradas (uma por ano) — não consolide.
4) Use os rótulos do documento mesmo que sejam locais (ex: "1º Ano EF", "1º ano do Ensino Fundamental", "1º ano"). Mantenha o texto original do cabeçalho.
5) Para Educação Infantil, os códigos BNCC indicam a faixa: EI01 = 0-1 ano (Berçário), EI02 = 2-3 anos (Maternal), EI03 = 4-5 anos (Pré). Use isso apenas como CONFIRMAÇÃO de que o ano informado bate com o código — não para sobrescrever o rótulo do documento.

OUTRAS REGRAS:
- Se não houver código explícito, crie um baseado no padrão: [SIGLA_DISC][ANO][SEQUENCIAL]
- Mantenha as descrições fiéis ao documento, sem inventar
- Inclua habilidades de TODOS os anos e disciplinas encontrados, sem pular nenhuma página de tabelas
- Retorne APENAS o JSON, sem texto adicional`;

    async function callGemini(model: string) {
      console.log(`[processar-curriculo:bg] Chamando Gemini com modelo: ${model} | estratégia: ${pdfSizeMB > 4 ? "File API" : "inline"}`);

      // PDFs > 4 MB: usa File API para evitar estouro de contexto inline
      if (pdfSizeMB > 4) {
        const enc = new TextEncoder();
        const metaJson = JSON.stringify({ file: { display_name: `curriculo_${curriculo_id}.pdf`, mime_type: "application/pdf" } });
        const boundary = "curriculo_boundary";
        const metaBytes = enc.encode(`--${boundary}\r\nContent-Type: application/json\r\n\r\n${metaJson}\r\n--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`);
        const closingBytes = enc.encode(`\r\n--${boundary}--`);
        const body = new Uint8Array(metaBytes.length + bytes.length + closingBytes.length);
        body.set(metaBytes, 0);
        body.set(bytes, metaBytes.length);
        body.set(closingBytes, metaBytes.length + bytes.length);

        const uploadRes = await fetch(
          `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${GOOGLE_KEY}`,
          { method: "POST", headers: { "X-Goog-Upload-Protocol": "multipart", "Content-Type": `multipart/related; boundary=${boundary}` }, body }
        );
        if (!uploadRes.ok) throw new Error(`File API upload falhou: ${(await uploadRes.text()).slice(0, 200)}`);
        const uploadJson = await uploadRes.json() as { file?: { uri?: string; name?: string; state?: string } };
        const fileUri = uploadJson?.file?.uri;
        const fileName = uploadJson?.file?.name;
        if (!fileUri || !fileName) throw new Error("File API não retornou URI.");
        console.log(`[processar-curriculo:bg] File API upload OK → ${fileUri} | aguardando ACTIVE...`);

        // Aguarda o arquivo ficar ACTIVE antes de chamar generateContent
        let fileState = uploadJson?.file?.state ?? "PROCESSING";
        let tentativas = 0;
        while (fileState === "PROCESSING" && tentativas < 30) {
          await new Promise((r) => setTimeout(r, 2000));
          tentativas++;
          const statusRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/${fileName}?key=${GOOGLE_KEY}`);
          if (!statusRes.ok) break;
          const statusJson = await statusRes.json() as { state?: string };
          fileState = statusJson?.state ?? "PROCESSING";
          console.log(`[processar-curriculo:bg] tentativa ${tentativas}: state=${fileState}`);
        }
        if (fileState !== "ACTIVE") {
          throw new Error(`Arquivo não ficou pronto na File API após ${tentativas * 2}s (estado: ${fileState}).`);
        }
        console.log(`[processar-curriculo:bg] Arquivo ACTIVE após ${tentativas * 2}s`);

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GOOGLE_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ file_data: { mime_type: "application/pdf", file_uri: fileUri } }, { text: prompt }] }],
              generationConfig: GEN_CONFIG,
            }),
          }
        );
        if (fileName) fetch(`https://generativelanguage.googleapis.com/v1beta/${fileName}?key=${GOOGLE_KEY}`, { method: "DELETE" }).catch(() => {});
        return res;
      }

      // PDFs ≤ 4 MB: envia inline (base64)
      const CHUNK = 8192;
      let binary = "";
      for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
      const base64 = btoa(binary);
      return fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GOOGLE_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ inline_data: { mime_type: "application/pdf", data: base64 } }, { text: prompt }] }],
            generationConfig: GEN_CONFIG,
          }),
        }
      );
    }

    let modelUsed = initialModel;
    let geminiRes = await callGemini(modelUsed);

    if (!geminiRes.ok) {
      const err = await geminiRes.text();
      await admin.from("user_curriculo_municipal").update({ status: "erro", erro_msg: "A Sofia não conseguiu ler o documento agora. Tente enviar de novo em alguns minutos." }).eq("id", curriculo_id);
      return;
    }

    let geminiData = await geminiRes.json();
    let rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    let finishReason = geminiData?.candidates?.[0]?.finishReason;
    console.log(`[processar-curriculo:bg] finishReason (${modelUsed}): ${finishReason}`);

    let parsed: { municipio?: string; total_habilidades?: number; habilidades?: unknown[] } = {};
    let parseOk = false;
    try {
      parsed = JSON.parse(rawText.replace(/```json|```/g, "").trim());
      parseOk = true;
    } catch { parseOk = false; }

    // Recuperação de JSON truncado (finishReason MAX_TOKENS) — extrai habilidades completas
    if (!parseOk) {
      const recovered = recuperarHabilidadesTruncadas(rawText);
      if (recovered.length > 0) {
        parsed = { municipio, total_habilidades: recovered.length, habilidades: recovered };
        parseOk = true;
        console.warn(`[processar-curriculo:bg] JSON truncado (${finishReason}). Recuperadas ${recovered.length} habilidades.`);
      }
    }

    if (!parseOk && modelUsed !== "gemini-2.5-flash") {
      console.warn(`[processar-curriculo:bg] Parse falhou com ${modelUsed}. Retry com gemini-2.5-flash.`);
      modelUsed = "gemini-2.5-flash";
      geminiRes = await callGemini(modelUsed);
      if (geminiRes.ok) {
        geminiData = await geminiRes.json();
        rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        finishReason = geminiData?.candidates?.[0]?.finishReason;
        console.log(`[processar-curriculo:bg] finishReason (retry ${modelUsed}): ${finishReason}`);
        try {
          parsed = JSON.parse(rawText.replace(/```json|```/g, "").trim());
          parseOk = true;
        } catch { parseOk = false; }
        if (!parseOk) {
          const recovered = recuperarHabilidadesTruncadas(rawText);
          if (recovered.length > 0) {
            parsed = { municipio, total_habilidades: recovered.length, habilidades: recovered };
            parseOk = true;
            console.warn(`[processar-curriculo:bg] (retry) JSON truncado. Recuperadas ${recovered.length} habilidades.`);
          }
        }
      }
    }

    if (!parseOk) {
      await admin.from("user_curriculo_municipal").update({ status: "erro", erro_msg: "Não foi possível estruturar as habilidades do documento." }).eq("id", curriculo_id);
      return;
    }

    const habilidades = Array.isArray(parsed.habilidades) ? parsed.habilidades : [];
    if (habilidades.length === 0) {
      await admin.from("user_curriculo_municipal").update({ status: "erro", erro_msg: "Nenhuma habilidade encontrada no documento. Verifique se o PDF contém as tabelas de habilidades do currículo." }).eq("id", curriculo_id);
      return;
    }

    await admin.from("user_curriculo_municipal")
      .update({ status: "ativo", habilidades, ativo: true, usar_municipal: true, updated_at: new Date().toISOString() })
      .eq("id", curriculo_id);

    try {
      const { recordUsage } = await import("../_shared/ai-budget.ts");
      await recordUsage({ userId, provider: "google", model: modelUsed, task: "processar-curriculo", inputTokens: 60000, outputTokens: habilidades.length * 50 });
    } catch { /* não bloqueia */ }

    console.log(`[processar-curriculo:bg] concluído curriculo_id=${curriculo_id} habilidades=${habilidades.length}`);
  } catch (e) {
    console.error(`[processar-curriculo:bg] erro:`, e);
    await admin.from("user_curriculo_municipal").update({ status: "erro", erro_msg: "A Sofia não conseguiu ler o documento agora. Tente enviar de novo em alguns minutos." }).eq("id", curriculo_id);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  try {
    const userId = await userIdFromAuthHeader(req.headers.get("Authorization"));
    if (!userId) return new Response(JSON.stringify({ ok: false, error: "Sua sessão expirou. Entre de novo e tente outra vez." }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });

    const body = await req.json().catch(() => ({}));
    const { curriculo_id, arquivo_path, municipio, ordem } = body as { curriculo_id: string; arquivo_path: string; municipio: string; ordem?: number };
    const ordemValida: 1 | 2 = ordem === 2 ? 2 : 1;
    console.log(`[processar-curriculo] curriculo_id=${curriculo_id} ordem=${ordemValida}`);

    // O arquivo precisa ser da própria professora (curriculo-<id da conta>-<ordem>.pdf).
    if (typeof arquivo_path === "string" && arquivo_path && !arquivo_path.startsWith(`curriculo-${userId}-`)) {
      return new Response(JSON.stringify({ ok: false, error: "Não encontrei este currículo. Envie o PDF de novo." }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (!curriculo_id || !arquivo_path) {
      return new Response(JSON.stringify({ ok: false, error: "Não consegui identificar o arquivo enviado. Envie de novo." }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
    }

    // Verificar ownership
    const { data: ownerCheck } = await admin
      .from("user_curriculo_municipal")
      .select("id")
      .eq("id", curriculo_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!ownerCheck) {
      return new Response(JSON.stringify({ ok: false, error: "Não encontrei este currículo. Envie o PDF de novo." }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
    }

    // Confirmar que o arquivo existe (HEAD via createSignedUrl barato seria overkill; tenta listar)
    const folder = arquivo_path.includes("/") ? arquivo_path.substring(0, arquivo_path.lastIndexOf("/")) : "";
    const fname = arquivo_path.includes("/") ? arquivo_path.substring(arquivo_path.lastIndexOf("/") + 1) : arquivo_path;
    const { data: listed } = await admin.storage.from("documentos-professor").list(folder, { search: fname });
    if (!listed || !listed.some((f) => f.name === fname)) {
      await admin.from("user_curriculo_municipal").update({ status: "erro", erro_msg: "Não encontrei o arquivo enviado. Envie o PDF de novo." }).eq("id", curriculo_id);
      return new Response(JSON.stringify({ ok: false, error: "Não encontrei o arquivo enviado. Envie o PDF de novo." }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
    }

    // Cobrança no servidor: envio novo custa CUSTOS.anexar_rede; tentar de novo
    // após erro é grátis dentro do limite de reprocessoGratis().
    const gratis = (body as { reprocessar?: unknown }).reprocessar === true && (await reprocessoGratis(userId));
    if (!gratis) {
      const saldo = await isBudgetExceeded(userId);
      if (saldo.erro) {
        return new Response(JSON.stringify({ ok: false, creditCheckFailed: true, error: "Não consegui conferir seus créditos agora. Tente de novo em instantes." }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
      }
      if (saldo.creditos < CUSTOS.anexar_rede) {
        return new Response(JSON.stringify({ ok: false, blocked: true, error: `Créditos insuficientes para esta ação (precisa de ${CUSTOS.anexar_rede}, você tem ${saldo.creditos}).` }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
      }
      await cobrarCreditos(userId, CUSTOS.anexar_rede, descricaoCobranca(body, `${PREFIXO_COBRANCA} — ${String(municipio || "").slice(0, 80)}`));
    } else {
      await admin.from("ai_usage").insert({
        user_id: userId, provider: "google", model: "-", task: "processar-curriculo-reprocesso",
        input_tokens: 0, output_tokens: 0, cost_brl: 0,
      });
    }
    await admin.from("user_curriculo_municipal").update({ status: "processando", erro_msg: null }).eq("id", curriculo_id);

    // Fire and forget: processa em background
    const processamento = processarComGemini(curriculo_id, arquivo_path, municipio, ordemValida, userId);
    try {
      EdgeRuntime.waitUntil(processamento);
    } catch {
      // Fallback: dispara sem aguardar
      void processamento;
    }

    return new Response(
      JSON.stringify({ ok: true, status: "processando" }),
      { headers: { ...cors, "Content-Type": "application/json" } }
    );

  } catch (e) {
    console.error("[processar-curriculo] erro interno", e);
    return new Response(
      JSON.stringify({ ok: false, error: "A Sofia não conseguiu receber o documento agora. Tente de novo em instantes.", detail: String((e as Error)?.message || e).slice(0, 500) }),
      { status: 200, headers: { ...cors, "Content-Type": "application/json" } }
    );
  }
});
