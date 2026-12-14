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
import {
  alunoCitado,
  assinaturaConfere,
  chaveTelefone,
  destinoSugerido,
  mensagensDoAviso,
  prontasParaPedido,
  respostaPara,
  tipoDaMensagem,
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

async function professoraDoTelefone(de: string): Promise<string | null> {
  const alvo = chaveTelefone(de);
  if (!alvo) return null;
  const { data, error } = await admin
    .from("profiles")
    .select("user_id, telefone")
    .not("telefone", "is", null)
    .limit(5000);
  if (error) {
    console.error("[whatsapp] leitura de perfis falhou:", error.message);
    return null;
  }
  const donos = (data ?? []).filter((p) => chaveTelefone(p.telefone) === alvo);
  // Dois cadastros com o mesmo telefone: não dá para saber de quem é.
  return donos.length === 1 ? donos[0].user_id : null;
}

async function tratar(m: MensagemRecebida): Promise<void> {
  const userId = await professoraDoTelefone(m.de);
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

  // Pedido de atividade ou de aula: fica guardado para ela abrir no app.
  const tipo = tipoDaMensagem(conteudo);
  if (tipo !== "anotacao") {
    const prontas = tipo === "atividade" ? prontasParaPedido(conteudo, ATIVIDADES) : 0;
    const { error } = await admin.from("whatsapp_entradas").insert({
      user_id: userId,
      tipo: m.tipo,
      texto: conteudo,
      destino_sugerido: "planejamento",
      payload: { wa_id: m.id, origem: "whatsapp", pedido: tipo, prontas },
    });
    if (error) {
      console.error("[whatsapp] não gravou o pedido:", error.message);
      await responder(
        m.numeroId,
        m.de,
        "Tive um problema para guardar o seu pedido. Tente de novo em instantes.",
      );
      return;
    }
    await responder(m.numeroId, m.de, respostaPara(tipo, { prontas }));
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
  await responder(m.numeroId, m.de, respostaPara("anotacao", { alunoNome: aluno.aluno_nome }));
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
  for (const m of mensagensDoAviso(corpo)) {
    try {
      await tratar(m);
    } catch (e) {
      console.error("[whatsapp] falha ao tratar a mensagem:", e);
    }
  }
  // Sempre 200 depois da assinatura conferida: senão a Meta reenvia sem parar.
  return texto(200, "ok");
});
