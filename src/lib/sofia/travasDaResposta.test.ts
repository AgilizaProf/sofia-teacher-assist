import { describe, expect, it } from "vitest";
import {
  ADAPTACAO_TEA,
  BILHETE_COM_DATA_ERRADA,
  COMO_CADASTRAR,
  PARECER_ANTIGO,
  PARECER_COM_BLOCO,
  PLANO_SISTEMA_SOLAR,
  PROVA_COM_GABARITO,
  RASCUNHO_VAZADO_EI,
  RUBRICA,
} from "./__fixtures__/respostasReais";
import {
  aplicarTravas,
  cortarRascunhoVazado,
  tirarBlocoDeTextoParaFamilia,
} from "./travasDaResposta";

const BLOCO = [
  "📎 Fontes: BNCC",
  "🎯 Habilidades BNCC: EF03LP07, EF03LP12",
  "📚 Apoio teórico: Emilia Ferreiro, Magda Soares",
  "⚖️ Base legal: LDB, BNCC",
].join("\n");

const PLANO = [
  "## Plano de Aula: Frações no dia a dia",
  "",
  "**Habilidade BNCC:** EF04MA09 - Reconhecer as frações unitárias mais usuais (1/2, 1/3, 1/4, 1/5, 1/10 e 1/100) como unidades de medida menores do que uma unidade.",
  "**Objetivo:** Reconhecer metades, terços e quartos em situações do cotidiano.",
  "**Materiais:** Folhas de papel, tesoura sem ponta e lápis de cor para cada dupla.",
  "",
  "1️⃣ **Acolhida (10 min):** Perguntar onde a turma já viu algo dividido em partes iguais.",
  "2️⃣ **Exploração (25 min):** Dobrar e recortar folhas em metades, terços e quartos.",
  "3️⃣ **Fechamento (15 min):** Registrar no caderno as frações encontradas.",
  "",
  "**Adaptação:** Para estudantes com dificuldade de leitura, ler as instruções em voz alta.",
  "",
  "📎 Fontes: BNCC",
  "🎯 Habilidades BNCC: EF04MA09",
  "📚 Apoio teórico: Lev Vygotsky, Jean Piaget",
  "⚖️ Base legal: LDB",
].join("\n");

const ATIVIDADE = [
  "## Atividade: Frações com dobraduras",
  "",
  "**Habilidade BNCC:** EF04MA09 - Reconhecer as frações unitárias mais usuais (1/2, 1/3, 1/4, 1/5, 1/10 e 1/100) como unidades de medida menores do que uma unidade.",
  "",
  "1. Dobre a folha ao meio. Que fração da folha é cada parte?",
  "2. Dobre de novo. Em quantas partes iguais a folha ficou dividida?",
  "3. Pinte uma das partes. Que fração da folha você pintou?",
  "",
  "**Gabarito**",
  "1. 1/2",
  "2. Quatro partes",
  "3. 1/4",
  "",
  "📎 Fontes: BNCC",
  "🎯 Habilidades BNCC: EF04MA09",
  "📚 Apoio teórico: Lev Vygotsky, Jean Piaget",
  "⚖️ Base legal: LDB",
].join("\n");

describe("trava 1: rascunho interno antes da resposta", () => {
  it("fica só com a resposta final no caso real de 1/1/2027 (Educação Infantil)", () => {
    const r = cortarRascunhoVazado(RASCUNHO_VAZADO_EI);
    expect(r.cortou).toBe(true);
    expect(r.texto.startsWith("## Meu Nome Mágico\n")).toBe(true);
    for (const interno of [
      "pediu uma atividade",
      "CONTEXTO REAL",
      "Preciso seguir as regras",
      "Vamos escolher habilidades",
      "**Bloco final:**",
      "A oferta de próxima ação pode ser",
    ]) {
      expect(r.texto).not.toContain(interno);
    }
    // A resposta final fica inteira: passos, bloco e a oferta do fim.
    expect(r.texto).toContain("1️⃣ Converse com as crianças sobre a importância do nome próprio.");
    expect(r.texto).toContain("📚 Apoio teórico: Emilia Ferreiro, Magda Soares");
    expect(r.texto.endsWith("Quer um jogo para praticar o reconhecimento de letras?")).toBe(true);
    // E a atividade aparece uma vez só.
    expect(r.texto.split("Peça para cada uma tentar escrever o próprio nome").length - 1).toBe(1);
    expect(r.texto.length).toBeLessThan(RASCUNHO_VAZADO_EI.length / 2);
  });

  it("não mexe em respostas normais (casos reais de 28/12, 31/12 e 1/1)", () => {
    for (const texto of [
      PROVA_COM_GABARITO,
      ADAPTACAO_TEA,
      PLANO_SISTEMA_SOLAR,
      RUBRICA,
      COMO_CADASTRAR,
      PARECER_COM_BLOCO,
      PARECER_ANTIGO,
    ]) {
      expect(cortarRascunhoVazado(texto)).toEqual({ texto, cortou: false });
    }
  });

  it("não corta saudação nem frase curta antes do título", () => {
    const texto = `Olá, Ana!\n\n${PLANO}`;
    expect(cortarRascunhoVazado(texto)).toEqual({ texto, cortou: false });
  });

  it("não corta quando a resposta traz dois documentos com linhas em comum", () => {
    const texto = `${PLANO}\n\n${ATIVIDADE}`;
    expect(cortarRascunhoVazado(texto)).toEqual({ texto, cortou: false });
  });

  it("não corta duas versões da mesma prova, que repetem as questões sem sinal de rascunho", () => {
    const versao = (letra: string) =>
      ATIVIDADE.replace(
        "## Atividade: Frações com dobraduras",
        `## Prova de frações: versão ${letra}`,
      );
    const texto = `${versao("A")}\n\n${versao("B")}`;
    expect(cortarRascunhoVazado(texto)).toEqual({ texto, cortou: false });
  });

  it("corta o rascunho que vem com o mesmo título da resposta final", () => {
    const texto = [
      "pediu um plano de aula de frações para o 4º ano.",
      "De acordo com o CONTEXTO REAL, a turma é do 4º ano.",
      "Preciso seguir as regras: respostas curtas, uma habilidade só, bloco final.",
      "",
      PLANO,
      "",
      'A oferta de próxima ação pode ser: "Quer a atividade para imprimir?"',
      PLANO,
      "",
      "Quer a atividade para imprimir?",
    ].join("\n");
    const r = cortarRascunhoVazado(texto);
    expect(r.cortou).toBe(true);
    expect(r.texto).toBe(`${PLANO}\n\nQuer a atividade para imprimir?`);
  });

  it("corta o monólogo sem rascunho repetido quando há dois sinais internos", () => {
    const texto = [
      "O usuário pediu um plano de aula de frações.",
      "No PEDIDO ATUAL o ano é o 4º. Vou escrever o plano em uma página.",
      "",
      PLANO,
    ].join("\n");
    expect(cortarRascunhoVazado(texto)).toEqual({ texto: PLANO, cortou: true });
  });

  it("corta o monólogo que fala em usuário(a), com os parênteses", () => {
    const texto = [
      "O(a) usuário(a) pediu um plano de aula de frações.",
      "No PEDIDO ATUAL o ano é o 4º. Vou escrever o plano em uma página.",
      "",
      PLANO,
    ].join("\n");
    expect(cortarRascunhoVazado(texto)).toEqual({ texto: PLANO, cortou: true });
  });

  it("não corta duas versões de uma leitura em que um personagem diz 'Preciso seguir'", () => {
    const versao = (titulo: string) =>
      [
        `## ${titulo}`,
        "",
        "— Preciso seguir meu caminho — disse o coelho à tartaruga, antes de a corrida começar.",
        "1. Quem disse que precisava seguir o caminho? Responda com uma frase completa.",
        "2. Por que a tartaruga não desistiu da corrida? Explique com as suas palavras.",
        "3. Desenhe o final da história e escreva uma frase sobre o seu desenho.",
      ].join("\n");
    const texto = `${versao("Leitura: A corrida")}\n\n${versao("Leitura: A corrida (letra ampliada)")}`;
    expect(cortarRascunhoVazado(texto)).toEqual({ texto, cortou: false });
  });

  it("deixa como está quando não há título depois do rascunho", () => {
    const texto = [
      "pediu uma dica rápida de leitura.",
      "De acordo com o CONTEXTO REAL, a turma é do 2º ano.",
      "Preciso seguir as regras: respostas curtas.",
      "Leia em voz alta um trecho por dia e peça que a turma reconte com as próprias palavras.",
    ].join("\n");
    expect(cortarRascunhoVazado(texto)).toEqual({ texto, cortou: false });
  });

  it("não confunde texto de aula com sinal interno", () => {
    const texto = [
      "## Atividade: Cartaz das regras do jogo",
      "",
      "A tarefa é criar um cartaz com as regras do jogo escolhido pela turma.",
      "Regras:",
      "- Cada grupo escolhe um jogo.",
      "- Vamos escolher juntos o título do cartaz.",
      "",
      "## Como avaliar",
      "",
      "Observe se o cartaz traz as regras em ordem e com frases completas.",
    ].join("\n");
    expect(cortarRascunhoVazado(texto)).toEqual({ texto, cortou: false });
  });
});

describe("trava 2: texto para a família sem o bloco final", () => {
  it("tira fontes, habilidades, autores e leis do parecer real de 1/1/2027", () => {
    const r = tirarBlocoDeTextoParaFamilia(PARECER_COM_BLOCO);
    expect(r.tirou).toBe(true);
    for (const trecho of [
      "📎",
      "🎯",
      "📚",
      "⚖️",
      "Emilia Ferreiro",
      "Magda Soares",
      "LDB",
      "EF03LP07",
    ]) {
      expect(r.texto).not.toContain(trecho);
    }
    expect(r.texto.startsWith("## Parecer Descritivo — 1º Bimestre\n")).toBe(true);
    expect(r.texto.endsWith("para desenvolver a escuta e o respeito ao tempo dos colegas.")).toBe(
      true,
    );
  });

  it("mantém o bloco de plano, prova, adaptação e rubrica", () => {
    for (const texto of [
      PLANO,
      ATIVIDADE,
      PLANO_SISTEMA_SOLAR,
      PROVA_COM_GABARITO,
      ADAPTACAO_TEA,
      RUBRICA,
    ]) {
      expect(tirarBlocoDeTextoParaFamilia(texto)).toEqual({ texto, tirou: false });
    }
  });

  it("não mexe no parecer que já veio sem bloco e mantém o recado 'Para você'", () => {
    expect(tirarBlocoDeTextoParaFamilia(PARECER_ANTIGO)).toEqual({
      texto: PARECER_ANTIGO,
      tirou: false,
    });
  });

  it("tira também o traço e o título 'Bloco final' que sobrariam", () => {
    const texto = [
      "## Parecer Descritivo: Lucas",
      "",
      "Lucas lê com fluência e participa das aulas.",
      "",
      "---",
      "",
      "**Bloco final:**",
      BLOCO,
      "",
      "*Para você: usei os registros de leitura e de participação.*",
    ].join("\n");
    const r = tirarBlocoDeTextoParaFamilia(texto);
    expect(r.tirou).toBe(true);
    expect(r.texto).toBe(
      [
        "## Parecer Descritivo: Lucas",
        "",
        "Lucas lê com fluência e participa das aulas.",
        "",
        "*Para você: usei os registros de leitura e de participação.*",
      ].join("\n"),
    );
  });

  it("tira o bloco de bilhete sem título quando o pedido é um bilhete", () => {
    const bilhete = [
      "Queridas famílias,",
      "",
      "Nossa reunião será na sexta-feira, às 18h, na sala do 2º ano B. Contamos com a presença de vocês.",
      "",
      "Com carinho,",
      "Professora Ana",
    ].join("\n");
    const r = tirarBlocoDeTextoParaFamilia(
      `${bilhete}\n\n${BLOCO}`,
      "Escreva um bilhete para as famílias avisando da reunião de sexta às 18h",
    );
    expect(r).toEqual({ texto: bilhete, tirou: true });
  });

  it("sem pedido de texto para a família, resposta sem título fica como veio", () => {
    const texto = `Uma boa sondagem de leitura começa por uma lista curta de palavras.\n\n${BLOCO}`;
    expect(tirarBlocoDeTextoParaFamilia(texto, "Como faço uma sondagem de leitura?")).toEqual({
      texto,
      tirou: false,
    });
  });

  it("não usa o pedido quando a resposta é outro documento (plano de aula sobre o gênero bilhete)", () => {
    const plano = PLANO.replace("Frações no dia a dia", "O gênero bilhete");
    expect(
      tirarBlocoDeTextoParaFamilia(plano, "Plano de aula sobre o gênero bilhete para o 3º ano"),
    ).toEqual({ texto: plano, tirou: false });
  });

  it("pedido de atividade sobre o gênero bilhete não conta como texto para a família", () => {
    const atividade = ATIVIDADE.replace(
      "## Atividade: Frações com dobraduras",
      "## Escrevendo um bilhete",
    );
    expect(
      tirarBlocoDeTextoParaFamilia(
        atividade,
        "Crie uma atividade de escrita de bilhete para o 3º ano",
      ),
    ).toEqual({ texto: atividade, tirou: false });
  });

  it("ignora o [Contexto: ...] que o app acrescenta ao pedido", () => {
    const texto = `Comece por uma roda de conversa e registre o que a turma já sabe.\n\n${BLOCO}`;
    expect(
      tirarBlocoDeTextoParaFamilia(
        texto,
        "Como começo a aula de frações?\n\n[Contexto: Página: Pareceres. Turma: 4º ano A]",
      ),
    ).toEqual({ texto, tirou: false });
  });

  it("ignora o contexto inteiro, mesmo com colchete dentro dele", () => {
    const texto = `Separe um dia para cada componente e deixe a sexta para a revisão.\n\n${BLOCO}`;
    expect(
      tirarBlocoDeTextoParaFamilia(
        texto,
        "Como organizo a semana?\n\n[Contexto: Página: Início [2º bimestre] · Pareceres pendentes: 3]",
      ),
    ).toEqual({ texto, tirou: false });
  });

  it("'parecer' como verbo no pedido não conta como texto para a família", () => {
    const texto = `## Combinados da turma\n\nEscrevam juntos três combinados e deixem o cartaz à vista.\n\n${BLOCO}`;
    expect(
      tirarBlocoDeTextoParaFamilia(texto, "Como chamar a atenção da turma sem parecer bronca?"),
    ).toEqual({ texto, tirou: false });
    expect(
      tirarBlocoDeTextoParaFamilia(texto, "Quero combinar o silêncio, para não parecer castigo."),
    ).toEqual({ texto, tirou: false });
  });

  it("pelo pedido, vale 'o parecer', 'um parecer', 'parecer descritivo' e 'pareceres'", () => {
    const parecer = "Lucas lê com fluência e participa das aulas com ideias e perguntas.";
    for (const pedido of [
      "Escreva o parecer do Lucas",
      "Preciso de um parecer para o Lucas, do 3º ano",
      "parecer descritivo do Lucas",
      "Faça os pareceres do Lucas e da Bia",
    ]) {
      expect(tirarBlocoDeTextoParaFamilia(`${parecer}\n\n${BLOCO}`, pedido)).toEqual({
        texto: parecer,
        tirou: true,
      });
    }
  });

  it("parecer técnico é documento formal e mantém o bloco", () => {
    const texto = `## Parecer técnico: adaptação curricular do Lucas\n\nRecomenda-se manter o apoio de leitura.\n\n${BLOCO}`;
    expect(tirarBlocoDeTextoParaFamilia(texto)).toEqual({ texto, tirou: false });
  });

  it("acha o título do parecer depois de uma frase de abertura e atrás de emoji", () => {
    const corpo = "Lucas lê com fluência e participa das aulas com ideias e perguntas.";
    const comAbertura = `Aqui está, Ana:\n\n## Parecer Descritivo: Lucas\n\n${corpo}`;
    expect(tirarBlocoDeTextoParaFamilia(`${comAbertura}\n\n${BLOCO}`, "sim, pode fazer")).toEqual({
      texto: comAbertura,
      tirou: true,
    });
    const comEmoji = `📝 **Parecer Descritivo: Lucas**\n\n${corpo}`;
    expect(tirarBlocoDeTextoParaFamilia(`${comEmoji}\n\n${BLOCO}`)).toEqual({
      texto: comEmoji,
      tirou: true,
    });
  });

  it("tira também os itens em lista que vêm debaixo de uma linha do bloco", () => {
    const texto = [
      "## Parecer Descritivo: Lucas",
      "",
      "Lucas lê com fluência e participa das aulas.",
      "",
      "📎 **Fontes:** registros de leitura",
      "🎯 **Habilidades BNCC:**",
      "- EF03LP07: ler e compreender, com autonomia, textos curtos",
      "- EF03LP12: escrever com as regularidades da língua",
      "📚 **Apoio teórico:** Emilia Ferreiro",
      "⚖️ **Base legal:** LDB",
      "",
      "Quer que eu escreva o do próximo estudante?",
    ].join("\n");
    expect(tirarBlocoDeTextoParaFamilia(texto)).toEqual({
      texto: [
        "## Parecer Descritivo: Lucas",
        "",
        "Lucas lê com fluência e participa das aulas.",
        "",
        "Quer que eu escreva o do próximo estudante?",
      ].join("\n"),
      tirou: true,
    });
  });

  it("plano de aula com uma seção de recado para as famílias mantém o bloco", () => {
    const texto = [
      PLANO.split("\n📎")[0].trimEnd(),
      "",
      "## Recado para as famílias",
      "",
      "Peça que cada criança traga de casa uma embalagem vazia para a aula de sexta.",
      "",
      BLOCO,
    ].join("\n");
    expect(
      tirarBlocoDeTextoParaFamilia(
        texto,
        "Plano de aula de frações com um recado para as famílias",
      ),
    ).toEqual({ texto, tirou: false });
    expect(tirarBlocoDeTextoParaFamilia(texto, "sim, pode fazer")).toEqual({ texto, tirou: false });
  });

  it("bilhete seguido de atividade com título livre: o bloco é da atividade e fica", () => {
    const texto = [
      "## Bilhete para as famílias",
      "",
      "Nesta semana as crianças levam para casa um jogo de frações. Joguem juntos!",
      "",
      ATIVIDADE.replace("## Atividade: Frações com dobraduras", "## Caça ao tesouro das frações"),
    ].join("\n");
    expect(
      tirarBlocoDeTextoParaFamilia(
        texto,
        "Faça um bilhete para as famílias e uma atividade para casa",
      ),
    ).toEqual({ texto, tirou: false });
    expect(tirarBlocoDeTextoParaFamilia(texto, "sim, os dois")).toEqual({ texto, tirou: false });
  });

  it("atividade com título livre seguida de bilhete: o bloco do fim pode ser da atividade e fica", () => {
    const texto = [
      "## Caça ao tesouro das frações",
      "",
      "1. Esconda pela sala cartões com metades, terços e quartos.",
      "2. Cada dupla procura os cartões que formam um inteiro.",
      "",
      "## Bilhete para as famílias",
      "",
      "Nesta semana as crianças levam para casa um jogo de frações. Joguem juntos!",
      "",
      BLOCO,
    ].join("\n");
    expect(tirarBlocoDeTextoParaFamilia(texto, "sim, os dois")).toEqual({ texto, tirou: false });
  });

  it("dois pareceres na mesma resposta: os dois saem sem o bloco", () => {
    const parecer = (nome: string) =>
      [`## Parecer Descritivo: ${nome}`, "", `${nome} lê com fluência e participa das aulas.`].join(
        "\n",
      );
    const r = tirarBlocoDeTextoParaFamilia(
      `${parecer("Lucas")}\n\n${BLOCO}\n\n${parecer("Bia")}\n\n${BLOCO}`,
      "sim, pode fazer",
    );
    expect(r).toEqual({ texto: `${parecer("Lucas")}\n\n${parecer("Bia")}`, tirou: true });
  });

  it("bilhete com título sai sem o bloco mesmo quando o pedido fala de prova", () => {
    const bilhete = [
      "## Bilhete para as famílias",
      "",
      "A prova de Matemática será na sexta-feira. Revisem em casa as páginas 20 a 24 do caderno.",
    ].join("\n");
    expect(
      tirarBlocoDeTextoParaFamilia(
        `${bilhete}\n\n${BLOCO}`,
        "Escreva um bilhete para as famílias sobre a prova de sexta",
      ),
    ).toEqual({ texto: bilhete, tirou: true });
  });

  it("em resposta com parecer e plano, tira só o bloco do parecer", () => {
    const parecer = [
      "## Parecer Descritivo: Lucas",
      "",
      "Lucas lê com fluência e participa das aulas.",
    ].join("\n");
    const r = tirarBlocoDeTextoParaFamilia(`${parecer}\n\n${BLOCO}\n\n${PLANO}`);
    expect(r).toEqual({ texto: `${parecer}\n\n${PLANO}`, tirou: true });
  });

  it("continua no parecer com seção própria (Próximos passos) quando o pedido é só o parecer", () => {
    const texto = [
      "## Parecer Descritivo: Lucas",
      "",
      "Lucas lê com fluência e participa das aulas.",
      "",
      "## Próximos passos",
      "",
      "Continuar com leituras diárias em voz alta.",
      "",
      BLOCO,
    ].join("\n");
    const r = tirarBlocoDeTextoParaFamilia(texto, "Escreva o parecer descritivo do Lucas");
    expect(r.tirou).toBe(true);
    expect(r.texto.endsWith("Continuar com leituras diárias em voz alta.")).toBe(true);
    // Subtítulo "###" é parte do mesmo texto, com qualquer pedido.
    const comSubtitulo = texto.replace("## Próximos passos", "### Próximos passos");
    const r2 = tirarBlocoDeTextoParaFamilia(comSubtitulo, "sim, pode fazer");
    expect(r2.tirou).toBe(true);
    expect(r2.texto.endsWith("Continuar com leituras diárias em voz alta.")).toBe(true);
  });

  it("não apaga linha de bilhete que só começa com o mesmo emoji do bloco", () => {
    const texto = [
      "## Bilhete para as famílias",
      "",
      "📚 Feira do livro: sábado, das 9h às 12h, no pátio da escola.",
      "📎 Anexo: lista de livros sugeridos para cada turma.",
    ].join("\n");
    expect(tirarBlocoDeTextoParaFamilia(texto)).toEqual({ texto, tirou: false });
  });
});

describe("aplicarTravas", () => {
  it("não muda resposta normal e não acusa nenhuma trava", () => {
    expect(aplicarTravas(PLANO_SISTEMA_SOLAR, "Plano de aula sobre o sistema solar")).toEqual({
      texto: PLANO_SISTEMA_SOLAR,
      aplicadas: [],
    });
  });

  it("diz qual trava agiu em cada caso real de 1/1/2027", () => {
    expect(
      aplicarTravas(RASCUNHO_VAZADO_EI, "Atividade de alfabetização para o Pré II").aplicadas,
    ).toEqual(["rascunho"]);
    expect(aplicarTravas(PARECER_COM_BLOCO, "Escreva um parecer descritivo").aplicadas).toEqual([
      "bloco_familia",
    ]);
  });

  it("corta primeiro o rascunho e depois tira o bloco do parecer que sobrou", () => {
    const texto = [
      "pediu um parecer descritivo do Lucas.",
      "De acordo com o CONTEXTO REAL, a turma é do 3º ano.",
      "Preciso seguir as regras: texto corrido em 3ª pessoa.",
      PARECER_COM_BLOCO,
    ].join("\n");
    const r = aplicarTravas(texto, "Escreva um parecer descritivo do Lucas");
    expect(r.aplicadas).toEqual(["rascunho", "bloco_familia"]);
    expect(r.texto.startsWith("## Parecer Descritivo — 1º Bimestre\n")).toBe(true);
    expect(r.texto).not.toContain("📚");
    expect(r.texto).not.toContain("CONTEXTO REAL");
  });

  describe("data que não bate com o dia da semana", () => {
    /** Dia da medição: sábado, 2 de janeiro de 2027. */
    const hoje = { ano: 2027, mes: 1, dia: 2 };
    const PEDIDO_DO_BILHETE =
      "Escreva um bilhete para as famílias do 2º ano B avisando que a reunião de pais será na sexta-feira, às 18h, na sala da turma.";
    const SEM_A_DATA = BILHETE_COM_DATA_ERRADA.replace(", dia 7 de janeiro de 2027", "");

    it("bilhete real de 2/1/2027: a data inventada sai e a trava aparece como 'data'", () => {
      expect(aplicarTravas(BILHETE_COM_DATA_ERRADA, PEDIDO_DO_BILHETE, { hoje })).toEqual({
        texto: SEM_A_DATA,
        aplicadas: ["data"],
      });
    });

    it("sem saber mais nada da conversa, o pedido vale como tudo o que foi dito", () => {
      expect(aplicarTravas(BILHETE_COM_DATA_ERRADA, PEDIDO_DO_BILHETE).texto).toBe(SEM_A_DATA);
    });

    it("tira o bloco do bilhete e depois a data", () => {
      const r = aplicarTravas(`${BILHETE_COM_DATA_ERRADA}\n\n${BLOCO}`, PEDIDO_DO_BILHETE, {
        hoje,
      });
      expect(r).toEqual({ texto: SEM_A_DATA, aplicadas: ["bloco_familia", "data"] });
    });

    it("dia da semana que só está no '[Contexto: ...]' do app não conta como dito pela professora", () => {
      const pedido =
        "Escreva um bilhete para as famílias sobre a reunião de pais.\n\n[Contexto: Turma: 2º ano B · aula de sexta-feira]";
      expect(aplicarTravas(BILHETE_COM_DATA_ERRADA, pedido, { hoje })).toEqual({
        texto: BILHETE_COM_DATA_ERRADA,
        aplicadas: [],
      });
    });

    it("o '[Contexto: ...]' do app junto do pedido da professora não atrapalha", () => {
      const pedido = `${PEDIDO_DO_BILHETE}\n\n[Contexto: Turma: 2º ano B]`;
      expect(aplicarTravas(BILHETE_COM_DATA_ERRADA, pedido, { hoje }).aplicadas).toEqual(["data"]);
    });

    it("com a conversa inteira: data dita pela professora em mensagem anterior fica", () => {
      const falas = ["A reunião de pais vai ser no dia 7 de janeiro.", PEDIDO_DO_BILHETE];
      expect(
        aplicarTravas(BILHETE_COM_DATA_ERRADA, PEDIDO_DO_BILHETE, {
          falas,
          visto: falas.join("\n"),
          hoje,
        }),
      ).toEqual({ texto: BILHETE_COM_DATA_ERRADA, aplicadas: [] });
    });
  });
});
