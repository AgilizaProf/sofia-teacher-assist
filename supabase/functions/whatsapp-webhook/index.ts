// Recebe as mensagens do WhatsApp (API oficial da Meta) e guarda em
// whatsapp_entradas.
//
// Fluxo: a professora manda uma mensagem ESCRITA para o número do
// AgilizaProf (áudio e foto recebem um pedido gentil para escrever). A Meta
// avisa esta função. A função confere a assinatura, acha a professora pelo
// telefone do cadastro e acha o aluno citado.
// - Um aluno só com aquele nome, ou anotação da turma: já fica guardada
//   ("confirmado") e aparece na ficha do aluno, no parecer e no PEI.
// - Dúvida de quem é (dois alunos com o nome, ou nome fora da lista): fica
//   "pendente" e a professora escolhe o aluno no app, em "Para confirmar".
//
// Segredos (Supabase > Edge Functions > Secrets):
//   WHATSAPP_VERIFY_TOKEN     texto que você inventa e repete no painel da Meta
//   WHATSAPP_APP_SECRET       "App secret" do aplicativo na Meta (assinatura)
//   WHATSAPP_TOKEN            token de acesso permanente (responder e enviar o PDF)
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
  pedidoVago,
  simOuNao,
  respostaDaOferta,
  respostaDaRecusa,
  ehAgradecimento,
  respostaDoAgradecimento,
  respostaDoPdf,
  variacaoDe,
  dataDoLembrete,
  ehLembrete,
  falaDeLeituraEEscrita,
  respostaDaAgenda,
  tipoDoLembrete,
  turmaDaAnotacao,
  tituloDoLembrete,
  respostaPara,
  respostaSoTexto,
  situacaoDoAluno,
  tipoDaMensagem,
  pedeVideo,
  videosDoPedido,
  respostaDosVideos,
  respostaVideoSemPro,
  respostaVideoNaoAchei,
  pedeParecer,
  MINIMO_DE_REGISTROS,
  respostaParecerSemAluno,
  respostaParecerQualAluno,
  respostaParecerPoucosRegistros,
  respostaParecerPreparando,
  respostaParecerSemCredito,
  respostaParecerFalhou,
  legendaDoParecer,
  type AtividadePronta,
  type MensagemRecebida,
} from "./logica.ts";
import { ATIVIDADES } from "./_gerado/atividades.ts";
import { CUSTOS } from "../_shared/cobranca.ts";
import { pdfDoParecer, type ParecerEstruturado } from "../_shared/parecer-pdf.ts";
// A montagem do parecer da tela de Pareceres (mesmo código do app).
import {
  CHAVES_DO_PARECER,
  dadosDoParecerGuardados,
  historicoComParecer,
  identificacaoParaImprimir,
  informacoesDoAluno,
  montarPedidoDoParecer,
  parecerParaGuardar,
  parecerTemConteudo,
  pcdDoAluno,
} from "../_shared/_gerado/pedido-parecer.js";
import { listarChavesDeVideo, videosConfigurados } from "../_shared/videos-r2.ts";

// Por quantas horas o link do vídeo mandado no WhatsApp abre. Dá para mudar
// sem publicar código: segredo WHATSAPP_VIDEO_HORAS (1 a 168).
const SITE_DOS_VIDEOS = "https://agilizaprof.app.br";

/** Código curto e difícil de adivinhar para o link do vídeo (8 letras e números). */
function codigoDoLink(): string {
  const letras = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => letras[b % letras.length]).join("");
}

const HORAS_DO_LINK_DE_VIDEO = Math.min(
  168,
  Math.max(1, Math.round(Number(Deno.env.get("WHATSAPP_VIDEO_HORAS") ?? "") || 24)),
);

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

/** Ainda não chegou nenhuma mensagem guardada desta professora hoje? Na dúvida, sim. */
async function primeiraDoDia(userId: string): Promise<boolean> {
  const { dia } = inicioDoDiaEDoMes(new Date());
  const { count, error } = await admin
    .from("whatsapp_entradas")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("recebido_em", dia);
  return error ? true : (count ?? 0) === 0;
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

// A mesma regra do app para abrir os cadernos (src/lib/plano/acessoPro.ts,
// função SQL tem_pro_pago e abrir-ficha): admin sempre; professora só com o
// plano PRO pago (Mercado Pago ativo, ou cancelado dentro do período pago).
// O período grátis, inclusive o PRO concedido, não abre.
async function temPlanoAtivo(userId: string): Promise<boolean> {
  const { data: ehAdmin } = await admin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (ehAdmin === true) return true;
  const { data } = await admin
    .from("subscriptions")
    .select("plano, source, status, current_period_end")
    .eq("user_id", userId)
    .eq("plano", "pro")
    .eq("source", "mercadopago");
  const agora = Date.now();
  return (data ?? []).some(
    (s) =>
      (s.status === "active" || s.status === "canceled") &&
      (!s.current_period_end || new Date(s.current_period_end).getTime() > agora),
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

/** Monta um PDF só com a ficha de conceito e a de atividades (nesta ordem) e manda na conversa. */
async function enviarFicha(
  m: MensagemRecebida,
  a: AtividadePronta,
  outras: number,
  nome: string | null,
  primeira: boolean,
): Promise<boolean> {
  const token = Deno.env.get("WHATSAPP_TOKEN");
  if (!token || !m.numeroId) return false;
  try {
    const saida = await PDFDocument.create();
    for (const ficha of [a[5], a[4]]) {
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
          caption: respostaDoPdf(
            "enviado",
            { titulo: a[2], outras, nome },
            variacaoDe(m.id),
            primeira,
          ),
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

/** Sobe um PDF para a Meta e manda na conversa, com legenda. */
async function enviarDocumento(
  m: MensagemRecebida,
  bytes: Uint8Array,
  arquivo: string,
  legenda: string,
): Promise<boolean> {
  const token = Deno.env.get("WHATSAPP_TOKEN");
  if (!token || !m.numeroId) return false;
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", "application/pdf");
  form.append("file", new Blob([bytes], { type: "application/pdf" }), arquivo);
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
      document: { id: midia.id, filename: arquivo, caption: legenda },
    }),
  });
  if (!r.ok) console.warn("[whatsapp] PDF não enviado:", r.status, (await r.text()).slice(0, 200));
  return r.ok;
}

const FUSO = "America/Sao_Paulo";

/**
 * Os dados que a tela de Pareceres usa, lidos da conta da professora: as
 * mesmas tabelas e chaves do app (sem nada a mais e nada a menos).
 */
async function dadosDoParecer(userId: string) {
  const [snaps, alunos, turmas, curriculos, peiPdi, entradas, perfil] = await Promise.all([
    admin
      .from("app_snapshots")
      .select("key, data")
      .eq("user_id", userId)
      .in("key", [...CHAVES_DO_PARECER]),
    admin
      .from("alunos_inclusao")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1000),
    admin
      .from("turmas")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(500),
    admin
      .from("user_curriculo_municipal")
      .select("*")
      .eq("user_id", userId)
      .order("ordem", { ascending: true }),
    admin
      .from("pei_pdi")
      .select(
        "aluno_client_id, aluno_nome, bimestre, objetivos_longo, objetivos_curto, estrategias, avaliacao, gerado_em",
      )
      .eq("user_id", userId)
      .order("gerado_em", { ascending: false })
      .limit(300),
    admin
      .from("whatsapp_entradas")
      .select("id, recebido_em, texto, aluno_id, aluno_nome, destino_final, payload")
      .eq("user_id", userId)
      .eq("status", "confirmado")
      .order("recebido_em", { ascending: false })
      .limit(500),
    admin.from("profiles").select("etapa_ensino, nivel_ensino").eq("user_id", userId).maybeSingle(),
  ]);
  if (snaps.error || alunos.error) {
    throw new Error(`dados do parecer: ${snaps.error?.message ?? alunos.error?.message}`);
  }
  const snapshots: Record<string, unknown> = {};
  for (const sn of snaps.data ?? []) snapshots[sn.key as string] = sn.data;
  const dados = dadosDoParecerGuardados({
    snapshots,
    alunos: alunos.data ?? [],
    turmas: turmas.data ?? [],
    curriculos: curriculos.data ?? [],
    peiPdi: peiPdi.data ?? [],
    entradas: entradas.data ?? [],
    perfil: perfil.data ?? null,
  });
  // O período é o de hoje em São Paulo, como no aparelho da professora.
  dados.hoje = new Date(new Date().toLocaleString("en-US", { timeZone: FUSO }));
  return { dados, alunos: alunos.data ?? [], dashSchools: snapshots.dash_schools };
}

/** Pede o parecer à mesma função do app, em nome da professora (mesma cobrança). */
async function gerarParecer(
  userId: string,
  body: Record<string, unknown>,
): Promise<{ ok: true; parecer: ParecerEstruturado } | { ok: false; semCredito: boolean }> {
  const chave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/gerar-parecer-inclusao`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${chave}`,
      apikey: chave,
      "x-sofia-usuario": userId,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const corpo = await r.json().catch(() => null);
  if (r.status === 402 || corpo?.blocked) return { ok: false, semCredito: true };
  // Mesmo critério do app: só vale parecer com texto de verdade.
  if (!r.ok || corpo?.truncated || !parecerTemConteudo(corpo?.parecer)) {
    console.warn("[whatsapp] parecer não veio:", r.status, JSON.stringify(corpo).slice(0, 200));
    return { ok: false, semCredito: false };
  }
  return { ok: true, parecer: corpo.parecer as ParecerEstruturado };
}

/**
 * Guarda o parecer na tela de Pareceres, como o app faz ao gerar: o parecer
 * atual do aluno (rel_parecer) e o histórico, um por período (rel_parecer_hist).
 * Lê de novo antes de gravar, para não apagar o que mudou enquanto gerava.
 */
async function guardarParecer(
  userId: string,
  alunoId: string,
  parecer: Record<string, unknown>,
): Promise<boolean> {
  const { data, error } = await admin
    .from("app_snapshots")
    .select("key, data")
    .eq("user_id", userId)
    .in("key", ["rel_parecer", "rel_parecer_hist"]);
  if (error) return false;
  const atual = (k: string) => {
    const d = (data ?? []).find((x) => x.key === k)?.data;
    return d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : {};
  };
  const agora = new Date().toISOString();
  const { error: e2 } = await admin.from("app_snapshots").upsert(
    [
      {
        user_id: userId,
        key: "rel_parecer",
        data: { ...atual("rel_parecer"), [alunoId]: parecer },
        updated_at: agora,
      },
      {
        user_id: userId,
        key: "rel_parecer_hist",
        data: historicoComParecer(atual("rel_parecer_hist"), alunoId, parecer),
        updated_at: agora,
      },
    ],
    { onConflict: "user_id,key" },
  );
  if (e2) console.error("[whatsapp] não guardou o parecer:", e2.message);
  return !e2;
}

/** O parecer em texto simples, para quando o PDF não sobe. */
function parecerEmTexto(p: ParecerEstruturado): string {
  if (p.texto && !p.pedagogico && !p.resumo) return p.texto;
  const lista = (t: string, itens?: string[]) =>
    itens?.length ? `${t}:\n${itens.map((x) => `• ${x}`).join("\n")}` : "";
  return [
    p.evolucao,
    p.resumo,
    ...(p.campos ?? []).map((c) => `${c.campo}: ${c.texto}`),
    p.pedagogico,
    p.comportamental,
    p.sensorial,
    p.familia,
    lista("Avanços", p.avancos),
    lista("Desafios", p.desafios),
    lista("Encaminhamentos", p.encaminhamentos),
    p.comunicacao_familias,
  ]
    .filter(Boolean)
    .join("\n\n");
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
  const { data: jaSim } = await admin
    .from("whatsapp_entradas")
    .select("id")
    .eq("user_id", userId)
    .eq("payload->>sim_wa_id", m.id)
    .limit(1);
  if (jaSim && jaSim.length > 0) return;

  // Só mensagem escrita: áudio transcrito erra nome de aluno e gera ruído.
  if (m.tipo !== "texto") {
    await responder(m.numeroId, m.de, respostaSoTexto(nome, variacaoDe(m.id)));
    return;
  }
  let conteudo = m.texto.trim();
  if (!conteudo) return;
  conteudo = conteudo.slice(0, 4000);
  const vez = variacaoDe(m.id);
  // Primeira mensagem do dia (horário de Brasília)? Ela sempre leva o fecho carinhoso.
  const primeira = await primeiraDoDia(userId);

  // Só um "obrigada": responde com carinho e não guarda como anotação.
  if (ehAgradecimento(conteudo)) {
    await responder(m.numeroId, m.de, respostaDoAgradecimento(nome, vez));
    return;
  }

  // Resposta à pergunta "quer que eu mande o PDF?" (feita quando o pedido foi vago).
  const resposta = simOuNao(conteudo);
  if (resposta) {
    const desde = new Date(Date.now() - 12 * 3600_000).toISOString();
    const { data: ofertas } = await admin
      .from("whatsapp_entradas")
      .select("id, payload")
      .eq("user_id", userId)
      .eq("payload->>pdf", "oferta")
      .gte("recebido_em", desde)
      .order("recebido_em", { ascending: false })
      .limit(1);
    const oferta = ofertas?.[0];
    if (oferta) {
      const dados = (oferta.payload ?? {}) as Record<string, unknown>;
      const marcar = (extra: Record<string, unknown>) =>
        admin
          .from("whatsapp_entradas")
          .update({ payload: { ...dados, ...extra, sim_wa_id: m.id } })
          .eq("id", oferta.id);
      if (resposta === "nao") {
        await marcar({ pdf: "recusado" });
        await responder(m.numeroId, m.de, respostaDaRecusa(nome, vez));
        return;
      }
      const a = (ATIVIDADES as AtividadePronta[]).find(
        (x) => x[0] === dados.pdf_ano && x[2] === dados.pdf_titulo,
      );
      const titulo = String(dados.pdf_titulo ?? "");
      const outras = Math.max(0, Number(dados.prontas ?? 1) - 1);
      const usados = a && (await temPlanoAtivo(userId)) ? await pdfsEnviados(userId) : null;
      const limite = usados ? limiteDePdf(usados.hoje, usados.mes) : "ok";
      if (usados && limite !== "ok") {
        await marcar({ pdf: "limite" });
        await responder(m.numeroId, m.de, respostaDoPdf(limite, { titulo, outras: 0, nome }, vez));
        return;
      }
      if (a && usados && (await enviarFicha(m, a, outras, nome, primeira))) {
        await marcar({ pdf: "enviado" });
        return;
      }
      await marcar({ pdf: "falhou" });
      await responder(
        m.numeroId,
        m.de,
        `Não consegui mandar o PDF agora. A atividade "${titulo}" está te esperando no AgilizaProf.`,
      );
      return;
    }
  }

  // Pedido de parecer: o app faz (mesma montagem, mesmos dados, mesma cobrança
  // e fica guardado em Pareceres) e o WhatsApp entrega o PDF.
  if (pedeParecer(conteudo)) {
    const registrar = (extra: Record<string, unknown>, alunoId: string | null = null) =>
      admin.from("whatsapp_entradas").insert({
        user_id: userId,
        tipo: m.tipo,
        texto: conteudo,
        aluno_id: alunoId,
        destino_sugerido: "planejamento",
        status: "confirmado",
        destino_final: "planejamento",
        confirmado_em: new Date().toISOString(),
        payload: { wa_id: m.id, origem: "whatsapp", pedido: "parecer", ...extra },
      });
    let carregado: Awaited<ReturnType<typeof dadosDoParecer>>;
    try {
      carregado = await dadosDoParecer(userId);
    } catch (e) {
      console.error("[whatsapp] parecer:", (e as Error).message);
      await registrar({ parecer: "falhou" });
      await responder(m.numeroId, m.de, respostaParecerFalhou("o aluno", nome, vez));
      return;
    }
    const { dados, dashSchools } = carregado;
    const achado = alunoCitado(
      conteudo,
      carregado.alunos.map((a: { id: string; nome: string; turma?: string | null }) => ({
        id: a.id,
        nome: a.nome,
        turma: a.turma,
      })),
    );
    const daLista = achado.aluno_id
      ? dados.alunos.find((a: { id: string }) => a.id === `db:${achado.aluno_id}`)
      : null;
    if (!achado.aluno_id || !daLista) {
      await registrar({ parecer: achado.aluno_nome ? "qual_aluno" : "sem_aluno" });
      await responder(
        m.numeroId,
        m.de,
        achado.aluno_nome
          ? respostaParecerQualAluno(achado.aluno_nome, nome, vez)
          : respostaParecerSemAluno(nome, vez),
      );
      return;
    }
    // O aluno como a tela de Pareceres abre: id "db:<uuid>", turma, PCD.
    const aluno = {
      id: daLista.id as string,
      nome: daLista.name as string,
      turma: (daLista.classRef as string) || "",
      pcd: pcdDoAluno(daLista.pcd),
    };
    const quantos: number = informacoesDoAluno(dados, aluno);
    if (quantos < MINIMO_DE_REGISTROS) {
      await registrar({ parecer: "poucos_registros", registros: quantos }, achado.aluno_id);
      await responder(
        m.numeroId,
        m.de,
        respostaParecerPoucosRegistros(aluno.nome, quantos, nome, vez),
      );
      return;
    }
    await responder(m.numeroId, m.de, respostaParecerPreparando(aluno.nome, nome, vez));
    // Texto corrido (opção "texto corrido" da tela de Pareceres): parágrafos
    // contínuos, com as informações dentro do texto, sem tópicos.
    const formato = "texto";
    const pedido = montarPedidoDoParecer(dados, aluno, formato);
    const feito = await gerarParecer(userId, pedido.body);
    if (!feito.ok) {
      await registrar({ parecer: feito.semCredito ? "sem_credito" : "falhou" }, achado.aluno_id);
      await responder(
        m.numeroId,
        m.de,
        feito.semCredito
          ? respostaParecerSemCredito(nome, vez)
          : respostaParecerFalhou(aluno.nome, nome, vez),
      );
      return;
    }
    const parecer = parecerParaGuardar(feito.parecer, pedido, formato, new Date(), FUSO);
    const guardado = await guardarParecer(userId, aluno.id, parecer);
    const bytes = await pdfDoParecer(
      {
        ...identificacaoParaImprimir(dados, aluno, dashSchools, parecer),
        professor: nome,
      },
      parecer,
      new Date().toLocaleDateString("pt-BR", { timeZone: FUSO }),
    );
    const arquivo = `Parecer ${aluno.nome
      .replace(/[^\p{L}\p{N} ]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 50)}.pdf`;
    const enviado = await enviarDocumento(
      m,
      bytes,
      arquivo,
      legendaDoParecer(aluno.nome, quantos, CUSTOS.parecer_descritivo, guardado),
    );
    await registrar(
      {
        parecer: enviado ? "enviado" : "pdf_falhou",
        registros: quantos,
        guardado_em_pareceres: guardado,
      },
      achado.aluno_id,
    );
    if (!enviado) {
      await responder(
        m.numeroId,
        m.de,
        `O parecer de ${aluno.nome} ficou pronto${guardado ? " e está em Pareceres no app" : ""}, mas o PDF não subiu. Segue o texto:\n\n${parecerEmTexto(parecer)}`.slice(
          0,
          4000,
        ),
      );
    }
    return;
  }

  // Pedido de vídeo: manda o link para assistir, que expira em algumas horas.
  if (pedeVideo(conteudo) && videosConfigurados()) {
    const registrar = (extra: Record<string, unknown>) =>
      admin.from("whatsapp_entradas").insert({
        user_id: userId,
        tipo: m.tipo,
        texto: conteudo,
        destino_sugerido: "planejamento",
        status: "confirmado",
        destino_final: "planejamento",
        confirmado_em: new Date().toISOString(),
        payload: { wa_id: m.id, origem: "whatsapp", pedido: "video", ...extra },
      });
    if (!(await temPlanoAtivo(userId))) {
      await registrar({ video: "sem_pro" });
      await responder(m.numeroId, m.de, respostaVideoSemPro(nome, vez));
      return;
    }
    try {
      const achados = videosDoPedido(await listarChavesDeVideo(), conteudo, 3);
      if (!achados.length) {
        await registrar({ video: "nao_achou" });
        await responder(m.numeroId, m.de, respostaVideoNaoAchei(nome, vez));
        return;
      }
      // Link curto do app (agilizaprof.app.br/v/abc123), que para de abrir no prazo.
      const expiraEm = new Date(Date.now() + HORAS_DO_LINK_DE_VIDEO * 3600 * 1000).toISOString();
      const comLink = achados.map((v) => ({ ...v, codigo: codigoDoLink() }));
      const { error: erroLink } = await admin.from("video_links").insert(
        comLink.map((v) => ({
          codigo: v.codigo,
          chave: v.chave,
          user_id: userId,
          expira_em: expiraEm,
        })),
      );
      if (erroLink) throw erroLink;
      await registrar({ video: "enviado", videos: achados.map((v) => v.chave) });
      await responder(
        m.numeroId,
        m.de,
        respostaDosVideos(
          comLink.map((v) => ({ ...v, url: `${SITE_DOS_VIDEOS}/v/${v.codigo}` })),
          HORAS_DO_LINK_DE_VIDEO,
          nome,
          vez,
          primeira,
        ),
      );
      return;
    } catch (e) {
      console.error("[whatsapp] vídeo:", e);
      // Segue como um pedido comum: fica guardado para ela abrir no app.
    }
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
      // Pedido vago: pergunta antes, para não gastar um envio com a atividade errada.
      if (usados && pedidoVago(conteudo, ATIVIDADES as AtividadePronta[])) {
        await admin
          .from("whatsapp_entradas")
          .update({
            payload: {
              wa_id: m.id,
              origem: "whatsapp",
              pedido: tipo,
              prontas,
              pdf: "oferta",
              pdf_titulo: melhor[2],
              pdf_ano: melhor[0],
            },
          })
          .eq("id", nova.id);
        await responder(
          m.numeroId,
          m.de,
          respostaDaOferta({ titulo: melhor[2], ano: melhor[0], outras: prontas - 1, nome }, vez),
        );
        return;
      }
      const enviado = usados ? await enviarFicha(m, melhor, prontas - 1, nome, primeira) : false;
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
    await responder(m.numeroId, m.de, respostaPara(tipo, { prontas, nome }, vez, primeira));
    return;
  }

  const { data: alunos } = await admin
    .from("alunos_inclusao")
    .select("id, nome")
    .eq("user_id", userId)
    .limit(2000);
  const aluno = alunoCitado(conteudo, alunos ?? []);
  const situacao = situacaoDoAluno(conteudo, aluno, alunos ?? []);
  const destino = destinoSugerido(conteudo, !!aluno.aluno_nome);

  // Compromisso com dia ou hora, sem aluno: entra direto na Agenda do app.
  const lembrete =
    situacao === "turma" && ehLembrete(conteudo) ? dataDoLembrete(conteudo, new Date()) : null;
  if (lembrete) {
    const { data: evento, error: erroAgenda } = await admin
      .from("agenda_eventos")
      .insert({
        user_id: userId,
        titulo: tituloDoLembrete(conteudo),
        data_evento: lembrete.data,
        hora: lembrete.hora,
        tipo: tipoDoLembrete(conteudo),
        notas: conteudo,
        data: { origem: "whatsapp", wa_id: m.id },
      })
      .select("id")
      .single();
    if (erroAgenda || !evento) {
      console.error("[whatsapp] não gravou na agenda:", erroAgenda?.message);
    } else {
      // Fica o registro da mensagem (para não repetir se a Meta reenviar).
      const { error: erroEntrada } = await admin.from("whatsapp_entradas").insert({
        user_id: userId,
        tipo: m.tipo,
        texto: conteudo,
        destino_sugerido: "agenda",
        status: "confirmado",
        destino_final: "agenda",
        confirmado_em: new Date().toISOString(),
        payload: { wa_id: m.id, origem: "whatsapp", auto: true, agenda_id: evento.id },
      });
      if (erroEntrada) console.warn("[whatsapp] agenda sem registro:", erroEntrada.message);
      await responder(m.numeroId, m.de, respostaDaAgenda(lembrete, nome, vez, primeira));
      return;
    }
  }
  // Anotação da turma: com mais de uma turma, precisa saber de qual é.
  let turma: string | null = null;
  let faltaTurma = false;
  if (situacao === "turma") {
    const { data: turmas } = await admin
      .from("turmas")
      .select("nome")
      .eq("user_id", userId)
      .limit(200);
    const achada = turmaDaAnotacao(conteudo, turmas ?? []);
    if (achada.situacao === "certa") turma = achada.turma;
    else faltaTurma = true;
  }
  // Sem dúvida de quem é (nem de qual turma): já fica guardado, sem passar
  // por "Para confirmar".
  const direto = situacao !== "duvida" && !faltaTurma;
  // Anotação da turma sempre vai para o Diário de bordo (a Agenda foi tratada acima).
  const destinoGuardado = situacao === "turma" ? "diario" : destino;
  const { error } = await admin.from("whatsapp_entradas").insert({
    user_id: userId,
    tipo: m.tipo,
    texto: conteudo,
    aluno_id: aluno.aluno_id,
    aluno_nome: aluno.aluno_nome,
    destino_sugerido: destinoGuardado,
    ...(direto
      ? {
          status: "confirmado",
          destino_final: destinoGuardado,
          confirmado_em: new Date().toISOString(),
        }
      : {}),
    payload: {
      wa_id: m.id,
      origem: "whatsapp",
      ...(direto ? { auto: true } : {}),
      ...(turma ? { turma } : {}),
      ...(faltaTurma ? { falta_turma: true } : {}),
      // Leitura e escrita aparece também na ficha de Criança alfabetizada.
      ...(direto && aluno.aluno_id && falaDeLeituraEEscrita(conteudo)
        ? { destino_extra: "alfabetizacao" }
        : {}),
    },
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
    respostaPara(
      "anotacao",
      {
        alunoNome: aluno.aluno_nome,
        nome,
        situacao,
        achouUm: situacao === "duvida" && !!aluno.aluno_id,
        turma,
        faltaTurma,
      },
      vez,
      primeira,
    ),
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
  // montar o PDF demoram): se a resposta atrasa, a Meta reenvia o aviso.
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
