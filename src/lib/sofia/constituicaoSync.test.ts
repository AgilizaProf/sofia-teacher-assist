import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import * as app from "../sofia-constitution";
import * as servidor from "../../../supabase/functions/_shared/sofia-constitution";

describe("Constituição da Sofia: app e edge functions iguais (N10)", () => {
  it("mesma versão e mesmo texto", () => {
    expect(servidor.SOFIA_CONSTITUTION_VERSION).toBe(app.SOFIA_CONSTITUTION_VERSION);
    expect(servidor.SOFIA_CONSTITUTION).toBe(app.SOFIA_CONSTITUTION);
  });

  it("tem 14 princípios numerados", () => {
    const nums = [...app.SOFIA_CONSTITUTION.matchAll(/^(\d{1,2})\. PRINCÍPIO/gm)].map((m) =>
      Number(m[1]),
    );
    expect(nums).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(app.SOFIA_CONSTITUTION).toContain("Aplique os 14 princípios");
  });

  it("transparência: documentos formais com bloco, textos para a família sem fontes internas", () => {
    const c = app.SOFIA_CONSTITUTION;
    expect(c).not.toMatch(/toda saída cita/i);
    expect(c).toContain("NÃO levam o bloco e NÃO citam fontes internas");
    expect(c).toContain("No texto final para a família, escreve direto sobre a criança");
  });

  it("regra de LaTeX e de códigos BNCC chegam às edge functions", () => {
    const out = servidor.withConstitution("Gere o parecer.");
    expect(out).toContain("NUNCA use LaTeX");
    expect(out).toContain("(confira o código na BNCC)");
    expect(out).toContain("Constituição v1.3");
  });

  it("mapa do app cita Diário de bordo, Trilhas, Questões, Minha Biblioteca e Para confirmar", () => {
    const p = app.buildSofiaPrompt("teste");
    for (const t of [
      "Diário de bordo",
      "Trilhas semestrais",
      'QUESTÕES ("/questoes"',
      'MINHA BIBLIOTECA ("/biblioteca"',
      'PARA CONFIRMAR ("/confirmar"',
      "AINDA NÃO está ligado",
    ]) {
      expect(p).toContain(t);
    }
    expect(p).not.toContain("📌 SIMULADOS");
  });

  it("regras do chat medidas com a IA: atividade sem pergunta, oferta que combina, rubrica enxuta", () => {
    const p = app.buildSofiaPrompt("teste");
    for (const t of [
      "Atividade com tema e ano (ou turma) informados: entregue na hora, sem perguntar",
      "Sem próxima ação óbvia, termine sem oferta",
      "Sem aluno PCD cadastrado, só UMA linha geral",
      "cada célula com no máximo 10 palavras",
      "Rubrica: primeiro UMA linha com a habilidade BNCC avaliada",
      "avaliação e o bloco final.",
      'no formato "| Critério | Ótimo |" com o separador "|---|---|"',
    ]) {
      expect(p).toContain(t);
    }
    // O exemplo antigo era repetido até onde não fazia sentido (rubrica "para imprimir").
    expect(p).not.toContain("Quer que eu transforme em atividade para imprimir?");
  });

  it("regras da segunda medição: atividade é folha do estudante, documento sem abertura, bloco final inteiro", () => {
    const p = app.buildSofiaPrompt("teste");
    for (const t of [
      "é a folha do(a) estudante, não um plano de aula",
      '"Gabarito" com a resposta escrita de cada questão, uma linha por questão',
      "em vez de questões, uma proposta prática",
      "Documento começa pelo título, sem saudação nem frase de abertura",
      "você não cadastra nem altera nada no app",
      "sem lista por tipo de deficiência",
      "Nada depois da tabela: nem lista de habilidades, nem observações",
      "curtas e sempre completas (nunca só o emoji)",
    ]) {
      expect(p).toContain(t);
    }
    // O bloco final tem um nome só nas regras e as quatro linhas, nesta ordem.
    expect(p).not.toContain("bloco de transparência");
    expect(p).not.toContain("bloco final (📎)");
    const ordem = ["📎 Fontes:", "🎯 Habilidades BNCC:", "📚 Apoio teórico:", "⚖️ Base legal:"].map(
      (t) => p.indexOf(t),
    );
    expect(ordem.every((i) => i > 0)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
  });

  it("regras da terceira medição: figura descrita em palavras, gabarito preenchido, uma linha por parte", () => {
    const p = app.buildSofiaPrompt("teste");
    for (const t of [
      // A folha de frações veio com "[Espaço para imagens…]" no lugar de duas questões e do gabarito.
      "Você NÃO gera imagens",
      "descreva a figura no enunciado",
      "Nunca deixe espaço reservado entre colchetes no lugar de figura ou de resposta",
      "em questão de desenhar, o que o desenho deve mostrar",
      // Plano e atividade prática cresceram: passos com subitens, duas habilidades com descrição.
      "Cada parte em UMA linha, sem subitens",
      "até 5 passos de uma linha cada (sem subitens)",
      "uma linha com o que observar",
      "só a principal (outra, só se o documento tratar de dois temas)",
      // "Autores ligados ao tema" trouxe divulgadores científicos, fora da lista do princípio 5.
      "📚 Apoio teórico: [1-2 autores da lista do princípio 5]",
    ]) {
      expect(p).toContain(t);
    }
    expect(p).not.toContain("autores ligados ao tema");
    expect(p).not.toContain("Cada parte em uma ou duas linhas");
    expect(p).not.toContain("a principal (no máximo 2)");
    // O exemplo de figura descrita usa fração unitária, como pede a habilidade do 4º ano (EF04MA09).
    expect(p).toContain("dividido em 4 partes iguais e 1 foi pintada");
  });

  it("mapa do app manda cadastrar aluno onde o botão existe de verdade", () => {
    const p = app.buildSofiaPrompt("teste");
    expect(p).toContain('O botão "Cadastrar aluno" fica aqui');
    expect(p).toContain("os alunos são cadastrados em Pareceres ou em Inclusão, não aqui");
    expect(p).toContain("não existe menu lateral");
    expect(p).not.toContain("TURMAS E ALUNOS (cadastro, edição e exclusão ficam aqui)");
    // Se a tela mudar de nome, o mapa precisa mudar junto.
    const tela = (arquivo: string) => readFileSync(arquivo, "utf8");
    expect(tela("src/pages/Relatorios.tsx")).toContain("<b>Cadastrar aluno</b>");
    expect(tela("src/pages/Inclusao.tsx")).toContain("Cadastrar aluno</button>");
    expect(tela("src/components/settings/TurmasCard.tsx")).toContain("Escolas e turmas");
  });
});
