// Regras para o aparelho e a conta (nuvem) ficarem com os mesmos dados.
//
// Antes, ao abrir o app, o aparelho regravava o que já tinha e marcava como
// "mudou agora". Por isso a cópia antiga do aparelho sempre parecia mais nova
// que a da conta: o que a professora fazia no celular não aparecia no
// computador e, ao salvar no computador, a cópia antiga ia para a conta no
// lugar da mais nova.
//
// Agora o aparelho anota, para cada chave:
//   ":pend" — existe mudança feita aqui que ainda não chegou à conta (e de quem);
//   ":rev"  — a versão da conta com que este aparelho já esteve em dia;
//   ":base" — o que o aparelho tinha antes da primeira mudança por enviar (só
//             nas chaves que sabem juntar os dois lados, veja juntar.ts).
// Se não há nada por enviar, vale o que está na conta. Se há, vale o do
// aparelho, que sobe para a conta; e se a conta também mudou nesse meio tempo,
// as chaves que sabem juntar ficam com o trabalho dos dois. Só o aparelho que
// nunca sincronizou com esta versão do app (sem ":rev"), numa chave que não sabe
// juntar, ainda compara as horas, como antes.
import type { Juntar } from "./juntar";

/** Onde o aparelho guarda as coisas (o localStorage, ou um de mentira nos testes). */
export type Guarda = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** A cópia que está na conta. */
export type CopiaDaNuvem = { data: unknown; updated_at: string };

const SEM_CONTA = "-";

/** Mesmo conteúdo, sem ligar para a ordem das chaves (o banco reordena as chaves). */
export function mesmoConteudo(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => mesmoConteudo(item, b[i]));
  }
  const oa = a as Record<string, unknown>;
  const ob = b as Record<string, unknown>;
  const chaves = (o: Record<string, unknown>) => Object.keys(o).filter((k) => o[k] !== undefined);
  const ka = chaves(oa);
  if (ka.length !== chaves(ob).length) return false;
  return ka.every((k) => ob[k] !== undefined && mesmoConteudo(oa[k], ob[k]));
}

/** Anota que este aparelho tem uma mudança que ainda não chegou à conta. */
export function marcarNaoEnviado(guarda: Guarda, lsKey: string, uid: string | null): void {
  guarda.setItem(`${lsKey}:pend`, uid ?? SEM_CONTA);
}

/** Há aqui mudança desta conta (ou feita antes de entrar) que ainda não chegou à conta? */
export function temNaoEnviado(guarda: Guarda, lsKey: string, uid: string): boolean {
  const de = guarda.getItem(`${lsKey}:pend`);
  return de === uid || de === SEM_CONTA;
}

/**
 * Guarda no aparelho uma mudança feita aqui, com a hora, e anota que ela ainda
 * não chegou à conta. Diz se gravou: com o mesmo valor de antes, nada muda.
 *
 * Com `guardarBase`, guarda também o que o aparelho tinha antes da primeira
 * mudança por enviar. É o que serve, depois, para saber o que mudou aqui e o
 * que mudou na conta, e juntar os dois.
 */
export function guardarMudancaDaqui(
  guarda: Guarda,
  lsKey: string,
  texto: string,
  agora: number,
  uid: string | null,
  guardarBase = false,
): boolean {
  const antes = guarda.getItem(lsKey);
  if (antes === texto) return false;
  if (guardarBase && antes !== null && guarda.getItem(`${lsKey}:pend`) === null) {
    guardarBaseSeCouber(guarda, lsKey, antes);
  }
  guarda.setItem(lsKey, texto);
  guarda.setItem(`${lsKey}:ts`, String(agora));
  marcarNaoEnviado(guarda, lsKey, uid);
  return true;
}

/** Sem lugar no aparelho para a base, fica sem ela: na hora de juntar, fica tudo dos dois lados. */
function guardarBaseSeCouber(guarda: Guarda, lsKey: string, texto: string): void {
  try {
    guarda.setItem(`${lsKey}:base`, texto);
  } catch {
    guarda.removeItem(`${lsKey}:base`);
  }
}

/** O aparelho e a conta estão iguais: anota a versão da conta e não há mais nada por enviar. */
export function ficarEmDia(guarda: Guarda, lsKey: string, versao: string): void {
  guarda.setItem(`${lsKey}:rev`, versao);
  guarda.removeItem(`${lsKey}:pend`);
  guarda.removeItem(`${lsKey}:base`);
}

/**
 * A conta aceitou o envio. Se nada mudou aqui desde então, o aparelho fica em
 * dia. Se ela mexeu de novo enquanto o envio estava a caminho, continua
 * faltando enviar, agora em cima do que a conta aceitou. E se o aparelho foi
 * limpo nesse meio tempo (ela saiu da conta), nada volta a ser guardado nele.
 */
export function confirmarEnvio(
  guarda: Guarda,
  lsKey: string,
  textoEnviado: string,
  versao: string,
  guardarBase = false,
): void {
  const guardado = guarda.getItem(lsKey);
  if (guardado === null) return;
  if (guardado === textoEnviado) {
    ficarEmDia(guarda, lsKey, versao);
    return;
  }
  guarda.setItem(`${lsKey}:rev`, versao);
  if (guardarBase) guardarBaseSeCouber(guarda, lsKey, textoEnviado);
}

/**
 * O que fazer com a cópia que veio da conta:
 *   "aplicar" — o aparelho fica com ela;
 *   "manter"  — o aparelho fica com o que tem (e envia, se falta enviar);
 *   "em-dia"  — as duas já são iguais;
 *   "juntar"  — os dois lados mudaram: fica o trabalho dos dois (só nas chaves
 *               que sabem juntar).
 */
export function decidirPuxada(
  guarda: Guarda,
  lsKey: string,
  nuvem: CopiaDaNuvem,
  uid: string,
  sabeJuntar = false,
): "aplicar" | "manter" | "em-dia" | "juntar" {
  const bruto = guarda.getItem(lsKey);
  if (!bruto) return "aplicar";
  let local: unknown;
  try {
    local = JSON.parse(bruto);
  } catch {
    return "aplicar";
  }
  if (mesmoConteudo(local, nuvem.data)) return "em-dia";
  const versaoEmDia = guarda.getItem(`${lsKey}:rev`);
  if (temNaoEnviado(guarda, lsKey, uid)) {
    // A conta não mudou desde que este aparelho se acertou com ela: só falta enviar.
    return sabeJuntar && versaoEmDia !== nuvem.updated_at ? "juntar" : "manter";
  }
  if (versaoEmDia !== null) return "aplicar";
  // Aparelho que nunca se acertou com a conta nesta versão do app.
  if (sabeJuntar) return "juntar";
  const horaDaConta = new Date(nuvem.updated_at).getTime();
  const horaDoAparelho = Number(guarda.getItem(`${lsKey}:ts`) || 0);
  return horaDaConta > horaDoAparelho ? "aplicar" : "manter";
}

/** Troca o que está no aparelho pela cópia da conta e deixa o aparelho em dia com ela. */
export function guardarCopiaDaNuvem(
  guarda: Guarda,
  lsKey: string,
  nuvem: CopiaDaNuvem,
  agora: number,
): void {
  guarda.setItem(lsKey, JSON.stringify(nuvem.data));
  guarda.setItem(`${lsKey}:ts`, String(agora));
  ficarEmDia(guarda, lsKey, nuvem.updated_at);
}

function lerBase(guarda: Guarda, lsKey: string): unknown {
  const bruto = guarda.getItem(`${lsKey}:base`);
  if (bruto === null) return undefined;
  try {
    return JSON.parse(bruto);
  } catch {
    return undefined;
  }
}

/**
 * Junta o que está no aparelho com a cópia da conta (quando decidirPuxada diz
 * "juntar"). Só calcula o resultado; quem guarda é guardarJuncao.
 */
export function juntarComAConta(
  guarda: Guarda,
  lsKey: string,
  nuvem: CopiaDaNuvem,
  uid: string,
  juntar: Juntar,
): unknown {
  const aparelho: unknown = JSON.parse(guarda.getItem(lsKey) ?? "null");
  // Aparelho antigo, sem nada por enviar: não dá para saber quem mudou o quê.
  // Fica tudo o que existe em qualquer lado e, no que os dois têm de
  // diferente, vale a conta (o mais comum é o aparelho estar desatualizado).
  if (!temNaoEnviado(guarda, lsKey, uid)) return juntar(undefined, aparelho, nuvem.data, "conta");
  const base = lerBase(guarda, lsKey);
  const jaEsteveEmDia = guarda.getItem(`${lsKey}:rev`) !== null;
  // O caso comum: os dois partiram da mesma base e cada um mudou uma coisa.
  if (jaEsteveEmDia || base === undefined) return juntar(base, aparelho, nuvem.data, "aparelho");
  // Aparelho antigo com uma mudança nova: primeiro acerta com a conta o que ele
  // tinha antes da mudança (como acima), depois põe por cima o que mudou aqui.
  const acertado = juntar(undefined, base, nuvem.data, "conta");
  return juntar(base, aparelho, acertado, "aparelho");
}

/**
 * Guarda no aparelho o resultado de juntarComAConta. Diz se ainda falta enviar:
 * se o resultado é igual à conta, o aparelho fica em dia; senão, o resultado
 * fica por enviar, já em cima da versão da conta com que foi juntado.
 */
export function guardarJuncao(
  guarda: Guarda,
  lsKey: string,
  nuvem: CopiaDaNuvem,
  junto: unknown,
  uid: string,
  agora: number,
): boolean {
  if (mesmoConteudo(junto, nuvem.data)) {
    guardarCopiaDaNuvem(guarda, lsKey, nuvem, agora);
    return false;
  }
  guarda.setItem(lsKey, JSON.stringify(junto));
  guarda.setItem(`${lsKey}:ts`, String(agora));
  guarda.setItem(`${lsKey}:rev`, nuvem.updated_at);
  guardarBaseSeCouber(guarda, lsKey, JSON.stringify(nuvem.data));
  marcarNaoEnviado(guarda, lsKey, uid);
  return true;
}
