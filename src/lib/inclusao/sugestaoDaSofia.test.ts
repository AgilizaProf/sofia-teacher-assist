import { describe, expect, it } from "vitest";
import { situacaoDoPei, sugestaoDaSofiaParaOAluno } from "./sugestaoDaSofia";

const lucas = { nome: "Lucas Andrade", diag: "TEA", cid: "CID F84.0", proxima: null };

describe("situacaoDoPei: o que a Sofia fica sabendo sobre o PEI", () => {
  it("usa a mesma conta do aviso do topo da ficha (partes escritas pela professora)", () => {
    expect(situacaoDoPei(0, 8)).toBe("nao_criado");
    expect(situacaoDoPei(3, 8)).toBe("rascunho");
    expect(situacaoDoPei(8, 8)).toBe("completo");
  });

  it("PEI escrito com a Sofia conta como completo, com a ficha vazia ou pela metade", () => {
    expect(situacaoDoPei(0, 8, true)).toBe("completo");
    expect(situacaoDoPei(3, 8, true)).toBe("completo");
    expect(situacaoDoPei(0, 8, false)).toBe("nao_criado");
  });
});

describe("sugestaoDaSofiaParaOAluno: o recado da Sofia ao abrir a ficha", () => {
  it("com a anamnese completa e o PEI em construção, diz quantas partes do PEI faltam", () => {
    const s = sugestaoDaSofiaParaOAluno({
      ...lucas,
      eixosFeitos: 14,
      eixosTotal: 14,
      peiPartes: 3,
      peiTotal: 8,
    });
    expect(s.message).toBe(
      "Anamnese do(a) Lucas concluída. Faltam 5 partes do PEI — vamos formalizar agora?",
    );
    expect(s.actionLabel).toBe("Abrir PEI");
    expect(s.actionPrompt).toBe("Vamos preencher as partes restantes do PEI de Lucas Andrade.");
  });

  it("quando falta uma parte só do PEI, fala no singular", () => {
    const s = sugestaoDaSofiaParaOAluno({
      ...lucas,
      eixosFeitos: 14,
      eixosTotal: 14,
      peiPartes: 7,
      peiTotal: 8,
    });
    expect(s.message).toBe(
      "Anamnese do(a) Lucas concluída. Falta 1 parte do PEI — vamos formalizar agora?",
    );
  });

  it("com a anamnese e o PEI completos, oferece uma adaptação", () => {
    const s = sugestaoDaSofiaParaOAluno({
      ...lucas,
      eixosFeitos: 14,
      eixosTotal: 14,
      peiPartes: 8,
      peiTotal: 8,
    });
    expect(s.message).toBe(
      "Perfil do(a) Lucas está completo (Anamnese e PEI 8/8). Quer que eu gere uma adaptação para a próxima aula?",
    );
    expect(s.actionLabel).toBe("Sugerir adaptação");
    expect(s.actionPrompt).toBe("Adapte uma atividade para Lucas Andrade (TEA).");
  });

  it("com o PEI completo e a anamnese pela metade, pede para continuar a anamnese", () => {
    const s = sugestaoDaSofiaParaOAluno({
      ...lucas,
      eixosFeitos: 5,
      eixosTotal: 14,
      peiPartes: 8,
      peiTotal: 8,
    });
    expect(s.message).toBe(
      "PEI do(a) Lucas está pronto. Falta concluir a Anamnese (5/14) para refinar as adaptações. Continuamos?",
    );
    expect(s.actionLabel).toBe("Continuar Anamnese");
    expect(s.actionPrompt).toBe(
      "Vamos continuar a Anamnese de Lucas Andrade do ponto onde paramos.",
    );
  });

  it("aula chegando em até 3 horas passa na frente de tudo", () => {
    const s = sugestaoDaSofiaParaOAluno({
      ...lucas,
      proxima: { minutos_ate: 45, disciplina: "Matemática", bncc_codigo: "EF03MA09" },
      eixosFeitos: 14,
      eixosTotal: 14,
      peiPartes: 3,
      peiTotal: 8,
    });
    expect(s.message).toBe(
      "Tô vendo o perfil do(a) Lucas. Próxima aula em 45min (Matemática). Adapto agora?",
    );
    expect(s.actionLabel).toBe("Adaptar para Lucas");
    expect(s.actionPrompt).toBe(
      "Adapte a aula de Matemática (EF03MA09) para Lucas Andrade (TEA). Sugira 3 ajustes práticos com tempo estimado.",
    );
  });

  it("aula daqui a mais de 3 horas não muda o recado", () => {
    const s = sugestaoDaSofiaParaOAluno({
      ...lucas,
      proxima: { minutos_ate: 200, disciplina: "Matemática", bncc_codigo: null },
      eixosFeitos: 14,
      eixosTotal: 14,
      peiPartes: 8,
      peiTotal: 8,
    });
    expect(s.actionLabel).toBe("Sugerir adaptação");
  });

  it("com quatro eixos da anamnese e sem PEI, já oferece uma adaptação simples", () => {
    const s = sugestaoDaSofiaParaOAluno({
      ...lucas,
      eixosFeitos: 4,
      eixosTotal: 14,
      peiPartes: 0,
      peiTotal: 8,
    });
    expect(s.message).toBe(
      "Já dá pra eu sugerir uma adaptação simples pra próxima aula do(a) Lucas. Continuar Anamnese ou gerar adaptação agora?",
    );
    expect(s.actionLabel).toBe("Sugerir adaptação");
  });

  it("aluno novo: pede a anamnese", () => {
    const s = sugestaoDaSofiaParaOAluno({
      ...lucas,
      eixosFeitos: 0,
      eixosTotal: 0,
      peiPartes: 0,
      peiTotal: 8,
    });
    expect(s.message).toBe(
      "Tô vendo o perfil do(a) Lucas. TEA (CID F84.0) e apoio AEE/mediadora se houver já é boa base. Pra eu sugerir adaptações reais preciso da Anamnese — 8 minutos guiados. Topa?",
    );
    expect(s.actionLabel).toBe("Começar Anamnese");
    expect(s.actionPrompt).toBe("Vamos começar a Anamnese de Lucas Andrade, eixo por eixo.");
  });

  it("aluno novo sem diagnóstico nem CID informados", () => {
    const s = sugestaoDaSofiaParaOAluno({
      nome: "Bia Souza",
      diag: "",
      cid: "nao_informado",
      proxima: null,
      eixosFeitos: 0,
      eixosTotal: 0,
      peiPartes: 0,
      peiTotal: 8,
    });
    expect(s.message).toBe(
      "Tô vendo o perfil do(a) Bia. perfil singular e apoio AEE/mediadora se houver já é boa base. Pra eu sugerir adaptações reais preciso da Anamnese — 8 minutos guiados. Topa?",
    );
    expect(s.actionPrompt).toBe("Vamos começar a Anamnese de Bia Souza, eixo por eixo.");
  });
});
