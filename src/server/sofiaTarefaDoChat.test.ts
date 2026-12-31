import { describe, expect, it } from "vitest";
import { buildSystemPrompt } from "./sofia-chat.server";

describe("tarefa do chat da Sofia (fim do prompt)", () => {
  const tarefa = () => {
    const p = buildSystemPrompt();
    return p.slice(p.indexOf("===== TAREFA ====="));
  };

  it("lembra de usar o formato do tipo de documento", () => {
    expect(tarefa()).toContain("Documento pedido: use o formato do tipo em QUALIDADE");
  });

  it("proíbe espaço reservado no lugar de figura ou de resposta", () => {
    // Medição de 30/12/2026: a folha de frações veio com "[Espaço para imagens…]" e gabarito em branco.
    expect(tarefa()).toContain("sem espaço reservado no lugar de figura ou de resposta");
  });
});
