import { expect, type BrowserContext, type Page } from "@playwright/test";

/**
 * Banco e Sofia de mentira para os testes da Inclusão.
 *
 * O teste não fala com ninguém de fora: o banco (Supabase) fica na memória do
 * próprio teste, com alunos inventados, e a Sofia responde o que o teste mandar.
 */

export const CONTA = "11111111-1111-4111-8111-111111111111";
export const LUCAS = "a1111111-1111-4111-8111-111111111111";
export const MARIA = "a2222222-2222-4222-8222-222222222222";
export const JOAO = "a4444444-4444-4444-8444-444444444444";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-expose-headers": "*",
};
const parte = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

export type Linha = Record<string, unknown>;
export type Banco = Record<string, Linha[]>;
export type Pedido = { nome: string; corpo: Linha };
export type Escrita = {
  op: "insert" | "upsert" | "update" | "delete";
  tabela: string;
  corpo: unknown;
};
export type Servidor = {
  banco: Banco;
  pedidos: Pedido[];
  escritas: Escrita[];
  /** Enquanto for true, este aparelho não consegue falar com a conta (sem internet). */
  semInternet: boolean;
  /** Quanto a conta demora para responder a este aparelho, em milissegundos (internet lenta). */
  atraso: number;
};

/**
 * A hora que o banco de verdade carimba em cada atualização de app_snapshots
 * (o que o app manda em updated_at é trocado pela hora do servidor). Sai no
 * formato do banco, com microssegundos, e sempre maior que a anterior.
 */
let ultimaHoraDoBanco = 0;
function horaDoBanco(): string {
  ultimaHoraDoBanco = Math.max(Date.now() * 1000, ultimaHoraDoBanco + 1);
  const micros = String(ultimaHoraDoBanco % 1_000_000).padStart(6, "0");
  const segundos = new Date(Math.floor(ultimaHoraDoBanco / 1_000_000) * 1000).toISOString();
  return `${segundos.slice(0, 19)}.${micros}+00:00`;
}

export function aluno(id: string, nome: string, campos: Linha = {}, data: Linha = {}): Linha {
  const agora = new Date().toISOString();
  return {
    id,
    user_id: CONTA,
    nome,
    turma: "3º ano A",
    condicao: "",
    cid: "",
    cids: [],
    idade: null,
    client_id: null,
    nivel: null,
    faixa_etaria: null,
    observacoes: null,
    aee: "AEE a definir",
    nivel_suporte: null,
    ano_referencia_pedagogico: null,
    created_at: agora,
    updated_at: agora,
    ...campos,
    data: {
      initials: nome
        .split(" ")
        .slice(0, 2)
        .map((p) => p[0])
        .join("")
        .toUpperCase(),
      anoEscolar: "3º Ano EF",
      anamnese: "0/14",
      registros: "0",
      trend: "—",
      trendTone: "muted",
      ...data,
    },
  };
}

/** Três alunos: dois da Inclusão e um da turma, sem deficiência. */
export function bancoInicial(): Banco {
  return {
    alunos_inclusao: [
      aluno(LUCAS, "Lucas Andrade", {
        idade: 8,
        condicao: "TEA",
        cid: "CID F84.0",
        cids: ["F84.0"],
        aee: "AEE 2x/sem · Mediadora: Carla",
      }),
      aluno(MARIA, "Maria Eduarda Silva", {
        condicao: "TDAH",
        cid: "CID F90.0",
        cids: ["F90.0"],
      }),
      aluno(JOAO, "João Pedro Lima", {}, { pcd: "nao" }),
    ],
    app_snapshots: [],
    pei_pdi: [],
    turmas: [],
    profiles: [
      {
        id: CONTA,
        user_id: CONTA,
        nome: "Professora Ana",
        onboarding_concluido: true,
        telefone: "11987654321",
      },
    ],
  };
}

type Filtro = { campo: string; nega: boolean; op: string; valor: string };

function filtrosDe(url: URL): Filtro[] {
  const filtros: Filtro[] = [];
  for (const [campo, bruto] of url.searchParams) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(campo)) continue;
    const m = /^(not\.)?(eq|neq|in|is|gte|lte|gt|lt)\.(.*)$/s.exec(bruto);
    if (m) filtros.push({ campo, nega: !!m[1], op: m[2], valor: m[3] });
  }
  return filtros;
}

function serve(linha: Linha, filtros: Filtro[]): boolean {
  return filtros.every((f) => {
    const bruto = linha[f.campo];
    const texto = bruto === null || bruto === undefined ? null : String(bruto);
    let ok = true;
    if (f.op === "eq") ok = texto === f.valor;
    else if (f.op === "neq") ok = texto !== f.valor;
    else if (f.op === "in")
      ok = f.valor
        .replace(/^\(|\)$/g, "")
        .split(",")
        .map((v) => v.replace(/^"|"$/g, ""))
        .includes(texto ?? "");
    else if (f.op === "is") ok = f.valor === "null" ? bruto == null : texto === f.valor;
    else if (f.op === "gte") ok = texto !== null && texto >= f.valor;
    else if (f.op === "lte") ok = texto !== null && texto <= f.valor;
    else if (f.op === "gt") ok = texto !== null && texto > f.valor;
    else if (f.op === "lt") ok = texto !== null && texto < f.valor;
    return f.nega ? !ok : ok;
  });
}

export type Opcoes = {
  banco?: Banco;
  /** O que a Sofia responde, pelo nome da função pedida (ex.: "gerar-parecer-inclusao"). */
  sofia?: Record<string, (corpo: Linha) => unknown>;
  /**
   * O que já está guardado no aparelho antes de abrir o app, pela chave do app
   * (ex.: "inc_pei"). Só é posto uma vez: o que o app gravar depois fica.
   */
  noAparelho?: Record<string, unknown>;
  /** Quando o aparelho guardou isso (em milissegundos). Sem isso, agora. */
  guardadoEm?: number;
  /**
   * Anotações que o app deixa no aparelho junto do que guarda (ex.:
   * "inc_pei:pend"), do jeito que ficam gravadas. Também só são postas uma vez.
   */
  anotacoes?: Record<string, string>;
};

/** Liga o app ao banco de mentira e à Sofia de mentira. */
export async function ligar(context: BrowserContext, opcoes: Opcoes = {}): Promise<Servidor> {
  const banco = opcoes.banco ?? bancoInicial();
  const pedidos: Pedido[] = [];
  const escritas: Escrita[] = [];
  const servidor: Servidor = { banco, pedidos, escritas, semInternet: false, atraso: 0 };
  const esperarAConta = () =>
    servidor.atraso ? new Promise((pronto) => setTimeout(pronto, servidor.atraso)) : null;
  const usuario = {
    id: CONTA,
    aud: "authenticated",
    role: "authenticated",
    email: "professora@example.com",
    created_at: new Date(Date.now() - 200 * 864e5).toISOString(),
    email_confirmed_at: new Date(Date.now() - 200 * 864e5).toISOString(),
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { name: "Professora Ana" },
    identities: [],
  };
  const json = (corpo: unknown, status = 200) => ({
    status,
    headers: { ...CORS, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
  await context.addInitScript(
    ([guardado, guardadoEm, anotacoes]: [
      Record<string, unknown>,
      number | null,
      Record<string, string>,
    ]) => {
      Object.defineProperty(navigator, "webdriver", { get: () => false });
      // Imprimir não abre a janela do sistema durante o teste.
      window.print = () => {};
      try {
        localStorage.setItem(
          "agp_cookies",
          JSON.stringify({ v: 1, escolha: "recusado", em: Date.now() }),
        );
        if (!localStorage.getItem("teste:aparelho-pronto")) {
          localStorage.setItem("teste:aparelho-pronto", "1");
          for (const [chave, valor] of Object.entries(guardado)) {
            localStorage.setItem(`aprof:${chave}`, JSON.stringify(valor));
            localStorage.setItem(`aprof:${chave}:ts`, String(guardadoEm ?? Date.now()));
          }
          for (const [chave, texto] of Object.entries(anotacoes)) {
            localStorage.setItem(`aprof:${chave}`, texto);
          }
        }
      } catch {
        /* sem armazenamento */
      }
    },
    [opcoes.noAparelho ?? {}, opcoes.guardadoEm ?? null, opcoes.anotacoes ?? {}] as [
      Record<string, unknown>,
      number | null,
      Record<string, string>,
    ],
  );
  await context.routeWebSocket(/\/realtime\/v1\//, () => {});
  await context.route(
    /^https:\/\/([a-z0-9-]+\.)*(facebook\.(com|net)|fbcdn\.net|google-analytics\.com|googletagmanager\.com)\//,
    (rota) => rota.fulfill({ status: 200, contentType: "application/javascript", body: "" }),
  );
  await context.route(/\/(auth|storage)\/v1\//, async (rota) => {
    const pedido = rota.request();
    if (pedido.method() === "OPTIONS") return rota.fulfill({ status: 204, headers: CORS });
    const caminho = new URL(pedido.url()).pathname;
    if (caminho.endsWith("/auth/v1/logout")) {
      await esperarAConta();
      return rota.fulfill({ status: 204, headers: CORS });
    }
    return rota.fulfill(json(caminho.endsWith("/auth/v1/user") ? usuario : []));
  });
  await context.route(/\/functions\/v1\//, async (rota) => {
    const pedido = rota.request();
    if (pedido.method() === "OPTIONS") return rota.fulfill({ status: 204, headers: CORS });
    const nome = new URL(pedido.url()).pathname.split("/functions/v1/")[1];
    let corpo: Linha = {};
    try {
      corpo = JSON.parse(pedido.postData() ?? "{}") as Linha;
    } catch {
      /* pedido sem corpo */
    }
    pedidos.push({ nome, corpo });
    const responde = opcoes.sofia?.[nome];
    return rota.fulfill(json(responde ? responde(corpo) : {})).catch(() => {
      /* a página já saiu */
    });
  });
  await context.route(/\/rest\/v1\//, async (rota) => {
    const pedido = rota.request();
    const metodo = pedido.method();
    if (servidor.semInternet) return rota.abort("internetdisconnected");
    if (metodo === "OPTIONS") return rota.fulfill({ status: 204, headers: CORS });
    await esperarAConta();
    const url = new URL(pedido.url());
    const nome = url.pathname.replace(/^\/rest\/v1\//, "");
    if (nome === "rpc/garantir_creditos_usuario")
      return rota.fulfill(
        json({ creditos_disponiveis: 500, creditos_totais: 500, creditos_utilizados: 0 }),
      );
    if (nome.startsWith("rpc/")) return rota.fulfill(json(null));
    const cabecalhos = pedido.headers();
    const umaSo = (cabecalhos["accept"] ?? "").includes("vnd.pgrst.object");
    const prefere = cabecalhos["prefer"] ?? "";
    const querLinhas = prefere.includes("return=representation");
    if (!banco[nome]) banco[nome] = [];
    const tabela = banco[nome];
    const filtros = filtrosDe(url);
    const responder = (linhas: Linha[], status = 200) => {
      if (!umaSo) return rota.fulfill(json(linhas, status));
      return linhas.length === 1
        ? rota.fulfill(json(linhas[0], status))
        : rota.fulfill(json({ code: "PGRST116", message: `${linhas.length} rows` }, 406));
    };
    if (metodo === "GET" || metodo === "HEAD") {
      let linhas = tabela.filter((l) => serve(l, filtros));
      const ordem = url.searchParams.get("order");
      if (ordem) {
        const [campo, sentido] = ordem.split(",")[0].split(".");
        linhas = [...linhas].sort(
          (a, b) =>
            (String(a[campo] ?? "") < String(b[campo] ?? "") ? -1 : 1) *
            (sentido === "desc" ? -1 : 1),
        );
      }
      const limite = url.searchParams.get("limit");
      if (limite) linhas = linhas.slice(0, Number(limite));
      return responder(linhas);
    }
    let corpo: Linha | Linha[] | null = null;
    try {
      corpo = JSON.parse(pedido.postData() ?? "null") as Linha | Linha[] | null;
    } catch {
      /* pedido sem corpo */
    }
    if (metodo === "POST") {
      const lista = Array.isArray(corpo) ? corpo : [corpo ?? {}];
      const junta = prefere.includes("resolution=merge-duplicates");
      const chaves = (url.searchParams.get("on_conflict") ?? "id").split(",");
      const saida: Linha[] = [];
      for (const item of lista) {
        const existente = junta
          ? tabela.find((l) =>
              chaves.every((c) => l[c] !== undefined && String(l[c]) === String(item[c])),
            )
          : undefined;
        if (existente) {
          Object.assign(existente, item);
          if (nome === "app_snapshots") existente.updated_at = horaDoBanco();
          saida.push(existente);
        } else {
          const nova: Linha = {
            id: `${nome}-${tabela.length + 1}`,
            user_id: CONTA,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...(nome === "pei_pdi"
              ? { gerado_em: new Date(Date.now() + tabela.length * 1000).toISOString() }
              : {}),
            ...item,
          };
          tabela.push(nova);
          saida.push(nova);
        }
      }
      escritas.push({ op: junta ? "upsert" : "insert", tabela: nome, corpo });
      return querLinhas ? responder(saida, 201) : rota.fulfill({ status: 201, headers: CORS });
    }
    if (metodo === "PATCH") {
      const alvo = tabela.filter((l) => serve(l, filtros));
      alvo.forEach((l) => {
        Object.assign(l, corpo);
        if (nome === "app_snapshots") l.updated_at = horaDoBanco();
      });
      escritas.push({ op: "update", tabela: nome, corpo });
      return querLinhas ? responder(alvo) : rota.fulfill({ status: 204, headers: CORS });
    }
    if (metodo === "DELETE") {
      const sai = tabela.filter((l) => serve(l, filtros));
      banco[nome] = tabela.filter((l) => !sai.includes(l));
      escritas.push({ op: "delete", tabela: nome, corpo: url.search });
      return querLinhas ? responder(sai) : rota.fulfill({ status: 204, headers: CORS });
    }
    return rota.fulfill(json([]));
  });
  return servidor;
}

/** Entra no app como a professora de teste (volta de um login) e abre uma página. */
export async function entrar(page: Page, caminho: string) {
  const codigo = [
    parte({ alg: "HS256", typ: "JWT" }),
    parte({
      sub: CONTA,
      aud: "authenticated",
      role: "authenticated",
      email: "professora@example.com",
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    "assinatura-de-teste",
  ].join(".");
  await page.goto(
    `/auth/callback#access_token=${codigo}&refresh_token=ddd&expires_in=3600&token_type=bearer`,
  );
  await page.waitForFunction(() =>
    Object.keys(localStorage).some((chave) => /^sb-.*-auth-token$/.test(chave)),
  );
  await page.goto(caminho);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 });
}

/** O que o app mandou guardar na nuvem para uma chave (ex.: "inc_anam"). */
export function naNuvem(servidor: Servidor, chave: string): unknown {
  return servidor.banco.app_snapshots?.find((l) => l.key === chave)?.data;
}

/** O que está guardado no aparelho para uma chave do app (ex.: "inc_pei"). */
export function noAparelho(page: Page, chave: string): Promise<unknown> {
  return page.evaluate((c) => {
    const bruto = localStorage.getItem(`aprof:${c}`);
    return bruto ? (JSON.parse(bruto) as unknown) : null;
  }, chave);
}

/** Largura do conteúdo e da janela: iguais quando não há rolagem para o lado. */
export function larguras(page: Page): Promise<{ conteudo: number; janela: number }> {
  return page.evaluate(() => ({
    conteudo: document.documentElement.scrollWidth,
    janela: document.documentElement.clientWidth,
  }));
}
