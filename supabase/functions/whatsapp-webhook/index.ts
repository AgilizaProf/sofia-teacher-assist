// Recebe as mensagens do WhatsApp (API oficial da Meta) e guarda em
// whatsapp_entradas para a professora conferir no app, em "Para confirmar".
//
// Fluxo: a professora manda texto ou áudio para o número do AgilizaProf. A
// Meta avisa esta função. A função confere a assinatura, acha a professora
// pelo telefone do cadastro, transcreve o áudio, sugere aluno e destino e
// guarda como "pendente". Nada vai para a ficha do aluno sem a professora
// confirmar no app.
//
// Segredos (Supabase > Edge Functions > Secrets):
//   WHATSAPP_VERIFY_TOKEN     texto que você inventa e repete no painel da Meta
//   WHATSAPP_APP_SECRET       "App secret" do aplicativo na Meta (assinatura)
//   WHATSAPP_TOKEN            token de acesso permanente (baixar áudio e responder)
//   GOOGLE_API_KEY            já existe: transcreve o áudio
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";
import {
  alunoCitado,
  assinaturaConfere,
  chaveTelefone,
  destinoSugerido,
  inicioDoDiaEDoMes,
  limiteDePdf,
  mensagensDoAviso,
  prontasDoPedido,
  ehAgradecimento,
  respostaDoAgradecimento,
  respostaDoPdf,
  variacaoDe,
  respostaPara,
  tipoDaMensagem,
  type AtividadePronta,
  type MensagemRecebida,
} from "./logica.ts";
import { ATIVIDADES } from "./_gerado/atividades.ts";

const GRAPH = "https://graph.facebook.com/v21.0";
const MODELO_AUDIO = "gemini-2.5-flash-lite";
const MAX_AUDIO_BYTES = 12 * 1024 * 1024;

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  {
    auth: { persistSession: false },
  },
);

function texto(status: number, corpo: string): Response {
  return new Response(corpo, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

async function responder(numeroId: string | null, para: string, mensagem: string): Promise<void> {
  const token = Deno.env.get("WHATSAPP_TOKEN");
  if (!token || !numeroId) return;
  try {
    const r = await fetch(`${GRAPH}/${numeroId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: para,
        type: "text",
        text: { body: mensagem },
      }),
    });
    if (!r.ok)
      console.warn("[whatsapp] resposta não enviada:", r.status, (await r.text()).slice(0, 200));
  } catch (e) {
    console.warn("[whatsapp] resposta não enviada:", e);
  }
}

async function baixarAudio(midiaId: string): Promise<{ base64: string; mime: string } | null> {
  const token = Deno.env.get("WHATSAPP_TOKEN");
  if (!token) return null;
  const meta = await fetch(`${GRAPH}/${midiaId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!meta.ok) return null;
  const info = await meta.json();
  if (typeof info?.url !== "string") return null;
  if (typeof info.file_size === "number" && info.file_size > MAX_AUDIO_BYTES) return null;
  const arq = await fetch(info.url, { headers: { Authorization: `Bearer ${token}` } });
  if (!arq.ok) return null;
  const bytes = new Uint8Array(await arq.arrayBuffer());
  if (bytes.length > MAX_AUDIO_BYTES) return null;
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const mime = String(info.mime_type || "audio/ogg").split(";")[0];
  return { base64: btoa(bin), mime };
}

async function transcrever(audio: { base64: string; mime: string }): Promise<string | null> {
  const chave = Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_AI_API_KEY");
  if (!chave) return null;
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODELO_AUDIO}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: "Transcreva este áudio de uma professora, em português do Brasil, exatamente como foi dito. Responda só com a transcrição, sem comentários.",
              },
              { inline_data: { mime_type: audio.mime, data: audio.base64 } },
            ],
          },
        ],
        generationConfig: { temperature: 0 },
      }),
    },
  );
  if (!r.ok) {
    console.warn("[whatsapp] transcrição falhou:", r.status, (await r.text()).slice(0, 200));
    return null;
  }
  const j = await r.json();
  const t = (j?.candidates?.[0]?.content?.parts ?? [])
    // deno-lint-ignore no-explicit-any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
    .join("")
    .trim();
  return t || null;
}

async function professoraDoTelefone(
  de: string,
): Promise<{ userId: string; nome: string | null } | null> {
  const alvo = chaveTelefone(de);
  if (!alvo) return null;
  const { data, error } = await admin
    .from("profiles")
    .select("user_id, telefone, display_name")
    .not("telefone", "is", null)
    .limit(5000);
  if (error) {
    console.error("[whatsapp] leitura de perfis falhou:", error.message);
    return null;
  }
  const donos = (data ?? []).filter((p) => chaveTelefone(p.telefone) === alvo);
  // Dois cadastros com o mesmo telefone: não dá para saber de quem é.
  return donos.length === 1
    ? { userId: donos[0].user_id, nome: donos[0].display_name ?? null }
    : null;
}

// A mesma regra do app para abrir os cadernos (função abrir-ficha): admin
// sempre; professora com plano Pro ativo a partir da data de liberação.
const LIBERA_EM = new Date("2027-03-13T00:00:00-03:00").getTime();

async function temPlanoAtivo(userId: string): Promise<boolean> {
  const { data: ehAdmin } = await admin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (ehAdmin === true) return true;
  if (Date.now() < LIBERA_EM) return false;
  const { data } = await admin
    .from("subscriptions")
    .select("current_period_end")
    .eq("user_id", userId)
    .eq("plano", "pro")
    .eq("status", "active");
  return (data ?? []).some(
    (s) => !s.current_period_end || new Date(s.current_period_end).getTime() > Date.now(),
  );
}

/** Quantos PDFs a professora já recebeu hoje e no mês. null = não deu para contar (não envia). */
async function pdfsEnviados(userId: string): Promise<{ hoje: number; mes: number } | null> {
  const { dia, mes } = inicioDoDiaEDoMes(new Date());
  const contar = (desde: string) =>
    admin
      .from("whatsapp_entradas")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("payload->>pdf", "enviado")
      .gte("recebido_em", desde);
  const [h, mm] = await Promise.all([contar(dia), contar(mes)]);
  if (h.error || mm.error) {
    console.error("[whatsapp] contagem de PDFs falhou:", h.error?.message ?? mm.error?.message);
    return null;
  }
  return { hoje: h.count ?? 0, mes: mm.count ?? 0 };
}

/** Monta um PDF só com a ficha de atividades e a de conceito e manda na conversa. */
async function enviarFicha(
  m: MensagemRecebida,
  a: AtividadePronta,
  outras: number,
  nome: string | null,
): Promise<boolean> {
  const token = Deno.env.get("WHATSAPP_TOKEN");
  if (!token || !m.numeroId) return false;
  try {
    const saida = await PDFDocument.create();
    for (const ficha of [a[4], a[5]]) {
      if (!ficha) continue;
      const [arquivo, pagina, quantas] = ficha;
      const { data: blob, error } = await admin.storage.from("cadernos").download(arquivo);
      if (error || !blob) {
        console.warn("[whatsapp] caderno não encontrado:", arquivo, error?.message);
        continue;
      }
      const origem = await PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false });
      const indices: number[] = [];
      for (let i = pagina - 1; i < pagina - 1 + quantas && i < origem.getPageCount(); i++)
        indices.push(i);
      for (const p of await saida.copyPages(origem, indices)) saida.addPage(p);
    }
    if (saida.getPageCount() === 0) return false;
    saida.setTitle(a[2]);
    const bytes = await saida.save();
    const nome = `${
      a[2]
        .replace(/[^\p{L}\p{N} ]+/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 60) || "Atividade"
    }.pdf`;

    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("type", "application/pdf");
    form.append("file", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), nome);
    const envio = await fetch(`${GRAPH}/${m.numeroId}/media`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const midia = envio.ok ? await envio.json() : null;
    if (typeof midia?.id !== "string") {
      console.warn("[whatsapp] PDF não subiu:", envio.status);
      return false;
    }
    const r = await fetch(`${GRAPH}/${m.numeroId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: m.de,
        type: "document",
        document: {
          id: midia.id,
          filename: nome,
          caption: respostaDoPdf("enviado", { titulo: a[2], outras, nome }, variacaoDe(m.id)),
        },
      }),
    });
    if (!r.ok)
      console.warn("[whatsapp] PDF não enviado:", r.status, (await r.text()).slice(0, 200));
    return r.ok;
  } catch (e) {
    console.error("[whatsapp] falha ao montar o PDF:", e);
    return false;
  }
}

async function tratar(m: MensagemRecebida): Promise<void> {
  const professora = await professoraDoTelefone(m.de);
  const userId = professora?.userId;
  const nome = professora?.nome ?? null;
  if (!userId) {
    await responder(
      m.numeroId,
      m.de,
      "Não encontrei um cadastro do AgilizaProf com este número. Abra o app, vá em Configurações, preencha o seu celular com DDD e mande a mensagem de novo.",
    );
    return;
  }
  // A Meta reenvia o mesmo aviso quando demora: não grava duas vezes.
  const { data: ja } = await admin
    .from("whatsapp_entradas")
    .select("id")
    .eq("user_id", userId)
    .eq("payload->>wa_id", m.id)
    .limit(1);
  if (ja && ja.length > 0) return;

  if (m.tipo === "outro") {
    await responder(
      m.numeroId,
      m.de,
      "Por enquanto eu recebo só texto e áudio. Mande a anotação escrita ou falada.",
    );
    return;
  }
  let conteudo = m.texto.trim();
  if (m.tipo === "audio") {
    const audio = m.midiaId ? await baixarAudio(m.midiaId) : null;
    conteudo = (audio ? await transcrever(audio) : null) ?? "";
    if (!conteudo) {
      await responder(
        m.numeroId,
        m.de,
        "Não consegui entender este áudio. Pode mandar de novo ou escrever a anotação?",
      );
      return;
    }
  }
  if (!conteudo) return;
  conteudo = conteudo.slice(0, 4000);
  const vez = variacaoDe(m.id);

  // Só um "obrigada": responde com carinho e não guarda como anotação.
  if (ehAgradecimento(conteudo)) {
    await responder(m.numeroId, m.de, respostaDoAgradecimento(nome, vez));
    return;
  }

  // Pedido de atividade ou de aula: fica guardado para ela abrir no app.
  const tipo = tipoDaMensagem(conteudo);
  if (tipo !== "anotacao") {
    const achadas =
      tipo === "atividade" ? prontasDoPedido(conteudo, ATIVIDADES as AtividadePronta[]) : [];
    const prontas = achadas.length;
    const { data: nova, error } = await admin
      .from("whatsapp_entradas")
      .insert({
        user_id: userId,
        tipo: m.tipo,
        texto: conteudo,
        destino_sugerido: "planejamento",
        payload: { wa_id: m.id, origem: "whatsapp", pedido: tipo, prontas },
      })
      .select("id")
      .single();
    if (error || !nova) {
      console.error("[whatsapp] não gravou o pedido:", error?.message);
      await responder(
        m.numeroId,
        m.de,
        "Tive um problema para guardar o seu pedido. Tente de novo em instantes.",
      );
      return;
    }
    // Com plano ativo e dentro do limite, a ficha já vai em PDF na conversa.
    const melhor = achadas.find((a) => a[4] || a[5]);
    if (melhor && (await temPlanoAtivo(userId))) {
      const usados = await pdfsEnviados(userId);
      const limite = usados ? limiteDePdf(usados.hoje, usados.mes) : "ok";
      if (limite !== "ok") {
        await responder(
          m.numeroId,
          m.de,
          respostaDoPdf(limite, { titulo: melhor[2], outras: 0, nome }, vez),
        );
        return;
      }
      const enviado = usados ? await enviarFicha(m, melhor, prontas - 1, nome) : false;
      if (enviado) {
        await admin
          .from("whatsapp_entradas")
          .update({
            payload: {
              wa_id: m.id,
              origem: "whatsapp",
              pedido: tipo,
              prontas,
              pdf: "enviado",
              pdf_titulo: melhor[2],
            },
          })
          .eq("id", nova.id);
        return;
      }
    }
    await responder(m.numeroId, m.de, respostaPara(tipo, { prontas, nome }, vez));
    return;
  }

  const { data: alunos } = await admin
    .from("alunos_inclusao")
    .select("id, nome")
    .eq("user_id", userId)
    .limit(2000);
  const aluno = alunoCitado(conteudo, alunos ?? []);
  const { error } = await admin.from("whatsapp_entradas").insert({
    user_id: userId,
    tipo: m.tipo,
    texto: conteudo,
    aluno_id: aluno.aluno_id,
    aluno_nome: aluno.aluno_nome,
    destino_sugerido: destinoSugerido(conteudo, !!aluno.aluno_nome),
    payload: { wa_id: m.id, origem: "whatsapp" },
  });
  if (error) {
    console.error("[whatsapp] não gravou a entrada:", error.message);
    await responder(
      m.numeroId,
      m.de,
      "Tive um problema para guardar a sua anotação. Tente de novo em instantes.",
    );
    return;
  }
  await responder(
    m.numeroId,
    m.de,
    respostaPara("anotacao", { alunoNome: aluno.aluno_nome, nome }, vez),
  );
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  // A Meta confere o endereço uma vez, com o texto combinado.
  if (req.method === "GET") {
    const combinado = Deno.env.get("WHATSAPP_VERIFY_TOKEN");
    const ok =
      !!combinado &&
      url.searchParams.get("hub.mode") === "subscribe" &&
      url.searchParams.get("hub.verify_token") === combinado;
    return ok ? texto(200, url.searchParams.get("hub.challenge") ?? "") : texto(403, "recusado");
  }
  if (req.method !== "POST") return texto(405, "use POST");

  const cru = await req.text();
  const segredo = Deno.env.get("WHATSAPP_APP_SECRET") ?? "";
  if (!(await assinaturaConfere(cru, req.headers.get("x-hub-signature-256"), segredo))) {
    return texto(401, "assinatura inválida");
  }
  let corpo: unknown;
  try {
    corpo = JSON.parse(cru);
  } catch {
    return texto(400, "corpo inválido");
  }
  // Responde logo à Meta e termina o trabalho em seguida (montar PDF e
  // transcrever áudio demoram): se a resposta atrasa, a Meta reenvia o aviso.
  const trabalho = (async () => {
    for (const m of mensagensDoAviso(corpo)) {
      try {
        await tratar(m);
      } catch (e) {
        console.error("[whatsapp] falha ao tratar a mensagem:", e);
      }
    }
  })();
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(trabalho);
  else await trabalho;
  return texto(200, "ok");
});
