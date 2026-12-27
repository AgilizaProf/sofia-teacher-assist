// Liga o cadastro à visita da página de vendas (agilizaprof.com.br).
// A landing manda `lp` (código anônimo do visitante) e os `utm_*` nos links
// para o app. Guardamos aqui e anexamos ao evento auth_signup, para o painel
// saber de qual origem e campanha vieram as contas criadas de verdade.

const CHAVE = "agp_origem_landing";
const CAMPOS = [
  "lp",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;
type Origem = Partial<Record<(typeof CAMPOS)[number], string>> & { em?: string };

export function guardarOrigemDaUrl() {
  if (typeof window === "undefined") return;
  try {
    const q = new URLSearchParams(window.location.search);
    if (!CAMPOS.some((c) => q.get(c))) return;
    const o: Origem = { em: new Date().toISOString() };
    for (const c of CAMPOS) {
      const v = q.get(c);
      if (v) o[c] = v.slice(0, 200);
    }
    localStorage.setItem(CHAVE, JSON.stringify(o));
  } catch {
    /* ignore */
  }
}

/** Origem guardada nos últimos 30 dias, ou {} se não houver. */
export function lerOrigem(): Origem {
  if (typeof window === "undefined") return {};
  try {
    const o = JSON.parse(localStorage.getItem(CHAVE) || "null") as Origem | null;
    if (!o || !o.em || Date.now() - new Date(o.em).getTime() > 30 * 864e5) return {};
    return o;
  } catch {
    return {};
  }
}
