import { describe, expect, it } from "vitest";
import {
  lerChave,
  ordenarVideos,
  pedeVideo,
  videoCabeNaConversa,
  videosDaConversa,
} from "./catalogo";

describe("vídeos: o caminho no R2 vira ano, disciplina, tipo e título", () => {
  it("ano / disciplina / arquivo", () => {
    const v = lerChave("5º ano/Ciências/O ciclo da água.mp4", 10);
    expect(v).toMatchObject({
      ano: "5º ano",
      disciplina: "Ciências",
      titulo: "O ciclo da água",
      tipo: "documentario",
      tamanho: 10,
    });
  });
  it("pasta de tipo entre a disciplina e o arquivo", () => {
    const d = lerChave("3º ano/História/Documentários/01 - Os povos indígenas.mp4");
    expect(d).toMatchObject({
      ano: "3º ano",
      disciplina: "História",
      tipo: "documentario",
      titulo: "Os povos indígenas",
    });
    const a = lerChave("3º ano/Matemática/Aulas no quadro/02_Frações_equivalentes.mp4");
    expect(a).toMatchObject({
      disciplina: "Matemática",
      tipo: "aula",
      titulo: "Frações equivalentes",
    });
  });
  it("documentário com nome de arquivo (snake_case) e aula no quadro da pasta do Pedro", () => {
    expect(lerChave("4º ano/História/historia_4ano_chegada.mp4")).toMatchObject({
      ano: "4º ano",
      disciplina: "História",
      titulo: "Chegada",
      tipo: "documentario",
    });
    expect(lerChave("5º ano/Ciências/ciencias_5ano_caminho_agua.mp4").titulo).toBe("Caminho agua");
    expect(
      lerChave("4º ano/Matemática/Aulas no quadro/Divisão na chave, passo a passo.mp4"),
    ).toMatchObject({
      disciplina: "Matemática",
      tipo: "aula",
      titulo: "Divisão na chave, passo a passo",
    });
  });
  it("tipo no nome do arquivo", () => {
    expect(lerChave("1º ano/Português/Aula no quadro - Alfabeto.mp4").tipo).toBe("aula");
  });
  it("ordena Infantil, 1º, 2º... 10º", () => {
    const l = ordenarVideos(
      [
        "10º ano/Geografia/a.mp4",
        "2º ano/Arte/b.mp4",
        "Educação Infantil/Linguagem/c.mp4",
        "1º ano/Arte/d.mp4",
      ].map((c) => lerChave(c)),
    );
    expect(l.map((v) => v.ano)).toEqual(["Educação Infantil", "1º ano", "2º ano", "10º ano"]);
  });
});

import { buscarVideos } from "./catalogo";

describe("busca de vídeos no chat", () => {
  const lista = [
    "3º ano/Ciências/Documentários/O ciclo da água.mp4",
    "5º ano/Ciências/Documentários/O ciclo da água nas cidades.mp4",
    "2º ano/Matemática/Aulas no quadro/Frações equivalentes.mp4",
    "4º ano/História/Documentários/Os povos indígenas.mp4",
  ].map((c) => lerChave(c));

  it("acha pelo assunto, sem acento e no plural", () => {
    expect(buscarVideos(lista, "quero um vídeo sobre fração").map((v) => v.titulo)).toEqual([
      "Frações equivalentes",
    ]);
    expect(buscarVideos(lista, "povo indigena").map((v) => v.titulo)).toEqual([
      "Os povos indígenas",
    ]);
  });
  it("põe primeiro o do ano pedido", () => {
    expect(buscarVideos(lista, "ciclo da água para o 5º ano")[0].titulo).toBe(
      "O ciclo da água nas cidades",
    );
  });
  it("não acha nada quando o assunto não aparece", () => {
    expect(buscarVideos(lista, "bom dia Sofia")).toEqual([]);
    expect(buscarVideos(lista, "parecer do Heitor")).toEqual([]);
  });
});

import { videosDoConteudo } from "./catalogo";

describe("vídeos do conteúdo em Atividades prontas", () => {
  const vs = [
    "3º ano/Matemática/Aulas no quadro/Adição com vai um.mp4",
    "3º ano/Matemática/matematica_3ano_litros_quilos.mp4",
    "4º ano/Matemática/Aulas no quadro/Frações – ler, escrever e comparar.mp4",
    "3º ano/Ciências/ciencias_3ano_ovo_sapo.mp4",
    "Apresentação/Cadernos e simulados AgilizaProf.mp4",
  ].map((c) => lerChave(c));

  it("busca pelo assunto dentro do ano e da disciplina escolhidos", () => {
    expect(videosDoConteudo(vs, { texto: "frações" }).map((v) => v.titulo)).toEqual([
      "Frações – ler, escrever e comparar",
    ]);
    expect(videosDoConteudo(vs, { texto: "frações", ano: "3º ano" })).toEqual([]);
  });

  it("sem texto, mostra os do ano e da disciplina", () => {
    expect(videosDoConteudo(vs, { ano: "3º ano", disciplina: "Matemática" })).toHaveLength(2);
    expect(videosDoConteudo(vs, {})).toEqual([]);
  });

  it("entende 'Matemática 3º ano' e deixa de fora a apresentação", () => {
    const r = videosDoConteudo(vs, { texto: "Matemática 3º ano" });
    expect(r).toHaveLength(2);
    expect(r.every((v) => v.ano === "3º ano" && v.disciplina === "Matemática")).toBe(true);
    expect(videosDoConteudo(vs, { texto: "Cadernos" })).toEqual([]);
  });
});

describe("vídeos no chat (estrito)", () => {
  const vs = [
    "3º ano/Matemática/Aulas no quadro/Adição com vai um.mp4",
    "4º ano/Matemática/Aulas no quadro/Frações – ler, escrever e comparar.mp4",
  ].map((c) => lerChave(c));
  it("só o ano ou a disciplina não traz vídeos; o assunto traz", () => {
    expect(
      videosDoConteudo(vs, { texto: "planejamento do 3º ano de matemática", estrito: true }),
    ).toEqual([]);
    expect(videosDoConteudo(vs, { texto: "aula de frações", estrito: true })).toHaveLength(1);
  });
});

describe("vídeos na conversa com a Sofia", () => {
  const videos = [
    lerChave("5º ano/Ciências/ciencias_5ano_caminho_agua.mp4"),
    lerChave("3º ano/Matemática/Aulas no quadro/Frações equivalentes.mp4"),
    lerChave("3º ano/Matemática/Aulas no quadro/Multiplicação por 2.mp4"),
  ];
  it("reconhece o pedido de vídeo", () => {
    expect(pedeVideo("Tem vídeo de frações?")).toBe(true);
    expect(pedeVideo("me manda o documentário da água")).toBe(true);
    expect(pedeVideo("quero uma videoaula de multiplicação")).toBe(true);
    expect(pedeVideo("atividade de frações 3º ano")).toBe(false);
  });
  it("acha o vídeo nosso pelo assunto, mesmo com 'nosso' e 'manda' no pedido", () => {
    const r = videosDaConversa(videos, "Sofia, manda o vídeo nosso de frações");
    expect(r.peloAssunto).toBe(true);
    expect(r.videos.map((v) => v.titulo)).toEqual(["Frações equivalentes"]);
  });
  it("pediu vídeo sem assunto que combine: os do ano e da disciplina", () => {
    const r = videosDaConversa(videos, "quero um vídeo de matemática do 3º ano sobre geometria");
    expect(r.peloAssunto).toBe(false);
    expect(r.videos).toHaveLength(2);
  });
  it("sem pedir vídeo, só pelo assunto", () => {
    expect(videosDaConversa(videos, "plano de aula de matemática 3º ano").videos).toEqual([]);
  });
});

describe("vídeo só em atividade e planejamento", () => {
  it("aparece em atividade, plano de aula e pedido de vídeo", () => {
    expect(videoCabeNaConversa("atividade sobre o ciclo da água 5º ano")).toBe(true);
    expect(videoCabeNaConversa("plano de aula de frações")).toBe(true);
    expect(videoCabeNaConversa("planejamento da semana sobre os indígenas")).toBe(true);
    expect(videoCabeNaConversa("tem vídeo do sistema solar?")).toBe(true);
  });
  it("não aparece em parecer, PEI, relatório ou bilhete", () => {
    expect(videoCabeNaConversa("parecer do João sobre frações")).toBe(false);
    expect(videoCabeNaConversa("PEI da Maria, atividades de leitura")).toBe(false);
    expect(videoCabeNaConversa("relatório da turma no ciclo da água")).toBe(false);
    expect(videoCabeNaConversa("bilhete para os pais sobre a aula de ciências")).toBe(false);
    expect(videoCabeNaConversa("o que é o ciclo da água?")).toBe(false);
  });
});
