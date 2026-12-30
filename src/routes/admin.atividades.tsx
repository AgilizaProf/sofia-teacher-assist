import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { supabase } from "@/integrations/supabase/client";
import { comNota, semInternasEventos, useInternas } from "@/lib/admin/contasInternas";
import { comContagem, naContagem, useContagem } from "@/lib/admin/contagem";
import { nomeAcao } from "@/lib/admin/nomesUso";

export const Route = createFileRoute("/admin/atividades")({ component: ActPage });

type Ev = { id: string; user_id: string | null; event_type: string; route: string | null; created_at: string };

// As frases de cada ação ficam em nomesUso.ts, as mesmas do Mapa de uso.
const labelForEvent = nomeAcao;

function ActPage() {
  const [events, setEvents] = useState<Ev[]>([]);
  // O que as contas internas e de teste fazem não entra nesta tela.
  const internas = useInternas();
  // Só entram as ações do início da contagem em diante.
  const contagem = useContagem();

  useEffect(() => {
    if (!internas || !contagem) return;
    const load = async () => {
      const { data } = await naContagem(
        semInternasEventos(
          supabase.from("activity_events").select("id,user_id,event_type,route,created_at"),
          internas.ids,
        ),
        contagem,
      )
        .order("created_at", { ascending: false })
        .limit(150);
      setEvents((data ?? []) as Ev[]);
    };
    load();
    const ch = supabase.channel("act-watch").on("postgres_changes",{event:"INSERT",schema:"public",table:"activity_events"}, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [internas, contagem]);

  const counts: Record<string, number> = {};
  events.forEach(e => { counts[e.event_type] = (counts[e.event_type] ?? 0) + 1; });
  const top = Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  const max = Math.max(1, ...top.map(([,v]) => v));

  return (
    <AdminLayout
      title="O que está acontecendo agora"
      subtitle={comContagem(
        comNota("Lista em tempo real das ações que as pessoas estão fazendo no app", internas),
        contagem,
      )}
    >
      <div className="ad-card">
        <h3>Funções mais usadas pelos usuários</h3>
        {top.length === 0 ? (
          <p style={{fontSize:13,color:"#6B7280"}}>Sem dados ainda.</p>
        ) : (
          <div style={{display:"flex",flexDirection:"column",gap:10,marginTop:8}}>
            {top.map(([k,v]) => (
              <div key={k}>
                <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Sans',sans-serif",fontSize:12,marginBottom:4}}>
                  <span style={{fontWeight:600,color:"#14161F"}} title={k}>{labelForEvent(k)}</span>
                  <span style={{color:"#6B7280",fontWeight:700}}>{v} {v === 1 ? "vez" : "vezes"}</span>
                </div>
                <div className="ad-bar"><div style={{width:`${(v/max)*100}%`}}/></div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}