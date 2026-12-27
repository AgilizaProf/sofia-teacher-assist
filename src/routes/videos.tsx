import { createFileRoute } from "@tanstack/react-router";
import { Videos } from "@/pages/Videos";

export const Route = createFileRoute("/videos")({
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
