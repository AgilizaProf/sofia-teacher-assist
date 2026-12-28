import { describe, expect, it } from "vitest";
import {
  anoDoPedido,
  blocoBnccDoChat,
  codigosCitados,
  componentesDoPedido,
  escolherHabilidades,
  LISTA_MAX_CHARS,
  LISTA_MAX_ITENS,
  soTextoParaFamilia,
} from "./bnccNoChat";
import { habilidadesDoAno } from "../../../supabase/functions/_shared/bnccOficial.ts";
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
    expect(componentesDoPedido("Lista de exercícios de equações do 1º grau")).toEqual([
      "Matemática",
    ]);
  });

  it("não confunde palavras parecidas com um componente", () => {
    // "[Contexto: …]" tem "texto"; "Consciência" tem "ciência"; "tradições" tem "adiç".
    expect(
      componentesDoPedido("Atividade sobre acolhimento da turma\n\n[Contexto: Turma: 3º ano A]"),
    ).toEqual([]);
    expect(componentesDoPedido("Atividade sobre o Dia da Consciência Negra")).toEqual([]);
    expect(componentesDoPedido("Carnaval: cultura e tradições do Brasil")).toEqual([]);
    expect(componentesDoPedido("o contexto histórico da época")).toEqual([]);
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

  it("texto só para a família não recebe a lista do ano", () => {
    const parecer = "Parecer descritivo do João, 3º ano: lê com fluência e participa das aulas";
    expect(soTextoParaFamilia(parecer)).toBe(true);
    expect(blocoBnccDoChat({ ultimaMensagem: parecer, pedidoDeDocumento: true })).toBe("");
    expect(
      soTextoParaFamilia("Relatório de desenvolvimento da aluna Maria, do 1º ano, para a família"),
    ).toBe(true);
    expect(soTextoParaFamilia("Bilhete para os pais sobre a reunião de sexta")).toBe(true);
  });

  it("parecer que pede a BNCC, ou que vem com plano ou atividade, recebe a lista", () => {
    for (const pedido of [
      "Parecer do 3º ano citando as habilidades da BNCC",
      "Plano de aula e bilhete para a família sobre frações, 4º ano",
      "Parecer descritivo com base na avaliação diagnóstica do 3º ano",
      "Relatório da feira de ciências do 5º ano",
    ]) {
      expect(soTextoParaFamilia(pedido), pedido).toBe(false);
      expect(
        blocoBnccDoChat({ ultimaMensagem: pedido, pedidoDeDocumento: true }),
        pedido,
      ).toContain("HABILIDADES OFICIAIS DA BNCC");
    }
  });

  it("código citado em um parecer continua recebendo o texto oficial", () => {
    const b = blocoBnccDoChat({
      ultimaMensagem: "Parecer do João, 3º ano. Ele já domina a EF03LP03.",
      pedidoDeDocumento: true,
    });
    expect(b).toContain("EF03LP03: Ler e escrever corretamente");
  });

  const codigosDoBloco = (b: string) =>
    [...b.matchAll(/^(E[FI]\d{2}[A-Z]{2}\d{2}):/gm)].map((m) => m[1]);
  const componentesDe = (cods: string[]) => new Set(cods.map((c) => c.slice(4, 6)));

  it("lista pequena vai inteira; lista grande vira seleção dentro do limite", () => {
    const mat4 = habilidadesDoAno("4º ano", ["Matemática"], 1000);
    expect(escolherHabilidades(mat4, "frações")).toEqual({ habs: mat4, parcial: false });

    for (let ano = 1; ano <= 9; ano++) {
      const todas = habilidadesDoAno(`${ano}º ano`, [], 1000);
      const { habs, parcial } = escolherHabilidades(todas, "Plano de aula sobre folclore");
      expect(parcial, `${ano}º ano`).toBe(true);
      expect(habs.length, `${ano}º ano`).toBeLessThanOrEqual(LISTA_MAX_ITENS);
      expect(habs.length, `${ano}º ano`).toBeGreaterThanOrEqual(15);
      const chars = habs.reduce((s, h) => s + h.codigo.length + h.descricao.length + 3, 0);
      expect(chars, `${ano}º ano`).toBeLessThanOrEqual(LISTA_MAX_CHARS);
      // Sem repetir habilidade.
      expect(new Set(habs.map((h) => h.codigo)).size).toBe(habs.length);
      // O bloco inteiro (com título e regra) cabe em cerca de 10 mil caracteres;
      // antes passava de 50 mil do 6º ao 9º ano.
      const bloco = blocoBnccDoChat({
        ultimaMensagem: `Plano de aula sobre folclore para o ${ano}º ano`,
        pedidoDeDocumento: true,
      });
      expect(bloco.length, `${ano}º ano`).toBeLessThan(10_000);
    }
  });

  it("sem componente no pedido, a seleção traz as habilidades do assunto primeiro", () => {
    const b = blocoBnccDoChat({
      ultimaMensagem: "Plano de aula sobre a Revolução Francesa para o 8º ano",
      pedidoDeDocumento: true,
    });
    expect(b).toContain("HABILIDADES OFICIAIS DA BNCC PARA 8º ANO — SELEÇÃO");
    expect(b).toContain("A lista é uma seleção do ano");
    expect(b).toContain("use SOMENTE códigos desta lista");
    const cods = codigosDoBloco(b);
    expect(cods[0]).toBe("EF08HI04");
    // Antes iam só Língua Portuguesa e Arte (as 140 primeiras do arquivo).
    for (const comp of ["HI", "LP", "MA", "CI", "GE", "AR"])
      expect(componentesDe(cods), comp).toContain(comp);
  });

  it("pedido que não usa palavras da BNCC recebe um pouco de cada componente", () => {
    const cods = codigosDoBloco(
      blocoBnccDoChat({
        ultimaMensagem:
          "Atividade sobre acolhimento da turma e sondagem diagnóstica do início do ano\n\n[Contexto: Turma: 3º ano (3º ano)]",
        pedidoDeDocumento: true,
      }),
    );
    expect(cods.length).toBe(LISTA_MAX_ITENS);
    for (const comp of ["LP", "MA", "CI", "GE", "HI", "AR", "EF", "ER"])
      expect(componentesDe(cods), comp).toContain(comp);
    // Língua Portuguesa entra com as três faixas: 1º ao 5º, 3º ao 5º e só do 3º ano.
    for (const grupo of ["EF15LP", "EF35LP", "EF03LP"])
      expect(
        cods.some((c) => c.startsWith(grupo)),
        grupo,
      ).toBe(true);
  });

  it("em Língua Portuguesa a seleção guarda as habilidades só daquele ano", () => {
    const b = blocoBnccDoChat({
      ultimaMensagem: "Atividade de ortografia para o 3º ano",
      pedidoDeDocumento: true,
    });
    expect(b).toContain("PARA 3º ANO (Língua Portuguesa) — SELEÇÃO");
    const cods = codigosDoBloco(b);
    // EF03LP01 a 03 são as de escrita de palavras (c/qu, g/gu, dígrafos).
    expect(cods).toEqual(expect.arrayContaining(["EF03LP01", "EF03LP02", "EF03LP03"]));
    expect(cods.every((c) => c.slice(4, 6) === "LP")).toBe(true);
  });

  it("palavra no plural acha a habilidade no singular (porcentagens)", () => {
    const todas = habilidadesDoAno("7º ano", [], 1000);
    const { habs } = escolherHabilidades(todas, "Lista de exercícios de porcentagens");
    expect(habs[0].descricao.toLowerCase()).toContain("porcentage");
  });

  it("pergunta sobre as habilidades de um componente recebe a lista inteira", () => {
    const b = blocoBnccDoChat({
      ultimaMensagem: "Quais são as habilidades de Língua Portuguesa do 3º ano?",
      pedidoDeDocumento: false,
    });
    expect(b).not.toContain("SELEÇÃO");
    expect(codigosDoBloco(b).length).toBe(77);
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
