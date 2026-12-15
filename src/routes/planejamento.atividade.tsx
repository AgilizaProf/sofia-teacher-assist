import { createFileRoute, redirect } from "@tanstack/react-router";

// A tela antiga de "Nova atividade" (formulário com IA) foi retirada. Quem
// ainda chega por um link antigo vai para a Sofia, que pergunta se a
// professora quer uma atividade pronta ou criar do zero.
export const Route = createFileRoute("/planejamento/atividade")({
  beforeLoad: () => {
    throw redirect({ to: "/assistente" });
  },
});
