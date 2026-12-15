import { describe, expect, it } from "vitest";
import {
  alunoCitado,
  assinaturaConfere,
  chaveTelefone,
  destinoSugerido,
  mensagensDoAviso,
} from "../../../supabase/functions/whatsapp-webhook/logica";

const aviso = (mensagens: unknown[]) => ({
  entry: [{ changes: [{ value: { metadata: { phone_number_id: "111" }, messages: mensagens } }] }],
});

describe("mensagensDoAviso", () => {
  it("lê texto e áudio e marca o resto como outro", () => {
    const ms = mensagensDoAviso(
      aviso([
        { id: "a", from: "5521999991234", type: "text", text: { body: "O Bento leu hoje" } },
        { id: "b", from: "5521999991234", type: "audio", audio: { id: "midia1" } },
        { id: "c", from: "5521999991234", type: "image", image: { id: "x" } },
      ]),
    );
    expect(ms.map((m) => m.tipo)).toEqual(["texto", "audio", "outro"]);
    expect(ms[0].texto).toBe("O Bento leu hoje");
    expect(ms[1].midiaId).toBe("midia1");
    expect(ms[0].numeroId).toBe("111");
  });
  it("ignora avisos sem mensagem (status de entrega) e lixo", () => {
    expect(mensagensDoAviso({ entry: [{ changes: [{ value: { statuses: [{}] } }] }] })).toEqual([]);
    expect(mensagensDoAviso(null)).toEqual([]);
    expect(mensagensDoAviso("x")).toEqual([]);
  });
});

describe("chaveTelefone", () => {
  it("iguala as várias formas de escrever o mesmo celular", () => {
    const k = chaveTelefone("(21) 99999-1234");
    expect(k).toBe("2199991234");
    expect(chaveTelefone("+55 21 99999 1234")).toBe(k);
    expect(chaveTelefone("5521999991234")).toBe(k);
    // O WhatsApp às vezes manda sem o 9 da frente.
    expect(chaveTelefone("552199991234")).toBe(k);
    expect(chaveTelefone("021 99999-1234")).toBe(k);
  });
  it("recusa número incompleto", () => {
    expect(chaveTelefone("99999-1234")).toBeNull();
    expect(chaveTelefone("")).toBeNull();
    expect(chaveTelefone(null)).toBeNull();
  });
});

describe("alunoCitado", () => {
  const alunos = [
    { id: "1", nome: "Bento Xavier" },
    { id: "2", nome: "Bento da Cruz" },
    { id: "3", nome: "Ana Júlia Souza" },
  ];
  it("acha o aluno único pelo primeiro nome, sem acento", () => {
    expect(alunoCitado("a ana leu bem hoje", alunos)).toEqual({
      aluno_id: "3",
      aluno_nome: "Ana Júlia Souza",
    });
  });
  it("com dois alunos de mesmo nome, manda só o nome para o app perguntar", () => {
    expect(alunoCitado("O Bento leu hoje", alunos)).toEqual({
      aluno_id: null,
      aluno_nome: "Bento",
    });
  });
  it("o sobrenome dito desempata", () => {
    expect(alunoCitado("O Bento Cruz faltou", alunos).aluno_id).toBe("2");
  });
  it("sem aluno citado, fica vazio", () => {
    expect(alunoCitado("reunião de pais amanhã", alunos)).toEqual({
      aluno_id: null,
      aluno_nome: null,
    });
  });
});

describe("destinoSugerido", () => {
  it("sugere pelo assunto", () => {
    expect(destinoSugerido("lembrar da reunião de pais amanhã", false)).toBe("agenda");
    expect(destinoSugerido("o Bento chegou com o laudo de TEA", true)).toBe("inclusao_pei");
    expect(destinoSugerido("o Bento leu a frase inteira", true)).toBe("registro");
    expect(destinoSugerido("hoje foi tranquilo", false)).toBe("diario");
  });
});

describe("assinaturaConfere", () => {
  it("aceita só a assinatura feita com o segredo certo", async () => {
    const corpo = '{"a":1}';
    const enc = new TextEncoder();
    const chave = await crypto.subtle.importKey(
      "raw",
      enc.encode("segredo"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(corpo)));
    const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
    expect(await assinaturaConfere(corpo, `sha256=${hex}`, "segredo")).toBe(true);
    expect(await assinaturaConfere(corpo, `sha256=${hex}`, "outro")).toBe(false);
    expect(await assinaturaConfere(corpo + " ", `sha256=${hex}`, "segredo")).toBe(false);
    expect(await assinaturaConfere(corpo, null, "segredo")).toBe(false);
    expect(await assinaturaConfere(corpo, `sha256=${hex}`, "")).toBe(false);
  });
});

import { ATIVIDADES } from "../../../supabase/functions/whatsapp-webhook/_gerado/atividades";
import {
  prontasParaPedido,
  respostaPara,
  tipoDaMensagem,
} from "../../../supabase/functions/whatsapp-webhook/logica";

describe("tipoDaMensagem", () => {
  it("separa pedido de anotação", () => {
    expect(tipoDaMensagem("Quero uma atividade de frações para o 4º ano")).toBe("atividade");
    expect(tipoDaMensagem("preciso de uns exercícios de divisão")).toBe("atividade");
    expect(tipoDaMensagem("monte uma aula sobre sistema solar para o terceiro ano")).toBe("aula");
    expect(tipoDaMensagem("O Bento fez a atividade sozinho hoje")).toBe("anotacao");
    expect(tipoDaMensagem("hoje a aula foi tranquila")).toBe("anotacao");
    expect(tipoDaMensagem("lembrar da reunião amanhã")).toBe("anotacao");
  });
});

describe("prontasParaPedido", () => {
  it("conta fichas do assunto no ano pedido", () => {
    const quarto = prontasParaPedido("Quero uma atividade de frações para o 4º ano", ATIVIDADES);
    const todos = prontasParaPedido("Quero uma atividade de frações", ATIVIDADES);
    expect(quarto).toBeGreaterThan(0);
    expect(todos).toBeGreaterThanOrEqual(quarto);
  });
  it("sem assunto ou com assunto que não existe, não conta nada", () => {
    expect(prontasParaPedido("quero uma atividade para o 4º ano", ATIVIDADES)).toBe(0);
    expect(prontasParaPedido("quero uma atividade de xilofonologia", ATIVIDADES)).toBe(0);
  });
});

describe("respostaPara", () => {
  it("tem uma frase para cada caso", () => {
    expect(respostaPara("anotacao", { alunoNome: "Bento" })).toContain(
      "O registro foi guardado (Bento)",
    );
    expect(respostaPara("atividade", { prontas: 2 })).toContain("2 atividades prontas");
    expect(respostaPara("atividade", { prontas: 1 })).toContain("1 atividade pronta ");
    expect(respostaPara("atividade", { prontas: 0 })).toContain("a Sofia monta");
    expect(respostaPara("aula", {})).toContain("Sua aula já estará separada");
  });
});

import {
  inicioDoDiaEDoMes,
  limiteDePdf,
  prontasDoPedido,
  respostaDoPdf,
  type AtividadePronta,
} from "../../../supabase/functions/whatsapp-webhook/logica";

describe("PDF pelo WhatsApp", () => {
  it("a atividade mais próxima vem primeiro e traz atividade e conceito", () => {
    const [melhor] = prontasDoPedido(
      "Quero uma atividade de frações para o 4º ano",
      ATIVIDADES as AtividadePronta[],
    );
    expect(melhor[0]).toBe("4º ano");
    expect(melhor[2].toLowerCase()).toContain("fraç");
    expect(melhor[4]?.[0]).toMatch(/\.pdf$/);
    expect(melhor[5]?.[0]).toMatch(/\.pdf$/);
  });
  it("respeita 5 por dia e 20 por mês", () => {
    expect(limiteDePdf(0, 0)).toBe("ok");
    expect(limiteDePdf(4, 19)).toBe("ok");
    expect(limiteDePdf(5, 5)).toBe("dia");
    expect(limiteDePdf(1, 20)).toBe("mes");
  });
  it("o dia e o mês viram no horário de Brasília", () => {
    // 01:30 UTC de 1º de janeiro ainda é 22:30 de 31 de dezembro no Brasil.
    const r = inicioDoDiaEDoMes(new Date("2027-01-01T01:30:00Z"));
    expect(r.dia).toBe("2026-12-31T03:00:00.000Z");
    expect(r.mes).toBe("2026-12-01T03:00:00.000Z");
  });
  it("avisa o que foi junto e quando o limite acabou", () => {
    expect(respostaDoPdf("enviado", { titulo: "Frações unitárias", outras: 2 })).toContain(
      "mais 2 atividades prontas",
    );
    expect(respostaDoPdf("dia", { titulo: "Frações unitárias", outras: 0 })).toContain(
      "5 PDFs de hoje",
    );
    expect(respostaDoPdf("mes", { titulo: "Frações unitárias", outras: 0 })).toContain(
      "20 PDFs deste mês",
    );
  });
});

import { saudacao } from "../../../supabase/functions/whatsapp-webhook/logica";

describe("saudacao", () => {
  it("chama a professora pelo primeiro nome", () => {
    expect(saudacao("ana paula souza")).toBe("Ok, Ana. ");
    expect(respostaPara("anotacao", { nome: "Pedro Ferreira", alunoNome: "Bento Xavier" })).toBe(
      'Ok, Pedro. O registro foi guardado (Bento Xavier). Ele está te esperando no AgilizaProf, em "Para confirmar". Bom trabalho por aí! 💛',
    );
    expect(respostaPara("atividade", { nome: "Ana", prontas: 2 })).toMatch(
      /^Ok, Ana\. O pedido foi guardado\./,
    );
  });
  it("sem nome no cadastro (ou com e-mail no lugar), fica só Ok", () => {
    expect(saudacao(null)).toBe("Ok. ");
    expect(saudacao("ana@escola.com")).toBe("Ok. ");
  });
});

import {
  ehAgradecimento,
  respostaDoAgradecimento,
  variacaoDe,
} from "../../../supabase/functions/whatsapp-webhook/logica";

describe("respostas variadas", () => {
  it("a mesma situação tem várias frases, todas dizendo que foi guardado", () => {
    const frases = new Set<string>();
    for (let vez = 0; vez < 200; vez++) {
      const f = respostaPara("anotacao", { nome: "Ana", alunoNome: "Bento" }, vez);
      expect(f).toMatch(/guardad|Guardei/);
      expect(f).toContain("Ana");
      expect(f).toContain("(Bento)");
      expect(f).toContain("Para confirmar");
      frases.add(f);
    }
    expect(frases.size).toBeGreaterThan(50);
    const pedidos = new Set<string>();
    for (let vez = 0; vez < 200; vez++) {
      const f = respostaPara("atividade", { nome: "Ana", prontas: 2 }, vez);
      expect(f).toContain("2 atividades prontas");
      pedidos.add(f);
      expect(respostaDoPdf("dia", { titulo: "Frações", outras: 0 }, vez)).toContain(
        "5 PDFs de hoje",
      );
      expect(respostaDoPdf("enviado", { titulo: "Frações", outras: 0 }, vez)).toContain(
        "Frações (atividade e conceito)",
      );
    }
    expect(pedidos.size).toBeGreaterThan(50);
  });
  it("a variação sai do id da mensagem e não muda para o mesmo id", () => {
    expect(variacaoDe("wamid.ABC")).toBe(variacaoDe("wamid.ABC"));
    expect(variacaoDe("wamid.ABC")).not.toBe(variacaoDe("wamid.ABD"));
  });
});

describe("agradecimento", () => {
  it("reconhece quem só agradeceu", () => {
    for (const t of [
      "Obrigada!",
      "muito obrigado",
      "Valeu, Sofia 💛",
      "brigada viu",
      "Obrigada pela ajuda, boa noite",
      "Gratidão",
      "obg",
    ])
      expect(ehAgradecimento(t), t).toBe(true);
  });
  it("não confunde com anotação nem com pedido", () => {
    for (const t of [
      "O Bento agradeceu a ajuda do colega e terminou a atividade sozinho",
      "Obrigada, mas o Miguel ainda não entregou o trabalho de ciências",
      "Quero uma atividade de frações para o 4º ano, obrigada",
      "A turma foi muito bem hoje",
    ])
      expect(ehAgradecimento(t), t).toBe(false);
  });
  it("responde com carinho, pelo nome, de mais de um jeito", () => {
    const frases = new Set<string>();
    for (let vez = 0; vez < 12; vez++) frases.add(respostaDoAgradecimento("ana paula", vez));
    expect(frases.size).toBe(6);
    for (const f of frases) expect(f).toContain("Ana");
    expect(respostaDoAgradecimento(null, 0)).toBe(
      "Por nada! Estou sempre por aqui quando você precisar. 💛",
    );
  });
});
