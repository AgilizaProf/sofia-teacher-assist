import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { supabase } from "@/integrations/supabase/client";
import { comNota, useInternas } from "@/lib/admin/contasInternas";
import { comContagem, useContagem } from "@/lib/admin/contagem";

export const Route = createFileRoute("/admin/conversao")({ component: ConvPage });

// As contas são feitas no banco (função admin_conversao): por pessoa (sessão),
// sem robôs nem testes automáticos, sem as contas internas e de teste, e sem o
// limite de 1.000 linhas por consulta que cortava os períodos mais longos.
type Conversao = {
  loginVisits: number;
  siteVisits: number;
  signups: number;
  robos?: number;
  devices: Record<string, number>;
  os: Record<string, number>;
  browser: Record<string, number>;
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

function ConvPage() {
  const [data, setData] = useState<Conversao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState(30);
  const internas = useInternas();
  // O banco já conta do início da contagem em diante; aqui só a frase do topo.
  const contagem = useContagem();
  useEffect(() => {
    let vivo = true;
    void (async () => {
      setData(null);
      setErro(null);
      const { data: d, error } = await (
        supabase.rpc as unknown as (
          f: string,
          a: Record<string, unknown>,
        ) => Promise<{ data: Conversao | null; error: { message: string } | null }>
      )("admin_conversao", { dias: periodo });
      if (!vivo) return;
      if (error || !d) setErro(error?.message ?? "sem resposta");
      else setData(d);
    })();
    return () => {
      vivo = false;
    };
  }, [periodo]);
  const conv =
    data && data.loginVisits ? ((data.signups / data.loginVisits) * 100).toFixed(1) : "0";
  return (
    <AdminLayout
      title="Quem virou cliente"
      subtitle={comContagem(comNota(periodoLabel[periodo], internas), contagem)}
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
      ) : !data ? (
        <div className="ad-card">Carregando…</div>
      ) : (
        <>
          <div className="ad-stat-grid" style={{ marginBottom: 18 }}>
            <div className="ad-stat">
              <div className="ad-stat-label">Pessoas que visitaram o site</div>
              <div className="ad-stat-val">{data.siteVisits}</div>
            </div>
            <div className="ad-stat">
              <div className="ad-stat-label">Abriram a tela de login</div>
              <div className="ad-stat-val">{data.loginVisits}</div>
            </div>
            <div className="ad-stat">
              <div className="ad-stat-label">Criaram uma conta</div>
              <div className="ad-stat-val">{data.signups}</div>
            </div>
            <div className="ad-stat">
              <div className="ad-stat-label">% que virou cadastro</div>
              <div className="ad-stat-val ad-stat-accent">{conv}%</div>
            </div>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))",
              gap: 14,
            }}
          >
            <Group title="Em qual aparelho acessam" data={data.devices} />
            <Group title="Em qual sistema (Windows, Android, iPhone…)" data={data.os} />
            <Group title="Em qual navegador (Chrome, Safari…)" data={data.browser} />
          </div>
          <p style={{ fontSize: 12, color: "#6B7280", marginTop: 12 }}>
            Cada pessoa conta uma vez por visita ao app (agilizaprof.app.br).
            {data.robos
              ? ` Ficaram de fora ${data.robos} acessos de robôs e testes automáticos.`
              : ""}{" "}
            Os números da página de vendas ficam em Vendas, Página de vendas.
          </p>
        </>
      )}
    </AdminLayout>
  );
}

function Group({ title, data }: { title: string; data: Record<string, number> }) {
  const total = Object.values(data).reduce((a, b) => a + b, 0) || 1;
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  return (
    <div className="ad-card">
      <h3>{title}</h3>
      {entries.length === 0 ? (
        <p style={{ fontSize: 13, color: "#6B7280" }}>Sem dados</p>
      ) : (
        entries.map(([k, v]) => (
          <div key={k} style={{ marginBottom: 8 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 12,
                marginBottom: 3,
              }}
            >
              <span style={{ fontWeight: 600 }}>{k}</span>
              <span style={{ color: "#6B7280" }}>
                {v} ({((v / total) * 100).toFixed(0)}%)
              </span>
            </div>
            <div className="ad-bar">
              <div style={{ width: `${(v / total) * 100}%` }} />
            </div>
          </div>
        ))
      )}
    </div>
  );
}
