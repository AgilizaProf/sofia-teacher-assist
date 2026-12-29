import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { supabase } from "@/integrations/supabase/client";
import { notaInternas, useInternas } from "@/lib/admin/contasInternas";
import { comContagem, useContagem } from "@/lib/admin/contagem";
import {
  type PassoDoMapa,
  TELAS_DO_APP,
  caminhoEmPalavras,
  diaDeBrasilia,
  diasDesde,
  haQuantosDias,
  linhasDaPrimeiraTela,
  nomeAcao,
  nomeAjuste,
  nomeAlvo,
  nomeDocumento,
  nomeErroIA,
  nomeFerramenta,
  nomeParte,
  nomeSaida,
  nomeTela,
  passoEmPalavras,
} from "@/lib/admin/nomesUso";

export const Route = createFileRoute("/admin/mapa")({ component: MapaPage });

// Mapa de uso: o que as pessoas abrem no app, o que pedem para a Sofia, o que
// dá certo e por onde passam. A função admin_mapa_de_uso devolve só contagens
// e códigos (o endereço da tela, o nome da ferramenta, o nome da ação), já sem
// as contas internas e de teste; os nomes que aparecem aqui vêm de nomesUso.ts.
type Mapa = {
  dias: number;
  primeiro_registro: string | null;
  /** Último uso de qualquer período, para dizer há quanto tempo foi. */
  ultimo_uso: string | null;
  /** Desde quando o app anota cada tipo de registro (vazio: ainda não anota). */
  anotado_desde: Partial<
    Record<
      "ia_resultado" | "documento_exportado" | "uso_parte" | "uso_clique" | "ajuste",
      string | null
    >
  > | null;
  resumo: {
    pessoas: number;
    visitas: number;
    passaram_do_inicio: number;
    geraram: number;
    voltaram: number;
  };
  telas: {
    tela: string;
    pessoas: number;
    visitas: number;
    aberturas: number;
    saidas: number;
    voltaram: number;
  }[];
  /** Aberturas de endereços que não são tela do app: ficam fora e são só contadas. */
  fora_do_mapa?: { aberturas: number; pessoas: number } | null;
  primeira_tela: { tela: string; pessoas: number }[];
  passos: { de: string; para: string; vezes: number; pessoas: number }[];
  sequencias: { caminho: string[]; visitas: number; pessoas: number }[];
  ferramentas: {
    ferramenta: string;
    pessoas: number;
    deram_certo: number;
    falharam: number;
    pessoas_com_falha: number;
  }[];
  falhas_ia: { ferramenta: string; erro: string; vezes: number; pessoas: number }[];
  acoes: { acao: string; pessoas: number; vezes: number }[];
  saidas: { formato: string; o_que: string; pessoas: number; vezes: number }[];
  partes: { parte: string; pessoas: number; visitas: number; vezes: number }[];
  toques: { tela: string; alvo: string; pessoas: number; vezes: number }[];
  ajustes: { o_que: string; pessoas: number; vezes: number }[];
  erros: { tela: string; erros: number; pessoas: number }[];
  jornadas: { ha_dias: number; minutos: number; passos: PassoDoMapa[] }[];
};

// 0 = desde o primeiro registro do app.
const periodoLabel: Record<number, string> = {
  0: "Desde o início",
  7: "Últimos 7 dias",
  30: "Últimos 30 dias",
  90: "Últimos 90 dias",
  180: "Últimos 180 dias",
  365: "Último ano",
};

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const duracao = (minutos: number) => (minutos < 1 ? "menos de 1 min" : `${minutos} min`);

function MapaPage() {
  const [periodo, setPeriodo] = useState(0);
  const [d, setD] = useState<Mapa | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const internas = useInternas();
  // O banco já conta do início da contagem em diante; aqui só as frases.
  const contagem = useContagem();

  useEffect(() => {
    // Ao trocar de período, a resposta do período anterior não vale mais.
    let vale = true;
    setD(null);
    setErro(null);
    void (async () => {
      const { data, error } = await (
        supabase.rpc as unknown as (
          f: string,
          a: Record<string, unknown>,
        ) => Promise<{ data: Mapa | null; error: { message: string } | null }>
      )("admin_mapa_de_uso", { dias: periodo, telas_do_app: TELAS_DO_APP });
      if (!vale) return;
      if (error) setErro(error.message);
      else setD(data);
    })();
    return () => {
      vale = false;
    };
  }, [periodo]);

  // Quem fica de fora é o banco que decide; a lista serve só para dizer quantas são.
  const nota =
    internas?.ok && internas.ids.length
      ? notaInternas(internas)
      : "sem as contas internas e de teste";
  const r = d?.resumo;
  const desde = d?.anotado_desde ?? {};
  // Quadros que dependem de registros que o app passa a anotar aos poucos:
  // cada um aparece quando já tem dado ou quando o app já anota aquilo.
  const temRegistroNovo =
    !!d &&
    (d.saidas.length > 0 ||
      d.ajustes.length > 0 ||
      d.partes.length > 0 ||
      d.toques.length > 0 ||
      !!desde.documento_exportado ||
      !!desde.ajuste ||
      !!desde.uso_parte ||
      !!desde.uso_clique);
  const fora = d?.fora_do_mapa?.aberturas ?? 0;
  const ultimo = diaDeBrasilia(d?.ultimo_uso);
  const haQuanto = d?.ultimo_uso ? haQuantosDias(diasDesde(d.ultimo_uso)) : null;
  // O dia em que a contagem em vigor começou, quando há um início.
  const recomecou = diaDeBrasilia(contagem?.inicio);

  return (
    <AdminLayout
      title="Mapa de uso"
      subtitle={comContagem(
        `O que as pessoas abrem, o que pedem para a Sofia e por onde passam · ${periodoLabel[periodo]} · ${nota}`,
        contagem,
      )}
    >
      <style>{`
        .mapa-dica{font-family:'DM Sans',sans-serif;font-size:12px;color:#6B7280;margin:-6px 0 12px;line-height:1.45;}
        .mapa-nota{font-family:'DM Sans',sans-serif;font-size:11.5px;color:#6B7280;margin:10px 0 0;line-height:1.45;}
        .mapa-grade{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(460px,100%),1fr));gap:14px;margin-bottom:14px;align-items:start;}
        .mapa-so{margin-bottom:14px;}
        .mapa-rolagem{overflow-x:auto;-webkit-overflow-scrolling:touch;}
        .mapa-visitas{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(250px,100%),1fr));gap:10px;}
        .mapa-visita{border:1.5px solid #E5E9F2;border-radius:12px;padding:12px;min-width:0;font-family:'DM Sans',sans-serif;}
        .mapa-visita-topo{font-size:11px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:.05em;margin-bottom:8px;}
        .mapa-visita ol{margin:0;padding-left:22px;list-style:decimal;font-size:13px;color:#1F2937;line-height:1.5;}
        .mapa-visita ol li::marker{color:#6B7280;font-size:11px;font-weight:700;}
      `}</style>

      <div className="ad-card mapa-so">
        <div className="ad-row">
          <div className="ad-field">
            <label htmlFor="mapa-periodo">Período</label>
            <select
              id="mapa-periodo"
              className="ad-select"
              value={periodo}
              onChange={(e) => setPeriodo(Number(e.target.value))}
            >
              {Object.entries(periodoLabel).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="mapa-nota">
          Só números: o mapa não mostra nome, e-mail nem dado de aluno. Uma visita é cada vez que a
          pessoa usa o app; depois de 30 minutos parada, começa outra.
        </p>
      </div>

      {erro ? (
        <div className="ad-card">Não foi possível carregar: {erro}</div>
      ) : !d || !r ? (
        <div className="ad-card">Carregando…</div>
      ) : r.pessoas === 0 ? (
        <div className="ad-card">
          <p style={{ fontWeight: 700, fontSize: 15, margin: 0, color: "#14161F" }}>
            Ninguém usou o app neste período.
          </p>
          {ultimo && (
            <p style={{ fontSize: 13, color: "#475569", margin: "6px 0 0" }}>
              O último uso foi em {ultimo}, {haQuanto}.
            </p>
          )}
          {!ultimo && recomecou && (
            <p style={{ fontSize: 13, color: "#475569", margin: "6px 0 0" }}>
              A contagem recomeçou do zero em {recomecou}. O que veio antes continua guardado e não
              entra mais nas contas.
            </p>
          )}
          {periodo !== 0 && (
            <button
              type="button"
              className="ad-btn ghost"
              style={{ marginTop: 14 }}
              onClick={() => setPeriodo(0)}
            >
              Ver desde o início
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="ad-stat-grid" style={{ marginBottom: 18 }}>
            <Stat
              label="Pessoas que usaram"
              val={r.pessoas}
              hint={`${r.visitas} ${r.visitas === 1 ? "visita" : "visitas"} ao app`}
            />
            <Stat
              label="Passaram da tela inicial"
              val={r.passaram_do_inicio}
              hint={`${pct(r.passaram_do_inicio, r.pessoas)} de quem usou`}
            />
            <Stat
              label="Geraram algo com a Sofia"
              val={r.geraram}
              hint={`${pct(r.geraram, r.pessoas)} de quem usou`}
              accent
            />
            <Stat
              label="Voltaram em outro dia"
              val={r.voltaram}
              hint={`${pct(r.voltaram, r.pessoas)} de quem usou`}
              accent
            />
            <Stat label="Último uso" val={ultimo ?? "—"} hint={haQuanto ?? undefined} menor />
          </div>

          <Quadro
            titulo="Telas mais usadas"
            dica="Quantas pessoas abriram cada tela, em quantas visitas, quantas voltaram a ela em outro dia e em quantas visitas ela foi a última tela aberta."
            nota={
              fora > 0
                ? `Fora desta lista: ${fora} ${fora === 1 ? "abertura" : "aberturas"} de endereços que não são telas do app (links antigos ou digitados à mão).`
                : undefined
            }
            larga
          >
            <Tabela
              cab={[
                "Tela",
                "Pessoas",
                "Visitas",
                "Voltaram em outro dia",
                "A visita terminou aqui",
              ]}
              linhas={d.telas.map((t) => [
                nomeTela(t.tela),
                t.pessoas,
                t.visitas,
                t.voltaram,
                t.saidas,
              ])}
            />
          </Quadro>

          <div className="mapa-grade">
            <Quadro
              titulo="O que pedem para a Sofia"
              dica="Cada linha é uma coisa que a Sofia gera. Deram certo: o pedido terminou com a resposta pronta."
              nota={
                desde.ia_resultado
                  ? `Os pedidos que não deram certo são contados desde ${diaDeBrasilia(desde.ia_resultado)}.`
                  : "Por enquanto o app anota só os pedidos que deram certo."
              }
            >
              <Tabela
                cab={
                  desde.ia_resultado
                    ? ["O que gera", "Pessoas", "Deram certo", "Não deram certo"]
                    : ["O que gera", "Pessoas", "Deram certo"]
                }
                linhas={d.ferramentas.map((f) =>
                  desde.ia_resultado
                    ? [nomeFerramenta(f.ferramenta), f.pessoas, f.deram_certo, f.falharam]
                    : [nomeFerramenta(f.ferramenta), f.pessoas, f.deram_certo],
                )}
              />
            </Quadro>

            <Quadro
              titulo="O que fazem e criam"
              dica="Ações que o app anota quando a pessoa conclui alguma coisa."
            >
              <Tabela
                cab={["Ação", "Pessoas", "Vezes"]}
                linhas={d.acoes.map((a) => [nomeAcao(a.acao), a.pessoas, a.vezes])}
              />
            </Quadro>
          </div>

          {d.falhas_ia.length > 0 && (
            <Quadro titulo="Por que a Sofia não entregou" larga>
              <Tabela
                cab={["O que ia gerar", "Motivo", "Vezes", "Pessoas"]}
                linhas={d.falhas_ia.map((f) => [
                  nomeFerramenta(f.ferramenta),
                  nomeErroIA(f.erro),
                  f.vezes,
                  f.pessoas,
                ])}
              />
            </Quadro>
          )}

          {temRegistroNovo && (
            <div className="mapa-grade">
              {(d.saidas.length > 0 || desde.documento_exportado) && (
                <Quadro
                  titulo="O que fazem com o resultado"
                  dica="Quando a pessoa imprime, baixa ou copia o que foi gerado, é sinal de que serviu."
                  nota={contadoDesde(desde.documento_exportado)}
                >
                  <Tabela
                    cab={["O que fez", "Com o quê", "Pessoas", "Vezes"]}
                    linhas={d.saidas.map((s) => [
                      nomeSaida(s.formato),
                      nomeDocumento(s.o_que),
                      s.pessoas,
                      s.vezes,
                    ])}
                  />
                </Quadro>
              )}

              {(d.ajustes.length > 0 || desde.ajuste) && (
                <Quadro
                  titulo="O que ajustam"
                  dica="O que a pessoa muda depois de receber o resultado."
                  nota={contadoDesde(desde.ajuste)}
                >
                  <Tabela
                    cab={["Ajuste", "Pessoas", "Vezes"]}
                    linhas={d.ajustes.map((a) => [nomeAjuste(a.o_que), a.pessoas, a.vezes])}
                  />
                </Quadro>
              )}

              {(d.partes.length > 0 || desde.uso_parte) && (
                <Quadro
                  titulo="Dentro de cada tela"
                  dica="As abas e os módulos que as pessoas abrem dentro das telas maiores."
                  nota={contadoDesde(desde.uso_parte)}
                >
                  <Tabela
                    cab={["Parte da tela", "Pessoas", "Visitas", "Vezes"]}
                    linhas={d.partes.map((p) => [
                      nomeParte(p.parte),
                      p.pessoas,
                      p.visitas,
                      p.vezes,
                    ])}
                  />
                </Quadro>
              )}

              {(d.toques.length > 0 || desde.uso_clique) && (
                <Quadro
                  titulo="Botões e abas mais tocados"
                  dica="Só os botões e as abas que têm nome no registro de uso."
                  nota={contadoDesde(desde.uso_clique)}
                >
                  <Tabela
                    cab={["Tela", "Botão ou aba", "Pessoas", "Vezes"]}
                    linhas={d.toques.map((t) => [
                      nomeTela(t.tela),
                      nomeAlvo(t.alvo),
                      t.pessoas,
                      t.vezes,
                    ])}
                  />
                </Quadro>
              )}
            </div>
          )}

          <div className="mapa-grade">
            <Barras
              titulo="Primeira tela que abrem depois do início"
              dica="Para onde cada pessoa foi primeiro, depois da tela inicial e do cadastro."
              itens={linhasDaPrimeiraTela(d.primeira_tela, r)}
              total={r.pessoas}
            />
            <Quadro
              titulo="De onde para onde"
              dica="As passagens mais comuns de uma tela para a seguinte."
            >
              <Tabela
                cab={["Saiu de", "Foi para", "Vezes", "Pessoas"]}
                linhas={d.passos.map((p) => [nomeTela(p.de), nomeTela(p.para), p.vezes, p.pessoas])}
              />
            </Quadro>
          </div>

          <Quadro
            titulo="Caminhos mais comuns numa visita"
            dica="A ordem das telas abertas numa mesma visita, até cinco telas."
            larga
          >
            <Tabela
              cab={["Caminho", "Visitas", "Pessoas"]}
              linhas={d.sequencias.map((s) => [caminhoEmPalavras(s.caminho), s.visitas, s.pessoas])}
            />
          </Quadro>

          <div className="ad-card mapa-so">
            <h3>Visitas de exemplo</h3>
            <p className="mapa-dica">
              As visitas mais recentes com três passos ou mais. Sem nome e sem horário: só a ordem
              dos passos.
            </p>
            {d.jornadas.length === 0 ? (
              <Vazio />
            ) : (
              <ol className="mapa-visitas">
                {d.jornadas.map((j, i) => (
                  <li key={i} className="mapa-visita">
                    <div className="mapa-visita-topo">
                      {haQuantosDias(j.ha_dias)} · {duracao(j.minutos)}
                    </div>
                    <ol>
                      {j.passos.map((p, k) => (
                        <li key={k}>{passoEmPalavras(p)}</li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {d.erros.length > 0 && (
            <Quadro
              titulo="Onde aparece erro"
              dica="Telas em que o app mostrou erro para alguém no período."
              larga
            >
              <Tabela
                cab={["Tela", "Erros", "Pessoas"]}
                linhas={d.erros.map((e) => [nomeTela(e.tela), e.erros, e.pessoas])}
              />
            </Quadro>
          )}
        </>
      )}
    </AdminLayout>
  );
}

/** A nota dos quadros que só contam a partir do dia em que o app passou a anotar. */
function contadoDesde(quando: string | null | undefined): string | undefined {
  const dia = diaDeBrasilia(quando);
  return dia ? `Contado desde ${dia}.` : undefined;
}

function Stat({
  label,
  val,
  hint,
  accent,
  menor,
}: {
  label: string;
  val: number | string;
  hint?: string;
  accent?: boolean;
  menor?: boolean;
}) {
  return (
    <div className="ad-stat">
      <div className="ad-stat-label">{label}</div>
      <div
        className={`ad-stat-val${accent ? " ad-stat-accent" : ""}`}
        style={menor ? { fontSize: 22 } : undefined}
      >
        {val}
      </div>
      {hint && <div className="ad-stat-hint">{hint}</div>}
    </div>
  );
}

function Vazio() {
  return <p style={{ fontSize: 13, color: "#6B7280", margin: 0 }}>Sem registros no período.</p>;
}

function Quadro({
  titulo,
  dica,
  nota,
  larga,
  children,
}: {
  titulo: string;
  dica?: string;
  nota?: string;
  /** Ocupa a largura toda da tela (fora das grades de dois quadros). */
  larga?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`ad-card${larga ? " mapa-so" : ""}`}>
      <h3>{titulo}</h3>
      {dica && <p className="mapa-dica">{dica}</p>}
      {children}
      {nota && <p className="mapa-nota">{nota}</p>}
    </div>
  );
}

function Tabela({ cab, linhas }: { cab: string[]; linhas: (string | number)[][] }) {
  if (linhas.length === 0) return <Vazio />;
  return (
    <div className="mapa-rolagem">
      <table className="ad-table">
        <thead>
          <tr>
            {cab.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={i}>
              {l.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Barras({
  titulo,
  dica,
  itens,
  total,
}: {
  titulo: string;
  dica?: string;
  itens: { k: string; v: number }[];
  total: number;
}) {
  return (
    <div className="ad-card">
      <h3>{titulo}</h3>
      {dica && <p className="mapa-dica">{dica}</p>}
      {itens.length === 0 ? (
        <Vazio />
      ) : (
        itens.map((x) => (
          <div key={x.k} style={{ marginBottom: 8 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                fontSize: 12,
                marginBottom: 3,
              }}
            >
              <span style={{ fontWeight: 600 }}>{x.k}</span>
              <span style={{ color: "#6B7280", flex: "none" }}>
                {x.v} ({pct(x.v, total)})
              </span>
            </div>
            <div className="ad-bar">
              <div style={{ width: `${total ? Math.min(100, (x.v / total) * 100) : 0}%` }} />
            </div>
          </div>
        ))
      )}
    </div>
  );
}
