import { describe, expect, it } from "vitest";
import { juntarValores } from "./juntar";

const reg = (id: string, body = id) => ({ id, body });
const juntar = (
  base: unknown,
  aparelho: unknown,
  conta: unknown,
  preferir: "aparelho" | "conta" = "aparelho",
) => juntarValores(base, aparelho, conta, { preferir });

describe("juntarValores · o que mudou de um lado só", () => {
  it("o que só mudou na conta vale", () => {
    const base = { lucas: "leu bem" };
    expect(juntar(base, { lucas: "leu bem" }, { lucas: "leu muito bem" })).toEqual({
      lucas: "leu muito bem",
    });
  });

  it("o que só mudou no aparelho vale", () => {
    const base = { lucas: "leu bem" };
    expect(juntar(base, { lucas: "leu sozinho" }, { lucas: "leu bem" }, "conta")).toEqual({
      lucas: "leu sozinho",
    });
  });

  it("aluno que só existe de um lado fica", () => {
    expect(juntar({}, { lucas: "a" }, { maria: "b" })).toEqual({ lucas: "a", maria: "b" });
  });

  it("apagado de um lado e não mexido do outro some", () => {
    const base = { lucas: "a", maria: "b" };
    expect(juntar(base, { lucas: "a" }, { lucas: "a", maria: "b" })).toEqual({ lucas: "a" });
    expect(juntar(base, { lucas: "a", maria: "b" }, { maria: "b" })).toEqual({ maria: "b" });
  });

  it("apagado de um lado e mudado do outro: fica o que mudou, para não perder dado", () => {
    const base = { lucas: "a" };
    expect(juntar(base, {}, { lucas: "a, com mais um trecho" })).toEqual({
      lucas: "a, com mais um trecho",
    });
    expect(juntar(base, { lucas: "outro texto" }, {})).toEqual({ lucas: "outro texto" });
  });
});

describe("juntarValores · os dois lados mudaram", () => {
  it("campos diferentes mudados em cada lado ficam os dois", () => {
    const base = { lucas: { perfil: "calmo", metas: "ler" } };
    const aparelho = { lucas: { perfil: "calmo e curioso", metas: "ler" } };
    const conta = { lucas: { perfil: "calmo", metas: "ler e escrever" } };
    expect(juntar(base, aparelho, conta)).toEqual({
      lucas: { perfil: "calmo e curioso", metas: "ler e escrever" },
    });
  });

  it("o mesmo campo mudado dos dois lados: vale o lado preferido", () => {
    const base = { lucas: { perfil: "calmo" } };
    const aparelho = { lucas: { perfil: "agitado" } };
    const conta = { lucas: { perfil: "tranquilo" } };
    expect(juntar(base, aparelho, conta, "aparelho")).toEqual({ lucas: { perfil: "agitado" } });
    expect(juntar(base, aparelho, conta, "conta")).toEqual({ lucas: { perfil: "tranquilo" } });
  });

  it("sem saber o que os dois tinham em comum, fica tudo o que existe em qualquer lado", () => {
    const aparelho = { lucas: [reg("r2"), reg("r1")], maria: [reg("m1")] };
    const conta = { lucas: [reg("r3"), reg("r1")], joao: [reg("j1")] };
    expect(juntar(undefined, aparelho, conta, "conta")).toEqual({
      lucas: [reg("r2"), reg("r3"), reg("r1")],
      maria: [reg("m1")],
      joao: [reg("j1")],
    });
  });
});

describe("juntarValores · listas de registros (reconhecidos pelo id)", () => {
  it("registros novos dos dois lados ficam todos: os daqui, depois os da conta, depois os antigos", () => {
    const base = [reg("antigo")];
    const aparelho = [reg("do computador"), reg("antigo")];
    const conta = [reg("do celular 2"), reg("do celular 1"), reg("antigo")];
    expect(juntar(base, aparelho, conta)).toEqual([
      reg("do computador"),
      reg("do celular 2"),
      reg("do celular 1"),
      reg("antigo"),
    ]);
  });

  it("em listas que crescem para baixo, os novos da conta vão para o fim", () => {
    const base = [reg("1"), reg("2")];
    expect(
      juntar(base, [reg("1"), reg("2"), reg("daqui")], [reg("1"), reg("2"), reg("de lá")]),
    ).toEqual([reg("1"), reg("2"), reg("daqui"), reg("de lá")]);
  });

  it("registro apagado de um lado e não mexido do outro some", () => {
    const base = [reg("a"), reg("b"), reg("c")];
    expect(juntar(base, [reg("a"), reg("c")], [reg("a"), reg("b"), reg("c")])).toEqual([
      reg("a"),
      reg("c"),
    ]);
    expect(juntar(base, [reg("a"), reg("b"), reg("c")], [reg("b"), reg("c")])).toEqual([
      reg("b"),
      reg("c"),
    ]);
  });

  it("registro corrigido de um lado só fica corrigido, e os novos do outro lado ficam", () => {
    const base = [reg("a", "leu bem")];
    const aparelho = [reg("novo"), reg("a", "leu bem")];
    const conta = [reg("a", "leu muito bem")];
    expect(juntar(base, aparelho, conta)).toEqual([reg("novo"), reg("a", "leu muito bem")]);
  });

  it("o mesmo registro corrigido dos dois lados: campos diferentes ficam os dois, o mesmo campo vale o preferido", () => {
    const base = [{ id: "a", body: "leu", cat: "ped" }];
    const aparelho = [{ id: "a", body: "leu sozinho", cat: "ped" }];
    const conta = [{ id: "a", body: "leu com ajuda", cat: "com" }];
    expect(juntar(base, aparelho, conta, "aparelho")).toEqual([
      { id: "a", body: "leu sozinho", cat: "com" },
    ]);
    expect(juntar(base, aparelho, conta, "conta")).toEqual([
      { id: "a", body: "leu com ajuda", cat: "com" },
    ]);
  });

  it("lista sem como reconhecer os itens vale inteira, do lado preferido", () => {
    const base = [{ texto: "a" }];
    const aparelho = [{ texto: "a" }, { texto: "b" }];
    const conta = [{ texto: "c" }, { texto: "a" }];
    expect(juntar(base, aparelho, conta, "aparelho")).toEqual(aparelho);
    expect(juntar(base, aparelho, conta, "conta")).toEqual(conta);
  });

  it("lista com dois itens de mesmo id vale inteira, para não sumir com nenhum", () => {
    const aparelho = [reg("a", "um"), reg("a", "dois")];
    const conta = [reg("a", "um"), reg("b")];
    expect(juntar([reg("a", "um")], aparelho, conta, "aparelho")).toEqual(aparelho);
  });

  it("marcações (lista de textos sem repetição) juntam o que foi marcado e desmarcado de cada lado", () => {
    const base = ["visual", "auditivo"];
    const aparelho = ["visual", "auditivo", "tátil"];
    const conta = ["visual"];
    expect(juntar(base, aparelho, conta)).toEqual(["visual", "tátil"]);
  });

  it("reconhece os itens do jeito que a tela pedir (ex.: o nome do eixo)", () => {
    const base = [
      { eixo: "Leitura", obs: "" },
      { eixo: "Escrita", obs: "" },
    ];
    const aparelho = [
      { eixo: "Leitura", obs: "lê sílabas" },
      { eixo: "Escrita", obs: "" },
    ];
    const conta = [
      { eixo: "Leitura", obs: "" },
      { eixo: "Escrita", obs: "escreve o nome" },
    ];
    const idDe = (item: unknown) => (item as { eixo?: string }).eixo;
    expect(juntarValores(base, aparelho, conta, { preferir: "aparelho", idDe })).toEqual([
      { eixo: "Leitura", obs: "lê sílabas" },
      { eixo: "Escrita", obs: "escreve o nome" },
    ]);
  });
});

describe("juntarValores · cuidados", () => {
  it("não altera os valores que recebeu", () => {
    const base = { lucas: [reg("a")] };
    const aparelho = { lucas: [reg("b"), reg("a")] };
    const conta = { lucas: [reg("c"), reg("a")] };
    const copia = JSON.stringify([base, aparelho, conta]);
    juntar(base, aparelho, conta);
    expect(JSON.stringify([base, aparelho, conta])).toBe(copia);
  });

  it("quando os dois lados já são iguais, devolve o do aparelho", () => {
    const aparelho = { lucas: [reg("a")] };
    expect(juntar({ lucas: [] }, aparelho, { lucas: [reg("a")] })).toBe(aparelho);
  });

  it("tipos diferentes dos dois lados (lista de um, objeto do outro): vale o preferido", () => {
    expect(juntar(undefined, { lucas: ["a"] }, { lucas: { a: 1 } }, "conta")).toEqual({
      lucas: { a: 1 },
    });
  });
});
