# Changelog da Constituição da Sofia

## Chat — 2027-01-02 (Constituição continua v1.3)

### Medição das duas travas no ar (2/1, 6h05): ficaram no ar

- Cinco pedidos na conta de teste, com o app oficial, logo depois de as travas entrarem no ar (6h04): atividade da Educação Infantil 1.407 caracteres; parecer descritivo 775; bilhete 358; recado 509; plano de aula 1.933. Total de 4.982, nenhuma resposta cortada e nenhum apontamento do validador.
- Nas cinco, o texto final foi igual ao que apareceu durante a digitação: nenhuma trava agiu e nenhuma tirou conteúdo de resposta nem bloco de documento formal. O critério combinado foi cumprido e as duas travas ficaram no ar.
- Também não deu para vê-las agindo ao vivo: nenhuma das cinco veio com rascunho interno nem com o bloco num texto para a família. O rascunho apareceu em 1 das 48 respostas medidas desde 28/12; o parecer com bloco, em 1 de 3.
- Defeito novo, que não veio das travas: o bilhete inventou uma data, e errada. O pedido dizia só "a reunião de pais será na sexta-feira, às 18h". A resposta trouxe "na próxima sexta-feira, dia 7 de janeiro de 2027, às 18h", e 7/1/2027 é quinta-feira (a sexta é dia 8). O servidor tinha informado "Hoje é sábado, 02 de janeiro de 2027", e a Constituição diz que a Sofia nunca inventa datas.
- Outros desvios, que ficam registrados e não foram tratados: o recado terminou com "[Seu nome/A escola]" e acrescentou "habilidades de decodificação e compreensão", que o pedido não trazia; o parecer veio com "1º Bimestre" que ninguém informou, com "dificuldade" e com jargão; o plano de aula citou deficiência visual e TDAH sem estudante cadastrado e "Gardner" no apoio teórico; os passos da atividade da Educação Infantil vieram com duas frases cada.
- Tokens reais: entrada de 7.919 a 8.717 (41.458 nas cinco) e saída de 103 a 505 (1.280 nas cinco); custo das cinco de R$ 0,0218 e 10 créditos (2, 2, 1, 2 e 3). No bilhete o Google reaproveitou 6.135 tokens de entrada (preço de cache), e ele custou 1 crédito.

### Trava de datas no servidor (as regras da Sofia não mudam)

- É a terceira trava: código em `src/lib/sofia/travaDeDatas.ts`, chamado por `aplicarTravas` depois das outras duas, no mesmo ponto (`finalizeSofiaChat`). Aparece no registro do servidor como `travas: data`.
- O que faz: quando a resposta traz um dia da semana e uma data juntos e os dois não batem no calendário, tira a data e deixa o dia da semana. O bilhete de 2/1 fica com "na próxima sexta-feira, às 18h". Ela não troca a data por outra: a Sofia não inventa datas.
- Só age com as três condições juntas: (1) dia da semana e data juntos, sem bater; (2) o dia da semana é o que a professora escreveu na conversa; (3) a data não está em nada do que o modelo leu (regras, contexto do app e mensagens da conversa) e o dia dela não aparece como número no que a professora escreveu. Em pedido com foto a trava não age, porque a data pode estar na imagem.
- Por que tão restrita: com as condições 2 e 3, a data é invenção do modelo e o dia da semana é informação da professora. Quando a data veio dela, ou quando o dia da semana foi escolhido pelo modelo ("No domingo, 7 de setembro de 1822…"), não dá para saber qual dos dois está errado, e o texto fica como veio.
- Data sem o ano vale pela vez mais próxima de hoje (dia de Brasília), para a frente e para trás: bilhete fala do que vem, relato fala do que passou. Data que não existe, como 31 de fevereiro, conta como data que não bate.
- Jeitos de escrever que a trava conhece: "sexta-feira, dia 7 de janeiro", com ou sem ano, com ou sem vírgula; "sexta-feira, 07/01/2027"; "sexta-feira (07/01)"; "sexta-feira – 07/01"; os mesmos com negrito; "no dia 7 de janeiro (sexta-feira)", que vira "na sexta-feira"; e "Data: 07/01/2027 (sexta-feira)", que vira "Data: sexta-feira".
- Limites conhecidos: dia da semana errado ao lado de data dada pela professora fica; dia da semana e data inventados juntos, sem dia da semana no pedido, ficam; "dia 7" sem o mês não é conferido; "7/1", sem zero e sem ano, é deixado porque pode ser fração; outras frases com a data na frente ("será dia 7 de janeiro (sexta-feira)") ficam; durante a digitação ao vivo a data ainda aparece e some quando a resposta termina.
- Conferência com dados reais: as três travas foram passadas nas 48 respostas guardadas de 28/12 a 2/1, cada uma com o seu pedido e com o texto completo que o modelo leu (29 mil caracteres no pedido do bilhete). Mudaram só as três com defeito, cada uma pela sua trava; as outras 45 saíram iguais. O bilhete real está nos testes (`src/lib/sofia/__fixtures__/respostasReais.ts`).
- Testes: 55 novos (1.000 no total). Cada condição de segurança tem um teste que falha quando ela é retirada do código.
- Sem medição no ar antes de publicar: a conta de teste foi liberada para ser apagada em 2/1. O que foi conferido é o que está nos dois itens acima.

## Chat — 2027-01-01 (Constituição continua v1.3)

### Medição da quarta leva no ar (31/12, 6h08): ficou no ar

- As mesmas cinco perguntas, na conta de teste, com o app oficial. Tamanho em 29/12, em 30/12 e em 31/12: atividade pronta do primeiro acesso 1.981, 2.357 e 1.873 caracteres; cadastro de aluno 219, 238 e 245; plano de aula 1.730, 1.928 e 1.635; rubrica 2.469, 1.969 e 1.874; atividade de frações 2.150, 1.340 e 1.129. Total de 8.549 (29/12) para 6.756 (21% menor).
- Nenhuma das cinco com defeito: sem espaço reservado, gabarito completo e correto, caminho do app certo, sem oferta do que a Sofia não faz e nenhuma resposta cortada. O critério combinado antes de publicar foi cumprido e a quarta leva ficou no ar.
- Deslizes pequenos, que não entram no critério: na rubrica, a linha da habilidade veio depois da tabela e a tabela ainda trouxe espaços de alinhamento; o plano citou dois tipos de deficiência na adaptação; "Apoio teórico" da atividade de frações citou Emilia Ferreiro.
- Tokens reais: o texto fixo fechou em 25.515 caracteres, 393 tokens a mais de entrada por mensagem do que em 29/12. A saída das cinco respostas caiu 22% (de 2.310 para 1.793 tokens). O custo das cinco ficou igual (R$ 0,0272 contra R$ 0,0273) e os créditos também (13 nos dois dias): a entrada é quase todo o custo, então resposta mais curta não baixa o crédito por mensagem.

### Medição dos cinco tipos que faltavam (1/1, 6h02): dois defeitos

- Cinco pedidos que só tinham sido medidos em 28/12, antes de qualquer mudança. Tamanho em 28/12 e em 1/1: prova de 10 questões 3.629 e 2.133 caracteres; atividade da Educação Infantil 3.285 e 3.460; plano dos anos finais 8.509 e 1.927; adaptação para estudante com TEA 2.954 e 1.797; parecer descritivo 1.789 e 747. Total de 20.166 para 10.064 (50% menor).
- Defeito 1, rascunho interno na resposta: a atividade da Educação Infantil chegou com o planejamento do modelo antes da resposta final ("pediu uma atividade…", "De acordo com o CONTEXTO REAL…", "Preciso seguir as regras:", um rascunho da atividade e "A oferta de próxima ação pode ser:"), e a atividade apareceu duas vezes. Foi 1 caso em 43 respostas medidas desde 28/12. O chat chama o modelo com o raciocínio desligado, por custo, e os modelos Gemini 2.5 às vezes escrevem o raciocínio dentro da resposta. A regra "SÓ A RESPOSTA FINAL" está na tarefa do chat desde 20/12 e não impediu.
- Defeito 2, parecer com o bloco final: o parecer veio com "📎 Fontes", "🎯 Habilidades BNCC" (códigos), "📚 Apoio teórico" (autores) e "⚖️ Base legal" (leis), que o princípio 6 proíbe em texto que vai para a família. Em 28/12 o parecer tinha vindo sem o bloco.
- Outros desvios, que ficam registrados e não foram tratados nesta rodada: o parecer veio em um parágrafo só, sem próximos passos, com "1º Bimestre" que ninguém informou e com "tem dificuldade" (princípio 3); a adaptação veio sem o bloco final; o plano dos anos finais citou autores fora da lista do princípio 5 e os tempos somaram 80 minutos para duas aulas de 50.
- Tokens reais: entrada de 8.186 a 9.869 e saída de 192 a 965; custo das cinco de R$ 0,0236 e 12 créditos. Em duas das cinco mensagens o Google reaproveitou 6.135 tokens de entrada de um pedido recente (preço de cache), o que barateou cada uma em cerca de R$ 0,003.

### Duas travas no servidor (as regras da Sofia não mudam)

- As travas são código (`src/lib/sofia/travasDaResposta.ts`), rodam em `finalizeSofiaChat` depois do modelo e antes de guardar e de devolver a resposta, e valem para o chat com digitação ao vivo e para o caminho sem ela. O app troca o texto que apareceu durante a digitação pelo texto final, então é o texto tratado que fica na tela e no histórico. O registro do servidor ganha uma linha `[sofia.chat] travas: …` quando uma delas age.
- Trava 1, rascunho interno: quando o que vem antes de um título "## " traz pelo menos dois sinais de fala interna do modelo (os nomes de blocos do prompt "CONTEXTO REAL", "PEDIDO ATUAL" e "RESPOSTAS CURTAS", "Preciso seguir as regras", "oferta de próxima ação", "usuário pediu", ou a resposta começando em letra minúscula), ou um sinal e o mesmo texto repetido logo depois, fica só o que vem a partir do título. Duas versões de uma prova ou dois documentos na mesma resposta não têm esses sinais e ficam como vieram.
- Trava 2, texto para a família: parecer, relatório para as famílias, bilhete e recado saem sem as linhas do bloco final. O texto conta como "para a família" pelo título (por exemplo "## Parecer Descritivo") ou, sem título que diga outra coisa, quando o pedido é só de parecer, bilhete ou recado. A linha "Para você: usei os registros de…" continua.
- Na dúvida, a trava 2 não age: ela para no primeiro título que é de documento formal (plano, atividade, prova, adaptação…) e também no primeiro título livre depois do primeiro, a não ser que o pedido seja só o texto para a família. Plano de aula com uma seção "Recado para as famílias" e bilhete seguido de atividade mantêm o bloco. "Parecer técnico" conta como documento formal. No pedido, "parecer" como verbo ("sem parecer bronca") não conta.
- Limites conhecidos: durante a digitação ao vivo o rascunho ainda aparece e some quando a resposta termina; rascunho que não é seguido de um título "## " não é cortado; autor ou lei citado no meio do texto corrido (fora do bloco) não é retirado; a trava 2 não corrige os outros desvios do parecer listados acima.
- Conferência com dados reais: as duas travas foram passadas nas 43 respostas guardadas das medições de 28/12 a 1/1. Só as duas com defeito mudaram; as outras 41 saíram iguais, caractere por caractere. Os dois casos reais estão nos testes (`src/lib/sofia/__fixtures__/respostasReais.ts`).
- Critério combinado com o Pedro antes de publicar: medir cinco pedidos no ar e desfazer as travas se alguma tirar conteúdo de uma resposta ou o bloco de um documento formal.

## Chat — 2026-12-30 (Constituição continua v1.3)

### Medição da terceira leva no ar (30/12, 6h07)

- As mesmas cinco perguntas, na conta de teste, com o app oficial. Tamanho em 29/12 e em 30/12: atividade pronta do primeiro acesso 1.981 e 2.357 caracteres; cadastro de aluno 219 e 238; plano de aula 1.730 e 1.928; rubrica 2.469 e 1.969; atividade de frações 2.150 e 1.340. Total de 8.549 para 7.832 (8% menor).
- O que saiu como as regras pediam: a atividade de frações veio como folha do(a) estudante (título, habilidade em uma linha, 5 questões, "Gabarito", uma linha de adaptação e o bloco final); o plano começou pelo título; o bloco final veio com as quatro linhas nos quatro documentos; a resposta sobre cadastro de aluno deixou de oferecer o cadastro pelo chat; depois da tabela da rubrica veio só o bloco final.
- O que piorou: na folha de frações, duas questões dependiam de figura e vieram como "[Espaço para imagens de figuras…]" e "[Espaço para uma reta numérica…]", e o gabarito veio com espaços reservados em 4 das 5 questões. A atividade do primeiro acesso ficou 19% mais longa e o plano 11%: os dois passaram a trazer a descrição oficial da habilidade (princípio 2) e o bloco final completo (princípio 6), e o corpo não encurtou (passos com subitens e tempos; objetivo e avaliação na atividade prática).
- Outros desvios: a rubrica veio sem a linha da habilidade antes da tabela e com 6 das 20 células acima de 10 palavras; "Apoio teórico" trouxe nomes fora da lista do princípio 5 (divulgadores científicos no plano do sistema solar); a resposta de uso do app terminou com "Se tiver mais dúvidas, é só perguntar!".
- Tokens reais: entrada de 7.081 a 9.772 e saída de 73 a 635. As regras tinham crescido 623 caracteres, cerca de 180 tokens a mais de entrada por mensagem; a saída das cinco respostas caiu 5% (de 2.310 para 2.184 tokens). O custo das cinco ficou igual (R$ 0,0275 contra R$ 0,0273 em 29/12) e os créditos também (13 nos dois dias).

### Terceira leva desfeita (30/12)

- Como combinado com o Pedro antes de publicar ("desfaço se piorar"), as regras do chat voltaram ao texto de 29/12, o da segunda leva. A seção de 29/12 abaixo fica como registro do que foi tentado.
- A versão corrigida fica para uma quarta leva, a publicar só com aprovação e nova medição no ar.

### Quarta leva: a terceira de volta, com as correções da medição de 30/12

- Voltam os ajustes da terceira leva (seção de 29/12 abaixo) e entra o que a medição de 30/12 pediu.
- A Sofia não gera imagens: questão que precisa de figura traz a figura descrita no enunciado (o exemplo da regra usa fração unitária, como pede a EF04MA09) ou pede que o(a) estudante desenhe. Nada de espaço reservado entre colchetes no lugar de figura ou de resposta. A tarefa do chat, no fim do prompt, repete a proibição (`buildSystemPrompt` em `src/server/sofia-chat.server.ts`, agora com teste).
- "Gabarito" com a resposta escrita de cada questão; em questão de desenhar, o que o desenho deve mostrar.
- Plano de aula com cada parte em uma linha, sem subitens: materiais separados por vírgula e cada etapa do passo a passo em até duas frases.
- Atividade prática e da Educação Infantil com ordem própria: título, habilidade BNCC em uma linha, materiais em uma linha, até 5 passos de uma linha cada, uma linha com o que observar, uma linha de adaptação e o bloco final.
- Uma habilidade BNCC por documento (outra só se o documento tratar de dois temas). Antes eram até duas, e cada descrição oficial tem de 100 a 320 caracteres.
- "Apoio teórico" com autores da lista do princípio 5.
- O texto fixo passa de 24.036 para 25.361 caracteres, cerca de 370 tokens a mais de entrada por mensagem. Na medição de 30/12, a saída menor compensou a entrada maior e o custo ficou igual; conferir de novo os créditos na próxima medição.
- Critério para manter no ar, combinado antes de publicar: nenhuma das cinco respostas com defeito (espaço reservado, gabarito em branco, caminho errado, oferta do que a Sofia não faz, resposta cortada) e total das cinco não maior que o de 29/12 (8.549 caracteres).

## Chat — 2026-12-29 (Constituição continua v1.3)

### Medição da leva de 28/12 no ar (29/12, 6h08)

- Cinco perguntas na conta de teste, com o app oficial. Tamanho antes das mudanças, depois da primeira leva e agora: atividade pronta do primeiro acesso 1.186, 252 e 1.981 caracteres (antes devolvia uma pergunta; agora entrega a atividade); cadastro de aluno 394, 233 e 219 (caminho certo: Pareceres, "Cadastrar aluno"); plano de aula 3.337, 1.570 e 1.730 (com o bloco final); rubrica 4.411, 3.739 e 2.469 (tabela compacta, códigos reais); atividade de frações 5.714, não medida e 2.150.
- Tokens reais: as cinco mensagens foram gravadas em `ai_usage` com o modelo `gemini-2.5-flash-lite`, sem "(estimado)". Entrada de 6.905 a 9.592 tokens e saída de 67 a 629; custo de R$ 0,0038 a R$ 0,0064, ou seja, 2 ou 3 créditos por mensagem. A estimativa antiga ficava de 7% a 13% abaixo do real na entrada.
- A entrada é de 80% a 96% do custo: o texto fixo (regras, mapa do app e Constituição) tem cerca de 6,9 mil tokens e vai em toda mensagem. Nenhum token veio com desconto de texto repetido.
- O que a medição mostrou que ainda não saía como as regras pediam: a atividade de frações veio como roteiro de aula (objetivo, materiais, passo a passo), sem as 5 questões com gabarito; plano e atividades listaram adaptações para deficiência visual e intelectual sem aluno PCD cadastrado; o plano abriu com "Olá, Ana! Que tal um plano de aula...?"; o bloco final veio com o emoji 📎 sozinho, sem "Fontes" e sem "Base legal"; a rubrica listou quatro habilidades com o texto inteiro depois da tabela; e, na dúvida de cadastro, a Sofia ofereceu "ajudar a cadastrar um aluno agora", o que ela não faz pelo chat.

### Ajustes pelo que a medição mostrou (terceira leva)

- Atividade ou lista de exercícios é a folha do(a) estudante, não um plano de aula: título, habilidade BNCC em uma linha, questões numeradas, "Gabarito", uma linha de adaptação e o bloco final. Educação Infantil e atividade prática (acolhimento, dinâmica, jogo, experimento) saem como proposta prática em até 5 passos.
- Adaptações dentro de plano e de atividade: uma linha por aluno PCD cadastrado; sem aluno PCD cadastrado, uma linha geral, sem lista por tipo de deficiência. A regra saiu de dentro do plano de aula e vale para os dois documentos.
- Documento começa pelo título, sem saudação nem frase de abertura.
- Oferta final só do que a Sofia faz na conversa (criar, ajustar ou explicar um material); ela não cadastra nem altera nada no app.
- Bloco final com as quatro linhas (Fontes, Habilidades BNCC, Apoio teórico e Base legal), curtas, e com um nome só nas regras ("bloco final").
- Rubrica: uma linha com a habilidade antes da tabela e nada depois dela.
- A tarefa do chat lembra, no fim do prompt, de usar o formato do tipo de documento. O bloco "PEDIDO ATUAL" que o app manda deixou de pedir "o material completo", que puxava seções a mais (`src/lib/sofia/contextoDoPedido.ts`).

## Chat — 2026-12-28 (Constituição continua v1.3)

- Tamanho padrão dos documentos, para a resposta gastar menos sem perder o que importa: atividade com 5 questões quando o pedido não diz a quantidade (gabarito de uma linha por questão), plano de aula de uma página, no máximo 3 ideias, adaptação com a atividade pronta e até 4 ajustes de uma linha, habilidade BNCC descrita uma única vez. Quem pede outra quantidade recebe a quantidade pedida.
- Lista da BNCC no pedido à IA (`src/lib/sofia/bnccNoChat.ts`): antes iam até 140 habilidades na ordem do arquivo, de 16 mil a 54 mil caracteres por mensagem (do 6º ao 9º ano, só Língua Portuguesa e Arte). Agora vão no máximo 40 habilidades e 9 mil caracteres: primeiro as que falam do assunto do pedido, depois um pouco de cada componente. Componente pequeno (Matemática do 4º ano, Ciências) continua indo inteiro, e pergunta sobre as habilidades de um componente continua recebendo a lista completa.
- Parecer, bilhete, recado e relatório do aluno não recebem a lista do ano (não citam código, princípio 6). Se o pedido citar um código ou falar em BNCC, recebe.
- Componente do pedido sem falsos positivos: "[Contexto: …]" não conta como "texto", "Consciência Negra" não conta como Ciências e "tradições" não conta como adição.
- O app parou de repetir a regra do nível de ensino em toda mensagem (ela já está nas regras da Sofia); manda só o dado. A versão antiga mandava perguntar o nível antes de qualquer pedido, mesmo quando a mensagem dizia o ano.
- Custo real mais fiel (`src/server/usoIA.ts`): o raciocínio do modelo, quando ligado, entra na saída (o Gemini só o informa em `total_tokens`), e a parte da entrada que o Google reaproveita de um pedido recente sai a 10% do preço quando ele informa `cached_tokens`. Preços do Flash-Lite conferidos em 28/12/2026: US$ 0,10 (entrada), US$ 0,40 (saída) e US$ 0,01 (cache) por milhão de tokens.

### Ajustes depois de medir com a IA (28/12, segunda leva)

- Medição na conta de teste, com as mesmas perguntas antes e depois da leva acima. Deu para repetir 7 das 16 (o limite diário do Google acabou no meio): cumprimento de 102 para 28 caracteres, dúvida de uso do app de 394 para 233, pedido vago de 393 para 217, plano de aula de 3.337 para 1.570 e rubrica de 4.411 para 3.739.
- Atividade com tema e ano informados sai na hora, sem pergunta: a Sofia escolhe o recorte mais comum e diz a escolha em uma linha. Na medição, a atividade pronta do primeiro acesso voltava uma pergunta ("Que tipo de sondagem?"). O pedido do primeiro acesso também leva um aviso escondido no "[Contexto: …]" (`pedidoDaSugestao` em `src/lib/sugestoesDoMes.ts`).
- Oferta final só quando combina com o que foi entregue (a rubrica terminava com "Quer que eu transforme em atividade para imprimir?").
- Plano de aula: adaptação só para aluno PCD cadastrado; sem cadastro, uma linha geral (antes vinham adaptações para deficiências que ninguém informou). O plano volta a terminar com o bloco de fontes do princípio 6, que não vinha nem antes nem depois da primeira leva.
- Rubrica: a habilidade BNCC avaliada em uma linha (princípio 2; a rubrica medida veio sem código), até 5 critérios e 4 níveis, células de até 10 palavras, tabela sem espaços de alinhamento.
- Mapa do app: aluno é cadastrado em Pareceres ("Cadastrar aluno") ou em Inclusão; Configurações tem "Escolas e turmas". O mapa dizia que o cadastro de alunos ficava em Configurações e a Sofia ensinava um caminho que não existe. Um teste confere que esses botões continuam nas telas.
- Tokens reais no chat: o Gemini só informa os tokens no streaming quando o pedido leva `stream_options.include_usage`. Sem isso, toda mensagem estava sendo gravada como "(estimado)". Se o provedor recusar o campo (erro 400), o chat repete o pedido sem ele e segue estimando (`callGateway` em `src/server/sofia-chat.server.ts`).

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
