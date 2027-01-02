import { describe, expect, it } from "vitest";
import {
  BILHETE_COM_DATA_ERRADA,
  PARECER_COM_BLOCO,
  PLANO_SISTEMA_SOLAR,
  RASCUNHO_VAZADO_EI,
} from "@/lib/sofia/__fixtures__/respostasReais";
import { conversaDoPedido, finalizeSofiaChat } from "./sofia-chat.server";

type Banco = Parameters<typeof finalizeSofiaChat>[0];

/** O pedido real de 2/1/2027: diz o dia da semana e a hora, não diz a data. */
const PEDIDO_DO_BILHETE =
  "Escreva um bilhete para as famílias do 2º ano B avisando que a reunião de pais será na sexta-feira, às 18h, na sala da turma.";

/** Conversa de uma mensagem só: o pedido. */
const soOPedido = (pedido: string) =>
  conversaDoPedido("REGRAS DA SOFIA", [{ role: "user", content: pedido }], undefined);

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
      soOPedido("Atividade de alfabetização para o Pré II"),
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
      soOPedido("Escreva um parecer descritivo do bimestre para o aluno Lucas, do 3º ano"),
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
      soOPedido("Plano de aula de 50 minutos sobre o sistema solar para o 5º ano"),
    );
    expect(final.content).toBe(PLANO_SISTEMA_SOLAR);
    expect(guardadas[0].content).toBe(PLANO_SISTEMA_SOLAR);
  });

  it("bilhete com data inventada que não bate com a sexta-feira do pedido (caso real de 2/1/2027): sai sem a data", async () => {
    const { supabase, guardadas } = bancoDeTeste();
    const conversa = conversaDoPedido(
      "REGRAS DA SOFIA\nHoje é sábado, 02 de janeiro de 2027, 06:05 (horário de Brasília).",
      [{ role: "user", content: PEDIDO_DO_BILHETE }],
      undefined,
    );
    const final = await finalizeSofiaChat(
      supabase,
      "professora",
      "conversa",
      BILHETE_COM_DATA_ERRADA,
      "stop",
      PEDIDO_DO_BILHETE,
      conversa,
    );
    expect(final.content).toBe(BILHETE_COM_DATA_ERRADA.replace(", dia 7 de janeiro de 2027", ""));
    expect(final.content).toContain("na próxima sexta-feira, às 18h, em nossa sala de aula.");
    expect(guardadas[0].content).toBe(final.content);
  });

  it("a mesma resposta quando a agenda que o modelo leu traz essa data: fica como veio", async () => {
    const { supabase, guardadas } = bancoDeTeste();
    const conversa = conversaDoPedido(
      "REGRAS DA SOFIA\nAgenda da turma: reunião de pais em 07/01/2027.",
      [{ role: "user", content: PEDIDO_DO_BILHETE }],
      undefined,
    );
    const final = await finalizeSofiaChat(
      supabase,
      "professora",
      "conversa",
      BILHETE_COM_DATA_ERRADA,
      "stop",
      PEDIDO_DO_BILHETE,
      conversa,
    );
    expect(final.content).toBe(BILHETE_COM_DATA_ERRADA);
    expect(guardadas[0].content).toBe(BILHETE_COM_DATA_ERRADA);
  });
});

describe("conversaDoPedido: o que as travas ficam sabendo da conversa", () => {
  const REGRAS =
    "REGRAS DA SOFIA\nHoje é sábado, 02 de janeiro de 2027, 06:05 (horário de Brasília).";
  const CONVERSA = [
    { role: "user" as const, content: "A reunião de pais será na sexta-feira." },
    { role: "assistant" as const, content: "Combinado. Quer que eu escreva o bilhete?" },
    { role: "user" as const, content: "Sim, escreva.\n\n[Contexto: Turma: 2º ano B]" },
  ];

  it("separa o que a professora escreveu e junta tudo o que o modelo leu", () => {
    const conversa = conversaDoPedido(REGRAS, CONVERSA, undefined);
    expect(conversa.falas).toEqual([
      "A reunião de pais será na sexta-feira.",
      "Sim, escreva.\n\n[Contexto: Turma: 2º ano B]",
    ]);
    for (const trecho of [
      "02 de janeiro de 2027",
      "A reunião de pais será na sexta-feira.",
      "Quer que eu escreva o bilhete?",
      "[Contexto: Turma: 2º ano B]",
    ]) {
      expect(conversa.visto).toContain(trecho);
    }
    expect(conversa.comImagem).toBe(false);
  });

  it("avisa quando o pedido veio com foto", () => {
    expect(conversaDoPedido(REGRAS, CONVERSA, "data:image/png;base64,AAAA").comImagem).toBe(true);
  });
});
