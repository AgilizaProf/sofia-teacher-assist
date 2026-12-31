import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { PainelNav, painelTokensCss } from "@/components/painel/PainelNav";
import { TempoChip, tempoChipCss } from "@/components/painel/TempoChip";
import { ArrowLeft, ArrowRight, Sparkles, Save, Loader2, FileText, ChevronDown, ChevronUp, Plus, Trash2, RefreshCw, Bug, Eraser } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { invocarIA, mensagemAmigavel, temConteudo, ErroIA } from "@/lib/sofia/invocarIA";
import { useAvisoSairSemSalvar } from "@/components/documentos/useAvisoSairSemSalvar";
import { usePersistentState } from "@/lib/persist/usePersistentState";
import { useInclusaoStudents } from "@/hooks/useInclusaoStudents";
import { descricaoDoc } from "@/lib/creditos/consume";
import { acumularTempo } from "@/lib/tempo/acumular";
import { CUSTOS } from "@/lib/creditos/policy";
import { useCreditosGate } from "@/lib/creditos/CreditosGate";
import { registrosComCelular, useAnotacoesCelular, type AnotacaoCelular } from "@/lib/whatsapp/anotacoes";
import { peiPartesPreenchidas, peiTemConteudo, PEI_TOTAL_PARTES, type PEIData } from "@/components/inclusao/PEIFormModal";
import { contarPeisPorAluno, exAlunosComPei, peisDoAluno, proximaVersao } from "@/lib/inclusao/peiSalvos";

type Student = {
  id: string; name: string; turma?: string; anoEscolar?: string;
  diag?: string; cid?: string; aee?: string;
};

type Registro = { when?: string; cat?: string; body?: string };

type PeiData = {
  perfil_aluno: { descricao: string; pontos_fortes: string[]; areas_suporte: string[] };
  objetivos_longo: Array<{ id: string; objetivo: string; criterio_avaliacao: string }>;
  objetivos_curto: Array<{ id: string; objetivo: string; indicador: string }>;
  estrategias: { comunicacao: string[]; organizacao: string[]; materiais: string[]; interacao: string[] };
  avaliacao: { como_avaliar: string; instrumentos: string[] };
  responsaveis: { lista: string[]; periodicidade_revisao: string };
};

type PeiRow = {
  id: string;
  aluno_client_id: string;
  aluno_nome: string;
  bimestre: string;
  versao: number;
  status: string;
  gerado_em: string;
  // Heavy JSONB fields are fetched on demand in `abrirVersao` para evitar
  // baixar todos os PEIs com todo o conteúdo só para listá-los.
  perfil_aluno?: PeiData["perfil_aluno"];
  objetivos_longo?: PeiData["objetivos_longo"];
  objetivos_curto?: PeiData["objetivos_curto"];
  estrategias?: PeiData["estrategias"];
  avaliacao?: PeiData["avaliacao"];
  responsaveis?: PeiData["responsaveis"];
};

const BIMESTRES = ["1º bimestre", "2º bimestre", "3º bimestre", "4º bimestre", "1º semestre", "2º semestre"];

/** Bimestre do calendário escolar de hoje (fev–abr, mai–jul, ago–set, out–dez). */
function bimestreAtual(hoje = new Date()): string {
  const mes = hoje.getMonth() + 1;
  if (mes <= 4) return BIMESTRES[0];
  if (mes <= 7) return BIMESTRES[1];
  if (mes <= 9) return BIMESTRES[2];
  return BIMESTRES[3];
}

const emptyPei: PeiData = {
  perfil_aluno: { descricao: "", pontos_fortes: [], areas_suporte: [] },
  objetivos_longo: [],
  objetivos_curto: [],
  estrategias: { comunicacao: [], organizacao: [], materiais: [], interacao: [] },
  avaliacao: { como_avaliar: "", instrumentos: [] },
  responsaveis: { lista: [], periodicidade_revisao: "Bimestral" },
};

const MSG_SOFIA_ESCREVENDO = "A Sofia ainda está escrevendo o PEI. Se sair agora, ele se perde. Sair mesmo assim?";

const inicial = (nome: string) => nome.trim().charAt(0).toUpperCase();
const primeiroNomeDe = (nome: string) => nome.trim().split(" ")[0];

/**
 * Página PEI / PDI. Tem duas telas, nesta ordem:
 *  1. Acessar o aluno (lista de alunos da Inclusão);
 *  2. dentro do aluno, escrever o PEI com a Sofia, revisar, salvar e ver os salvos.
 * O aluno acessado fica no endereço (?aluno=...): voltar no navegador volta para
 * a lista e recarregar a página continua no mesmo aluno.
 */
export function PeiPdi() {
  const { aluno: alunoNoEndereco } = useSearch({ from: "/inclusao/pei" }) as { aluno?: string };
  const navigate = useNavigate({ from: "/inclusao/pei" });

  // Alunos de Inclusão (banco), os mesmos da ficha. A lista antiga do aparelho
  // (inc_students) só entra para quem ainda não está no banco.
  const [legado] = usePersistentState<Student[]>("inc_students", []);
  const { students: doBanco, loading: carregandoAlunos, error: erroAlunos, refresh: recarregarAlunos } = useInclusaoStudents();
  const students = useMemo<Student[]>(() => {
    const pcd = doBanco
      .filter((s) => (s.pcd ?? "").toString().trim().toLowerCase() !== "nao")
      .map((s) => ({
        id: s.id,
        name: s.name,
        turma: s.turma && s.turma !== "Sem turma" ? s.turma : "",
        anoEscolar: s.anoEscolar,
        diag: s.diag,
        cid: s.cid,
        aee: s.aee,
      }));
    const nomes = new Set(pcd.map((s) => s.name.trim().toLowerCase()));
    return [...pcd, ...(Array.isArray(legado) ? legado : []).filter((s) => s?.name && !nomes.has(s.name.trim().toLowerCase()))];
  }, [doBanco, legado]);
  const [regByStudent] = usePersistentState<Record<string, Registro[]>>("inc_reg", {});
  // Anotações que chegaram pelo WhatsApp: entram junto com os registros do aluno.
  const anotacoesCelular = useAnotacoesCelular();
  const [anamByStudent] = usePersistentState<Record<string, unknown[]>>("inc_anam", {});
  const [anamObsGeralByStudent] = usePersistentState<Record<string, string>>("inc_anam_obs_geral", {});
  // PEIs escritos na ficha do aluno (Inclusão). Eles aparecem aqui também,
  // para a professora não achar que o PEI sumiu.
  const [peiByStudent] = usePersistentState<Record<string, Record<string, unknown>>>("inc_pei", {});

  // PEIs que a Sofia escreveu e a professora salvou (de todos os alunos).
  const [versions, setVersions] = useState<PeiRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [salvosLidos, setSalvosLidos] = useState(false);
  const loadVersions = useCallback(async () => {
    setLoadingList(true);
    const { data, error } = await supabase
      .from("pei_pdi")
      // Lista: apenas campos exibidos nos cards (sem JSONB pesado).
      .select("id,aluno_client_id,aluno_nome,bimestre,versao,status,gerado_em")
      .order("gerado_em", { ascending: false })
      .limit(50);
    setLoadingList(false);
    setSalvosLidos(true);
    if (error) { toast.error("Falha ao carregar PEIs salvos"); return; }
    setVersions((data || []) as unknown as PeiRow[]);
  }, []);
  useEffect(() => { void loadVersions(); }, [loadVersions]);
  const quantosSalvos = useMemo(() => contarPeisPorAluno(versions), [versions]);

  // Quem saiu da lista de alunos (ou deixou de ser aluno da Inclusão) mas ainda
  // tem PEI salvo. Só dá para saber depois que a lista de alunos chegou.
  const exAlunos = useMemo(
    () => (carregandoAlunos || erroAlunos ? [] : exAlunosComPei(versions, students)),
    [carregandoAlunos, erroAlunos, versions, students],
  );

  // O aluno acessado vem do endereço. Sem aluno (ou com um que não existe), mostra a lista.
  const aluno = useMemo(() => students.find((s) => s.id === alunoNoEndereco) ?? null, [students, alunoNoEndereco]);
  const exAluno = aluno ? null : (exAlunos.find((a) => a.id === alunoNoEndereco) ?? null);
  const acessado: Student | null = aluno ?? (exAluno ? { id: exAluno.id, name: exAluno.name } : null);
  const abrindo = !!alunoNoEndereco && !acessado && (carregandoAlunos || !salvosLidos);
  const acessar = (id: string) => void navigate({ to: "/inclusao/pei", search: { aluno: id } });
  const trocarDeAluno = () => void navigate({ to: "/inclusao/pei", search: {} });

  // ?debug no endereço de entrada liga o painel técnico, que continua ligado ao trocar de aluno.
  const [mostrarDebug] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug"));

  return (
    <div className="pn pei-root">
      <style>{painelTokensCss + tempoChipCss + peiCss}</style>
      <PainelNav />
      <main className="pei-main">
        <div className="pn-strip"><TempoChip /></div>
        {acessado ? (
          // key: cada aluno tem a sua própria tela. Ao trocar de aluno nada do
          // anterior (PEI aberto, período, recado para a Sofia) continua na tela.
          <PeiDoAluno
            key={acessado.id}
            aluno={acessado}
            foraDaLista={!aluno}
            salvos={peisDoAluno(versions, acessado.id)}
            carregandoSalvos={loadingList}
            recarregarSalvos={loadVersions}
            registros={regByStudent[acessado.id]}
            anotacoesCelular={anotacoesCelular}
            anamnese={anamByStudent[acessado.id]}
            anamneseObsGeral={anamObsGeralByStudent[acessado.id] || ""}
            peiDaFicha={peiByStudent[acessado.id] || {}}
            mostrarDebug={mostrarDebug}
            onTrocarDeAluno={trocarDeAluno}
          />
        ) : abrindo ? (
          <>
            <h1 className="pei-title">PEI / PDI</h1>
            <p className="pei-sub">Abrindo o aluno…</p>
          </>
        ) : (
          <>
            <Link to="/inclusao" className="pei-voltar"><ArrowLeft size={16} /> Inclusão</Link>
            <h1 className="pei-title">PEI / PDI</h1>
            <p className="pei-sub">Primeiro acesse o aluno. Depois a Sofia escreve o PEI com você.</p>

            <section className="pei-card">
              <h2 className="pei-h2"><span className="pei-num">1</span> Acessar o aluno</h2>
              {erroAlunos && !carregandoAlunos && (
                <div className="pei-vazio">
                  <p>{erroAlunos}</p>
                  <button type="button" className="pn-btn" onClick={() => void recarregarAlunos()}>Tentar de novo</button>
                </div>
              )}
              {students.length > 0 ? (
                <ul className="pei-alunos">
                  {students.map((s) => {
                    const salvos = quantosSalvos.get(s.id) ?? 0;
                    const detalhes = [
                      s.turma,
                      s.diag,
                      salvos > 0 ? (salvos === 1 ? "1 PEI salvo" : `${salvos} PEIs salvos`) : "",
                      peiTemConteudo((peiByStudent[s.id] || {}) as Partial<PEIData>) ? "PEI na ficha" : "",
                    ].filter(Boolean).join(" · ");
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          className="pei-acessar"
                          aria-label={`Acessar o aluno ${s.name}`}
                          aria-describedby={detalhes ? `pei-aluno-${s.id}` : undefined}
                          onClick={() => acessar(s.id)}
                        >
                          <span className="av" aria-hidden>{inicial(s.name)}</span>
                          <span className="tx"><b>{s.name}</b>{detalhes && <small id={`pei-aluno-${s.id}`}>{detalhes}</small>}</span>
                          <span className="ir" aria-hidden>Acessar <ArrowRight size={16} /></span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : carregandoAlunos ? (
                <p className="pei-muted">Carregando alunos…</p>
              ) : erroAlunos ? null : (
                <div className="pei-vazio">
                  <p>Você ainda não cadastrou alunos em Inclusão.</p>
                  <Link to="/inclusao" className="pn-btn primary">Cadastrar aluno</Link>
                </div>
              )}
            </section>

            {exAlunos.length > 0 && (
              <section className="pei-card" aria-label="PEIs de alunos que saíram da lista">
                <div className="pei-cab">
                  <h2 className="pei-h2"><FileText size={18} /> PEIs de alunos que saíram da lista</h2>
                </div>
                <p className="pei-muted">Estes alunos não estão mais na sua lista da Inclusão. Os PEIs salvos deles continuam guardados aqui.</p>
                <ul className="pei-salvos">
                  {exAlunos.map((a) => (
                    <li key={a.id}>
                      <div className="tx">
                        <b>{a.name}</b>
                        <small>{a.quantos === 1 ? "1 PEI salvo" : `${a.quantos} PEIs salvos`}</small>
                      </div>
                      <button type="button" className="pn-btn pei-abrir" aria-label={`Acessar os PEIs de ${a.name}`} onClick={() => acessar(a.id)}>Acessar</button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

/** A tela de um aluno: escrever o PEI com a Sofia, revisar, salvar e ver os PEIs salvos dele. */
function PeiDoAluno(props: {
  aluno: Student;
  /** Aluno que não está mais na lista da Inclusão: só abre, corrige e apaga o que já foi salvo. */
  foraDaLista: boolean;
  /** PEIs salvos deste aluno (mais novo primeiro). */
  salvos: PeiRow[];
  carregandoSalvos: boolean;
  recarregarSalvos: () => void;
  registros: Registro[] | undefined;
  anotacoesCelular: AnotacaoCelular[];
  anamnese: unknown[] | undefined;
  anamneseObsGeral: string;
  /** PEI escrito na ficha do aluno (Inclusão). */
  peiDaFicha: Record<string, unknown>;
  mostrarDebug: boolean;
  onTrocarDeAluno: () => void;
}) {
  const { aluno, salvos } = props;
  const primeiroNome = primeiroNomeDe(aluno.name);
  const [bimestre, setBimestre] = useState<string>(() => bimestreAtual());
  const [contexto, setContexto] = useState("");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const creditosGate = useCreditosGate();

  const [pei, setPei] = useState<PeiData | null>(null);
  // PEI gerado (ou editado) e ainda não salvo: avisa antes de sair (A17).
  const [naoSalvo, setNaoSalvo] = useState(false);
  // Trocar de aluno (?aluno=) também fecha o PEI aberto, então também avisa.
  // Vale enquanto a Sofia escreve: quem sai antes da resposta fica sem o PEI.
  useAvisoSairSemSalvar(generating || (naoSalvo && !!pei), generating ? MSG_SOFIA_ESCREVENDO : undefined, "aluno");
  // Depois que a professora sai deste aluno, o PEI que ainda estava a caminho
  // não é entregue (nem avisado) em outra tela.
  const naTela = useRef(true);
  useEffect(() => {
    naTela.current = true;
    return () => { naTela.current = false; };
  }, []);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [versao, setVersao] = useState<number>(1);

  type DebugEntry = {
    ts: string;
    parte: "completo" | "a" | "b";
    stage: "request" | "raw" | "parsed" | "error";
    payload: unknown;
  };
  const [debugLog, setDebugLog] = useState<DebugEntry[]>([]);
  const [debugOpen, setDebugOpen] = useState<boolean>(true);
  const pushDebug = (e: Omit<DebugEntry, "ts">) =>
    setDebugLog((prev) => [...prev, { ...e, ts: new Date().toLocaleTimeString("pt-BR") }]);

  const fichaPei = props.peiDaFicha as Partial<PEIData>;
  const fichaPartes = !props.foraDaLista && peiTemConteudo(fichaPei) ? peiPartesPreenchidas(fichaPei) : 0;

  const gerarPei = async () => {
    const okGate = await creditosGate.checar({ custo: CUSTOS.pei_completo, acao: "PEI completo" });
    if (!okGate) return;
    setGenerating(true);
    setDebugLog([]);

    const basePayload = {
      aluno: aluno.name,
      ano_escolar: aluno.anoEscolar || "",
      turma: aluno.turma || "",
      tipo_necessidade: aluno.diag || "",
      laudo: aluno.cid ? `CID: ${aluno.cid}` : "",
      bimestre,
      contexto_adicional: contexto,
      registros: registrosComCelular(props.registros, props.anotacoesCelular, aluno.id, aluno.name).slice(0, 60).map((r) => ({
        when: r.when, cat: r.cat, body: r.body,
      })),
      anamneseResumo: (() => {
        const data = props.anamnese as Array<{ l?: string; obs?: string; items?: Array<{ d?: string; s?: string }> }> | undefined;
        const obsGeral = props.anamneseObsGeral.trim();
        if (!data && !obsGeral) return "";
        const eixosTxt = (data || []).map((e) => {
          const itens = (e.items || []).filter((i) => i.s !== "naoObservado").map((i) => i.d).join("; ");
          const obs = (e.obs || "").trim();
          if (!itens && !obs) return "";
          return `${e.l}: ${itens}${obs ? ` — ${obs}` : ""}`;
        }).filter(Boolean).join("\n");
        return [eixosTxt, obsGeral ? `Observações gerais: ${obsGeral}` : ""].filter(Boolean).join("\n\n");
      })(),
      peiAnterior: (() => {
        const linhas = Object.entries(props.peiDaFicha)
          .filter(([, v]) => typeof v === "string" && (v as string).trim())
          .map(([k, v]) => `${k}: ${v}`)
          .join("\n");
        return linhas || "";
      })(),
      adaptacoes: [] as string[],
    };

    type ParteA = Pick<PeiData, "perfil_aluno" | "objetivos_longo" | "objetivos_curto">;
    type ParteB = Pick<PeiData, "estrategias" | "avaliacao" | "responsaveis">;

    const callPei = async (parte: "completo" | "a" | "b") => {
      const payload = { ...basePayload, parte };
      pushDebug({ parte, stage: "request", payload });
      try {
        // invocarIA lança erro amigável para falha, resposta vazia ou cortada
        // (N1/N8): um PEI cortado nunca vira {}.
        const data = await invocarIA<{ pei?: Record<string, unknown> }>("gerar-pei", {
          body: { ...payload, descricaoCobranca: descricaoDoc(parte === "completo" ? "PEI completo" : `PEI completo (parte ${parte.toUpperCase()})`, aluno.name) },
          validar: (d) => temConteudo(d?.pei),
        });
        pushDebug({ parte, stage: "parsed", payload: data.pei ?? null });
        return data.pei as Record<string, unknown>;
      } catch (e) {
        pushDebug({ parte, stage: "error", payload: e instanceof ErroIA ? `${e.tipo}: ${e.detalhe || e.message}` : String(e) });
        throw e;
      }
    };

    const aplicar = (merged: PeiData, emDuasPartes: boolean) => {
      setPei({
        perfil_aluno: { ...emptyPei.perfil_aluno, ...merged.perfil_aluno },
        objetivos_longo: merged.objetivos_longo || [],
        objetivos_curto: merged.objetivos_curto || [],
        estrategias: { ...emptyPei.estrategias, ...merged.estrategias },
        avaliacao: { ...emptyPei.avaliacao, ...merged.avaliacao },
        responsaveis: { ...emptyPei.responsaveis, ...merged.responsaveis },
      });
      setCurrentId(null);
      // Nova versão também quando o PEI vem em 2 partes (A17).
      setVersao(proximaVersao(salvos, aluno.id, bimestre));
      setNaoSalvo(true);
      toast.success(emDuasPartes ? "PEI gerado pela Sofia (em 2 partes). Revise e salve." : "PEI gerado pela Sofia. Revise e salve.");
      // Cobra só depois de ter um PEI válido na tela.
      void acumularTempo("pei_aluno", `PEI — ${aluno.name}`);
    };

    const gerarEmDuasPartes = async () => {
      const [a, b] = await Promise.all([
        callPei("a") as Promise<ParteA>,
        callPei("b") as Promise<ParteB>,
      ]);
      if (!a?.perfil_aluno || !b?.estrategias) {
        throw new ErroIA("A resposta veio incompleta. Gere de novo.", "incompleta");
      }
      return { ...a, ...b } as PeiData;
    };

    try {
      let completo: (Partial<PeiData> & Record<string, unknown>) | null = null;
      try {
        // 1) Tenta gerar tudo de uma vez.
        completo = (await callPei("completo")) as Partial<PeiData> & Record<string, unknown>;
      } catch (e) {
        // Só vale dividir quando a resposta veio cortada ou vazia. Rede,
        // créditos ou "muitos pedidos" vão direto para a mensagem de erro.
        if (!(e instanceof ErroIA) || (e.tipo !== "incompleta" && e.tipo !== "vazia")) throw e;
      }
      if (!naTela.current) return;
      if (completo?.perfil_aluno && completo?.estrategias) {
        aplicar(completo as PeiData, false);
      } else {
        // 2) Resposta incompleta: gera em 2 partes menores.
        toast.info("A resposta veio longa. Gerando em 2 partes…");
        const emPartes = await gerarEmDuasPartes();
        if (!naTela.current) return;
        aplicar(emPartes, true);
      }
    } catch (e) {
      console.error("[PEI] erro final:", e);
      if (naTela.current) toast.error("Não consegui gerar o PEI.", { description: mensagemAmigavel(e) });
    } finally {
      setGenerating(false);
    }
  };

  const salvar = async () => {
    if (!pei) return;
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { toast.error("Faça login para salvar"); setSaving(false); return; }
    const payload = {
      user_id: u.user.id,
      aluno_client_id: aluno.id,
      aluno_nome: aluno.name,
      bimestre,
      versao,
      status: "ativo",
      perfil_aluno: pei.perfil_aluno,
      objetivos_longo: pei.objetivos_longo,
      objetivos_curto: pei.objetivos_curto,
      estrategias: pei.estrategias,
      avaliacao: pei.avaliacao,
      responsaveis: pei.responsaveis,
      contexto_adicional: contexto || null,
      modelo: "google/gemini-2.5-flash",
    };
    const { data, error } = currentId
      ? await supabase.from("pei_pdi").update(payload).eq("id", currentId).select("id").single()
      : await supabase.from("pei_pdi").insert([payload]).select("id").single();
    setSaving(false);
    if (error) { toast.error("Não consegui salvar o PEI na nuvem. Tente de novo."); return; }
    if (data?.id) setCurrentId(data.id);
    setNaoSalvo(false);
    toast.success("PEI salvo");
    void import("@/lib/admin/track").then(({ trackEvent }) => trackEvent(currentId ? "pei_atualizado" : "pei_criado"));
    props.recarregarSalvos();
  };

  const abrirVersao = async (row: PeiRow) => {
    // Busca sob demanda apenas o conteúdo JSONB desta versão específica.
    const { data: full, error } = await supabase
      .from("pei_pdi")
      .select("perfil_aluno,objetivos_longo,objetivos_curto,estrategias,avaliacao,responsaveis")
      .eq("id", row.id)
      .single();
    // Se a leitura falhou, nada muda: o PEI que estava na tela continua sendo
    // ele mesmo (antes, o próximo "Salvar" gravava por cima do PEI que não abriu).
    if (error || !full) { toast.error("Não consegui abrir este PEI. Tente de novo."); return; }
    setBimestre(row.bimestre);
    setVersao(row.versao);
    setCurrentId(row.id);
    setNaoSalvo(false);
    setPei({
      perfil_aluno: { ...emptyPei.perfil_aluno, ...(full.perfil_aluno as PeiData["perfil_aluno"]) },
      objetivos_longo: (full.objetivos_longo as PeiData["objetivos_longo"]) || [],
      objetivos_curto: (full.objetivos_curto as PeiData["objetivos_curto"]) || [],
      estrategias: { ...emptyPei.estrategias, ...(full.estrategias as PeiData["estrategias"]) },
      avaliacao: { ...emptyPei.avaliacao, ...(full.avaliacao as PeiData["avaliacao"]) },
      responsaveis: { ...emptyPei.responsaveis, ...(full.responsaveis as PeiData["responsaveis"]) },
    });
  };

  const apagarVersao = async (id: string) => {
    if (!confirm("Apagar esta versão do PEI?")) return;
    const { error } = await supabase.from("pei_pdi").delete().eq("id", id);
    if (error) { toast.error("Falha ao apagar"); return; }
    if (currentId === id) { setPei(null); setCurrentId(null); }
    toast.success("Versão apagada");
    props.recarregarSalvos();
  };

  return (
    <>
      <button type="button" className="pei-trocar" onClick={props.onTrocarDeAluno}><ArrowLeft size={16} /> Trocar de aluno</button>
      <header className="pei-quem">
        <span className="av" aria-hidden>{inicial(aluno.name)}</span>
        <div className="tx">
          <h1 className="pei-title">{aluno.name}</h1>
          {(aluno.turma || aluno.diag) && <p className="pei-sub">{[aluno.turma, aluno.diag].filter(Boolean).join(" · ")}</p>}
        </div>
        {!props.foraDaLista && (
          <div className="pei-tags">
            {aluno.anoEscolar && <span className="pei-tag">{aluno.anoEscolar}</span>}
            {aluno.cid ? <span className="pei-tag ok">Laudo: {aluno.cid}</span> : <span className="pei-tag aviso">Sem laudo</span>}
          </div>
        )}
      </header>

      {props.foraDaLista ? (
        <p className="pei-dica pei-fora">{primeiroNome} não está mais na sua lista de alunos da Inclusão. Os PEIs salvos continuam aqui para você abrir, corrigir ou apagar.</p>
      ) : (
        <section className="pei-card">
          <h2 className="pei-h2"><span className="pei-num">2</span> Escrever o PEI</h2>
          <p className="pei-muted">A Sofia escreve o plano de {primeiroNome} com o que você já registrou. Você revisa, ajusta e salva.</p>
          <div className="pei-linha">
            <label className="pei-campo">
              <span>Período</span>
              <select value={bimestre} onChange={(e) => setBimestre(e.target.value)}>
                {BIMESTRES.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
          </div>

          <details className="pei-mais">
            <summary>Quer contar algo a mais para a Sofia? (opcional)</summary>
            <textarea value={contexto} onChange={(e) => setContexto(e.target.value)} rows={3} placeholder="Ex.: faz terapia ocupacional, a família relatou avanços na leitura…" />
          </details>

          <button type="button" onClick={gerarPei} disabled={generating} className="pn-btn primary pei-gerar">
            {generating ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
            {generating ? "A Sofia está escrevendo…" : pei ? "Escrever de novo" : "Escrever o PEI com a Sofia"}
          </button>
        </section>
      )}

      {pei && (
        <PeiPanel
          numero={props.foraDaLista ? undefined : 3}
          aluno={aluno.name}
          bimestre={bimestre}
          versao={versao}
          currentId={currentId}
          pei={pei}
          onChange={(p) => { setPei(p); setNaoSalvo(true); }}
          onSave={salvar}
          saving={saving}
        />
      )}

      <section className="pei-card" aria-label={`PEIs salvos de ${primeiroNome}`}>
        <div className="pei-cab">
          <h2 className="pei-h2"><FileText size={18} /> PEIs salvos de {primeiroNome}</h2>
          <button type="button" onClick={props.recarregarSalvos} className="pei-link"><RefreshCw size={14} /> Atualizar</button>
        </div>
        {props.carregandoSalvos && salvos.length === 0 ? (
          <p className="pei-muted">Carregando…</p>
        ) : salvos.length === 0 ? (
          <p className="pei-muted">Nenhum PEI salvo de {primeiroNome} ainda. Os que você salvar aparecem aqui.</p>
        ) : (
          <ul className="pei-salvos">
            {salvos.map((v) => (
              <li key={v.id} className={currentId === v.id ? "on" : ""}>
                <div className="tx">
                  <b>{v.bimestre} · versão {v.versao}</b>
                  <small>{new Date(v.gerado_em).toLocaleDateString("pt-BR")}</small>
                </div>
                <button type="button" onClick={() => abrirVersao(v)} className="pn-btn pei-abrir">Abrir</button>
                <button type="button" onClick={() => apagarVersao(v.id)} className="pei-apagar" title="Apagar" aria-label={`Apagar PEI de ${v.aluno_nome}, ${v.bimestre}, versão ${v.versao}`}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {fichaPartes > 0 && (
        <section className="pei-card">
          <div className="pei-cab">
            <h2 className="pei-h2"><FileText size={18} /> PEI na ficha do aluno</h2>
          </div>
          <ul className="pei-salvos">
            <li>
              <div className="tx">
                <b>{aluno.name}</b>
                <small>
                  {[aluno.turma, fichaPartes >= PEI_TOTAL_PARTES ? "PEI completo" : `PEI em construção (${fichaPartes} de ${PEI_TOTAL_PARTES})`].filter(Boolean).join(" · ")}
                </small>
              </div>
              <Link to="/inclusao" className="pn-btn pei-abrir">Abrir na Inclusão</Link>
            </li>
          </ul>
        </section>
      )}

      {props.mostrarDebug && (
        <section className="pei-card pei-debug">
          <div className="pei-cab">
            <h2 className="pei-h2"><Bug size={16} /> Debug Sofia · PEI ({debugLog.length})</h2>
            <span>
              <button type="button" className="pei-link" onClick={() => setDebugLog([])}><Eraser size={14} /> Limpar</button>
              <button type="button" className="pei-link" onClick={() => setDebugOpen((v) => !v)}>{debugOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</button>
            </span>
          </div>
          {debugOpen && debugLog.map((e, i) => (
            <div key={i} className="pei-debug-item">
              <small>{e.ts} · {e.stage} · parte={e.parte}</small>
              <pre>{(() => { try { return JSON.stringify(e.payload, null, 2); } catch { return String(e.payload); } })()}</pre>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

function PeiPanel(props: {
  /** Número do passo na tela (acessar o aluno, escrever, revisar). */
  numero?: number;
  aluno: string; bimestre: string; versao: number; currentId: string | null;
  pei: PeiData; onChange: (p: PeiData) => void;
  onSave: () => void; saving: boolean;
}) {
  const { pei, onChange, onSave, saving } = props;
  const update = (patch: Partial<PeiData>) => onChange({ ...pei, ...patch });
  const ref = useRef<HTMLElement>(null);
  // Assim que o PEI aparece, leva a pessoa direto até ele.
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, []);

  const botaoSalvar = (
    <button type="button" onClick={onSave} disabled={saving} className="pn-btn primary">
      {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
      {props.currentId ? "Salvar alterações" : "Salvar PEI"}
    </button>
  );

  return (
    <section className="pei-card pei-plano" ref={ref}>
      <div className="pei-cab">
        <div>
          <h2 className="pei-h2">{props.numero != null && <span className="pei-num">{props.numero}</span>} Revise o plano de {primeiroNomeDe(props.aluno)}</h2>
          <p className="pei-muted">
            {props.bimestre} · versão {props.versao} ·{" "}
            <span className={"pei-status" + (props.currentId ? " ok" : "")}>{props.currentId ? "salvo" : "ainda não salvo"}</span>
          </p>
        </div>
        {botaoSalvar}
      </div>
      <p className="pei-dica">Toque em qualquer texto para mudar. Tudo que a Sofia escreveu é só um ponto de partida.</p>

      <Section title="Quem é o aluno" icon="🧭" cor="green" aberto>
        <Field label="Como ele(a) aprende">
          <textarea value={pei.perfil_aluno.descricao} onChange={(e) => update({ perfil_aluno: { ...pei.perfil_aluno, descricao: e.target.value } })} rows={3} />
        </Field>
        <ListField label="Pontos fortes" items={pei.perfil_aluno.pontos_fortes} onChange={(v) => update({ perfil_aluno: { ...pei.perfil_aluno, pontos_fortes: v } })} />
        <ListField label="Onde precisa de apoio" items={pei.perfil_aluno.areas_suporte} onChange={(v) => update({ perfil_aluno: { ...pei.perfil_aluno, areas_suporte: v } })} />
      </Section>

      <Section title="Metas do semestre" icon="🎯" cor="sun" qtd={pei.objetivos_longo.length}>
        <ObjectivesList
          items={pei.objetivos_longo}
          fields={[{ key: "objetivo", label: "Meta" }, { key: "criterio_avaliacao", label: "Como saber que conseguiu" }]}
          onChange={(v) => update({ objetivos_longo: v })}
          prefix="long"
        />
      </Section>

      <Section title="Metas do bimestre" icon="📌" cor="coral" qtd={pei.objetivos_curto.length}>
        <ObjectivesList
          items={pei.objetivos_curto}
          fields={[{ key: "objetivo", label: "Meta" }, { key: "indicador", label: "Sinal de avanço" }]}
          onChange={(v) => update({ objetivos_curto: v })}
          prefix="curt"
        />
      </Section>

      <Section title="Como ajudar na sala" icon="🤝" cor="sky">
        <ListField label="Comunicação" items={pei.estrategias.comunicacao} onChange={(v) => update({ estrategias: { ...pei.estrategias, comunicacao: v } })} />
        <ListField label="Rotina e tempo" items={pei.estrategias.organizacao} onChange={(v) => update({ estrategias: { ...pei.estrategias, organizacao: v } })} />
        <ListField label="Materiais e espaço" items={pei.estrategias.materiais} onChange={(v) => update({ estrategias: { ...pei.estrategias, materiais: v } })} />
        <ListField label="Convivência e participação" items={pei.estrategias.interacao} onChange={(v) => update({ estrategias: { ...pei.estrategias, interacao: v } })} />
      </Section>

      <Section title="Como avaliar" icon="📝" cor="lilac">
        <Field label="Jeito de avaliar">
          <textarea value={pei.avaliacao.como_avaliar} onChange={(e) => update({ avaliacao: { ...pei.avaliacao, como_avaliar: e.target.value } })} rows={3} />
        </Field>
        <ListField label="Instrumentos" items={pei.avaliacao.instrumentos} onChange={(v) => update({ avaliacao: { ...pei.avaliacao, instrumentos: v } })} />
      </Section>

      <Section title="Quem acompanha" icon="👥" cor="cream">
        <ListField label="Pessoas envolvidas" items={pei.responsaveis.lista} onChange={(v) => update({ responsaveis: { ...pei.responsaveis, lista: v } })} />
        <Field label="Revisar o plano a cada">
          <input value={pei.responsaveis.periodicidade_revisao} onChange={(e) => update({ responsaveis: { ...pei.responsaveis, periodicidade_revisao: e.target.value } })} />
        </Field>
      </Section>

      <div className="pei-rodape">{botaoSalvar}</div>
    </section>
  );
}

function Section({ title, icon, cor, qtd, aberto, children }: { title: string; icon: string; cor: string; qtd?: number; aberto?: boolean; children: React.ReactNode }) {
  return (
    <details className="pei-sec" open={aberto}>
      <summary>
        <span className={"ic " + cor} aria-hidden>{icon}</span>
        <b>{title}</b>
        {qtd != null && <span className="qtd">{qtd}</span>}
        <ChevronDown size={18} className="seta" aria-hidden />
      </summary>
      <div className="pei-sec-corpo">{children}</div>
    </details>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="pei-field">
      <div className="lb">{label}</div>
      {children}
    </div>
  );
}

function ListField({ label, items, onChange }: { label: string; items: string[]; onChange: (v: string[]) => void }) {
  return (
    <Field label={label}>
      <div className="pei-lista">
        {items.map((it, i) => (
          <div key={i} className="pei-item">
            <textarea
              value={it}
              onChange={(e) => { const next = items.slice(); next[i] = e.target.value; onChange(next); }}
              rows={1}
            />
            <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="pei-apagar" title="Remover" aria-label="Remover"><Trash2 size={16} /></button>
          </div>
        ))}
        <button type="button" onClick={() => onChange([...items, ""])} className="pei-link">
          <Plus size={14} /> Adicionar
        </button>
      </div>
    </Field>
  );
}

function ObjectivesList<T extends { id: string } & Record<string, string>>(props: {
  items: T[];
  fields: Array<{ key: keyof T & string; label: string }>;
  onChange: (v: T[]) => void;
  prefix: string;
}) {
  const { items, fields, onChange, prefix } = props;
  return (
    <div className="pei-lista">
      {items.map((it, i) => (
        <div key={it.id || i} className="pei-meta">
          <span className="n">{i + 1}</span>
          <div className="campos">
            {fields.map((f) => (
              <div key={f.key} className="pei-field">
                <div className="lb">{f.label}</div>
                <textarea
                  value={(it[f.key] as string) || ""}
                  onChange={(e) => {
                    const next = items.slice();
                    next[i] = { ...next[i], [f.key]: e.target.value };
                    onChange(next);
                  }}
                  rows={2}
                />
              </div>
            ))}
          </div>
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="pei-apagar" title="Remover meta" aria-label="Remover meta"><Trash2 size={16} /></button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => {
          const blank = { id: `${prefix}-${Date.now()}` } as Record<string, string>;
          fields.forEach((f) => { blank[f.key] = ""; });
          onChange([...items, blank as T]);
        }}
        className="pei-link"
      >
        <Plus size={14} /> Adicionar meta
      </button>
    </div>
  );
}

const peiCss = `
.pei-root{min-height:100vh;background:var(--pn-bg);font-family:var(--pn-body);color:var(--pn-ink);}
.pei-main{max-width:1240px;margin:0 auto;padding:22px 24px 120px;display:flex;flex-direction:column;gap:18px;}
.pei-voltar{display:inline-flex;align-items:center;gap:6px;color:var(--pn-muted);font-weight:600;font-size:14px;text-decoration:none;margin-top:-6px;}
.pei-voltar:hover{color:var(--pn-ink);}
.pei-title{font-family:var(--pn-display);font-weight:800;font-size:34px;letter-spacing:-.045em;line-height:1.1;margin:-8px 0 0;}
.pei-sub{margin:-10px 0 0;color:var(--pn-muted);font-size:15px;max-width:60ch;}
.pei-card{background:var(--pn-surface);border:2px solid var(--pn-ink);border-radius:20px;box-shadow:4px 4px 0 var(--pn-ink);padding:20px;scroll-margin-top:80px;}
.pei-h2{display:flex;align-items:center;gap:10px;font-family:var(--pn-display);font-weight:700;font-size:19px;letter-spacing:-.02em;margin:0;}
.pei-num{flex:none;width:30px;height:30px;border-radius:50%;background:var(--pn-sun);border:2px solid var(--pn-ink);display:grid;place-items:center;font-size:15px;font-weight:800;}
.pei-cab{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.pei-muted{color:var(--pn-muted);font-size:14px;margin:6px 0 0;}
.pei-vazio{margin-top:14px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;color:var(--pn-muted);}
.pei-vazio p{margin:0;}
.pei-alunos{list-style:none;margin:14px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px;}
.pei-acessar{width:100%;min-height:64px;display:flex;align-items:center;gap:10px;text-align:left;padding:10px 12px;border:1.5px solid var(--pn-line);border-radius:14px;background:var(--pn-surface);cursor:pointer;color:var(--pn-ink);font:inherit;}
.pei-acessar:hover,.pei-acessar:focus-visible{border-color:var(--pn-ink);box-shadow:3px 3px 0 var(--pn-ink);outline:none;}
.pei-acessar .av,.pei-quem .av{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--pn-lilac);border:1.5px solid var(--pn-ink);font-weight:800;font-family:var(--pn-display);}
.pei-acessar .tx{flex:1;display:flex;flex-direction:column;min-width:0;}
.pei-acessar b{font-size:15px;overflow-wrap:anywhere;}
.pei-acessar small{color:var(--pn-muted);font-size:12.5px;overflow-wrap:anywhere;}
.pei-acessar .ir{flex:none;display:inline-flex;align-items:center;gap:4px;height:36px;padding:0 12px;border-radius:999px;background:var(--pn-green);color:#fff;border:1.5px solid var(--pn-ink);font-weight:700;font-size:14px;}
.pei-trocar{align-self:flex-start;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 14px 0 10px;margin-top:-6px;border:1.5px solid var(--pn-line);border-radius:999px;background:var(--pn-surface);color:var(--pn-ink);font:inherit;font-weight:600;font-size:14px;cursor:pointer;}
.pei-trocar:hover,.pei-trocar:focus-visible{border-color:var(--pn-ink);outline:none;}
.pei-quem{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.pei-quem .av{width:48px;height:48px;font-size:20px;}
.pei-quem .tx{min-width:0;}
.pei-quem .pei-title{margin:0;overflow-wrap:anywhere;}
.pei-quem .pei-sub{margin:2px 0 0;}
.pei-quem .pei-tags{padding-bottom:0;}
.pei-dica.pei-fora{margin:0;}
.pei-linha{margin-top:16px;display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap;}
.pei-campo{display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:700;}
.pei-campo select,.pei-root textarea,.pei-root input{font:inherit;font-weight:400;font-size:15px;color:var(--pn-ink);background:var(--pn-surface);border:1.5px solid var(--pn-line);border-radius:12px;padding:10px 12px;width:100%;box-sizing:border-box;}
.pei-campo select{min-width:200px;height:44px;}
.pei-root textarea{resize:vertical;line-height:1.45;}
.pei-root textarea:focus,.pei-root input:focus,.pei-campo select:focus{outline:none;border-color:var(--pn-ink);box-shadow:0 0 0 3px rgba(11,122,85,.18);}
.pei-tags{display:flex;gap:6px;flex-wrap:wrap;padding-bottom:10px;}
.pei-tag{font-size:12.5px;font-weight:600;padding:4px 10px;border-radius:999px;background:var(--pn-blue-soft);border:1.5px solid var(--pn-ink);}
.pei-tag.ok{background:var(--pn-green-soft);}
.pei-tag.aviso{background:var(--pn-cream);}
.pei-mais{margin-top:14px;}
.pei-mais summary{cursor:pointer;font-weight:600;font-size:14px;color:var(--pn-green);}
.pei-mais textarea{margin-top:8px;}
.pei-gerar{margin-top:16px;width:100%;height:52px;font-size:16px;}
.pei-link{display:inline-flex;align-items:center;gap:6px;background:none;border:0;padding:6px 4px;color:var(--pn-green);font:inherit;font-weight:700;font-size:14px;cursor:pointer;}
.pei-link:hover{text-decoration:underline;}
.pei-apagar{flex:none;width:38px;height:38px;display:grid;place-items:center;border-radius:10px;border:1.5px solid var(--pn-line);background:var(--pn-surface);color:var(--pn-coral);cursor:pointer;}
.pei-apagar:hover{border-color:var(--pn-coral);background:#FFF1EE;}
.pei-status{font-weight:700;color:#8A5A00;}
.pei-status.ok{color:var(--pn-green);}
.pei-dica{margin:14px 0 6px;font-size:14px;background:var(--pn-cream);border-radius:12px;padding:10px 12px;}
.pei-sec{border-top:1.5px solid var(--pn-line);}
.pei-sec:first-of-type{margin-top:8px;}
.pei-sec summary{list-style:none;display:flex;align-items:center;gap:12px;padding:14px 2px;cursor:pointer;}
.pei-sec summary::-webkit-details-marker{display:none;}
.pei-sec summary b{flex:1;font-family:var(--pn-display);font-size:17px;font-weight:700;letter-spacing:-.02em;}
.pei-sec .ic{flex:none;width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-size:18px;border:1.5px solid var(--pn-ink);background:var(--pn-green-soft);}
.pei-sec .ic.sun{background:var(--pn-sun);} .pei-sec .ic.coral{background:var(--pn-pink);} .pei-sec .ic.sky{background:var(--pn-blue-soft);}
.pei-sec .ic.lilac{background:var(--pn-lilac);} .pei-sec .ic.cream{background:var(--pn-cream);}
.pei-sec .qtd{font-size:12.5px;font-weight:700;padding:2px 9px;border-radius:999px;background:var(--pn-bg);border:1.5px solid var(--pn-line);}
.pei-sec .seta{transition:transform .15s;color:var(--pn-muted);}
.pei-sec[open] .seta{transform:rotate(180deg);}
.pei-sec-corpo{padding:0 2px 18px;display:flex;flex-direction:column;gap:14px;}
.pei-field .lb{font-size:13px;font-weight:700;color:var(--pn-muted);margin-bottom:6px;}
.pei-lista{display:flex;flex-direction:column;gap:8px;align-items:stretch;}
.pei-lista > .pei-link{align-self:flex-start;}
.pei-item{display:flex;gap:8px;align-items:flex-start;}
.pei-item textarea{min-height:44px;field-sizing:content;}
.pei-meta{display:flex;gap:10px;align-items:flex-start;padding:12px;border:1.5px solid var(--pn-line);border-radius:14px;background:#FAFBFD;}
.pei-meta .n{flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:var(--pn-ink);color:#fff;font-size:13px;font-weight:800;margin-top:2px;}
.pei-meta .campos{flex:1;min-width:0;display:flex;flex-direction:column;gap:10px;}
.pei-rodape{display:flex;justify-content:flex-end;padding-top:16px;border-top:1.5px solid var(--pn-line);}
.pei-salvos{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px;}
.pei-salvos li{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1.5px solid var(--pn-line);border-radius:14px;}
.pei-salvos li.on{border-color:var(--pn-green);background:var(--pn-green-soft);}
.pei-salvos .tx{flex:1;min-width:0;display:flex;flex-direction:column;}
.pei-salvos b{overflow-wrap:anywhere;}
.pei-salvos small{color:var(--pn-muted);font-size:13px;}
.pei-abrir{height:38px;padding:0 14px;}
.pei-debug pre{font-size:11px;white-space:pre-wrap;word-break:break-word;max-height:260px;overflow:auto;background:var(--pn-bg);padding:8px;border-radius:8px;}
.pei-debug-item{margin-top:10px;}
@media(max-width:640px){
  .pei-main{padding:16px 16px 120px;gap:14px;}
  .pei-title{font-size:28px;}
  .pei-card{padding:16px;border-radius:18px;box-shadow:3px 3px 0 var(--pn-ink);}
  .pei-alunos{grid-template-columns:1fr;}
  .pei-quem .pei-tags{width:100%;}
  .pei-campo,.pei-campo select{width:100%;min-width:0;}
  .pei-cab > .pn-btn{width:100%;}
  .pei-rodape .pn-btn{width:100%;}
  .pei-meta{padding:10px;gap:8px;}
  .pei-meta .n{display:none;}
}
`;
