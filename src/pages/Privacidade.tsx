import { Header as AppHeader } from "@/components/Header";
import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { pedirPreferencias } from "@/lib/cookies";

const VIGENCIA = "28 de dezembro de 2026";

export function Privacidade() {
  return (
    <div style={{ minHeight: "100vh", background: "#EDF0F5", color: "#14161F", fontFamily: "'DM Sans',-apple-system,sans-serif" }}>
      <style>{`
        .legal-grid { display: block; min-height: 100vh; }
        .legal-pad { padding: 24px 36px 32px; width: 100%; max-width: 920px; margin: 0 auto; }
        .legal-card { background:#fff; border:1px solid #E4E8F0; border-radius:14px; padding:28px; }
        .legal-card h2 { font-family:'Sora',serif; font-size:18px; font-weight:700; margin:24px 0 8px; color:#14161F; }
        .legal-card h2:first-of-type { margin-top: 8px; }
        .legal-card p, .legal-card li { font-size:14px; line-height:1.65; color:#3A4A6B; }
        .legal-card ul { padding-left: 20px; margin: 6px 0 10px; }
        .legal-card strong { color:#14161F; }
        .legal-meta { background:#E8F6EF; border:1px solid #CDEFE2; color:#064E36; border-radius:10px; padding:10px 14px; font-size:13px; margin-bottom:18px; }
        .rights-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 10px; margin: 8px 0 4px; }
        .right-chip { background:#FBFAF6; border:1px solid #E4E8F0; border-radius:10px; padding:10px 12px; font-size:13px; color:#14161F; }
        .legal-card h2#cookies { scroll-margin-top: 84px; }
        .ck-pref { min-height:44px; padding:10px 16px; background:#fff; color:#14161F; border:2px solid #14161F; border-radius:12px; font:inherit; font-size:14px; font-weight:700; cursor:pointer; }
        .ck-pref:hover { background:#EDF0F5; }
        .ck-pref:focus-visible { outline:3px solid #3D8BFD; outline-offset:2px; }
        @media (max-width: 900px) { .legal-grid { grid-template-columns: 1fr; } .legal-pad { padding: 20px; } .rights-grid { grid-template-columns: 1fr; } }
      `}</style>
      <div className="legal-grid">
        <main style={{ width: "100%", minWidth: 0 }}>
          <AppHeader />
          <div className="legal-pad">
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
              <ShieldCheck size={22} color="#0B7A55" />
              <h1 style={{ fontFamily: "'Sora',serif", fontSize: 28, fontWeight: 700, margin: 0 }}>Política de Privacidade</h1>
            </div>
            <p style={{ color: "#6B7691", fontSize: 14, marginTop: 4, marginBottom: 18 }}>
              Como tratamos seus dados pessoais — em conformidade com a LGPD, o ECA e a LBI. Veja também os <Link to="/termos" style={{ color: "#0B7A55", fontWeight: 600 }}>Termos de Uso</Link>.
            </p>

            <section className="legal-card" aria-labelledby="priv-title">
              <div className="legal-meta">📅 Vigência: {VIGENCIA} · 🔒 De acordo com a LGPD</div>

              <h2 id="priv-title">1. Controlador e Encarregado (DPO)</h2>
              <p>
                O <strong>AgilizaProf</strong> é o <strong>controlador</strong> dos dados pessoais tratados na plataforma. O Encarregado pelo Tratamento de Dados (DPO) pode ser contatado em <strong>dpo@agilizaprof.com.br</strong>.
              </p>

              <h2>2. Princípios que guiam o tratamento</h2>
              <p>
                Aplicamos os princípios do <strong>art. 6º da LGPD</strong>: finalidade, adequação, necessidade, livre acesso, qualidade dos dados, transparência, segurança, prevenção, não discriminação e responsabilização. Esses princípios estão alinhados aos <strong>Princípios da Sofia</strong>, em especial <em>Confidencialidade</em>, <em>Linguagem Humanizada</em> e <em>Legalidade</em>.
              </p>

              <h2>3. Quais dados tratamos</h2>
              <ul>
                <li><strong>Cadastro do(a) educador(a):</strong> nome, e-mail, senha (com hash), foto opcional, escola, etapa de atuação.</li>
                <li><strong>Conteúdo pedagógico:</strong> turmas, planos de aula, atividades, currículos municipais anexados, relatórios e pareceres gerados.</li>
                <li><strong>Dados de estudantes inseridos pelo(a) educador(a):</strong> nome/iniciais, ano escolar, observações pedagógicas e, quando aplicável, informações sobre laudos/CIDs para fins de adaptação inclusiva.</li>
                <li><strong>Pagamento:</strong> dados mínimos para faturamento; cartões são processados por gateway certificado e <strong>não</strong> ficam armazenados em nossos servidores.</li>
                <li><strong>Técnicos:</strong> logs, IP, dispositivo, métricas de uso para segurança, melhoria do serviço e cumprimento de obrigação legal.</li>
              </ul>

              <h2>4. Dados de crianças e adolescentes</h2>
              <p>
                Tratamos dados de estudantes <strong>no melhor interesse</strong> (art. 14 da LGPD e ECA), exclusivamente para finalidades pedagógicas: adaptações inclusivas (LBI), relatórios escolares e planejamento. A inserção é feita pelo(a) educador(a), que declara possuir base legal adequada — geralmente a <strong>execução de política pública de educação</strong> ou o <strong>consentimento específico</strong> dos responsáveis. Não realizamos perfilamento comercial nem direcionamos publicidade a estudantes.
              </p>

              <h2>5. Bases legais (art. 7º e art. 11 da LGPD)</h2>
              <ul>
                <li><strong>Execução de contrato</strong> com o(a) educador(a) titular da conta.</li>
                <li><strong>Consentimento</strong> para comunicações opcionais, funcionalidades acessórias e cookies de anúncio (item 13).</li>
                <li><strong>Cumprimento de obrigação legal/regulatória</strong> (educação, fiscal, consumerista).</li>
                <li><strong>Legítimo interesse</strong> para segurança e prevenção a fraudes, sempre com testes de balanceamento.</li>
                <li><strong>Tutela da saúde</strong> e proteção de pessoas com deficiência, para dados sensíveis vinculados a adaptações inclusivas.</li>
              </ul>

              <h2>6. Finalidades</h2>
              <ul>
                <li>Operar planejamento, atividades, relatórios, PEI/PDI e demais ferramentas da Sofia.</li>
                <li>Personalizar sugestões pedagógicas conforme BNCC e currículo municipal anexado pelo(a) educador(a).</li>
                <li>Garantir segurança, prevenir abuso e cumprir obrigações legais.</li>
                <li>Comunicações transacionais (recuperação de senha, faturamento) e, com seu consentimento, novidades.</li>
              </ul>

              <h2>7. Inteligência Artificial e decisões automatizadas</h2>
              <p>
                A Sofia <strong>não toma decisões automatizadas com efeito jurídico</strong> sobre estudantes. Toda saída é uma <strong>sugestão</strong> que requer revisão profissional. Conteúdos enviados à Sofia são utilizados apenas para gerar a resposta do(a) educador(a) e <strong>não treinam modelos de terceiros</strong>. Você pode solicitar revisão humana de qualquer recomendação (art. 20 da LGPD).
              </p>

              <h2>8. Compartilhamento</h2>
              <ul>
                <li><strong>Operadores</strong> (provedores de nuvem, gateway de pagamento, e-mail transacional, modelos de IA), sob contrato e dever de sigilo.</li>
                <li><strong>Meta (Facebook e Instagram)</strong>, somente se você aceitar os cookies de anúncio (item 13).</li>
                <li><strong>Autoridades</strong>, mediante ordem legal válida.</li>
                <li>Não vendemos dados pessoais. Não compartilhamos dados de estudantes para fins comerciais.</li>
              </ul>

              <h2>9. Transferência internacional</h2>
              <p>
                Sempre que possível, hospedamos dados em <strong>servidores no Brasil</strong>. Quando subprocessadores estrangeiros forem necessários (ex.: provedores de modelos de IA), utilizamos cláusulas padrão e garantias adequadas conforme arts. 33 a 36 da LGPD.
              </p>

              <h2>10. Segurança</h2>
              <ul>
                <li>Criptografia em trânsito (TLS) e em repouso para dados sensíveis.</li>
                <li>Controle de acesso por papel (RLS), autenticação forte, logs de auditoria.</li>
                <li>Backups regulares e plano de resposta a incidentes — comunicação à ANPD e aos titulares quando aplicável (art. 48 da LGPD).</li>
              </ul>

              <h2>11. Retenção e exclusão</h2>
              <p>
                Mantemos os dados enquanto a conta estiver ativa e pelos prazos legais (ex.: fiscal). Após o encerramento, os dados pessoais são <strong>excluídos ou anonimizados em até 90 dias</strong>, exceto quando houver obrigação legal de retenção.
              </p>

              <h2>12. Seus direitos como titular (art. 18 da LGPD)</h2>
              <div className="rights-grid">
                <div className="right-chip">✅ Confirmação e acesso</div>
                <div className="right-chip">✏️ Correção de dados</div>
                <div className="right-chip">🧹 Anonimização ou eliminação</div>
                <div className="right-chip">📦 Portabilidade</div>
                <div className="right-chip">🚫 Revogação do consentimento</div>
                <div className="right-chip">ℹ️ Informação sobre compartilhamento</div>
                <div className="right-chip">🧑‍⚖️ Revisão de decisões automatizadas</div>
                <div className="right-chip">📨 Reclamação à ANPD</div>
              </div>
              <p style={{ marginTop: 10 }}>
                Para exercer qualquer direito, escreva para <strong>dpo@agilizaprof.com.br</strong>. Responderemos em até <strong>15 dias</strong>.
              </p>

              <h2 id="cookies">13. Cookies e tecnologias similares</h2>
              <ul>
                <li><strong>Essenciais:</strong> cookies e armazenamento do navegador usados para login, segurança e para lembrar suas preferências. Sem eles o aplicativo não funciona.</li>
                <li><strong>Medição própria:</strong> registramos o uso do aplicativo e do site agilizaprof.com.br para entender o que funciona e melhorar a experiência. No site, um código aleatório guardado no seu navegador registra as visitas e os cliques, sem nome nem e-mail, e acompanha o link de cadastro para sabermos por qual divulgação cada pessoa chegou. Para não ser contado(a) no site, abra www.agilizaprof.com.br/?nao_contar=1 no seu navegador.</li>
                <li><strong>Cookies de anúncio (Pixel do Meta):</strong> só são usados com o seu consentimento, dado no aviso de cookies do site ou do aplicativo. Com o seu aceite, avisamos ao Meta o que este navegador fez no site e em algumas telas do aplicativo (entrada, cadastro, primeiro acesso, tela inicial, configurações e planos, indicações e confirmação de pagamento): abriu a tela, assistiu a um vídeo, baixou a amostra grátis, clicou para criar conta, falar no WhatsApp ou compartilhar, chegou por um link de indicação, criou conta, entrou, viu os planos, começou ou concluiu uma assinatura (com o plano e o valor). Usamos isso para medir o resultado dos nossos anúncios e para mostrar anúncios do AgilizaProf no Facebook e no Instagram. Não enviamos seu nome, seu e-mail nem qualquer dado de aluno. O Meta recebe também dados técnicos, como o endereço IP, o endereço da página e os cookies do próprio Pixel, e os trata conforme a política de dados dele.</li>
              </ul>
              <p>
                Sua escolha sobre os cookies de anúncio vale por <strong>6 meses</strong>; depois perguntamos de novo. Ela é guardada separadamente no site e no aplicativo: aqui, mude no botão abaixo; no site, em “Preferências de cookies”, no rodapé. A escolha feita no site acompanha o link de cadastro, para o aplicativo não perguntar de novo. Se recusar, tudo funciona do mesmo jeito e os cookies que o Pixel gravou são apagados deste navegador. Você também pode bloquear ou apagar cookies nas configurações do seu navegador.
              </p>
              <p style={{ marginTop: 12 }}>
                <button type="button" className="ck-pref" onClick={pedirPreferencias}>
                  Preferências de cookies
                </button>
              </p>

              <h2>14. Alterações desta Política</h2>
              <p>
                Mudanças relevantes serão comunicadas por e-mail e/ou aviso no app com prazo razoável antes de entrar em vigor. O histórico de versões fica disponível mediante solicitação.
              </p>

              <h2>15. Contato</h2>
              <p>
                Encarregado (DPO): <strong>dpo@agilizaprof.com.br</strong> · Suporte: <strong>suporte@agilizaprof.com.br</strong> · ANPD: <a href="https://www.gov.br/anpd" target="_blank" rel="noopener noreferrer" style={{ color: "#0B7A55", fontWeight: 600 }}>gov.br/anpd</a>.
              </p>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}