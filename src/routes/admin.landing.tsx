import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/admin/landing")({ component: LandingPage });

// Números da página de vendas (agilizaprof.com.br). A própria página grava os
// eventos na tabela landing_eventos; a função landing_painel resume tudo.
type Painel = {
  totais: {
    visitas: number;
    visitantes: number;
    novos: number;
    clicaram_cadastro: number;
    clicaram_entrar: number;
    deram_play: number;
    tempo_mediano_s: number | null;
    rolagem_media: number | null;
    contas_criadas?: number;
    contas_da_pagina?: number;
  };
  por_dia: {
    dia: string;
    visitas: number;
    visitantes: number;
    cadastro: number;
    contas?: number;
  }[];
  secoes: { secao: string; sessoes: number }[];
  rolagem: { ate: number; sessoes: number }[];
  cliques: { destino: string; local: string | null; cliques: number; pessoas: number }[];
  video: { etapa: string; sessoes: number }[];
  faq: { pergunta: string; aberturas: number }[];
  // "contas": contas criadas no app por quem veio daquela origem (evento "conta",
  // gravado pelo app com o código do visitante que a página manda no link).
  origens: { origem: string; visitas: number; cadastro: number; contas?: number }[];
  campanhas: { campanha: string; visitas: number; cadastro: number; contas?: number }[];
  dispositivos: { dispositivo: string; visitas: number; cadastro: number; contas?: number }[];
  navegadores?: { navegador: string; visitas: number; cadastro: number; contas?: number }[];
};

const ORDEM_SECOES = [
  "topo",
  "dor",
  "video",
  "o-que-faz",
  "recursos",
  "sofia",
  "depoimentos",
  "parceria",
  "imprensa",
  "gratis",
  "em-breve",
  "duvidas",
  "carta",
  "compartilhar",
  "chamada-final",
  "rodape",
];
const NOME_SECAO: Record<string, string> = {
  topo: "Primeira tela",
  dor: "Domingo à noite",
  video: "Vídeo",
  "o-que-faz": "O que faz",
  recursos: "Recursos",
  sofia: "A Sofia",
  depoimentos: "Depoimentos",
  parceria: "Parceria",
  imprensa: "Matéria no UOL",
  gratis: "Quanto custa",
  "em-breve": "Em breve",
  duvidas: "Dúvidas",
  carta: "Carta dos fundadores",
  compartilhar: "Mande para uma colega",
  "chamada-final": "Chamada final",
  rodape: "Rodapé",
  "menu-topo": "Menu do topo",
  "barra-celular": "Barra fixa do celular",
  "botao-flutuante": "Botão flutuante do WhatsApp",
  "faixa-topo": "Faixa do topo",
  atalhos: "Atalhos",
};
const NOME_DESTINO: Record<string, string> = {
  cadastro: "Criar conta (usar grátis)",
  entrar: "Entrar (já tem conta)",
  "whatsapp-duvidas": "WhatsApp: dúvidas",
  "whatsapp-quero-aviso": "WhatsApp: quero ser avisada",
  "whatsapp-grupo": "WhatsApp: entrar no grupo",
  "whatsapp-canal": "WhatsApp: seguir o canal",
  "whatsapp-compartilhar": "WhatsApp: mandar para colega",
  "copiar-link": "Copiar o link",
  "materia-uol": "Matéria no UOL",
  privacidade: "Privacidade",
  termos: "Termos",
};
const nomeSecao = (s: string | null) => (s ? (NOME_SECAO[s] ?? s) : "—");
const nomeDestino = (d: string) =>
  NOME_DESTINO[d] ?? (d.startsWith("ancora:") ? `Pular para: ${nomeSecaoAncora(d.slice(7))}` : d);
const nomeSecaoAncora = (id: string) =>
  (
    ({
      "como-funciona": "Vídeo",
      "o-que-faz": "O que faz",
      sofia: "A Sofia",
      depoimentos: "Depoimentos",
      gratis: "Quanto custa",
      duvidas: "Dúvidas",
      inicio: "Topo",
    }) as Record<string, string>
  )[id] ?? id;

const NOME_ORIGEM: Record<string, string> = {
  direto: "Direto (digitou o endereço ou link sem etiqueta)",
  "direto no app": "Direto no app (não passou pela página)",
  colega: "Indicação de colega (botões de compartilhar)",
  "facebook ou instagram": "Anúncio do Meta (Facebook ou Instagram)",
};
const nomeOrigem = (o: string) => NOME_ORIGEM[o] ?? o;
const NOME_NAVEGADOR: Record<string, string> = {
  Instagram: "Dentro do app do Instagram",
  Facebook: "Dentro do app do Facebook",
  TikTok: "Dentro do app do TikTok",
};

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
// Linha das tabelas de origem: visitas, cliques para criar conta e contas criadas.
const linhaFunil = (nome: string, o: { visitas: number; cadastro: number; contas?: number }) => [
  nome,
  o.visitas,
  `${o.cadastro} (${pct(o.cadastro, o.visitas)})`,
  o.contas ?? 0,
];
const CAB_FUNIL = ["Visitas", "Clicaram em criar conta", "Contas criadas"];
const tempo = (s: number | null) => {
  if (s == null) return "—";
  const m = Math.floor(s / 60),
    r = Math.round(s % 60);
  return m ? `${m} min ${r} s` : `${r} s`;
};

const periodoLabel: Record<number, string> = {
  1: "Últimas 24 horas",
  7: "Últimos 7 dias",
  15: "Últimos 15 dias",
  30: "Últimos 30 dias",
  60: "Últimos 60 dias",
  90: "Últimos 90 dias",
  180: "Últimos 180 dias",
  365: "Último ano",
};

function LandingPage() {
  const [periodo, setPeriodo] = useState(30);
  const [d, setD] = useState<Painel | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      setD(null);
      setErro(null);
      const { data, error } = await (
        supabase.rpc as unknown as (
          f: string,
          a: Record<string, unknown>,
        ) => Promise<{ data: Painel | null; error: { message: string } | null }>
      )("landing_painel", { dias: periodo });
      if (error) setErro(error.message);
      else setD(data);
    })();
  }, [periodo]);

  const t = d?.totais;
  const base = t?.visitas ?? 0;
  const secoes = d
    ? [...d.secoes].sort((a, b) => ORDEM_SECOES.indexOf(a.secao) - ORDEM_SECOES.indexOf(b.secao))
    : [];
  const maxDia = Math.max(1, ...(d?.por_dia ?? []).map((x) => x.visitas));

  return (
    <AdminLayout
      title="Página de vendas"
      subtitle={`agilizaprof.com.br · ${periodoLabel[periodo]}`}
    >
      <div className="ad-card" style={{ marginBottom: 14 }}>
        <div className="ad-row">
          <div className="ad-field">
            <label>Período</label>
            <select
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
      </div>

      {erro ? (
        <div className="ad-card">Não foi possível carregar: {erro}</div>
      ) : !d || !t ? (
        <div className="ad-card">Carregando…</div>
      ) : (
        <>
          <div className="ad-stat-grid" style={{ marginBottom: 18 }}>
            <Stat label="Visitas" val={t.visitas} />
            <Stat
              label="Pessoas diferentes"
              val={t.visitantes}
              sub={`${t.novos} vieram pela 1ª vez`}
            />
            <Stat
              label="Clicaram para criar conta"
              val={t.clicaram_cadastro}
              sub={`${pct(t.clicaram_cadastro, base)} das visitas`}
              accent
            />
            <Stat
              label="Contas criadas vindas da página"
              val={t.contas_da_pagina ?? 0}
              sub={`${pct(t.contas_da_pagina ?? 0, t.visitantes)} das pessoas · ${t.contas_criadas ?? 0} contas criadas no app ao todo`}
              accent
            />
            <Stat
              label="Clicaram em Entrar"
              val={t.clicaram_entrar}
              sub={`${pct(t.clicaram_entrar, base)} das visitas`}
            />
            <Stat
              label="Deram play no vídeo"
              val={t.deram_play}
              sub={`${pct(t.deram_play, base)} das visitas`}
            />
            <Stat
              label="Tempo típico na página"
              val={tempo(t.tempo_mediano_s)}
              sub={`rolam em média ${t.rolagem_media ?? 0}% da página`}
            />
          </div>

          <div className="ad-card" style={{ marginBottom: 14 }}>
            <h3>Visitas por dia</h3>
            {d.por_dia.length === 0 ? (
              <Vazio />
            ) : (
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-end",
                  gap: 3,
                  height: 140,
                  overflowX: "auto",
                }}
              >
                {d.por_dia.map((x) => (
                  <div
                    key={x.dia}
                    title={`${x.dia.split("-").reverse().join("/")}: ${x.visitas} visitas, ${x.cadastro} clicaram para criar conta, ${x.contas ?? 0} contas criadas`}
                    style={{
                      flex: "1 0 10px",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "flex-end",
                      height: "100%",
                    }}
                  >
                    <div
                      style={{
                        background: "#0B7A55",
                        borderRadius: "3px 3px 0 0",
                        height: `${(x.visitas / maxDia) * 100}%`,
                        minHeight: 2,
                        position: "relative",
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          bottom: 0,
                          left: 0,
                          right: 0,
                          background: "#FFB224",
                          height: `${x.visitas ? (x.cadastro / x.visitas) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p style={{ fontSize: 11, color: "#6B7280", marginTop: 6 }}>
              Verde: visitas. Amarelo: quantas dessas clicaram para criar conta. Passe o dedo ou o
              mouse em cada barra.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))",
              gap: 14,
              marginBottom: 14,
            }}
          >
            <Barras
              titulo="Até onde as pessoas chegaram (seções vistas)"
              total={base}
              itens={secoes.map((s) => ({ k: nomeSecao(s.secao), v: s.sessoes }))}
            />
            <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
              <Barras
                titulo="Quanto da página rolaram"
                total={base}
                itens={d.rolagem.map((r) => ({ k: `Pelo menos ${r.ate}%`, v: r.sessoes }))}
              />
              <Barras
                titulo="Vídeo: quanto assistiram"
                total={base}
                itens={d.video.map((v) => ({
                  k: v.etapa === "play" ? "Deram play" : `Assistiram ${v.etapa}`,
                  v: v.sessoes,
                }))}
              />
            </div>
          </div>

          <div className="ad-card" style={{ marginBottom: 14 }}>
            <h3>Onde clicaram</h3>
            {d.cliques.length === 0 ? (
              <Vazio />
            ) : (
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Botão ou link</th>
                    <th>Em qual parte da página</th>
                    <th>Cliques</th>
                    <th>Pessoas</th>
                  </tr>
                </thead>
                <tbody>
                  {d.cliques.map((c, i) => (
                    <tr key={i}>
                      <td>{nomeDestino(c.destino)}</td>
                      <td>{nomeSecao(c.local)}</td>
                      <td>{c.cliques}</td>
                      <td>{c.pessoas}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))",
              gap: 14,
              marginBottom: 14,
            }}
          >
            <Tabela
              titulo="De onde vieram"
              cab={["Origem", ...CAB_FUNIL]}
              linhas={d.origens.map((o) => linhaFunil(nomeOrigem(o.origem), o))}
            />
            <Tabela
              titulo="Campanhas (links com utm)"
              cab={["Campanha", ...CAB_FUNIL]}
              linhas={d.campanhas.map((o) => linhaFunil(o.campanha, o))}
            />
            <Tabela
              titulo="Aparelho"
              cab={["Aparelho", ...CAB_FUNIL]}
              linhas={d.dispositivos.map((o) => linhaFunil(o.dispositivo, o))}
            />
            <Tabela
              titulo="Navegador"
              cab={["Navegador", ...CAB_FUNIL]}
              linhas={(d.navegadores ?? []).map((o) =>
                linhaFunil(NOME_NAVEGADOR[o.navegador] ?? o.navegador, o),
              )}
            />
          </div>
          <p style={{ fontSize: 11, color: "#6B7280", margin: "-6px 0 14px" }}>
            Contas criadas: contas feitas no app por quem veio daquela origem. Vale a última visita
            com origem conhecida antes do cadastro, mesmo que a pessoa tenha voltado depois direto.
          </p>

          <Tabela
            titulo="Dúvidas e detalhes mais abertos"
            cab={["Pergunta", "Vezes que abriram"]}
            linhas={d.faq.map((f) => [f.pergunta, f.aberturas])}
          />
        </>
      )}
    </AdminLayout>
  );
}

function Stat({
  label,
  val,
  sub,
  accent,
}: {
  label: string;
  val: number | string;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div className="ad-stat">
      <div className="ad-stat-label">{label}</div>
      <div className={`ad-stat-val${accent ? " ad-stat-accent" : ""}`}>{val}</div>
      {sub && <div style={{ fontSize: 11, color: "#6B7280", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function Vazio() {
  return <p style={{ fontSize: 13, color: "#6B7280" }}>Sem dados no período.</p>;
}

function Barras({
  titulo,
  itens,
  total,
}: {
  titulo: string;
  itens: { k: string; v: number }[];
  total: number;
}) {
  return (
    <div className="ad-card">
      <h3>{titulo}</h3>
      {itens.length === 0 ? (
        <Vazio />
      ) : (
        itens.map((x) => (
          <div key={x.k} style={{ marginBottom: 8 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 12,
                marginBottom: 3,
              }}
            >
              <span style={{ fontWeight: 600 }}>{x.k}</span>
              <span style={{ color: "#6B7280" }}>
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

function Tabela({
  titulo,
  cab,
  linhas,
}: {
  titulo: string;
  cab: string[];
  linhas: (string | number)[][];
}) {
  return (
    <div className="ad-card">
      <h3>{titulo}</h3>
      {linhas.length === 0 ? (
        <Vazio />
      ) : (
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
      )}
    </div>
  );
}
