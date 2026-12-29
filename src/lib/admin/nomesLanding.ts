// Nomes e ordem que o painel "Página de vendas" (/admin/landing) mostra.
// Os códigos vêm da página de vendas: data-secao de cada parte e o destino de
// cada clique, gravados pelo medicao.js. Ao criar uma seção ou um botão novo
// na página, dê o nome dele aqui; sem nome, o painel mostra o próprio código.

/** Seções na ordem em que aparecem na página (as que já saíram continuam, para os dias antigos). */
const ORDEM_SECOES = [
  "topo",
  "dor",
  "video",
  "o-que-faz",
  "material-pronto",
  "whatsapp",
  "recursos",
  "sofia",
  "depoimentos",
  "parceria",
  "imprensa",
  "gratis",
  "em-breve",
  "plano-pro",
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
  "material-pronto": "Material pronto",
  whatsapp: "WhatsApp da Sofia",
  recursos: "Recursos",
  sofia: "A Sofia",
  depoimentos: "Depoimentos",
  parceria: "Parceria",
  imprensa: "Matéria no UOL",
  gratis: "Quanto custa",
  "em-breve": "Em breve",
  "plano-pro": "Plano PRO",
  duvidas: "Dúvidas",
  carta: "Carta dos fundadores",
  compartilhar: "Mande para uma colega",
  "chamada-final": "Chamada final",
  rodape: "Rodapé",
  // Lugares de clique que não são seções da página.
  "menu-topo": "Menu do topo",
  "barra-celular": "Barra fixa do celular",
  "botao-flutuante": "Botão flutuante do WhatsApp",
  "faixa-topo": "Faixa do topo",
  atalhos: "Atalhos",
  "aviso-cookies": "Aviso de cookies",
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
  "cookies-aceitar": "Cookies: aceitou",
  "cookies-recusar": "Cookies: recusou",
  "cookies-abrir": "Cookies: abriu as preferências",
};

/** Âncoras (links "#...") que pulam para outra parte da página. */
const NOME_ANCORA: Record<string, string> = {
  "como-funciona": "Vídeo",
  "o-que-faz": "O que faz",
  "material-pronto": "Material pronto",
  sofia: "A Sofia",
  depoimentos: "Depoimentos",
  gratis: "Quanto custa",
  "plano-pro": "Plano PRO",
  duvidas: "Dúvidas",
  inicio: "Topo",
};

/** Seções na ordem da página. As que o painel ainda não conhece vão para o fim. */
export function ordenarSecoes<T extends { secao: string }>(secoes: T[]): T[] {
  const lugar = (s: T) => {
    const i = ORDEM_SECOES.indexOf(s.secao);
    return i < 0 ? ORDEM_SECOES.length : i;
  };
  return [...secoes].sort((a, b) => lugar(a) - lugar(b));
}

export const nomeSecao = (s: string | null): string => (s ? (NOME_SECAO[s] ?? s) : "—");

export const nomeDestino = (d: string): string =>
  NOME_DESTINO[d] ??
  (d.startsWith("ancora:") ? `Pular para: ${NOME_ANCORA[d.slice(7)] ?? d.slice(7)}` : d);
