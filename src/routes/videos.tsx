import { createFileRoute } from "@tanstack/react-router";
import { Videos } from "@/pages/Videos";

type BuscaVideos = { q?: string; ano?: string; disciplina?: string };

export const Route = createFileRoute("/videos")({
  validateSearch: (s: Record<string, unknown>): BuscaVideos => {
    const r: BuscaVideos = {};
    if (typeof s.q === "string" && s.q) r.q = s.q;
    if (typeof s.ano === "string" && s.ano) r.ano = s.ano;
    if (typeof s.disciplina === "string" && s.disciplina) r.disciplina = s.disciplina;
    return r;
  },
  head: () => ({
    meta: [
      { title: "Vídeos · AgilizaProf" },
      {
        name: "description",
        content: "Documentários e aulas no quadro por ano e disciplina. No plano PRO.",
      },
    ],
  }),
  component: Videos,
});
