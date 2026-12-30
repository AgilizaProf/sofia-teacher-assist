import React, { useState, useRef, useEffect, useMemo } from "react";
import { semBlocoContexto } from "@/lib/sofia/textoVisivel";
import { useSemanasPlano } from "@/lib/planejamento/semanas";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  Search,
  Plus,
  HelpCircle,
  Pencil,
  Send,
  Sparkles,
  Trash2,
  X,
  History,
  PanelRightOpen,
  PanelRightClose,
  RotateCcw,
  Copy,
  Check,
  Square,
  Paperclip,
  Printer,
  PlayCircle,
  FileText,
  BookmarkPlus,
  CalendarPlus,
} from "lucide-react";
import { toast } from "sonner";
import { anotarSaida } from "@/lib/admin/registroDeUso";
import { PainelNav } from "@/components/painel/PainelNav";
import { SOFIA_CONSTITUTION_VERSION } from "@/lib/sofia-constitution";
import { useSofia } from "@/components/sofia/SofiaProvider";
import { SofiaActiveChip } from "@/components/sofia/SofiaActiveChip";
import { useSofiaContext } from "@/lib/sofia/sofiaContext";
import { inferirNivelEnsino } from "@/lib/sofia/nivelEnsino";
import { useHydrated } from "@/hooks/useHydrated";
import { assistentePainelCss } from "./assistentePainelCss";
import { brDateKey, diffDaysBR } from "@/lib/datetime";
import { usePersistentState } from "@/lib/persist/usePersistentState";
import { parseQuickOptions, isFreeTextOption } from "@/lib/sofia/quickOptions";
import { textoParaCopiar } from "@/lib/sofia/markdownChat";
import { lerAnexo, mensagemComAnexo, type Anexo } from "@/lib/sofia/anexoChat";
import {
  baixarRespostaWord,
  imprimirResposta,
  tituloDaResposta,
} from "@/lib/sofia/exportarResposta";
import { guardarNaBiblioteca } from "@/lib/biblioteca";
import { SofiaMarkdown } from "@/components/sofia/SofiaMarkdown";
import { limparPedidoPendente, verPedidoPendente } from "@/lib/sofia/pedidoPendente";
import { AtividadesProntasChat } from "@/components/cadernos/AtividadesProntasChat";
import { VideosNoChat } from "@/components/videos/VideosNoChat";
import {
  listarVideos,
  pedeVideo,
  pedidoSemVideo,
  videoCabeNaConversa,
  videosDaConversa,
  type Video,
} from "@/lib/videos/catalogo";
import {
  carregarCatalogo,
  pedeAtividade,
  sugerirParaConversa,
  type Catalogo,
} from "@/lib/cadernos/catalogo";
import { useAcessoPro } from "@/lib/plano/useAcessoPro";
import { useDashClasses, useDashStudents, type LegacyDashStudent } from "@/hooks/useDashLegacyData";

function fallbackCopy(texto: string) {
  const ta = document.createElement("textarea");
  ta.value = texto;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
  } catch {
    /* ignore */
  }
  document.body.removeChild(ta);
}

// Complementos visuais do chat (botão Parar e aviso de resposta interrompida).
const assistenteExtraCss = `
.as-send.stop{background:var(--pn-surface,#fff);color:var(--pn-ink,#14161F);}
.as-send.stop:hover{background:#FFF4F2;}
.as-md blockquote p{margin:0;}
`;

function CtxChipGroup({
  options,
  value,
  onToggle,
}: {
  options: string[];
  value: string[];
  onToggle: (v: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);
  const customs = value.filter((v) => !options.includes(v));
  const commit = () => {
    const v = draft.trim();
    if (v && !value.includes(v)) onToggle(v);
    setDraft("");
    setAdding(false);
  };
  return (
    <div className="ctx-chips">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          className={"ctx-chip" + (value.includes(o) ? " on" : "")}
          onClick={() => onToggle(o)}
        >
          {o}
        </button>
      ))}
      {customs.map((o) => (
        <button
          key={o}
          type="button"
          className="ctx-chip on"
          onClick={() => onToggle(o)}
          title="Clique para remover"
        >
          {o} ×
        </button>
      ))}
      {adding ? (
        <span className="ctx-chip-input">
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
              }
              if (e.key === "Escape") {
                setDraft("");
                setAdding(false);
              }
            }}
            onBlur={commit}
            placeholder="Digite e Enter"
            maxLength={60}
          />
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={commit}>
            Adicionar
          </button>
        </span>
      ) : (
        <button type="button" className="ctx-chip-add" onClick={() => setAdding(true)}>
          + Outro
        </button>
      )}
    </div>
  );
}

type TaskTab = "Mais usadas" | "Inclusão" | "Avaliação" | "Tudo";
type TaskCategory = "Inclusão" | "Avaliação" | "Outros";
const TASKS: Array<{
  emoji: string;
  name: string;
  desc: string;
  prompt: string;
  bg: string;
  top?: boolean;
  categories: TaskCategory[];
}> = [
  {
    emoji: "📚",
    name: "Plano de aula",
    desc: "Com BNCC, objetivos, passo a passo e avaliação",
    prompt: "Crie um plano de aula de 50 minutos sobre ",
    bg: "var(--pn-green-soft)",
    top: true,
    categories: ["Outros"],
  },
  {
    emoji: "📝",
    name: "Parecer descritivo",
    desc: "Texto do bimestre a partir dos seus registros",
    prompt: "Escreva o parecer descritivo do bimestre para o(a) aluno(a) ",
    bg: "var(--pn-blue-soft)",
    top: true,
    categories: ["Avaliação"],
  },
  {
    emoji: "🧩",
    name: "Atividade para imprimir",
    desc: "Enunciados prontos e gabarito no final",
    prompt: "Crie uma atividade para imprimir, com gabarito, sobre ",
    bg: "var(--pn-cream)",
    top: true,
    categories: ["Avaliação"],
  },
  {
    emoji: "✨",
    name: "Adaptar conteúdo",
    desc: "Para estudantes com deficiência ou dificuldades",
    prompt: "Adapte esta atividade para um(a) estudante com ",
    bg: "var(--pn-lilac)",
    categories: ["Inclusão"],
  },
  {
    emoji: "📊",
    name: "Avaliação",
    desc: "Questões por nível de dificuldade e gabarito",
    prompt: "Monte uma avaliação com 10 questões e gabarito sobre ",
    bg: "var(--pn-pink)",
    categories: ["Avaliação"],
  },
  {
    emoji: "💬",
    name: "Feedback ao aluno",
    desc: "Construtivo e acolhedor",
    prompt: "Escreva um feedback construtivo para um(a) aluno(a) que ",
    bg: "var(--pn-sun)",
    categories: ["Avaliação"],
  },
  {
    emoji: "🎲",
    name: "Dinâmica de grupo",
    desc: "Socialização e aprendizagem ativa",
    prompt: "Sugira uma dinâmica de grupo de 20 minutos para trabalhar ",
    bg: "var(--pn-green-soft)",
    categories: ["Inclusão"],
  },
  {
    emoji: "🧠",
    name: "Estratégias para TEA/TDAH",
    desc: "Ideias práticas para a sala de aula",
    prompt: "Quais estratégias práticas posso usar em sala com um(a) estudante com ",
    bg: "var(--pn-blue-soft)",
    categories: ["Inclusão"],
  },
  {
    emoji: "📅",
    name: "Sequência didática",
    desc: "Várias aulas encadeadas sobre um tema",
    prompt: "Monte uma sequência didática de 4 aulas sobre ",
    bg: "var(--pn-cream)",
    categories: ["Outros"],
  },
];

export function Assistente() {
  const navigate = useNavigate();
  const sofia = useSofia();
  const ctx = useSofiaContext();
  const isPro = ctx.user.plano === "pro";
  const periodoLabel =
    ctx.temporal.periodo === "manha"
      ? "Bom dia"
      : ctx.temporal.periodo === "tarde"
        ? "Boa tarde"
        : "Boa noite";
  // O histórico começa fechado: a conversa ocupa a tela toda. Abre pelo botão.
  const [collapsed, setCollapsed] = useState(true);
  // Atividades prontas dos Cadernos: só para quem tem o plano PRO (ou admin).
  const adminCadernos = useAcessoPro();
  const cadernosAbertos = adminCadernos.ready && adminCadernos.aberto;
  // Atividades prontas dos Cadernos dentro da conversa. Antes de mandar o
  // pedido para a Sofia, a conversa pergunta: atividade pronta ou do zero?
  const [catCadernos, setCatCadernos] = useState<Catalogo | null>(null);
  const [catFalhou, setCatFalhou] = useState(false);
  useEffect(() => {
    if (!cadernosAbertos) return;
    let vivo = true;
    carregarCatalogo()
      .then((c) => {
        if (vivo) setCatCadernos(c);
      })
      .catch(() => {
        if (vivo) setCatFalhou(true);
      });
    return () => {
      vivo = false;
    };
  }, [cadernosAbertos]);
  // Vídeos (documentários e aulas no quadro) que combinam com o pedido.
  // Aparecem para todas: quem não tem o PRO vê os títulos com cadeado.
  const [videosChat, setVideosChat] = useState<Video[]>([]);
  const [videosProntos, setVideosProntos] = useState(false);
  useEffect(() => {
    let vivo = true;
    listarVideos()
      .then((v) => {
        if (vivo) setVideosChat(v);
      })
      .catch(() => {
        /* sem vídeos (ainda não enviados ou sem rede): o botão não aparece */
      })
      .finally(() => {
        if (vivo) setVideosProntos(true);
      });
    return () => {
      vivo = false;
    };
  }, []);
  const cacheVideos = useRef(new Map<string, boolean>());
  // Vídeo só em pedido de vídeo, de atividade ou de planejamento (parecer, PEI,
  // relatório e afins não levam vídeo).
  const temVideos = (texto: string): boolean => {
    if (!videosChat.length || !texto) return false;
    if (!videoCabeNaConversa(texto) && (pedidoSemVideo(texto) || !pedeAtividade(texto)))
      return false;
    let r = cacheVideos.current.get(texto);
    if (r === undefined) {
      r = videosDaConversa(videosChat, texto, 1).videos.length > 0;
      cacheVideos.current.set(texto, r);
    }
    return r;
  };
  // Os vídeos do assunto aparecem sozinhos embaixo da resposta; a professora
  // pode fechar (e reabrir pelo botão "Vídeos").
  const [videosFechados, setVideosFechados] = useState<number[]>([]);
  const cacheProntas = useRef(new Map<string, boolean>());
  const temProntas = (texto: string): boolean => {
    if (!catCadernos || !texto) return false;
    let r = cacheProntas.current.get(texto);
    if (r === undefined) {
      r = sugerirParaConversa(catCadernos, texto, 1).length > 0;
      cacheProntas.current.set(texto, r);
    }
    return r;
  };
  const [pergunta, setPergunta] = useState<{
    texto: string;
    /** escolha: pronta ou do zero; prontas: a lista de fichas; videos: pediu vídeo nosso. */
    fase: "escolha" | "prontas" | "videos";
    /** Mensagem completa para a Sofia, quando o pedido veio com contexto (página inicial). */
    envio?: string;
  } | null>(null);
  const [prontasAbertas, setProntasAbertas] = useState<number[]>([]);
  const [mobileHistOpen, setMobileHistOpen] = useState(false);
  const [tab, setTab] = useState<TaskTab>("Mais usadas");
  const [search, setSearch] = useState("");
  const [ctxOpen, setCtxOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [observacoes, setObservacoes] = usePersistentState<string>("assist_ctx_obs", "");
  const [selectedTurma, setSelectedTurma] = usePersistentState<string | null>(
    "assist_ctx_turma",
    null,
  );
  // Novos campos de contexto, todos persistidos para a Sofia "lembrar".
  const [ctxBimestre, setCtxBimestre] = usePersistentState<string>("assist_ctx_bimestre", "");
  const [ctxDuracao, setCtxDuracao] = usePersistentState<string>("assist_ctx_duracao", "");
  const [ctxFocos, setCtxFocos] = usePersistentState<string[]>("assist_ctx_focos", []);
  const [ctxEstilo, setCtxEstilo] = usePersistentState<string[]>("assist_ctx_estilo", []);
  const [ctxRecursos, setCtxRecursos] = usePersistentState<string[]>("assist_ctx_recursos", []);
  const [ctxEvitar, setCtxEvitar] = usePersistentState<string[]>("assist_ctx_evitar", []);
  const [ctxDocs, setCtxDocs] = usePersistentState<string[]>("assist_ctx_docs", []);
  const [ctxMomento, setCtxMomento] = usePersistentState<string[]>("assist_ctx_momento", []);
  const toggleIn = (setter: React.Dispatch<React.SetStateAction<string[]>>) => (v: string) =>
    setter((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));
  const OPT_FOCOS = [
    "Alfabetização",
    "Letramento",
    "Numeralização",
    "Leitura",
    "Escrita",
    "Compreensão de texto",
    "Resolução de problemas",
    "Habilidades socioemocionais",
    "Projeto interdisciplinar",
    "Preparação para avaliações",
  ];
  const OPT_ESTILO = [
    "Respostas mais objetivas",
    "Respostas mais detalhadas",
    "Tom acolhedor",
    "Linguagem técnica",
    "Com exemplos práticos",
    "Sempre citar BNCC",
    "Sempre sugerir adaptação PCD",
  ];
  const OPT_RECURSOS = [
    "Projetor",
    "Quadro digital",
    "Computadores",
    "Tablets",
    "Internet em sala",
    "Materiais manipuláveis",
    "Biblioteca",
    "Pátio / área externa",
    "Sala de informática",
  ];
  const OPT_EVITAR = [
    "Som alto",
    "Grupos grandes",
    "Atividades com tela",
    "Exposição individual",
    "Estímulo visual excessivo",
    "Tarefa para casa longa",
  ];
  const OPT_DOCS = [
    "BNCC",
    "Currículo estadual",
    "Currículo municipal",
    "PPP da escola",
    "Material apostilado",
    "Plano de ação da coordenação",
  ];
  const OPT_MOMENTO = ["Início do turno", "Antes do recreio", "Após o recreio", "Final do turno"];
  const OPT_BIMESTRE = [
    "1º bimestre",
    "2º bimestre",
    "3º bimestre",
    "4º bimestre",
    "1º trimestre",
    "2º trimestre",
    "3º trimestre",
    "Recuperação",
  ];
  const OPT_DURACAO = ["30 min", "45 min", "50 min", "60 min", "90 min", "2 aulas geminadas"];

  const dashClasses = useDashClasses();
  const dashStudents = useDashStudents();
  type DashStudent = LegacyDashStudent;

  // Agrupa alunos por turma e identifica PCDs
  const turmasInfo = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        school?: string;
        grade?: string;
        shift?: string;
        alunos: DashStudent[];
        pcds: DashStudent[];
      }
    >();
    dashClasses.forEach((c) => {
      map.set(c.name, {
        name: c.name,
        school: c.school,
        grade: c.grade,
        shift: c.shift,
        alunos: [],
        pcds: [],
      });
    });
    dashStudents.forEach((s) => {
      const key = s.classRef || "Sem turma";
      if (!map.has(key)) map.set(key, { name: key, alunos: [], pcds: [] });
      const entry = map.get(key)!;
      entry.alunos.push(s);
      if (s.pcd && s.pcd.trim()) entry.pcds.push(s);
    });
    return Array.from(map.values()).filter(
      (t) => t.alunos.length > 0 || dashClasses.some((c) => c.name === t.name),
    );
  }, [dashClasses, dashStudents]);

  const turmaSelecionada = selectedTurma ? turmasInfo.find((t) => t.name === selectedTurma) : null;
  // Com uma turma só, ela já fica escolhida (a barra não mostra "nenhuma turma").
  useEffect(() => {
    if (!selectedTurma && dashClasses.length === 1) setSelectedTurma(dashClasses[0].name);
  }, [selectedTurma, dashClasses, setSelectedTurma]);
  const messages = sofia.messages;
  const loading = sofia.loading;
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const handleQuickOption = (opt: string) => {
    if (isFreeTextOption(opt)) {
      setTimeout(() => composerRef.current?.focus(), 0);
      return;
    }
    sofia.send(opt);
  };

  const hydrated = useHydrated();
  const [isTouch, setIsTouch] = useState(false);
  useEffect(() => {
    try {
      setIsTouch(window.matchMedia("(pointer: coarse)").matches);
    } catch {
      /* ignore */
    }
  }, []);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // Segue o texto enquanto a Sofia escreve, mas não "puxa" a tela se a
  // pessoa rolou para cima para reler algo.
  const stickToBottom = useRef(true);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);
  const lastRole = messages[messages.length - 1]?.role;
  useEffect(() => {
    if (lastRole === "user") stickToBottom.current = true;
  }, [messages.length, lastRole]);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && messages.length > 0 && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, loading]);

  // Caixa de texto cresce com o conteúdo (até o limite do CSS).
  useEffect(() => {
    const ta = composerRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
  }, [sofia.draft, isTouch]);

  // Nesta página o chat já está aberto: o botão da Sofia (menu/chip) só
  // foca a caixa de texto, em vez de abrir a janelinha por cima.
  useEffect(() => {
    if (!sofia.open) return;
    sofia.setOpen(false);
    setTimeout(() => composerRef.current?.focus(), 0);
  }, [sofia.open, sofia.setOpen]);
  useEffect(
    () => () => {
      document.body.classList.remove("as-composing");
    },
    [],
  );

  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  // Foto ou arquivo anexado à próxima mensagem.
  const [anexo, setAnexo] = useState<Anexo | null>(null);
  const [lendoAnexo, setLendoAnexo] = useState(false);
  const anexoInputRef = useRef<HTMLInputElement | null>(null);
  const escolherAnexo = async (file: File | undefined) => {
    if (!file) return;
    setLendoAnexo(true);
    try {
      const r = await lerAnexo(file);
      if ("erro" in r) toast.error(r.erro);
      else {
        setAnexo(r);
        setTimeout(() => composerRef.current?.focus(), 0);
      }
    } finally {
      setLendoAnexo(false);
    }
  };
  // Imprimir, Word e Guardar usam a resposta como aparece na tela.
  const htmlDaResposta = (idx: number) =>
    document.querySelector<HTMLElement>(`[data-as-msg="${idx}"] .as-md`)?.innerHTML ?? "";
  const [guardadoIdx, setGuardadoIdx] = useState<number | null>(null);
  // "Colocar na minha semana": a resposta vira um cartão no próximo dia de aula.
  const semanasPlano = useSemanasPlano<Record<string, unknown>>();
  const [naSemanaIdx, setNaSemanaIdx] = useState<number | null>(null);
  const colocarNaSemana = (markdown: string, idx: number) => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    do d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6);
    const up = markdown.toUpperCase();
    const v = /MATEM|EF\d{2}MA/.test(up) ? "mat" : /CIÊNC|CIENC|EF\d{2}CI/.test(up) ? "ci" : "port";
    const bncc = [...new Set(up.match(/E[FI]\d{2}[A-Z]{2}\d{2}/g) ?? [])].slice(0, 3).join(", ");
    const ok = semanasPlano.agendar(d, {
      id: `sofia-chat-${Date.now()}`,
      v,
      tag: "Sofia",
      title: tituloDaResposta(markdown).slice(0, 90),
      bncc,
      minutos: 50,
      foco: turmaFoco || "",
      motivo: "Trazido da conversa com a Sofia",
      objetivo: textoParaCopiar(markdown).slice(0, 1500),
    });
    if (!ok) return;
    setNaSemanaIdx(idx);
    const quando = d.toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
    });
    toast.success(`Coloquei na sua semana: ${quando}.`, {
      action: {
        label: "Ver semana",
        onClick: () => void navigate({ to: "/planejamento", search: { m: "m3" } }),
      },
    });
  };
  const guardarResposta = async (markdown: string, idx: number) => {
    if (!sofia.conversationId) {
      toast.error("Espere a resposta terminar de salvar e tente de novo.");
      return;
    }
    const r = await guardarNaBiblioteca({
      tipo: "conversa",
      refId: sofia.conversationId,
      titulo: tituloDaResposta(markdown),
      ano: null,
      habilidades: [
        ...new Set(markdown.toUpperCase().match(/E[FI]\d{2}[A-Z]{2}\d{2}/g) ?? []),
      ].slice(0, 12),
    });
    if (r.ok) {
      setGuardadoIdx(idx);
      toast.success(r.mensagem);
    } else toast.error(r.mensagem);
  };
  // Vindo da Minha Biblioteca: abre a conversa guardada.
  const { conversa } = useSearch({ from: "/assistente" });
  const abriuConversa = useRef<string | null>(null);
  useEffect(() => {
    if (!conversa || abriuConversa.current === conversa) return;
    abriuConversa.current = conversa;
    void sofia.loadConversation(conversa);
  }, [conversa, sofia]);
  // Copia texto limpo (sem **, ## nem marcadores Markdown) e, onde o
  // navegador permite, também a versão formatada para o Word/Docs.
  const copiar = (markdown: string, idx: number) => {
    const texto = textoParaCopiar(markdown);
    const done = () => {
      anotarSaida("copia", "resposta_da_sofia");
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((v) => (v === idx ? null : v)), 1800);
    };
    const html = document.querySelector<HTMLElement>(`[data-as-msg="${idx}"] .as-md`)?.innerHTML;
    const soTexto = () =>
      navigator.clipboard.writeText(texto).then(done, () => {
        fallbackCopy(texto);
        done();
      });
    try {
      if (html && typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        const item = new ClipboardItem({
          "text/plain": new Blob([texto], { type: "text/plain" }),
          "text/html": new Blob([`<meta charset="utf-8">${html}`], { type: "text/html" }),
        });
        void navigator.clipboard.write([item]).then(done, () => void soTexto());
      } else {
        void soTexto();
      }
    } catch {
      fallbackCopy(texto);
      done();
    }
  };

  const usarTarefa = (prompt: string) => {
    sofia.setDraft(prompt);
    setTimeout(() => {
      const ta = composerRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(prompt.length, prompt.length);
    }, 0);
  };

  const salvarContexto = () => {
    const partes: string[] = [];
    if (turmaSelecionada) {
      const pcdTxt = turmaSelecionada.pcds.length
        ? ` Alunos PCD: ${turmaSelecionada.pcds.map((p) => `${p.name} (${p.pcd})`).join(", ")}.`
        : " Sem alunos PCD registrados.";
      // Deriva o nível/segmento da turma para a Sofia NÃO perguntar de novo.
      const nivel =
        inferirNivelEnsino(turmaSelecionada.grade) ?? inferirNivelEnsino(turmaSelecionada.name);
      const gradeTxt = turmaSelecionada.grade ? ` Ano/série: ${turmaSelecionada.grade}.` : "";
      const nivelTxt = nivel
        ? ` Nível/modalidade de ensino: ${nivel} — use SEMPRE este nível e NÃO pergunte a modalidade ao gerar atividades.`
        : "";
      partes.push(
        `Foque na turma ${turmaSelecionada.name}.${gradeTxt}${nivelTxt} Total de ${turmaSelecionada.alunos.length} alunos.${pcdTxt}`,
      );
    }
    if (ctxBimestre) partes.push(`Etapa atual: ${ctxBimestre}.`);
    if (ctxDuracao) partes.push(`Duração típica da aula: ${ctxDuracao}.`);
    if (ctxFocos.length) partes.push(`Foco pedagógico: ${ctxFocos.join(", ")}.`);
    if (ctxEstilo.length) partes.push(`Estilo de resposta: ${ctxEstilo.join("; ")}.`);
    if (ctxRecursos.length) partes.push(`Recursos disponíveis: ${ctxRecursos.join(", ")}.`);
    if (ctxEvitar.length) partes.push(`Evitar: ${ctxEvitar.join(", ")}.`);
    if (ctxDocs.length) partes.push(`Documentos seguidos: ${ctxDocs.join(", ")}.`);
    if (ctxMomento.length) partes.push(`Momento do dia em foco: ${ctxMomento.join(", ")}.`);
    if (observacoes.trim()) partes.push(observacoes.trim());
    // Vai no system prompt de TODAS as mensagens, inclusive conversas novas.
    sofia.setUserContext(partes.join(" "));
    setCtxOpen(false);
  };

  // Carrega lista de conversas ao montar
  useEffect(() => {
    sofia.refreshConversations();
  }, [sofia.refreshConversations]);

  const handleNew = () => {
    sofia.startNew();
    setPergunta(null);
    setProntasAbertas([]);
    setMobileHistOpen(false);
  };
  const pickConversation = (id: string) => {
    sofia.loadConversation(id);
    setPergunta(null);
    setProntasAbertas([]);
    setMobileHistOpen(false);
  };

  const sendMessage = (raw?: string) => {
    const texto = (raw ?? sofia.draft).trim();
    // Atalhos (raw) não levam o anexo; só a mensagem escrita no campo.
    const comAnexo = raw === undefined ? anexo : null;
    if ((!texto && !comAnexo) || sofia.busy) return;
    // Pedido de atividade com fichas prontas nos Cadernos: pergunta antes de gastar a IA.
    if (raw === undefined && !comAnexo && temProntas(texto)) {
      setPergunta({ texto, fase: "escolha" });
      sofia.setDraft("");
      return;
    }
    // Pedido de vídeo com vídeo do AgilizaProf sobre o assunto: mostra os nossos
    // vídeos na hora, sem a IA (que indicava busca no YouTube).
    if (raw === undefined && !comAnexo && pedeVideo(texto) && temVideos(texto)) {
      setPergunta({ texto, fase: "videos" });
      sofia.setDraft("");
      return;
    }
    setPergunta(null);
    const content = mensagemComAnexo(texto, comAnexo);
    sofia.send(content, comAnexo?.tipo === "imagem" ? { imagem: comAnexo.dataUrl } : undefined);
    if (comAnexo) setAnexo(null);
    void import("@/lib/admin/track").then(({ trackEvent }) =>
      trackEvent("sofia_chat_mensagem", { origin: raw ? "shortcut" : "manual" }),
    );
  };
  // Mostra a pergunta (pronta ou do zero) e a lista de fichas sem precisar rolar.
  useEffect(() => {
    if (!pergunta) return;
    const el = scrollRef.current;
    if (el) requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight }));
  }, [pergunta]);
  // Pedido escrito na página inicial ou na janelinha: chega aqui para a mesma
  // pergunta. Sem fichas sobre o assunto, segue direto para a Sofia.
  useEffect(() => {
    const p = verPedidoPendente();
    if (!p) return;
    if (!adminCadernos.ready) return;
    if (cadernosAbertos && !catCadernos && !catFalhou) return;
    // Pedido de vídeo: espera a lista de vídeos chegar (ou falhar).
    if (pedeVideo(p.texto) && !videosProntos) return;
    limparPedidoPendente();
    if (catCadernos && sugerirParaConversa(catCadernos, p.texto, 1).length > 0) {
      setPergunta({ texto: p.texto, fase: "escolha", envio: p.envio });
      return;
    }
    if (pedeVideo(p.texto) && temVideos(p.texto)) {
      setPergunta({ texto: p.texto, fase: "videos", envio: p.envio });
      return;
    }
    if (sofia.busy) sofia.setDraft(p.envio);
    else sofia.send(p.envio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminCadernos.ready, cadernosAbertos, catCadernos, catFalhou, videosProntos]);
  const criarDoZero = () => {
    if (!pergunta || sofia.busy) return;
    const texto = pergunta.envio ?? pergunta.texto;
    setPergunta(null);
    sofia.send(texto);
    void import("@/lib/admin/track").then(({ trackEvent }) =>
      trackEvent("sofia_chat_mensagem", { origin: "manual" }),
    );
  };
  // Agrupa conversas por data
  const { today, week, older } = useMemo(() => {
    const todayKey = brDateKey();
    const dayMs = 24 * 3600 * 1000;
    const t: typeof sofia.conversations = [];
    const w: typeof sofia.conversations = [];
    const o: typeof sofia.conversations = [];
    const filter = search.trim().toLowerCase();
    const list = Array.isArray(sofia.conversations) ? sofia.conversations : [];
    for (const c of list) {
      if (filter && !(c.title || "").toLowerCase().includes(filter)) continue;
      const updated = new Date(c.updated_at);
      const updatedKey = brDateKey(updated);
      const ageDays = diffDaysBR(updatedKey, todayKey);
      if (updatedKey === todayKey) t.push(c);
      else if (ageDays >= 0 && ageDays < 7) w.push(c);
      else if (Date.now() - updated.getTime() < dayMs && updatedKey !== todayKey) w.push(c);
      else o.push(c);
    }
    return { today: t, week: w, older: o };
  }, [sofia.conversations, search]);

  const renderHistItem = (c: (typeof sofia.conversations)[number], meta: string) => (
    <div
      key={c.id}
      className={"as-h" + (c.id === sofia.conversationId ? " on" : "")}
      role="button"
      tabIndex={0}
      onClick={() => pickConversation(c.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          pickConversation(c.id);
        }
      }}
    >
      <div className="as-h-t">
        <b>{c.title}</b>
        <small>{meta}</small>
      </div>
      <button
        className="as-h-del"
        aria-label="Excluir conversa"
        title="Excluir conversa"
        onClick={(e) => {
          e.stopPropagation();
          if (window.confirm(`Excluir a conversa "${c.title}"?`)) {
            sofia.deleteConversation(c.id).catch(() => {
              toast.error("Não consegui excluir a conversa. Tente de novo.");
            });
          }
        }}
      >
        <Trash2 size={15} />
      </button>
    </div>
  );

  const tasksVisiveis = TASKS.filter((t) => {
    if (tab === "Tudo") return true;
    if (tab === "Mais usadas") return t.top;
    return t.categories.includes(tab as TaskCategory);
  });
  const temTurmas = ctx.dataState.turmas_count > 0;
  const nome =
    ctx.user.primeiro_nome && ctx.user.primeiro_nome !== "Educador(a)"
      ? ctx.user.primeiro_nome
      : "";
  const turmaFoco = ctx.entity.turma_atual?.nome || turmaSelecionada?.name;
  const lastIdx = messages.length - 1;

  return (
    <div className="pn as-root">
      <style dangerouslySetInnerHTML={{ __html: assistentePainelCss + assistenteExtraCss }} />
      <PainelNav />
      <div className={"as-shell" + (collapsed ? " hist-collapsed" : "")}>
        <section className="as-main" aria-label="Conversa com a Sofia">
          <header className="as-head">
            <div className="as-id">
              <span className="as-avatar" aria-hidden>
                <Sparkles size={20} />
              </span>
              <div style={{ minWidth: 0 }}>
                <h1>Sofia</h1>
                <p>
                  <span className="dot" /> Sua assistente pedagógica
                </p>
              </div>
            </div>
            <div className="as-head-actions">
              <button
                className="as-btn"
                onClick={handleNew}
                title="Nova conversa"
                aria-label="Nova conversa"
              >
                <Plus size={17} />
                <span className="lbl">Nova conversa</span>
              </button>
              <button
                className="as-btn as-hist-btn"
                onClick={() => setMobileHistOpen(true)}
                title="Histórico"
                aria-label="Abrir histórico"
              >
                <History size={17} />
                <span className="lbl">Histórico</span>
              </button>
              <button
                className="as-btn icon as-collapse-btn"
                onClick={() => setCollapsed((v) => !v)}
                title={collapsed ? "Mostrar histórico" : "Esconder histórico"}
                aria-label={collapsed ? "Mostrar histórico" : "Esconder histórico"}
              >
                {collapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}
              </button>
              <button
                className="as-btn icon"
                aria-label="Como usar a Sofia"
                title="Como usar a Sofia"
                onClick={() => {
                  setTutorialStep(0);
                  setTutorialOpen(true);
                }}
              >
                <HelpCircle size={17} />
              </button>
            </div>
          </header>

          <div className="as-ctx">
            <span className="as-ctx-label">Contexto:</span>
            <span className="as-ctx-text">
              {turmaFoco ? (
                <>
                  <b>{turmaFoco}</b>
                  {ctx.dataState.alunos_count ? ` · ${ctx.dataState.alunos_count} alunos` : ""}
                </>
              ) : ctx.dataState.turmas_count > 0 ? (
                `todas as suas ${ctx.dataState.turmas_count} turmas · toque em Editar para focar em uma`
              ) : (
                "nenhuma turma cadastrada"
              )}
              {sofia.userContext ? " · preferências salvas" : ""}
            </span>
            <SofiaActiveChip />
            <button
              className="as-ctx-edit"
              aria-label="Editar contexto"
              onClick={() => setCtxOpen(true)}
            >
              <Pencil size={14} /> Editar
            </button>
          </div>

          <div className="as-scroll" ref={scrollRef}>
            <div className="as-inner">
              {messages.length > 0 || pergunta ? (
                <div className="as-list" aria-live="polite">
                  {messages.map((m, i) => {
                    if (m.role === "user") {
                      return (
                        <div key={i} className="as-msg user">
                          <div className="as-bubble">{semBlocoContexto(m.content)}</div>
                        </div>
                      );
                    }
                    const isLast = i === lastIdx;
                    const streaming = isLast && sofia.busy && !m.error;
                    const parsed = parseQuickOptions(m.content, !streaming);
                    return (
                      <React.Fragment key={i}>
                        <div
                          className={"as-msg assistant" + (m.error ? " err" : "")}
                          data-as-msg={i}
                        >
                          <span className="as-msg-av" aria-hidden>
                            <Sparkles size={14} />
                          </span>
                          <div className="as-bubble">
                            {m.error ? (
                              <div className="as-err-row">
                                <span>{m.content}</span>
                                {m.retryText && isLast && (
                                  <button
                                    className="as-btn green"
                                    data-ajuste="sofia.tentar_de_novo"
                                    onClick={() => sofia.send(m.retryText)}
                                    disabled={sofia.busy}
                                  >
                                    <RotateCcw size={15} /> Tentar de novo
                                  </button>
                                )}
                              </div>
                            ) : (
                              <>
                                <div className={"as-md" + (streaming ? " as-caret" : "")}>
                                  <SofiaMarkdown>{parsed.clean}</SofiaMarkdown>
                                </div>
                                {m.interrupted && (
                                  <div className="as-note warn">Você parou a resposta aqui.</div>
                                )}
                                {m.issues && m.issues.length > 0 && (
                                  <div className="as-note lang">
                                    <b>Linguagem ajustada:</b>{" "}
                                    {m.issues.map((it, k) => (
                                      <span key={k}>
                                        {k > 0 ? ", " : ""}"{it.term}" → {it.suggestion}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {m.truncated && isLast && !sofia.busy && (
                                  <div className="as-note warn">
                                    <span style={{ flex: 1, minWidth: 160 }}>
                                      A resposta ficou longa e parou no meio.
                                    </span>
                                    <button
                                      type="button"
                                      className="as-btn"
                                      onClick={() =>
                                        sofia.send(
                                          "Continue exatamente de onde parou, sem repetir o que já foi dito.",
                                        )
                                      }
                                    >
                                      Continuar
                                    </button>
                                  </div>
                                )}
                                {!streaming && parsed.clean.trim().length > 280 && (
                                  <div className="as-tools">
                                    <button
                                      type="button"
                                      className={"as-tool" + (copiedIdx === i ? " ok" : "")}
                                      onClick={() => copiar(parsed.clean, i)}
                                    >
                                      {copiedIdx === i ? (
                                        <>
                                          <Check size={14} /> Copiado
                                        </>
                                      ) : (
                                        <>
                                          <Copy size={14} /> Copiar
                                        </>
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      className="as-tool"
                                      onClick={() => {
                                        if (
                                          imprimirResposta(
                                            htmlDaResposta(i),
                                            tituloDaResposta(parsed.clean),
                                          )
                                        )
                                          anotarSaida("impressao", "resposta_da_sofia");
                                        else
                                          toast.error(
                                            "O navegador bloqueou a janela de impressão. Libere os pop-ups e tente de novo.",
                                          );
                                      }}
                                    >
                                      <Printer size={14} /> Imprimir
                                    </button>
                                    <button
                                      type="button"
                                      className="as-tool"
                                      onClick={() => {
                                        baixarRespostaWord(
                                          htmlDaResposta(i),
                                          tituloDaResposta(parsed.clean),
                                        );
                                        anotarSaida("word", "resposta_da_sofia");
                                      }}
                                    >
                                      <FileText size={14} /> Word
                                    </button>
                                    <button
                                      type="button"
                                      className={"as-tool" + (guardadoIdx === i ? " ok" : "")}
                                      onClick={() => void guardarResposta(parsed.clean, i)}
                                      title="Guardar na Minha Biblioteca"
                                      data-track="sofia.guardar"
                                    >
                                      {guardadoIdx === i ? (
                                        <Check size={14} />
                                      ) : (
                                        <BookmarkPlus size={14} />
                                      )}{" "}
                                      {guardadoIdx === i ? "Guardado" : "Guardar"}
                                    </button>
                                    <button
                                      type="button"
                                      className={"as-tool" + (naSemanaIdx === i ? " ok" : "")}
                                      onClick={() => colocarNaSemana(parsed.clean, i)}
                                      title="Coloca no próximo dia de aula da sua semana"
                                    >
                                      {naSemanaIdx === i ? (
                                        <Check size={14} />
                                      ) : (
                                        <CalendarPlus size={14} />
                                      )}{" "}
                                      {naSemanaIdx === i ? "Na semana" : "Colocar na minha semana"}
                                    </button>
                                    {messages[i - 1]?.role === "user" &&
                                      temProntas(semBlocoContexto(messages[i - 1].content)) && (
                                        <button
                                          type="button"
                                          className={
                                            "as-tool" + (prontasAbertas.includes(i) ? " ok" : "")
                                          }
                                          onClick={() =>
                                            setProntasAbertas((xs) =>
                                              xs.includes(i)
                                                ? xs.filter((x) => x !== i)
                                                : [...xs, i],
                                            )
                                          }
                                          title="Fichas prontas dos Cadernos sobre este assunto"
                                        >
                                          <Printer size={14} /> Atividade pronta
                                        </button>
                                      )}
                                    {messages[i - 1]?.role === "user" &&
                                      temVideos(semBlocoContexto(messages[i - 1].content)) && (
                                        <button
                                          type="button"
                                          className={
                                            "as-tool" + (!videosFechados.includes(i) ? " ok" : "")
                                          }
                                          onClick={() =>
                                            setVideosFechados((xs) =>
                                              xs.includes(i)
                                                ? xs.filter((x) => x !== i)
                                                : [...xs, i],
                                            )
                                          }
                                          title="Documentários e aulas no quadro sobre este assunto"
                                        >
                                          <PlayCircle size={14} /> Vídeos
                                        </button>
                                      )}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                        {prontasAbertas.includes(i) && messages[i - 1]?.role === "user" && (
                          <AtividadesProntasChat
                            pedido={semBlocoContexto(messages[i - 1].content)}
                            onFechar={() => setProntasAbertas((xs) => xs.filter((x) => x !== i))}
                          />
                        )}
                        {!videosFechados.includes(i) &&
                          !(isLast && sofia.busy) &&
                          messages[i - 1]?.role === "user" &&
                          temVideos(semBlocoContexto(messages[i - 1].content)) && (
                            <VideosNoChat
                              pedido={semBlocoContexto(messages[i - 1].content)}
                              videos={videosChat}
                              onFechar={() => setVideosFechados((xs) => [...xs, i])}
                            />
                          )}
                        {isLast && !sofia.busy && !m.error && parsed.options.length > 0 && (
                          <div className="as-quick" role="group" aria-label="Respostas rápidas">
                            {parsed.options.map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => handleQuickOption(opt)}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {pergunta && (
                    <>
                      <div className="as-msg user">
                        <div className="as-bubble">{pergunta.texto}</div>
                      </div>
                      {pergunta.fase === "videos" ? (
                        <>
                          <div className="as-msg assistant">
                            <span className="as-msg-av" aria-hidden>
                              <Sparkles size={14} />
                            </span>
                            <div className="as-bubble">
                              Separei os vídeos do AgilizaProf sobre isso. É só tocar para assistir.
                            </div>
                          </div>
                          <VideosNoChat pedido={pergunta.texto} videos={videosChat} />
                          <div className="as-quick" role="group" aria-label="Outra resposta">
                            <button type="button" onClick={criarDoZero}>
                              Quero que a Sofia responda
                            </button>
                          </div>
                        </>
                      ) : pergunta.fase === "escolha" ? (
                        <>
                          <div className="as-msg assistant">
                            <span className="as-msg-av" aria-hidden>
                              <Sparkles size={14} />
                            </span>
                            <div className="as-bubble">
                              Tenho atividades prontas sobre isso nos Cadernos, já para imprimir.
                              {temVideos(pergunta.texto)
                                ? " Também tenho vídeo do AgilizaProf sobre o assunto, logo abaixo."
                                : ""}{" "}
                              Você quer uma atividade pronta ou prefere que eu crie uma do zero?
                            </div>
                          </div>
                          <div
                            className="as-quick"
                            role="group"
                            aria-label="Atividade pronta ou do zero"
                          >
                            <button
                              type="button"
                              onClick={() => setPergunta({ ...pergunta, fase: "prontas" })}
                            >
                              Quero a atividade pronta
                            </button>
                            <button type="button" onClick={criarDoZero}>
                              Criar uma do zero
                            </button>
                          </div>
                        </>
                      ) : (
                        <AtividadesProntasChat
                          pedido={pergunta.texto}
                          onCriarDoZero={criarDoZero}
                        />
                      )}
                      {/* Junto com a atividade pronta, o vídeo nosso do tema, quando houver. */}
                      {pergunta.fase !== "videos" && !pedidoSemVideo(pergunta.texto) && (
                        <VideosNoChat pedido={pergunta.texto} videos={videosChat} />
                      )}
                    </>
                  )}
                  {loading && (
                    <div className="as-msg assistant">
                      <span className="as-msg-av" aria-hidden>
                        <Sparkles size={14} />
                      </span>
                      <div className="as-typing">
                        <span className="as-dots">
                          <i />
                          <i />
                          <i />
                        </span>{" "}
                        A Sofia está pensando…
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="as-empty">
                  <h2 className="as-hello" suppressHydrationWarning>
                    {hydrated ? periodoLabel : "Olá"}
                    {nome ? (
                      <>
                        , <em>{nome}</em>
                      </>
                    ) : (
                      ""
                    )}
                    !<br />O que vamos resolver agora?
                  </h2>
                  <p className="as-sub">
                    {temTurmas
                      ? `Já conheço ${turmaFoco ? `a turma ${turmaFoco}` : "suas turmas"}. Peça um plano de aula, parecer, atividade, adaptação ou tire uma dúvida.`
                      : "Peça um plano de aula, parecer, atividade ou adaptação. Se cadastrar suas turmas em Configurações, eu personalizo tudo para elas."}
                  </p>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <h3 className="as-tasks-title">Comece por uma tarefa</h3>
                    <div className="ctx-chips" role="tablist">
                      {(["Mais usadas", "Inclusão", "Avaliação", "Tudo"] as const).map((t) => (
                        <button
                          key={t}
                          role="tab"
                          aria-selected={tab === t}
                          className={"ctx-chip" + (tab === t ? " on" : "")}
                          onClick={() => setTab(t)}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="as-tasks">
                    {tasksVisiveis.map((t) => (
                      <button
                        key={t.name}
                        className="as-task"
                        aria-label={t.name}
                        onClick={() => usarTarefa(t.prompt)}
                      >
                        <span className="ic" style={{ background: t.bg }}>
                          {t.emoji}
                        </span>
                        <span className="tx">
                          <b>{t.name}</b>
                          <small>{t.desc}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="as-composer-wrap">
            <div className="as-inner">
              {anexo && (
                <div className="as-anexo" role="status">
                  {anexo.tipo === "imagem" ? (
                    <img src={anexo.dataUrl} alt="" />
                  ) : (
                    <FileText size={18} aria-hidden />
                  )}
                  <span>{anexo.nome}</span>
                  <button type="button" aria-label="Tirar o anexo" onClick={() => setAnexo(null)}>
                    <X size={14} />
                  </button>
                </div>
              )}
              <div className="as-composer">
                <input
                  ref={anexoInputRef}
                  type="file"
                  accept="image/*,.txt,.csv,.md,.docx"
                  hidden
                  onChange={(e) => {
                    void escolherAnexo(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  className="as-clip"
                  aria-label="Anexar foto ou arquivo"
                  data-track="sofia.anexar"
                  title="Anexar foto ou arquivo (Word, texto)"
                  disabled={lendoAnexo || sofia.busy}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => anexoInputRef.current?.click()}
                >
                  <Paperclip size={18} />
                </button>
                <textarea
                  ref={composerRef}
                  rows={1}
                  value={sofia.draft}
                  onChange={(e) => sofia.setDraft(e.target.value)}
                  onFocus={() => document.body.classList.add("as-composing")}
                  onBlur={() => document.body.classList.remove("as-composing")}
                  onKeyDown={(e) => {
                    // No celular, Enter quebra a linha; no computador, Enter envia.
                    if (e.key === "Enter" && !e.shiftKey && !isTouch) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={
                    isTouch
                      ? "Escreva para a Sofia…"
                      : "Escreva para a Sofia… ex.: plano de aula sobre frações para o 4º ano"
                  }
                  aria-label="Mensagem para a Sofia"
                  enterKeyHint="send"
                />
                {sofia.busy ? (
                  <button
                    className="as-send stop"
                    aria-label="Parar a resposta"
                    data-track="sofia.parar"
                    title="Parar a resposta"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => sofia.stop()}
                  >
                    <Square size={16} fill="currentColor" />
                  </button>
                ) : (
                  <button
                    className="as-send"
                    aria-label="Enviar mensagem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => sendMessage()}
                    disabled={!sofia.draft.trim() && !anexo}
                  >
                    <Send size={18} />
                  </button>
                )}
              </div>
              <p
                className="as-foot"
                title="A Sofia segue princípios éticos e pedagógicos. Veja em Configurações > Princípios da Sofia."
              >
                A Sofia pode errar. Revise antes de usar · BNCC · LBI · v
                {SOFIA_CONSTITUTION_VERSION}
              </p>
            </div>
          </div>
        </section>

        <div
          className={"as-hist-bg" + (mobileHistOpen ? " show" : "")}
          onClick={() => setMobileHistOpen(false)}
          aria-hidden
        />
        <aside
          className={"as-hist" + (mobileHistOpen ? " open" : "")}
          aria-label="Histórico de conversas"
          aria-hidden={collapsed && !mobileHistOpen ? true : undefined}
        >
          <div className="as-hist-head">
            <h2>Histórico</h2>
            <button
              className="as-btn green"
              onClick={handleNew}
              aria-label="Nova conversa"
              title="Nova conversa"
            >
              <Plus size={16} /> Nova
            </button>
            <button
              className="as-hist-x as-hist-close"
              onClick={() => setMobileHistOpen(false)}
              aria-label="Fechar histórico"
            >
              <X size={16} />
            </button>
          </div>
          <div className="as-hist-search">
            <Search size={15} color="#596074" />
            <input
              placeholder="Buscar conversa"
              aria-label="Buscar conversa"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="as-hist-list">
            {!sofia.isAuthed && (
              <div className="as-hist-empty">Entre na sua conta para ver suas conversas.</div>
            )}
            {sofia.isAuthed && sofia.conversations.length === 0 && (
              <div className="as-hist-empty">Suas conversas com a Sofia aparecem aqui.</div>
            )}
            {sofia.isAuthed &&
              sofia.conversations.length > 0 &&
              search &&
              today.length + week.length + older.length === 0 && (
                <div className="as-hist-empty">Nenhuma conversa encontrada.</div>
              )}
            {today.length > 0 && <div className="as-hist-sec">Hoje</div>}
            {today.map((c) =>
              renderHistItem(
                c,
                new Date(c.updated_at).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                  timeZone: "America/Sao_Paulo",
                }),
              ),
            )}
            {week.length > 0 && <div className="as-hist-sec">Esta semana</div>}
            {week.map((c) =>
              renderHistItem(
                c,
                new Date(c.updated_at).toLocaleDateString("pt-BR", {
                  weekday: "long",
                  timeZone: "America/Sao_Paulo",
                }),
              ),
            )}
            {older.length > 0 && <div className="as-hist-sec">Anteriores</div>}
            {older.map((c) =>
              renderHistItem(
                c,
                new Date(c.updated_at).toLocaleDateString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                }),
              ),
            )}
          </div>
          {sofia.isAuthed && sofia.conversations.length > 0 && (
            <button
              className="as-hist-clear"
              onClick={() => {
                if (
                  window.confirm(
                    "Apagar todo o histórico de conversas com a Sofia? Isso não pode ser desfeito.",
                  )
                ) {
                  sofia.clearConversations().catch(() => {
                    toast.error("Não consegui apagar o histórico. Tente de novo.");
                  });
                }
              }}
            >
              <Trash2 size={14} /> Apagar todo o histórico
            </button>
          )}
        </aside>
      </div>

      {ctxOpen && (
        <div className="as-modal-bg" onClick={() => setCtxOpen(false)}>
          <div
            className="as-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Editar contexto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="as-modal-head">
              <div style={{ flex: 1 }}>
                <h3>Editar contexto</h3>
                <p>O que a Sofia deve saber para personalizar as respostas.</p>
              </div>
              <button className="as-hist-x" onClick={() => setCtxOpen(false)} aria-label="Fechar">
                <X size={16} />
              </button>
            </div>
            <div className="as-modal-body">
              <div className="ctx-section">
                <div className="ctx-section-label">Turma em foco</div>
                {turmasInfo.length === 0 ? (
                  <div className="ctx-empty-turma">
                    Você ainda não cadastrou turmas. Cadastre em{" "}
                    <a href="/configuracoes">Configurações</a> para a Sofia saber o ano, a
                    quantidade de alunos e quem precisa de adaptação.
                  </div>
                ) : (
                  <div className="ctx-turma-list">
                    {turmasInfo.map((t) => {
                      const isSel = selectedTurma === t.name;
                      return (
                        <button
                          key={t.name}
                          type="button"
                          className={"ctx-turma-card" + (isSel ? " selected" : "")}
                          onClick={() => setSelectedTurma(isSel ? null : t.name)}
                          aria-pressed={isSel}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div className="tname">{t.name}</div>
                            <div className="tmeta">
                              {[t.school, t.grade, t.shift].filter(Boolean).join(" · ") ||
                                "Turma cadastrada"}
                            </div>
                          </div>
                          <div className="tcounts">
                            <span>
                              <b>{t.alunos.length}</b> alunos
                            </span>
                            <span>
                              <b>{t.pcds.length}</b> PCD
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {turmaSelecionada && turmaSelecionada.pcds.length > 0 && (
                <div className="ctx-section">
                  <div className="ctx-section-label">
                    Alunos PCD em {turmaSelecionada.name} ({turmaSelecionada.pcds.length})
                  </div>
                  <div className="ctx-pcd-list">
                    {turmaSelecionada.pcds.map((a, i) => (
                      <span key={i} className="ctx-pcd-tag">
                        <b>{a.name}</b> · {a.pcd}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="ctx-section">
                <div className="ctx-grid2">
                  <div className="ctx-field-inline">
                    <label htmlFor="ctx-etapa">Etapa atual</label>
                    <select
                      id="ctx-etapa"
                      value={ctxBimestre}
                      onChange={(e) => setCtxBimestre(e.target.value)}
                    >
                      <option value="">Selecione…</option>
                      {OPT_BIMESTRE.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="ctx-field-inline">
                    <label htmlFor="ctx-duracao">Duração da aula</label>
                    <select
                      id="ctx-duracao"
                      value={ctxDuracao}
                      onChange={(e) => setCtxDuracao(e.target.value)}
                    >
                      <option value="">Selecione…</option>
                      {OPT_DURACAO.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="ctx-section">
                <div className="ctx-section-label">Foco pedagógico do momento</div>
                <CtxChipGroup
                  options={OPT_FOCOS}
                  value={ctxFocos}
                  onToggle={toggleIn(setCtxFocos)}
                />
              </div>
              <div className="ctx-section">
                <div className="ctx-section-label">Jeito de responder</div>
                <CtxChipGroup
                  options={OPT_ESTILO}
                  value={ctxEstilo}
                  onToggle={toggleIn(setCtxEstilo)}
                />
              </div>
              <div className="ctx-section">
                <div className="ctx-section-label">Recursos que você tem em sala</div>
                <CtxChipGroup
                  options={OPT_RECURSOS}
                  value={ctxRecursos}
                  onToggle={toggleIn(setCtxRecursos)}
                />
              </div>
              <div className="ctx-section">
                <div className="ctx-section-label">O que evitar</div>
                <CtxChipGroup
                  options={OPT_EVITAR}
                  value={ctxEvitar}
                  onToggle={toggleIn(setCtxEvitar)}
                />
              </div>
              <div className="ctx-section">
                <div className="ctx-section-label">Documentos que você segue</div>
                <div className="ctx-chips">
                  {OPT_DOCS.map((o) => (
                    <button
                      key={o}
                      type="button"
                      className={"ctx-chip" + (ctxDocs.includes(o) ? " on" : "")}
                      onClick={() => toggleIn(setCtxDocs)(o)}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ctx-section">
                <div className="ctx-section-label">Momento do dia em foco</div>
                <div className="ctx-chips">
                  {OPT_MOMENTO.map((o) => (
                    <button
                      key={o}
                      type="button"
                      className={"ctx-chip" + (ctxMomento.includes(o) ? " on" : "")}
                      onClick={() => toggleIn(setCtxMomento)(o)}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ctx-section">
                <label className="ctx-section-label" htmlFor="ctx-obs">
                  Observações para a Sofia
                </label>
                <textarea
                  id="ctx-obs"
                  rows={3}
                  placeholder="Ex.: foco em alfabetização, turma agitada depois do recreio…"
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                />
              </div>
            </div>
            <div className="as-modal-foot">
              <button className="as-btn" onClick={() => setCtxOpen(false)}>
                Cancelar
              </button>
              <button className="as-btn green" onClick={salvarContexto}>
                Salvar contexto
              </button>
            </div>
          </div>
        </div>
      )}

      {tutorialOpen &&
        (() => {
          const steps = [
            {
              title: "Converse com a Sofia",
              body: "Escreva o que precisa do seu jeito. A Sofia usa suas turmas e alunos para montar pareceres, planos, atividades e adaptações em minutos.",
            },
            {
              title: "Comece por uma tarefa",
              body: "Na tela inicial do chat, os cartões de tarefas já deixam o pedido pronto. É só completar com o tema e enviar.",
            },
            {
              title: "Contexto",
              body: 'Em "Editar", escolha a turma em foco, a etapa, o foco do momento e o que evitar. Quanto mais contexto, mais certeira a resposta.',
            },
            {
              title: "Histórico",
              body: "Suas conversas ficam salvas no Histórico, separadas por hoje, semana e anteriores. Toque em uma para continuar de onde parou.",
            },
            {
              title: "Como pedir bem",
              body: 'Diga a turma, o tema, o objetivo e o formato. Ex.: "plano de aula de 50 minutos sobre frações para o 4º ano, com atividade para imprimir".',
            },
          ];
          const total = steps.length;
          const idx = Math.min(tutorialStep, total - 1);
          const st = steps[idx];
          const close = () => setTutorialOpen(false);
          return (
            <div className="as-modal-bg" onClick={close}>
              <div
                className="as-modal"
                role="dialog"
                aria-modal="true"
                aria-label="Como usar a Sofia"
                style={{ maxWidth: 500 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="as-modal-head">
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".06em" }}>
                      COMO USAR · {idx + 1}/{total}
                    </p>
                    <h3 style={{ marginTop: 4 }}>{st.title}</h3>
                  </div>
                  <button className="as-hist-x" onClick={close} aria-label="Fechar">
                    <X size={16} />
                  </button>
                </div>
                <div className="as-modal-body">
                  <p style={{ fontSize: 15.5 }}>{st.body}</p>
                  <div className="as-steps">
                    {steps.map((_, i) => (
                      <span key={i} className={i <= idx ? "on" : ""} />
                    ))}
                  </div>
                </div>
                <div className="as-modal-foot" style={{ justifyContent: "space-between" }}>
                  <button
                    className="as-btn"
                    onClick={() => setTutorialStep((n: number) => Math.max(0, n - 1))}
                    disabled={idx === 0}
                  >
                    Voltar
                  </button>
                  {idx < total - 1 ? (
                    <button
                      className="as-btn green"
                      onClick={() => setTutorialStep((n: number) => Math.min(total - 1, n + 1))}
                    >
                      Próximo
                    </button>
                  ) : (
                    <button className="as-btn green" onClick={close}>
                      Entendi
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
