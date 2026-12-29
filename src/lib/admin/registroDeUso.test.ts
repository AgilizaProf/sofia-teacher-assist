import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { nomeAjuste, nomeAlvo } from "./nomesUso";
import {
  ajusteDoClique,
  alvoDeRota,
  alvoDoClique,
  detalhesDaSaida,
  detalhesDoPedido,
  eventosDoClique,
  parteRepetida,
} from "./registroDeUso";

describe("registro de uso das telas", () => {
  it("a mesma parte da tela, aberta de novo em seguida, conta uma vez só", () => {
    const antes = { parte: "planejar.m1", em: 10_000 };
    expect(parteRepetida(antes, "planejar.m1", 10_400)).toBe(true);
    expect(parteRepetida(antes, "planejar.m1", 11_999)).toBe(true);
  });

  it("outra parte, ou a mesma depois de um tempo, conta de novo", () => {
    const antes = { parte: "planejar.m1", em: 10_000 };
    expect(parteRepetida(antes, "planejar.m4", 10_400)).toBe(false);
    expect(parteRepetida(antes, "planejar.m1", 12_000)).toBe(false);
    expect(parteRepetida(null, "planejar.m1", 10_000)).toBe(false);
  });

  it("do pedido à Sofia, vai o nome da ferramenta, se deu certo, o motivo e o tempo", () => {
    expect(detalhesDoPedido({ ferramenta: "parecer", ok: true, ms: 4200 })).toEqual({
      ferramenta: "parecer",
      ok: true,
      ms: 4200,
    });
    expect(
      detalhesDoPedido({ ferramenta: "parecer", ok: false, erro: "sem_creditos", ms: 310 }),
    ).toEqual({ ferramenta: "parecer", ok: false, erro: "sem_creditos", ms: 310 });
  });
});

describe("saídas: o que a pessoa leva do app", () => {
  it("vai o formato e o documento, com os códigos do catálogo", () => {
    expect(detalhesDaSaida("word", "parecer")).toEqual({ formato: "word", o_que: "parecer" });
    expect(detalhesDaSaida("impressao", "plano_de_aula")).toEqual({
      formato: "impressao",
      o_que: "plano_de_aula",
    });
  });

  // Tela que imprime, baixa, copia ou abre um documento anota a saída. Tela
  // nova com um desses botões entra aqui sozinha: o teste acha pelo código.
  const SAIDA =
    /\.print\(\)|\.download = |clipboard\.write(Text)?\(|imprimirHtml\(|imprimirPlanejamentoDireto\(|salvarPlanejamentoDocx\(|imprimirListaAgenda\(|printAnamneseDocument\(|downloadAnamneseDocx\(|printPEIDocument\(|exportarRelatorioDocx\(|exportarRelatoriosZip\(|imprimirRelatorio\b|imprimirResposta\(|baixarRespostaWord\(|baixarIcs\(|imprimirVariasFichas\(|abrirPdf\(/;
  // Onde não é documento saindo pela mão da professora: as ferramentas que as
  // telas chamam, o painel de administração, o diagnóstico do aparelho e as
  // indicações (que têm o registro delas).
  const FORA = [
    "src/lib/",
    "src/routes/admin.",
    "src/components/admin/",
    "src/components/settings/ReferralCard.tsx",
  ];

  function arquivos(pasta: string): string[] {
    return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
      const caminho = join(pasta, e.name);
      if (e.isDirectory()) return arquivos(caminho);
      return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [caminho] : [];
    });
  }

  it("toda tela que imprime, baixa, copia ou abre um documento anota a saída", () => {
    const telas = arquivos("src")
      .filter((a) => !FORA.some((f) => a.startsWith(f)))
      .filter((a) => SAIDA.test(readFileSync(a, "utf8")));
    expect(telas.length).toBeGreaterThan(10);
    const semRegistro = telas.filter((a) => !readFileSync(a, "utf8").includes("anotarSaida("));
    expect(semRegistro).toEqual([]);
  });
});

describe("botões com nome: o clique que fica anotado", () => {
  // O bastante de um elemento da tela para o teste: quem o envolve e a etiqueta.
  const elemento = (etiqueta: string | null) =>
    ({
      closest: (seletor: string) =>
        seletor === "[data-track]" && etiqueta !== null ? { getAttribute: () => etiqueta } : null,
    }) as unknown as Element;

  it("vale o nome do botão, ou de quem o envolve", () => {
    expect(alvoDoClique(elemento("inicio.planejamento"))).toBe("inicio.planejamento");
    expect(alvoDoClique(elemento("  Planos.Assinar.Anual "))).toBe("planos.assinar.anual");
  });

  it("sem nome, ou com nome que não é código do app, não anota", () => {
    expect(alvoDoClique(elemento(null))).toBeNull();
    expect(alvoDoClique(elemento(""))).toBeNull();
    expect(alvoDoClique(elemento("Texto Solto"))).toBeNull();
    expect(alvoDoClique(elemento("a".repeat(61)))).toBeNull();
    expect(alvoDoClique(null)).toBeNull();
  });

  it("o endereço de uma tela vira o código do atalho para ela", () => {
    expect(alvoDeRota("menu", "/planejamento")).toBe("menu.planejamento");
    expect(alvoDeRota("menu", "/inclusao/pei")).toBe("menu.inclusao.pei");
    expect(alvoDeRota("inicio", "/")).toBe("inicio.inicio");
    expect(alvoDeRota("inicio", "/planejamento-pedagogico")).toBe("inicio.planejamento-pedagogico");
  });

  it("endereço com mais do que a tela (busca, âncora) fica só com a tela", () => {
    expect(alvoDeRota("menu", "/relatorios?tab=todo")).toBe("menu.relatorios");
    expect(alvoDeRota("menu", "/agenda#hoje")).toBe("menu.agenda");
  });

  it("o toque num botão dos planos também conta como interesse em assinar", () => {
    expect(eventosDoClique("planos.assinar.anual")).toEqual([
      { evento: "uso_clique", detalhes: { alvo: "planos.assinar.anual" } },
      { evento: "upgrade_click", detalhes: { alvo: "planos.assinar.anual" } },
    ]);
    expect(eventosDoClique("planos.assinar.mensal").map((e) => e.evento)).toEqual([
      "uso_clique",
      "upgrade_click",
    ]);
    expect(eventosDoClique("planos.ver").map((e) => e.evento)).toEqual([
      "uso_clique",
      "upgrade_click",
    ]);
  });

  it("os outros botões com nome contam só como toque", () => {
    expect(eventosDoClique("menu.planejamento")).toEqual([
      { evento: "uso_clique", detalhes: { alvo: "menu.planejamento" } },
    ]);
    expect(eventosDoClique("inicio.creditos").map((e) => e.evento)).toEqual(["uso_clique"]);
    expect(eventosDoClique("planos").map((e) => e.evento)).toEqual(["uso_clique"]);
    expect(eventosDoClique("planosdeaula.abrir").map((e) => e.evento)).toEqual(["uso_clique"]);
  });

  // O passo "Considerou upgrade" do painel conta o toque nos botões dos planos:
  // um link novo para o pagamento, sem esse nome, ficaria fora da conta.
  it("todo link para o pagamento da assinatura é um botão dos planos", () => {
    const links: string[] = [];
    const semNome: string[] = [];
    const ler = (pasta: string) => {
      for (const e of readdirSync(pasta, { withFileTypes: true })) {
        const caminho = join(pasta, e.name);
        if (e.isDirectory()) ler(caminho);
        else if (/\.tsx$/.test(e.name)) {
          const texto = readFileSync(caminho, "utf8");
          for (const m of texto.matchAll(
            /href=\{[^}]*(?:MP_CHECKOUT_|checkout_(?:anual|mensal))[^}]*\}/g,
          )) {
            links.push(caminho);
            // O link inteiro, do começo da etiqueta até onde ele fecha.
            const fim = texto.indexOf("</a>", m.index);
            const link = texto.slice(texto.lastIndexOf("<a", m.index), fim < 0 ? undefined : fim);
            if (!/data-track="planos\.assinar\.(?:anual|mensal)"/.test(link)) semNome.push(caminho);
          }
        }
      }
    };
    ler("src");
    expect(links.length).toBeGreaterThanOrEqual(6);
    expect(semNome).toEqual([]);
  });

  // Cada botão com nome nas telas tem a frase dele no mapa.
  it("todo botão com nome nas telas tem nome no mapa", () => {
    const nomes = new Set<string>();
    const ler = (pasta: string) => {
      for (const e of readdirSync(pasta, { withFileTypes: true })) {
        const caminho = join(pasta, e.name);
        if (e.isDirectory()) ler(caminho);
        else if (/\.tsx$/.test(e.name))
          for (const m of readFileSync(caminho, "utf8").matchAll(/data-track="([^"]+)"/g))
            nomes.add(m[1]);
      }
    };
    ler("src");
    expect(nomes.size).toBeGreaterThan(8);
    const semNome = [...nomes].filter((n) => nomeAlvo(n) === n);
    expect(semNome).toEqual([]);
  });
});

describe("ajustes: onde a pessoa mexe no que a Sofia fez", () => {
  const elemento = (etiqueta: string | null) =>
    ({
      closest: (seletor: string) =>
        seletor === "[data-ajuste]" && etiqueta !== null ? { getAttribute: () => etiqueta } : null,
    }) as unknown as Element;

  it("o botão de ajuste leva o nome do ajuste", () => {
    expect(ajusteDoClique(elemento("parecer.editar"))).toBe("parecer.editar");
    expect(ajusteDoClique(elemento(" Semana.Regenerar "))).toBe("semana.regenerar");
  });

  it("sem nome, ou com nome que não é código do app, não anota", () => {
    expect(ajusteDoClique(elemento(null))).toBeNull();
    expect(ajusteDoClique(elemento("Texto Solto"))).toBeNull();
    expect(ajusteDoClique(null)).toBeNull();
  });

  // Cada ajuste anotado nas telas (no botão ou no código) tem a frase dele no mapa.
  it("todo ajuste anotado nas telas tem nome no mapa", () => {
    const nomes = new Set<string>();
    const ler = (pasta: string) => {
      for (const e of readdirSync(pasta, { withFileTypes: true })) {
        const caminho = join(pasta, e.name);
        if (e.isDirectory()) ler(caminho);
        else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name))
          for (const m of readFileSync(caminho, "utf8").matchAll(
            /data-ajuste="([^"]+)"|anotarAjuste\("([^"]+)"\)/g,
          ))
            nomes.add(m[1] ?? m[2]);
      }
    };
    ler("src");
    expect(nomes.size).toBeGreaterThan(5);
    const semNome = [...nomes].filter((n) => nomeAjuste(n) === n);
    expect(semNome).toEqual([]);
  });
});
