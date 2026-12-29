import { describe, it, expect } from "vitest";
import { semBlocoContexto } from "./sofia/textoVisivel";
import { PEDIDO_PRONTO, mesEmBrasilia, pedidoDaSugestao, sugestoesDoMes } from "./sugestoesDoMes";

describe("sugestões do mês no primeiro acesso", () => {
  it("todo mês e toda etapa têm três sugestões diferentes", () => {
    for (let mes = 0; mes < 12; mes++) {
      for (const etapa of [
        "",
        "ed_infantil",
        "anos_iniciais",
        "anos_finais",
        "ensino_medio",
        "eja",
      ]) {
        const l = sugestoesDoMes(mes, etapa);
        expect(l).toHaveLength(3);
        expect(new Set(l.map((x) => x.tema)).size).toBe(3);
        for (const x of l) {
          expect(x.titulo.length).toBeGreaterThan(2);
          expect(x.titulo.length).toBeLessThanOrEqual(30);
        }
      }
    }
  });

  it("muda conforme a etapa", () => {
    expect(sugestoesDoMes(1, "ed_infantil")[0].titulo).toBe("Semana de adaptação");
    expect(sugestoesDoMes(1, "anos_iniciais")[0].titulo).toBe("Acolhimento e sondagem");
    expect(sugestoesDoMes(9, "ensino_medio")[0].titulo).toBe("ECA e direitos");
  });

  it("usa o mês de Brasília", () => {
    // 1º de março, 01h UTC = ainda 28 de fevereiro em Brasília.
    expect(mesEmBrasilia(new Date("2027-03-01T01:00:00Z"))).toBe(1);
    expect(mesEmBrasilia(new Date("2026-12-21T20:00:00Z"))).toBe(11);
  });

  it("com a turma do cadastro, pede a atividade pronta sem perguntas", () => {
    const p = pedidoDaSugestao("alimentação saudável", "2º ano B", "2º ano");
    expect(p.texto).toBe("Atividade sobre alimentação saudável");
    expect(p.envio).toBe(
      `Atividade sobre alimentação saudável\n\n[Contexto: Turma: 2º ano B (2º ano) · ${PEDIDO_PRONTO}]`,
    );
    // A professora vê só o pedido: o aviso fica dentro do bloco escondido.
    expect(semBlocoContexto(p.envio)).toBe(p.texto);
  });

  it("sem turma, manda só o pedido (a Sofia ainda precisa saber o ano)", () => {
    expect(pedidoDaSugestao("Carnaval", "", "")).toEqual({
      texto: "Atividade sobre Carnaval",
      envio: "Atividade sobre Carnaval",
    });
    expect(pedidoDaSugestao("Carnaval", "  ", "3º ano").envio).toBe("Atividade sobre Carnaval");
  });

  it("colchetes no nome da turma não deixam o aviso aparecer na conversa", () => {
    const p = pedidoDaSugestao("Carnaval", "3º [manhã]", "3º ano");
    expect(p.envio).toContain("Turma: 3º manhã (3º ano)");
    expect(semBlocoContexto(p.envio)).toBe("Atividade sobre Carnaval");
  });
});
