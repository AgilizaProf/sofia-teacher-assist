import { createFileRoute } from "@tanstack/react-router";
import { VideoDoLink } from "@/pages/VideoDoLink";

// Link curto que a Sofia manda pelo WhatsApp: agilizaprof.app.br/v/<codigo>.
export const Route = createFileRoute("/v/$codigo")({
  head: () => ({
    meta: [{ title: "Vídeo · AgilizaProf" }, { name: "robots", content: "noindex" }],
  }),
  component: VideoDoLink,
});
