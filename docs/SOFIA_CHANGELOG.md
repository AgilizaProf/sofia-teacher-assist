# Changelog da Constituição da Sofia

## Chat — 2026-12-28 (Constituição continua v1.3)

- Tamanho padrão dos documentos, para a resposta gastar menos sem perder o que importa: atividade com 5 questões quando o pedido não diz a quantidade (gabarito de uma linha por questão), plano de aula de uma página, no máximo 3 ideias, adaptação com a atividade pronta e até 4 ajustes de uma linha, habilidade BNCC descrita uma única vez. Quem pede outra quantidade recebe a quantidade pedida.
- Lista da BNCC no pedido à IA (`src/lib/sofia/bnccNoChat.ts`): antes iam até 140 habilidades na ordem do arquivo, de 16 mil a 54 mil caracteres por mensagem (do 6º ao 9º ano, só Língua Portuguesa e Arte). Agora vão no máximo 40 habilidades e 9 mil caracteres: primeiro as que falam do assunto do pedido, depois um pouco de cada componente. Componente pequeno (Matemática do 4º ano, Ciências) continua indo inteiro, e pergunta sobre as habilidades de um componente continua recebendo a lista completa.
- Parecer, bilhete, recado e relatório do aluno não recebem a lista do ano (não citam código, princípio 6). Se o pedido citar um código ou falar em BNCC, recebe.
- Componente do pedido sem falsos positivos: "[Contexto: …]" não conta como "texto", "Consciência Negra" não conta como Ciências e "tradições" não conta como adição.
- O app parou de repetir a regra do nível de ensino em toda mensagem (ela já está nas regras da Sofia); manda só o dado. A versão antiga mandava perguntar o nível antes de qualquer pedido, mesmo quando a mensagem dizia o ano.
- Custo real mais fiel (`src/server/usoIA.ts`): o raciocínio do modelo, quando ligado, entra na saída (o Gemini só o informa em `total_tokens`), e a parte da entrada que o Google reaproveita de um pedido recente sai a 10% do preço quando ele informa `cached_tokens`. Preços do Flash-Lite conferidos em 28/12/2026: US$ 0,10 (entrada), US$ 0,40 (saída) e US$ 0,01 (cache) por milhão de tokens.

## Chat — 2026-12-21 (Constituição continua v1.3)

- Respostas curtas: novo bloco "Respostas curtas" no prompt do chat. Conversa em 1 a 3 frases, uma pergunta por vez (com botões), sem introdução, sem listas de "outras ideias" e sem explicar a metodologia. Documento pedido vem enxuto, um por vez; versões alternativas e níveis extras só são oferecidos em uma frase.
- Regras do chat enxutas: o texto que vai em toda mensagem caiu de ~29,3 mil para ~24,7 mil caracteres (blocos de português, qualidade, reforço BNCC/transparência e nível de ensino estavam repetindo a Constituição). O histórico enviado à IA vai até 30 mil caracteres (antes 60 mil).
- Tokens reais: cada mensagem do chat grava em `ai_usage` os tokens de entrada e saída e o custo em reais (`src/server/usoIA.ts`). Se o provedor não informar, grava uma estimativa e marca o modelo como "(estimado)" no Admin → IA.
- Cobrança do chat pelo custo real: cada mensagem desconta os créditos do que gastou de IA (1 crédito = até R$ 0,00277), no mínimo 1. Sai o preço fixo de 3 (curta) e 6 (longa).
- Primeiro acesso: depois do cadastro, a pessoa escolhe entre três atividades prontas do mês (conforme o calendário escolar e a etapa) ou criar uma do zero com a Sofia (`src/lib/sugestoesDoMes.ts`).

## v1.3 — 2026-11-16

- Nova regra: nunca usar LaTeX nem cifrões em fórmulas. Frações, contas, potências e raízes são escritas como no caderno (½, 3 × 4, x², √16).
- Rede de segurança: o que ainda vier em LaTeX ($\frac{1}{2}$, \(x\), $$…$$) é convertido em texto comum no chat, nas notificações e nas atividades geradas (`src/lib/sofia/mathText.ts`).
- Uma Constituição só: a das edge functions (PEI, pareceres, relatórios, atividades) estava na v1.1 e resumida. Agora é cópia exata da do app, com teste que falha se divergirem (`src/lib/sofia/constituicaoSync.test.ts`, `client-constitution_test.ts`).
- Princípio 6 (Transparência) sem contradição: documentos formais para o(a) educador(a) ou a escola terminam com o bloco de fontes; parecer, relatório para as famílias, bilhete e respostas em JSON não levam o bloco nem citam fontes internas ("com base nos registros"). Princípios 4, 5 e 7 seguem a mesma regra.
- Regras que só o chat tinha passam para a Constituição: nunca inventar códigos BNCC ("confira o código na BNCC") e nunca usar LaTeX.
- Formato: cada item do bloco de transparência, cada passo e cada opção em uma linha. Tabelas aparecem como lista.
- Mapa do app: Diário de bordo e Trilhas semestrais (dentro do Planejar), Questões (antes Simulados; /simulados continua abrindo), Minha Biblioteca, Cadernos prontos (acesso a partir de 12/03/2027) e Para confirmar (mensagens do WhatsApp, recebimento ainda não ligado).
- Chat: quebras de linha, links (YouTube, sites) e tabelas aparecem certos; links internos abrem na mesma aba; botão Parar e tempo limite de 90 s; trocar de conversa não mistura respostas; "Copiar" leva texto limpo; botões de resposta rápida aceitam opções numeradas e em negrito e aparecem também nas notificações.
- Pareceres e relatórios: a limpeza de texto não muda mais contas e comparações ("7 > 5", "8 - 3 = 5", "(< 50%)", "LP / MA").

## v1.2 — 2026-11-02

- Novo bloco "Como pensar antes de responder": entender o objetivo, usar o contexto real, perguntar só o essencial e revisar fatos, contas e códigos BNCC.
- Padrões de qualidade para plano de aula, atividade e parecer.
- A Sofia recebe a data de hoje (horário de Brasília) e o primeiro nome do(a) educador(a).
- Nunca inventa links de vídeos: entrega link de busca do YouTube.
- Mapa do app atualizado para o visual Painel (turmas e alunos em Configurações, Jogos e atividades interativas, Simulados, Indique e ganhe, Baixar o app).
- Instrução para o bloco [OPÇÕES] (botões de resposta rápida), que antes nunca era pedido à IA.
- Validador: removidas trocas automáticas que quebravam frases ("não consegue", "atrasado", "incapaz"); avisos de BNCC/transparência deixam de aparecer para a professora.

## v1.0 — 2026-05-03

- Versão inicial.
- 7 princípios definidos.
- Blocklist inicial com 15 padrões anticapacitistas.
