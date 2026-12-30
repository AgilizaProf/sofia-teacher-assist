// Nomes que o "Mapa de uso" (/admin/mapa) mostra no lugar dos códigos do app.
// O banco (admin_mapa_de_uso) devolve só contagens e códigos: o endereço da
// tela, o nome da ferramenta da Sofia e o nome da ação. Aqui cada código ganha
// o nome que a professora vê no app. Ao criar uma tela ou uma ferramenta,
// dê o nome dela aqui; sem nome, o mapa mostra o próprio código.

/** Telas do app, com o nome do menu. As que já saíram continuam, para os dias antigos. */
export const NOME_TELA: Record<string, string> = {
  "/": "Início",
  "/onboarding": "Cadastro inicial",
  "/planejamento": "Planejar",
  "/relatorios": "Pareceres",
  "/inclusao": "Inclusão",
  "/inclusao/pei": "PEI / PDI",
  "/alfabetizacao": "Alfabetização",
  "/agenda": "Agenda",
  "/questoes": "Questões",
  "/jogos": "Jogos",
  "/biblioteca": "Minha Biblioteca",
  "/cadernos": "Cadernos prontos",
  "/videos": "Vídeos",
  "/v/:codigo": "Vídeo aberto por link",
  "/assistente": "Sofia (conversa)",
  "/confirmar": "Para confirmar (WhatsApp)",
  "/configuracoes": "Configurações",
  "/indicacoes": "Indique e ganhe",
  "/planejamento-pedagogico": "Planejamento pedagógico",
  "/relatorio-pedagogico": "Relatório pedagógico",
  "/privacidade": "Política de privacidade",
  "/termos": "Termos de uso",
  "/pagamento-confirmado-anual": "Pagamento confirmado (anual)",
  "/pagamento-confirmado-mensal": "Pagamento confirmado (mensal)",
  // Endereços que hoje só levam para outra tela.
  "/simulados": "Simulados (hoje em Questões)",
  "/planejamento/atividade": "Plano de aula (hoje com a Sofia)",
  "/planejamento/ei": "Educação Infantil (hoje em Planejar)",
  "/ei": "Educação Infantil (hoje em Planejar)",
  "/atividade": "Atividade (hoje com a Sofia)",
  "/minha-sala": "Minha sala (tela antiga)",
};

/**
 * Os endereços que são tela do app. O painel manda esta lista ao banco, e só
 * eles viram tela no mapa: endereço digitado à mão na barra do navegador fica
 * de fora.
 */
export const TELAS_DO_APP: string[] = Object.keys(NOME_TELA);

/**
 * Telas de entrada. Não contam como tela do app no mapa (por isso ficam fora
 * da lista acima), mas têm nome onde aparecem: nos erros e nos botões.
 */
const NOME_TELA_DE_ENTRADA: Record<string, string> = {
  "/auth": "Entrar ou criar conta",
  "/auth/callback": "Entrada pelo Google",
  "/reset-password": "Trocar a senha",
};

export function nomeTela(tela: string | null | undefined): string {
  if (!tela || tela === "outra") return "Outra tela";
  return NOME_TELA[tela] ?? NOME_TELA_DE_ENTRADA[tela] ?? tela;
}

/** O que a Sofia gera, pelo nome que o servidor anota em cada pedido. */
const NOME_FERRAMENTA: Record<string, string> = {
  atividade_opcoes: "Plano de aula: ideias para escolher",
  atividade_plano: "Plano de aula completo",
  parecer: "Parecer descritivo",
  pei: "PEI / PDI",
  pdi: "PEI / PDI",
  roteiro_ei: "Roteiro da Educação Infantil",
  trilha_geracao: "Planejamento do semestre",
  trilha_semana: "Plano da semana (pelo semestre)",
  trilha_progressao: "Análise do andamento do semestre",
  trilha_defasagem: "Aviso de defasagem",
  trilha_relatorio: "Relatório do semestre",
  diario_analise: "Sugestão do diário de bordo",
  relatorio_bimestral: "Relatório do diário de bordo",
  jogo_conteudo: "Jogo montado pela Sofia",
  leitura_fluencia: "Avaliação de leitura (áudio)",
  correcao_texto: "Correção de texto do aluno",
  chat_sofia: "Conversa com a Sofia",
  "processar-curriculo": "Leitura do currículo do município",
  "processar-curriculo-reprocesso": "Leitura do currículo do município (de novo)",
  "processar-calendario": "Leitura do calendário escolar",
};

export function nomeFerramenta(codigo: string | null | undefined): string {
  if (!codigo || codigo === "outro") return "Outra ferramenta";
  return NOME_FERRAMENTA[codigo] ?? codigo;
}

/** Ações que o app anota, em frases que qualquer pessoa entende. */
export const NOME_ACAO: Record<string, string> = {
  auth_signup: "Criou uma conta",
  auth_login: "Entrou no app",
  auth_logout: "Saiu do app",
  login_concluido: "Login concluído",
  cadastro_concluido: "Cadastro concluído",
  click_logar: "Clicou em Entrar",
  click_entrar: "Clicou em Entrar",
  click_cadastrar_gratis: "Clicou em Cadastrar grátis",
  page_view: "Abriu uma página",
  page_view_login: "Abriu a tela de login",
  page_view_cadastro: "Abriu a tela de cadastro",
  page_view_dashboard: "Abriu o painel principal",
  click: "Clicou em algum botão",
  form_error: "Erro ao preencher formulário",
  user_idle_30s: "Ficou 30s sem mexer",

  turma_criada: "Criou uma turma",
  aluno_criado: "Cadastrou um aluno",

  trilha_gerada: "Gerou uma trilha de aprendizagem",
  plano_aula_gerado: "Gerou um plano de aula",
  plano_aula_salvo: "Salvou um plano de aula",
  atividade_gerada: "Gerou uma atividade",
  atividade_pcd_gerada: "Gerou atividade adaptada (inclusão)",
  roteiro_ei_gerado: "Gerou roteiro de Educação Infantil",
  roteiro_ei_atualizado: "Atualizou roteiro de Educação Infantil",
  pei_criado: "Criou um PEI",
  pei_atualizado: "Atualizou um PEI",
  parecer_inclusao_gerado: "Gerou parecer de inclusão",
  relatorio_gerado: "Gerou um relatório",
  curriculo_municipal_upload: "Enviou o currículo do município",
  agenda_evento_criado: "Criou um evento na agenda",
  sofia_chat_mensagem: "Mandou mensagem para a Sofia",
  biblioteca_guardado: "Guardou algo na Minha Biblioteca",

  documento_exportado: "Imprimiu, baixou ou copiou um documento",
  documento_visualizado: "Abriu um documento para ver",
  creditos_insuficientes: "Tentou usar sem créditos suficientes",
  upgrade_click: "Clicou para fazer upgrade",
  click_ver_planos: "Abriu a página de planos",
  click_fazer_plano: "Clicou em assinar um plano",
  plano_contratado: "Assinou um plano",
  sofia_card_toggled: "Abriu/fechou um card da Sofia",
  ia_falha: "A IA falhou em responder",
  sofia_feedback: "Deu feedback para a Sofia",
  onboarding_iniciado: "Começou o cadastro inicial",
  onboarding_etapa: "Passou de etapa no cadastro inicial",
  onboarding_concluido: "Terminou o cadastro inicial",
  onboarding_sem_nome: "Cadastro inicial: tentou seguir sem o nome",
  onboarding_sem_whatsapp: "Cadastro inicial: tentou seguir sem um WhatsApp válido",
  onboarding_nao_salvou: "Cadastro inicial: não conseguiu salvar",
  busca_realizada: "Fez uma busca",
  filtro_aplicado: "Aplicou um filtro",
  form_abandonado: "Abandonou um formulário",
  sessao_iniciada: "Começou uma nova sessão",
  compartilhamento: "Compartilhou algo",
  first_value_event: "Teve o primeiro resultado útil",

  ref_visualizar_secao: "Indicação: viu a seção de convidar",
  ref_copiar_link: "Indicação: copiou o link",
  ref_compartilhar: "Indicação: compartilhou o link",
  ref_cadastro_via_link: "Indicação: alguém entrou pelo link",
  ref_registrado: "Indicação: amigo concluiu o cadastro",
  ref_registro_falhou: "Indicação: tentativa de cadastro falhou",
  ref_conversao: "Indicação: amigo virou pagante",
  promo_code_redeemed: "Resgatou um código de desconto",
};

export function nomeAcao(codigo: string): string {
  if (NOME_ACAO[codigo]) return NOME_ACAO[codigo];
  // Sem frase ainda: troca os traços por espaço e põe a 1ª letra maiúscula.
  const limpo = codigo.replace(/_/g, " ").trim();
  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
}

/**
 * Partes de uma tela (abas e módulos). O código é "<tela>.<parte>", e a parte é
 * a mesma chave que a tela usa por dentro.
 */
const TELA_DA_PARTE: Record<string, string> = {
  planejar: "Planejar",
  pareceres: "Pareceres",
  inclusao: "Inclusão",
  alfabetizacao: "Alfabetização",
  agenda: "Agenda",
};

const NOME_PARTE: Record<string, string> = {
  "planejar.atv": "Atividade para a turma",
  "planejar.pcd": "Atividade para aluno PCD",
  "planejar.m1": "Semana",
  "planejar.m4": "Mês",
  "planejar.trilhas": "Semestre",
  "planejar.m6": "Diário de bordo",
  "pareceres.all": "Todos",
  "pareceres.todo": "A fazer",
  "pareceres.draft": "Rascunho",
  "pareceres.review": "Para revisar",
  "pareceres.done": "Finalizados",
  "inclusao.lista": "Lista de alunos",
  "inclusao.hoje": "Resumo",
  "inclusao.anam": "Anamnese",
  "inclusao.pei": "PEI",
  "inclusao.plan": "Planejamento",
  "inclusao.reg": "Registros",
  "inclusao.rel": "Relatório",
  "alfabetizacao.turma": "Turma",
  "alfabetizacao.leitura": "Avaliar leitura",
  "alfabetizacao.texto": "Corrigir texto",
  "alfabetizacao.cartoes": "Cartões de leitura",
  "agenda.dia": "Dia",
  "agenda.semana": "Semana",
  "agenda.mes": "Mês",
  "agenda.ano": "Ano",
};

export function nomeParte(codigo: string | null | undefined): string {
  if (!codigo || codigo === "outro") return "Outra parte";
  const nome = NOME_PARTE[codigo];
  if (!nome) return codigo;
  return `${TELA_DA_PARTE[codigo.split(".")[0]] ?? codigo.split(".")[0]}: ${nome}`;
}

/**
 * O que a professora fez com o resultado, pelo formato da saída. As telas só
 * podem anotar os formatos desta lista (ver `anotarSaida`).
 */
const NOME_SAIDA = {
  impressao: "Imprimiu (ou salvou em PDF)",
  pdf: "Abriu ou baixou em PDF",
  word: "Baixou em Word",
  texto: "Baixou em texto simples",
  zip: "Baixou vários de uma vez (ZIP)",
  copia: "Copiou o texto",
  agenda: "Levou para a agenda do celular",
};

export type FormatoDeSaida = keyof typeof NOME_SAIDA;

export function nomeSaida(formato: string | null | undefined): string {
  if (!formato || formato === "outro") return "Outra saída";
  return (NOME_SAIDA as Record<string, string>)[formato] ?? formato;
}

/** O documento que saiu do app. As telas só podem anotar os desta lista. */
const NOME_DOCUMENTO = {
  plano_de_aula: "Plano de aula",
  plano_da_semana: "Planejamento da semana",
  plano_do_mes: "Planejamento do mês",
  semestre: "Planejamento do semestre",
  planejamento_pedagogico: "Planejamento pedagógico",
  parecer: "Parecer",
  relatorio: "Relatório",
  relatorio_de_inclusao: "Relatório de inclusão",
  anamnese: "Anamnese",
  plano_adaptado: "Plano adaptado (inclusão)",
  pei: "PEI / PDI",
  agenda: "Agenda",
  resposta_da_sofia: "Resposta da Sofia",
  alfabetizacao: "Folha de alfabetização",
  cartoes_de_leitura: "Cartões de leitura",
  ficha_de_caderno: "Ficha dos cadernos prontos",
  caderno: "Caderno pronto (inteiro)",
};

export type DocumentoDoApp = keyof typeof NOME_DOCUMENTO;

export function nomeDocumento(codigo: string | null | undefined): string {
  if (!codigo || codigo === "outro") return "Não identificado";
  return (NOME_DOCUMENTO as Record<string, string>)[codigo] ?? codigo;
}

/**
 * Por que um pedido à Sofia não deu certo: os tipos de `ErroIA` e, na
 * conversa, os motivos de `motivoDaFalhaDoChat`.
 */
const NOME_ERRO_IA: Record<string, string> = {
  rede: "Sem internet",
  sem_creditos: "Os créditos acabaram",
  creditos_indisponiveis: "Não deu para conferir os créditos",
  muitos_pedidos: "Muitos pedidos ao mesmo tempo",
  incompleta: "A resposta veio incompleta",
  vazia: "A resposta veio vazia",
  servidor: "Erro no servidor da Sofia",
  tempo: "A Sofia demorou demais para responder",
  sessao: "A pessoa precisava entrar de novo",
};

export function nomeErroIA(tipo: string | null | undefined): string {
  if (!tipo || tipo === "outro") return "Outro motivo";
  return NOME_ERRO_IA[tipo] ?? tipo;
}

/**
 * Botões com nome (o `data-track` de cada um). Os atalhos para uma tela não
 * entram aqui: "menu.<tela>" e "inicio.<tela>" pegam o nome da própria tela.
 */
const NOME_ALVO: Record<string, string> = {
  "menu.sofia": "Menu: abrir a Sofia",
  "menu.mais": "Menu: abrir “Mais”",
  "menu.conta": "Menu: abrir a minha conta",
  "menu.sair": "Menu: sair do app",
  "inicio.creditos": "Início: ver o extrato de créditos",
  "inicio.sugestao": "Início: usar uma sugestão de pedido",
  "inicio.curriculo": "Início: currículo do município",
  "inicio.baixar_app": "Início: baixar o app no celular",
  "planos.ver": "Ver os planos",
  "planos.assinar.anual": "Assinar o plano anual",
  "planos.assinar.mensal": "Assinar o plano mensal",
  ditado: "Ditar em vez de digitar",
  "sofia.guardar": "Sofia: guardar a resposta na Minha Biblioteca",
  "sofia.anexar": "Sofia: anexar foto ou arquivo",
  "sofia.parar": "Sofia: parar a resposta",
};
/** Ajustes: o `data-ajuste` do botão ou o que a tela passa para `anotarAjuste`. */
const NOME_AJUSTE: Record<string, string> = {
  "plano.outras_opcoes": "Plano de aula: pediu outras opções",
  "plano.refazer_parte": "Plano de aula: pediu para a Sofia refazer uma parte",
  "plano.variacao": "Plano de aula: usou uma variação sugerida",
  "plano.edicao": "Plano de aula: mudou o texto à mão",
  "semana.parametros": "Planejamento da semana: abriu os parâmetros para ajustar",
  "semana.regenerar": "Planejamento da semana: gerou de novo",
  "semana.refazer_atividade": "Planejamento da semana: refez uma atividade com a Sofia",
  "semestre.editar_dia": "Planejamento do semestre: mudou o plano de um dia",
  "parecer.editar": "Parecer: abriu o texto para mudar",
  "parecer.salvar_edicao": "Parecer: salvou mudanças no texto",
  "relatorio_de_inclusao.salvar_edicao": "Relatório de inclusão: salvou mudanças no texto",
  "plano_adaptado.salvar_edicao": "Plano adaptado: salvou mudanças",
  "sofia.tentar_de_novo": "Conversa com a Sofia: tentou de novo depois de uma falha",
};

/** De onde sai o atalho para uma tela, pelo começo do código. */
const ATALHO: Record<string, (tela: string) => string> = {
  menu: (tela) => `Menu: ${tela}`,
  inicio: (tela) => `Início: atalho para ${tela}`,
};

export function nomeAlvo(codigo: string | null | undefined): string {
  if (!codigo || codigo === "outro") return "Outro botão";
  if (NOME_ALVO[codigo]) return NOME_ALVO[codigo];
  // Atalho para uma tela: "menu.inclusao.pei" é o menu levando a /inclusao/pei.
  const [grupo, ...resto] = codigo.split(".");
  const tela = NOME_TELA[resto.join(".") === "inicio" ? "/" : `/${resto.join("/")}`];
  return tela && ATALHO[grupo] ? ATALHO[grupo](tela) : codigo;
}

export function nomeAjuste(codigo: string | null | undefined): string {
  if (!codigo || codigo === "outro") return "Outro ajuste";
  return NOME_AJUSTE[codigo] ?? codigo;
}

/** Um caminho de telas, na ordem em que foram abertas. */
export function caminhoEmPalavras(caminho: string[]): string {
  return caminho.map(nomeTela).join(" → ");
}

/** Um passo de uma visita de exemplo: `t` diz o tipo e `n` o código. */
export type PassoDoMapa = { t: string; n: string };

export function passoEmPalavras(p: PassoDoMapa): string {
  switch (p.t) {
    case "tela":
      return `Abriu ${nomeTela(p.n)}`;
    case "ia":
      return p.n === "chat_sofia"
        ? "Mandou mensagem para a Sofia"
        : `Gerou: ${nomeFerramenta(p.n)}`;
    case "falha":
      return `Não conseguiu gerar: ${nomeFerramenta(p.n)}`;
    case "parte":
      return `Foi para ${nomeParte(p.n)}`;
    case "saida":
      return nomeSaida(p.n);
    case "ajuste":
      return `Ajustou: ${nomeAjuste(p.n)}`;
    case "acao":
      return nomeAcao(p.n);
    default:
      return p.n;
  }
}

// As datas do mapa seguem o calendário de Brasília, seja qual for o relógio
// do computador de quem abre o painel.
const DIA_BR = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "aaaa-mm-dd" do dia de Brasília, ou null se a data não dá para ler. */
function diaIso(quando: Date): string | null {
  if (Number.isNaN(quando.getTime())) return null;
  const p = DIA_BR.formatToParts(quando);
  const parte = (tipo: string) => p.find((x) => x.type === tipo)?.value ?? "";
  return `${parte("year")}-${parte("month")}-${parte("day")}`;
}

/** O dia de Brasília de um momento, como "24/11/2026". */
export function diaDeBrasilia(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const dia = diaIso(new Date(iso));
  return dia ? dia.split("-").reverse().join("/") : null;
}

/** Quantos dias do calendário de Brasília se passaram desde um momento. */
export function diasDesde(iso: string, agora: Date = new Date()): number {
  const antes = diaIso(new Date(iso));
  const hoje = diaIso(agora);
  if (!antes || !hoje) return 0;
  const dias = Math.round((Date.parse(hoje) - Date.parse(antes)) / 86_400_000);
  return Math.max(0, dias);
}

export function haQuantosDias(dias: number): string {
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}

/**
 * Linhas do quadro "primeira tela depois do início": uma por tela e, no fim,
 * quem entrou e não saiu da tela inicial nem do cadastro inicial.
 */
export function linhasDaPrimeiraTela(
  primeira: { tela: string; pessoas: number }[],
  resumo: { pessoas: number; passaram_do_inicio: number },
): { k: string; v: number }[] {
  const linhas = primeira.map((p) => ({ k: nomeTela(p.tela), v: p.pessoas }));
  const parados = resumo.pessoas - resumo.passaram_do_inicio;
  if (parados > 0) linhas.push({ k: "Não saíram do início", v: parados });
  return linhas;
}
