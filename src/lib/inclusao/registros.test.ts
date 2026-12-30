import { describe, expect, it } from "vitest";
import { corrigirRegistro, excluirRegistro, veioDoWhatsapp } from "./registros";

const registro = (id: string, body: string) => ({
  id,
  when: "10/12/2026 · 10:00",
  who: "Você",
  cat: "ped",
  body,
});

const todos = () => ({
  lucas: [registro("r_2", "Leu três palavras."), registro("r_1", "Chegou agitado.")],
  maria: [registro("r_1", "Fez a atividade com apoio.")],
});

describe("corrigir e excluir registros da ficha", () => {
  it("corrigir troca só o texto daquele registro, sem mexer na data nem na ordem", () => {
    const depois = corrigirRegistro(todos(), "lucas", "r_1", "  Chegou tranquilo.  ");
    expect(depois.lucas).toEqual([
      registro("r_2", "Leu três palavras."),
      registro("r_1", "Chegou tranquilo."),
    ]);
  });

  it("corrigir o registro de um aluno não mexe no registro de mesmo número de outro aluno", () => {
    const depois = corrigirRegistro(todos(), "lucas", "r_1", "Chegou tranquilo.");
    expect(depois.maria).toEqual(todos().maria);
  });

  it("correção sem texto não vale: o registro fica como estava", () => {
    expect(corrigirRegistro(todos(), "lucas", "r_1", "   ")).toEqual(todos());
  });

  it("excluir tira só aquele registro daquele aluno", () => {
    const depois = excluirRegistro(todos(), "lucas", "r_2");
    expect(depois.lucas).toEqual([registro("r_1", "Chegou agitado.")]);
    expect(depois.maria).toEqual(todos().maria);
  });

  it("registro ou aluno que não existe: nada muda", () => {
    expect(corrigirRegistro(todos(), "lucas", "r_9", "Outro texto.")).toEqual(todos());
    expect(excluirRegistro(todos(), "lucas", "r_9")).toEqual(todos());
    expect(corrigirRegistro(todos(), "rafael", "r_1", "Outro texto.")).toEqual(todos());
    expect(excluirRegistro(todos(), "rafael", "r_1")).toEqual(todos());
  });

  it("não altera a lista que recebeu", () => {
    const antes = todos();
    corrigirRegistro(antes, "lucas", "r_1", "Chegou tranquilo.");
    excluirRegistro(antes, "lucas", "r_2");
    expect(antes).toEqual(todos());
  });

  it("sabe qual registro veio pelo WhatsApp (esse não é corrigido aqui)", () => {
    expect(veioDoWhatsapp({ id: "wa:123" })).toBe(true);
    expect(veioDoWhatsapp({ id: "r_1765000000000_ped_0" })).toBe(false);
  });
});
