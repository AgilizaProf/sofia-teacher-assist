// PDF do parecer no MESMO modelo que o app imprime (Pareceres > Exportar PDF,
// src/pages/Relatorios.tsx + src/lib/print/parecerPrintPlanejamento.ts):
// A4 com margem de 1 cm, borda preta fina, título centralizado "Parecer
// descritivo · Nome", bloco de identificação com linha em cima, seção
// "Parecer descritivo" com subtítulos (Evolução, Pedagógico, Comportamental,
// Sensorial, Família, Avanços, Desafios, Encaminhamentos, Comunicação à
// família), nota "Gerado a partir de registros", três assinaturas e rodapé.
// Corpo em Arial 12px (Helvetica 9pt aqui), justificado. Mudou lá, mude aqui.
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "https://esm.sh/pdf-lib@1.17.1";
import { quebrarLinhas, textoParaPdf } from "./texto-pdf.ts";

export type ParecerEstruturado = {
  titulo?: string;
  texto?: string;
  evolucao?: string;
  resumo?: string;
  campos?: Array<{ campo: string; texto: string }>;
  pedagogico?: string;
  comportamental?: string;
  sensorial?: string;
  familia?: string;
  avancos?: string[];
  desafios?: string[];
  encaminhamentos?: string[];
  comunicacao_familias?: string;
  formato?: "topicos" | "texto";
};

export type IdentificacaoDoParecer = {
  aluno: string;
  turma?: string | null;
  escola?: string | null;
  periodo?: string | null;
  professor?: string | null;
  pcd?: string | null;
  observacoes?: string | null;
  infantil?: boolean;
};

const PX = 0.75; // 1px de CSS = 0,75 pt
const A4: [number, number] = [595.28, 841.89];
const MARGEM = 28.35; // @page margin 1cm
const RECUO = 28.35; // padding 1cm dentro da borda (impressão)
const PRETO = rgb(0, 0, 0);
const CINZA = rgb(0.27, 0.27, 0.27);

export async function pdfDoParecer(
  id: IdentificacaoDoParecer,
  p: ParecerEstruturado,
  dataStr: string,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  const [L, A] = A4;
  const x0 = MARGEM + RECUO;
  const larg = L - 2 * (MARGEM + RECUO);
  const yTopo = A - MARGEM - RECUO;
  const yFim = MARGEM + RECUO;

  let pagina!: PDFPage;
  let y = 0;
  const novaPagina = () => {
    pagina = doc.addPage(A4);
    pagina.drawRectangle({
      x: MARGEM,
      y: MARGEM,
      width: L - 2 * MARGEM,
      height: A - 2 * MARGEM,
      borderColor: PRETO,
      borderWidth: 0.75,
    });
    y = yTopo;
  };
  novaPagina();
  const garantir = (altura: number) => {
    if (y - altura < yFim) novaPagina();
  };
  const linhaHorizontal = () => {
    pagina.drawLine({
      start: { x: x0, y },
      end: { x: x0 + larg, y },
      thickness: 0.75,
      color: PRETO,
    });
  };

  // Parágrafo justificado (a última linha fica alinhada à esquerda).
  const paragrafo = (
    t: string,
    opts: {
      fonte?: PDFFont;
      tam?: number;
      recuo?: number;
      justificar?: boolean;
      cor?: ReturnType<typeof rgb>;
      depois?: number;
      centro?: boolean;
      /** Começo em negrito, como "<b>Resumo:</b> ..." no app. */
      rotulo?: string;
    } = {},
  ) => {
    const fonte = opts.fonte ?? f;
    const negritas = opts.rotulo ? textoParaPdf(opts.rotulo).split(" ").length : 0;
    if (opts.rotulo) t = `${opts.rotulo} ${t}`;
    const tam = opts.tam ?? 12 * PX;
    const recuo = opts.recuo ?? 0;
    const w = larg - recuo;
    const alt = tam * 1.45;
    const linhas = quebrarLinhas(textoParaPdf(t), (l) => fonte.widthOfTextAtSize(l, tam) <= w);
    linhas.forEach((linha, i) => {
      garantir(alt);
      const base = y - tam;
      const palavras = linha.split(" ");
      const ultima = i === linhas.length - 1;
      if (opts.centro) {
        const lw = fonte.widthOfTextAtSize(linha, tam);
        pagina.drawText(linha, {
          x: x0 + (larg - lw) / 2,
          y: base,
          size: tam,
          font: fonte,
          color: opts.cor ?? PRETO,
        });
      } else {
        const fonteDe = (k: number) => (i === 0 && k < negritas ? b : fonte);
        const larguras = palavras.map((p, k) => fonteDe(k).widthOfTextAtSize(p, tam));
        const justifica = opts.justificar !== false && !ultima && palavras.length > 1;
        const espaco = justifica
          ? (w - larguras.reduce((s, x) => s + x, 0)) / (palavras.length - 1)
          : fonte.widthOfTextAtSize(" ", tam);
        let x = x0 + recuo;
        palavras.forEach((p, k) => {
          pagina.drawText(p, { x, y: base, size: tam, font: fonteDe(k), color: opts.cor ?? PRETO });
          x += larguras[k] + espaco;
        });
      }
      y -= alt;
    });
    y -= opts.depois ?? 6 * PX;
  };

  // "Rótulo: valor" (rótulo em negrito), como o bloco de identificação do app.
  const campo = (rotulo: string, valor: string) => {
    const tam = 12 * PX;
    const r = `${textoParaPdf(rotulo)}: `;
    const rw = b.widthOfTextAtSize(r, tam);
    const linhas = quebrarLinhas(
      textoParaPdf(valor),
      (l) => f.widthOfTextAtSize(l, tam) <= larg - rw,
    );
    linhas.forEach((linha, i) => {
      garantir(tam * 1.45);
      if (i === 0) pagina.drawText(r, { x: x0, y: y - tam, size: tam, font: b, color: PRETO });
      pagina.drawText(linha, { x: x0 + rw, y: y - tam, size: tam, font: f, color: PRETO });
      y -= tam * 1.45;
    });
    y -= 2 * PX;
  };

  const secao = (titulo: string) => {
    y -= 6 * PX; // com os 6px depois do parágrafo: 12px, como no app
    garantir(40);
    linhaHorizontal();
    y -= 10 * PX;
    paragrafo(titulo, { fonte: b, tam: 13 * PX, justificar: false, depois: 6 * PX });
  };
  const subtitulo = (t: string) => {
    y -= 4 * PX; // com os 6px depois do parágrafo: 10px, como no app
    garantir(30);
    paragrafo(t, { fonte: b, tam: 12 * PX, justificar: false, depois: 2 * PX });
  };
  const lista = (itens?: string[]) => {
    for (const item of itens ?? []) {
      const tam = 12 * PX;
      garantir(tam * 1.45);
      pagina.drawText("•", { x: x0 + 6, y: y - tam, size: tam, font: f, color: PRETO });
      paragrafo(item, { recuo: 18 * PX, depois: 2 * PX });
    }
    y -= 6 * PX;
  };

  // Título
  paragrafo(`Parecer descritivo · ${id.aluno}`, {
    fonte: b,
    tam: 28 * PX,
    centro: true,
    depois: 0,
  });

  // Identificação
  const campos: Array<[string, string]> = [];
  campos.push(["Estudante", id.aluno]);
  if (id.turma) campos.push(["Turma", id.turma]);
  if (id.escola) campos.push(["Escola", id.escola]);
  if (id.periodo) campos.push(["Período avaliado", id.periodo]);
  if (id.professor) campos.push(["Professor(a)", id.professor]);
  if (id.pcd) campos.push(["PCD", id.pcd]);
  y -= 8 * PX;
  linhaHorizontal();
  y -= 10 * PX;
  for (const [r, v] of campos) campo(r, v);

  if (id.observacoes?.trim()) {
    secao("Observações");
    paragrafo(id.observacoes);
  }

  secao("Parecer descritivo");
  // Texto corrido: só os parágrafos, justificados (como o app imprime).
  if ((p.formato === "texto" && p.texto) || (p.texto && !p.pedagogico && !p.resumo)) {
    for (const par of p.texto
      .split(/\n+/)
      .map((x) => x.trim())
      .filter(Boolean))
      paragrafo(par, { depois: 8 });
  } else {
    if (p.evolucao) {
      subtitulo("Evolução no período");
      paragrafo(p.evolucao);
    }
    if (p.resumo) {
      // "Resumo:" em negrito no começo do parágrafo, como no app.
      paragrafo(p.resumo, { rotulo: "Resumo:" });
    }
    for (const c of p.campos ?? []) {
      subtitulo(c.campo);
      paragrafo(c.texto);
    }
    const blocos: Array<[string, string | undefined]> = [
      ["Pedagógico", p.pedagogico],
      ["Comportamental", p.comportamental],
      ["Sensorial", p.sensorial],
      ["Família", p.familia],
    ];
    for (const [t, v] of blocos) {
      if (!v) continue;
      subtitulo(t);
      paragrafo(v);
    }
    if (p.avancos?.length) {
      subtitulo("Avanços");
      lista(p.avancos);
    }
    if (p.desafios?.length) {
      subtitulo("Desafios");
      lista(p.desafios);
    }
    if (p.encaminhamentos?.length) {
      subtitulo("Encaminhamentos");
      lista(p.encaminhamentos);
    }
    if (p.comunicacao_familias) {
      subtitulo("Comunicação à família");
      paragrafo(p.comunicacao_familias);
    }
    // Nota no quadro com borda, como no app.
    const nota = `Gerado a partir de registros · sem invenção de fatos · estruturado ${id.infantil ? "pelos campos de experiência da BNCC" : "pela BNCC"} · revisado pela professora.`;
    const tam = 10 * PX;
    const linhas = quebrarLinhas(
      textoParaPdf(nota),
      (l) => f.widthOfTextAtSize(l, tam) <= larg - 20 * PX,
    );
    const altura = linhas.length * tam * 1.4 + 14 * PX;
    y -= 14 * PX;
    garantir(altura);
    pagina.drawRectangle({
      x: x0,
      y: y - altura,
      width: larg,
      height: altura,
      borderColor: rgb(0.33, 0.33, 0.33),
      borderWidth: 0.75,
    });
    let yy = y - 7 * PX - tam;
    for (const l of linhas) {
      pagina.drawText(l, { x: x0 + 10 * PX, y: yy, size: tam, font: f, color: rgb(0.2, 0.2, 0.2) });
      yy -= tam * 1.4;
    }
    y -= altura;
  }

  // Assinaturas (três colunas) e rodapé.
  y -= 28 * PX;
  garantir(60);
  const col = (larg - 2 * 18 * PX) / 3;
  const assinaturas = [
    ["Professor(a) responsável", id.professor ?? ""],
    ["Coordenação pedagógica", ""],
    ["Família / Responsável", ""],
  ];
  const tamS = 11 * PX;
  assinaturas.forEach(([t, n], i) => {
    const cx = x0 + i * (col + 18 * PX);
    pagina.drawLine({
      start: { x: cx, y },
      end: { x: cx + col, y },
      thickness: 0.75,
      color: PRETO,
    });
    [t, n].filter(Boolean).forEach((linha, k) => {
      const tx = textoParaPdf(linha);
      const lw = f.widthOfTextAtSize(tx, tamS);
      pagina.drawText(tx, {
        x: cx + (col - lw) / 2,
        y: y - 6 * PX - tamS - k * tamS * 1.4,
        size: tamS,
        font: f,
        color: PRETO,
      });
    });
  });
  y -= 6 * PX + tamS * 2.8 + 18 * PX;
  garantir(20);
  linhaHorizontal();
  y -= 8 * PX;
  paragrafo(`Documento gerado em ${dataStr} · Sofia · Pareceres descritivos`, {
    tam: 10 * PX,
    centro: true,
    cor: CINZA,
  });

  doc.setTitle(`Parecer · ${textoParaPdf(id.aluno)}`);
  return await doc.save();
}
