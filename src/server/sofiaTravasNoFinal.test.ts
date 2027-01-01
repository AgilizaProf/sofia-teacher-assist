import { describe, expect, it } from "vitest";
import {
  PARECER_COM_BLOCO,
  PLANO_SISTEMA_SOLAR,
  RASCUNHO_VAZADO_EI,
} from "@/lib/sofia/__fixtures__/respostasReais";
import { finalizeSofiaChat } from "./sofia-chat.server";

type Banco = Parameters<typeof finalizeSofiaChat>[0];

/** Só o que o finalize usa do banco: guardar a resposta em sofia_messages. */
function bancoDeTeste() {
  const guardadas: Array<{ tabela: string; content: string; role: string }> = [];
  const supabase = {
    from: (tabela: string) => ({
      insert: async (linha: { content: string; role: string }) => {
        guardadas.push({ tabela, content: linha.content, role: linha.role });
        return { error: null };
      },
    }),
  } as unknown as Banco;
  return { supabase, guardadas };
}

describe("finalizeSofiaChat passa a resposta pelas travas antes de guardar e de mostrar", () => {
  it("rascunho interno junto da resposta (caso real de 1/1/2027): fica só a resposta final", async () => {
    const { supabase, guardadas } = bancoDeTeste();
    const final = await finalizeSofiaChat(
      supabase,
      "professora",
      "conversa",
      RASCUNHO_VAZADO_EI,
      "stop",
      "Atividade de alfabetização para o Pré II",
    );
    expect(final.content.startsWith("## Meu Nome Mágico\n")).toBe(true);
    expect(final.content).not.toContain("CONTEXTO REAL");
    expect(final.content).not.toContain("Preciso seguir as regras");
    expect(final.truncated).toBe(false);
    expect(guardadas).toEqual([
      { tabela: "sofia_messages", content: final.content, role: "assistant" },
    ]);
  });

  it("parecer com o bloco (caso real de 1/1/2027): sai sem fontes, autores e leis", async () => {
    const { supabase, guardadas } = bancoDeTeste();
    const final = await finalizeSofiaChat(
      supabase,
      "professora",
      "conversa",
      PARECER_COM_BLOCO,
      "stop",
      "Escreva um parecer descritivo do bimestre para o aluno Lucas, do 3º ano",
    );
    expect(final.content.startsWith("## Parecer Descritivo — 1º Bimestre\n")).toBe(true);
    for (const trecho of ["📎", "🎯", "📚", "⚖️", "Emilia Ferreiro", "LDB"]) {
      expect(final.content).not.toContain(trecho);
    }
    expect(guardadas[0].content).toBe(final.content);
  });

  it("plano de aula comum: guarda e devolve o texto como veio, com o bloco", async () => {
    const { supabase, guardadas } = bancoDeTeste();
    const final = await finalizeSofiaChat(
      supabase,
      "professora",
      "conversa",
      PLANO_SISTEMA_SOLAR,
      "stop",
      "Plano de aula de 50 minutos sobre o sistema solar para o 5º ano",
    );
    expect(final.content).toBe(PLANO_SISTEMA_SOLAR);
    expect(guardadas[0].content).toBe(PLANO_SISTEMA_SOLAR);
  });
});
