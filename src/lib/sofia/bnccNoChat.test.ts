import { describe, expect, it } from "vitest";
import { anoDoPedido, blocoBnccDoChat, codigosCitados, componentesDoPedido } from "./bnccNoChat";
import { espacoEmBrancoDesgovernado } from "@/server/sofia-chat.server";

describe("BNCC oficial no chat", () => {
  it("acha os códigos citados", () => {
    expect(codigosCitados("o que é a ef03lp03 e a EF03LP03 e EI03EO01?")).toEqual([
      "EF03LP03",
      "EI03EO01",
    ]);
  });

  it("acha o ano no pedido antes do contexto da turma", () => {
    expect(anoDoPedido("frações do 4º ano", "Turma: 3º ano A")).toBe("4º ano");
    expect(anoDoPedido("atividade de leitura", "[Contexto: Turma: 3º ano A (3º ano)]")).toBe(
      "3º ano",
    );
    expect(anoDoPedido("plano para o quinto ano")).toBe("5º ano");
    expect(anoDoPedido("roteiro para o Pré II")).toBe("Pré-escola");
    expect(anoDoPedido("crianças de 2 anos de idade")).toBe("");
  });

  it("reconhece o componente pelo tema", () => {
    expect(componentesDoPedido("Adapte uma atividade de frações")).toEqual(["Matemática"]);
    expect(componentesDoPedido("aula sobre o sistema solar")).toEqual(["Ciências"]);
  });

  it("manda o texto oficial do código perguntado", () => {
    const b = blocoBnccDoChat({
      ultimaMensagem: "Qual é o texto da habilidade EF03LP03 da BNCC?",
      pedidoDeDocumento: false,
    });
    expect(b).toContain(
      "EF03LP03: Ler e escrever corretamente palavras com os dígrafos lh, nh, ch.",
    );
  });

  it("avisa quando o código não existe", () => {
    const b = blocoBnccDoChat({ ultimaMensagem: "e a EF03LP99?", pedidoDeDocumento: false });
    expect(b).toContain("EF03LP99: este código NÃO existe na BNCC.");
  });

  it("pedido de atividade recebe a lista oficial do ano e do componente", () => {
    const b = blocoBnccDoChat({
      ultimaMensagem: "Adapte uma atividade de frações do 4º ano para um aluno com TEA",
      pedidoDeDocumento: true,
    });
    expect(b).toContain("HABILIDADES OFICIAIS DA BNCC PARA 4º ANO (Matemática)");
    expect(b).toContain("EF04MA09");
    expect(b).not.toContain("EF04LP");
    expect(b).toContain("use SOMENTE códigos desta lista");
  });

  it("conversa comum não recebe bloco", () => {
    expect(blocoBnccDoChat({ ultimaMensagem: "obrigada, Sofia!", pedidoDeDocumento: false })).toBe(
      "",
    );
  });
});

describe("resposta travada em espaços", () => {
  it("para com 300 brancos seguidos e não antes", () => {
    expect(espacoEmBrancoDesgovernado("| Critério | Nível 1" + " ".repeat(299))).toBe(false);
    expect(espacoEmBrancoDesgovernado("| Critério | Nível 1" + " ".repeat(300))).toBe(true);
  });
});
