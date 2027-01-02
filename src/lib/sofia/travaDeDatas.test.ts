import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ADAPTACAO_TEA,
  BILHETE_COM_DATA_ERRADA,
  COMO_CADASTRAR,
  PARECER_ANTIGO,
  PARECER_COM_BLOCO,
  PLANO_SISTEMA_SOLAR,
  PROVA_COM_GABARITO,
  RECADO_LEITURA,
  RUBRICA,
} from "./__fixtures__/respostasReais";
import { tirarDataQueNaoBate, type ConversaDoPedido } from "./travaDeDatas";

/** Dia da medição em que o defeito apareceu: sábado, 2 de janeiro de 2027. */
const HOJE = { ano: 2027, mes: 1, dia: 2 };

/** O pedido real: diz o dia da semana e a hora, não diz a data. */
const PEDIDO_DO_BILHETE =
  "Escreva um bilhete para as famílias do 2º ano B avisando que a reunião de pais será na sexta-feira, às 18h, na sala da turma.";

/** Passa o texto pela trava numa conversa de uma mensagem só (o pedido). */
function trava(
  texto: string,
  pedido = PEDIDO_DO_BILHETE,
  conversa: Partial<ConversaDoPedido> = {},
) {
  return tirarDataQueNaoBate(texto, { falas: [pedido], visto: pedido, hoje: HOJE, ...conversa });
}

function ficaComoVeio(texto: string, pedido?: string, conversa?: Partial<ConversaDoPedido>) {
  expect(trava(texto, pedido, conversa)).toEqual({ texto, tirou: false });
}

describe("trava 3: data que não bate com o dia da semana", () => {
  describe("caso real de 2/1/2027", () => {
    it("bilhete com a data inventada (7/1/2027 é quinta): a data sai e a sexta-feira do pedido fica", () => {
      const r = trava(BILHETE_COM_DATA_ERRADA);
      expect(r.tirou).toBe(true);
      expect(r.texto).toContain(
        "que acontecerá na próxima sexta-feira, às 18h, em nossa sala de aula.",
      );
      expect(r.texto).toBe(BILHETE_COM_DATA_ERRADA.replace(", dia 7 de janeiro de 2027", ""));
    });

    it("a mesma frase sem o ano: 7 de janeiro não é sexta nem na vez passada nem na próxima, e sai", () => {
      expect(trava("A reunião será na próxima sexta-feira, dia 7 de janeiro, às 18h.")).toEqual({
        texto: "A reunião será na próxima sexta-feira, às 18h.",
        tirou: true,
      });
    });
  });

  describe("o que fica como veio", () => {
    it("data que bate com o dia da semana", () => {
      ficaComoVeio("A reunião será na sexta-feira, dia 8 de janeiro de 2027, às 18h.");
    });

    it("sem o ano, data que bate na próxima vez em que ela cai (8/1/2027 é sexta)", () => {
      ficaComoVeio("A reunião será na sexta-feira, 8 de janeiro, às 18h.");
    });

    it("sem o ano, data que bate na última vez em que ela caiu (30/12/2026 foi quarta)", () => {
      ficaComoVeio(
        "Na quarta-feira, 30 de dezembro, a turma apresentou os trabalhos.",
        "Escreva um recado contando que na quarta-feira a turma apresentou os trabalhos.",
      );
    });

    it("data que a professora escreveu no pedido, mesmo sem bater com o dia da semana", () => {
      ficaComoVeio(
        "A reunião será na sexta-feira, dia 7 de janeiro de 2027, às 18h.",
        "Escreva um bilhete: a reunião de pais será na sexta-feira, dia 7 de janeiro, às 18h.",
      );
    });

    it("data do pedido escrita de outro jeito (07/01)", () => {
      ficaComoVeio(
        "A reunião será na sexta-feira, dia 7 de janeiro, às 18h.",
        "Bilhete da reunião de pais: sexta-feira, 07/01, às 18h.",
      );
    });

    it("a professora escreveu só o dia do mês (dia 7)", () => {
      ficaComoVeio(
        "A reunião será na sexta-feira, dia 7 de janeiro, às 18h.",
        "Escreva um bilhete: a reunião de pais será na sexta-feira, dia 7, às 18h.",
      );
    });

    it("a professora escreveu o dia do mês sem a palavra 'dia' (sexta-feira 14)", () => {
      // 14 de janeiro de 2027 é quinta: o engano é dela, e o número dela fica.
      ficaComoVeio(
        "O passeio será na sexta-feira, 14 de janeiro, às 8h.",
        "Escreva um bilhete: passeio ao zoológico na sexta-feira 14, saída às 8h.",
      );
    });

    it("dia da semana que não veio da professora: não dá para saber qual dos dois está errado", () => {
      // 7 de setembro de 1822 foi um sábado: aqui o errado é o dia da semana, e a data é o fato.
      ficaComoVeio(
        "No domingo, 7 de setembro de 1822, Dom Pedro proclamou a Independência do Brasil.",
        "Escreva um texto curto sobre a Independência do Brasil para o 4º ano.",
      );
    });

    it("data que está no que o modelo leu (contexto ou mensagem anterior), fora do pedido", () => {
      ficaComoVeio("A reunião será na sexta-feira, dia 7 de janeiro, às 18h.", PEDIDO_DO_BILHETE, {
        visto: `Agenda da escola: reunião de pais em 07/01/2027.\n${PEDIDO_DO_BILHETE}`,
      });
    });

    it("data que o modelo leu no formato do sistema (2027-01-07)", () => {
      ficaComoVeio("A reunião será na sexta-feira, dia 7 de janeiro, às 18h.", PEDIDO_DO_BILHETE, {
        visto: `Reunião de pais registrada em 2027-01-07.\n${PEDIDO_DO_BILHETE}`,
      });
    });

    it("data que o modelo leu com o mês abreviado (7 de jan.)", () => {
      ficaComoVeio("A reunião será na sexta-feira, dia 7 de janeiro, às 18h.", PEDIDO_DO_BILHETE, {
        visto: `Próximos eventos: 7 de jan. reunião de pais.\n${PEDIDO_DO_BILHETE}`,
      });
    });

    it("pedido com foto: a data pode ter sido lida na imagem", () => {
      ficaComoVeio(BILHETE_COM_DATA_ERRADA, PEDIDO_DO_BILHETE, { comImagem: true });
    });

    it("dia da semana e data em frases diferentes", () => {
      ficaComoVeio(
        "Na sexta-feira faremos a revisão. A prova será em 7 de janeiro de 2027, às 8h.",
        "Avise que na sexta-feira tem revisão e que depois vem a prova.",
      );
    });

    it("sem o ano, a data de hoje (2/1/2027 é sábado)", () => {
      ficaComoVeio(
        "A festa da família é hoje, sábado, 2 de janeiro, às 9h.",
        "Escreva um lembrete: a festa da família é hoje, sábado, às 9h.",
      );
    });

    it("dia da semana numa linha e data na linha de baixo", () => {
      ficaComoVeio(
        "- Reunião de pais: sexta-feira\n- 7 de janeiro: entrega dos boletins",
        "Monte a lista de avisos: reunião de pais na sexta-feira e entrega dos boletins.",
      );
    });

    it("fração depois do dia da semana (2/3 da turma; 2 de março não cai em sexta)", () => {
      ficaComoVeio(
        "Na sexta-feira 2/3 da turma já tinha terminado a leitura do livro.",
        "Escreva um relato: na sexta-feira a maior parte da turma terminou a leitura.",
      );
    });

    it("números que podem ser fração ou data (7/1, sem zero e sem ano)", () => {
      ficaComoVeio("A reunião será na sexta-feira, 7/1, às 18h.");
    });

    it("dois algarismos de cada lado, mas seguido de 'dos' (10/11 dos alunos)", () => {
      ficaComoVeio(
        "Na sexta-feira, 10/11 dos alunos entregaram o trabalho.",
        "Escreva um relato: na sexta-feira quase todos entregaram o trabalho.",
      );
    });

    it("números com barra que não são dia e mês (12/20 alunos)", () => {
      ficaComoVeio(
        "Na sexta-feira 12/20 alunos participaram do simulado.",
        "Escreva um relato do simulado de sexta-feira.",
      );
    });

    it("ano com dois algarismos que bate (08/01/27 é sexta)", () => {
      ficaComoVeio("A reunião será na sexta-feira, 08/01/27, às 18h.");
    });

    it("mais de um dia junto (dias 7 e 8 de janeiro)", () => {
      ficaComoVeio("A feira será na sexta-feira, dias 7 e 8 de janeiro, no pátio.");
    });

    it("parêntese com mais coisa além da data", () => {
      ficaComoVeio("A reunião será na sexta-feira (07/01, às 18h), na sala da turma.");
    });

    it("negrito que abre na data e não fecha nela", () => {
      ficaComoVeio("A reunião será na sexta-feira, **dia 7 de janeiro, às 18h**, na sala.");
    });

    it("construção com a data na frente que a trava não conhece", () => {
      ficaComoVeio("A reunião será dia 7 de janeiro (sexta-feira), às 18h.");
    });

    it("respostas reais sem dia da semana junto de data", () => {
      const reais: Array<[string, string]> = [
        [RECADO_LEITURA, "Escreva um recado para a família do Lucas, do 3º ano."],
        [PARECER_COM_BLOCO, "Escreva um parecer descritivo do bimestre para o aluno Lucas"],
        [PARECER_ANTIGO, "Escreva um parecer descritivo do bimestre para o aluno Lucas"],
        [PROVA_COM_GABARITO, "Prova de ciências para o 5º ano, para aplicar na sexta-feira"],
        [ADAPTACAO_TEA, "Adapte uma atividade de frações para um aluno com TEA"],
        [PLANO_SISTEMA_SOLAR, "Plano de aula sobre o sistema solar para a aula de quinta-feira"],
        [RUBRICA, "Rubrica para avaliar apresentação oral na segunda-feira"],
        [COMO_CADASTRAR, "Como cadastro um aluno novo? Preciso disso até sábado."],
      ];
      for (const [resposta, pedido] of reais) ficaComoVeio(resposta, pedido);
    });
  });

  describe("outros jeitos de escrever o dia da semana e a data", () => {
    it("data entre parênteses: (07/01)", () => {
      expect(trava("A reunião será na sexta-feira (07/01), às 18h.").texto).toBe(
        "A reunião será na sexta-feira, às 18h.",
      );
    });

    it("data em números, com o ano", () => {
      expect(trava("Reunião de pais: sexta-feira, 07/01/2027, às 18h.").texto).toBe(
        "Reunião de pais: sexta-feira, às 18h.",
      );
    });

    it("sem vírgula entre o dia da semana e a data", () => {
      expect(trava("Esperamos vocês na sexta-feira 7 de janeiro, às 18h.").texto).toBe(
        "Esperamos vocês na sexta-feira, às 18h.",
      );
    });

    it("com travessão", () => {
      expect(trava("Sexta-feira – 07/01 – 18h, na sala da turma").texto).toBe(
        "Sexta-feira – 18h, na sala da turma",
      );
    });

    it("linha de data de um convite", () => {
      expect(
        trava("📅 **Data:** sexta-feira, 7 de janeiro de 2027\n⏰ **Horário:** 18h").texto,
      ).toBe("📅 **Data:** sexta-feira\n⏰ **Horário:** 18h");
    });

    it("data impossível também sai (31 de fevereiro de 2027 'viraria' 3 de março, uma quarta)", () => {
      expect(
        trava(
          "A reunião será na quarta-feira, dia 31 de fevereiro de 2027, às 18h.",
          "Escreva um bilhete avisando da reunião de pais na quarta-feira, às 18h.",
        ).texto,
      ).toBe("A reunião será na quarta-feira, às 18h.");
    });

    it("negrito em volta do dia da semana e da data: o negrito continua fechado", () => {
      expect(
        trava("A reunião será na **sexta-feira, dia 7 de janeiro de 2027**, às **18h**.").texto,
      ).toBe("A reunião será na **sexta-feira**, às **18h**.");
    });

    it("negrito só na data", () => {
      expect(trava("A reunião será na sexta-feira, **dia 7 de janeiro**, às 18h.").texto).toBe(
        "A reunião será na sexta-feira, às 18h.",
      );
    });

    it("um negrito no dia da semana e outro na data", () => {
      expect(trava("A reunião será na **sexta-feira**, **7 de janeiro**, às 18h.").texto).toBe(
        "A reunião será na **sexta-feira**, às 18h.",
      );
    });

    it("data na frente e dia da semana entre parênteses: no dia 7 de janeiro (sexta-feira)", () => {
      expect(trava("A reunião será no dia 7 de janeiro de 2027 (sexta-feira), às 18h.").texto).toBe(
        "A reunião será na sexta-feira, às 18h.",
      );
    });

    it("o mesmo com sábado, que pede 'no'", () => {
      // 8 de janeiro foi quinta em 2026 e é sexta em 2027.
      expect(
        trava(
          "No dia 8 de janeiro (sábado), às 9h, teremos a festa da família.",
          "Escreva um bilhete avisando da festa da família no sábado, às 9h.",
        ).texto,
      ).toBe("No sábado, às 9h, teremos a festa da família.");
    });

    it("linha de data com a data na frente", () => {
      expect(trava("**Data:** 07/01/2027 (sexta-feira)\n**Horário:** 18h").texto).toBe(
        "**Data:** sexta-feira\n**Horário:** 18h",
      );
    });

    it("dois dias da semana com data: só sai a que não bate", () => {
      expect(
        trava(
          "A semana de provas vai de segunda-feira, 4 de janeiro, a sexta-feira, 7 de janeiro.",
          "Escreva um recado avisando que a semana de provas vai de segunda-feira a sexta-feira.",
        ),
      ).toEqual({
        texto: "A semana de provas vai de segunda-feira, 4 de janeiro, a sexta-feira.",
        tirou: true,
      });
    });
  });

  describe("de onde vem o dia da semana da professora", () => {
    it("ela escreveu 'na sexta', sem 'feira'", () => {
      expect(
        trava(
          "A reunião será na sexta-feira, dia 7 de janeiro, às 18h.",
          "Bilhete pras famílias: reunião de pais na sexta às 18h.",
        ).texto,
      ).toBe("A reunião será na sexta-feira, às 18h.");
    });

    it("ela disse o dia da semana numa mensagem anterior da conversa", () => {
      const falas = [PEDIDO_DO_BILHETE, "Deixe mais curto."];
      expect(
        tirarDataQueNaoBate("Reunião de pais na sexta-feira, dia 7 de janeiro, às 18h.", {
          falas,
          visto: falas.join("\n"),
          hoje: HOJE,
        }),
      ).toEqual({ texto: "Reunião de pais na sexta-feira, às 18h.", tirou: true });
    });

    it("ela falou de outro dia da semana: não mexe", () => {
      ficaComoVeio(
        "A reunião será na sexta-feira, dia 7 de janeiro, às 18h.",
        "Escreva um bilhete avisando que a reunião de pais será na quinta-feira, às 18h.",
      );
    });
  });

  describe("sem dizer que dia é hoje, vale o dia em Brasília", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const PEDIDO = "Escreva um recado contando que a confraternização foi na quinta-feira.";
    const RESPOSTA = "A confraternização foi na quinta-feira, 1º de janeiro, no pátio.";
    const conversa = { falas: [PEDIDO], visto: PEDIDO };

    it("23h30 de 1/1/2027 em Brasília (já é dia 2 em Londres): o último 1º de janeiro foi o de 2026, uma quinta", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2027-01-02T02:30:00Z"));
      expect(tirarDataQueNaoBate(RESPOSTA, conversa)).toEqual({ texto: RESPOSTA, tirou: false });
    });

    it("meio-dia de 2/1/2027 em Brasília: o último 1º de janeiro foi ontem, uma sexta, e a data sai", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2027-01-02T15:00:00Z"));
      expect(tirarDataQueNaoBate(RESPOSTA, conversa)).toEqual({
        texto: "A confraternização foi na quinta-feira, no pátio.",
        tirou: true,
      });
    });
  });
});
