import { createFileRoute, Outlet, useChildMatches } from "@tanstack/react-router";
import { Inclusao } from "@/pages/Inclusao";

type Search = {
  tab?: "hoje" | "anam" | "pei" | "plan" | "reg" | "rel" | "doc";
  view?: "list" | "detail";
  aluno?: string;
};

export const Route = createFileRoute("/inclusao")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const tabs = ["hoje", "anam", "pei", "plan", "reg", "rel", "doc"] as const;
    const views = ["list", "detail"] as const;
    return {
      tab: tabs.includes(s.tab as never) ? (s.tab as Search["tab"]) : "hoje",
      view: views.includes(s.view as never) ? (s.view as Search["view"]) : "list",
      aluno: typeof s.aluno === "string" ? s.aluno : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "Inclusão · PEI e pareceres — AgilizaProf" },
      { name: "description", content: "PEI, anamnese, registros e pareceres descritivos com a Sofia. Com base na LBI, nas leis de cada diagnóstico e na BNCC." },
      { property: "og:title", content: "Inclusão · PEI e pareceres — AgilizaProf" },
      { property: "og:description", content: "Acompanhamento PCD com PEI institucional, anamnese guiada e pareceres com IA." },
    ],
  }),
  component: InclusaoRota,
});

// As telas filhas (ex.: /inclusao/...) precisam do Outlet;
// sem ele, os links abriam de novo a página principal.
function InclusaoRota() {
  const filhas = useChildMatches();
  return filhas.length > 0 ? <Outlet /> : <Inclusao />;
}
