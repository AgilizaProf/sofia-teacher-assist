import { describe, expect, it } from "vitest";
import { quebrarLinhas, textoParaPdf } from "../../../supabase/functions/_shared/texto-pdf";
import {
  pedeParecer,
  registrosUnicos,
  respostaParecerPoucosRegistros,
  MINIMO_DE_REGISTROS,
  alunoCitado,
  assinaturaConfere,
  chaveTelefone,
  destinoSugerido,
  mensagensDoAviso,
  pedidoVago,
  respostaDaOferta,
  respostaDaRecusa,
  simOuNao,
  type AtividadePronta as AtividadeVaga,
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

import {
  falaDeLeituraEEscrita,
  pareceCitarAlguem,
  respostaSoTexto,
  situacaoDoAluno,
} from "../../../supabase/functions/whatsapp-webhook/logica";

describe("só confirma quando há dúvida de quem é", () => {
  it("um aluno só com o nome: vai direto para a ficha", () => {
    expect(
      situacaoDoAluno("o Bento leu sozinho", { aluno_id: "1", aluno_nome: "Bento Xavier" }),
    ).toBe("certo");
    const r = respostaPara("anotacao", {
      nome: "Ana",
      alunoNome: "Bento Xavier",
      situacao: "certo",
    });
    expect(r).toContain("na ficha de Bento Xavier");
    expect(r).not.toContain("Para confirmar");
  });
  it("dois alunos com o nome, ou nome fora da lista: fica para confirmar", () => {
    expect(situacaoDoAluno("o Bento leu", { aluno_id: null, aluno_nome: "Bento" })).toBe("duvida");
    expect(situacaoDoAluno("A Valentina chorou hoje", { aluno_id: null, aluno_nome: null })).toBe(
      "duvida",
    );
    for (let vez = 0; vez < 30; vez++) {
      const r = respostaPara("anotacao", { alunoNome: "Bento", situacao: "duvida" }, vez);
      expect(r).toContain("mais de um aluno com o nome Bento");
      expect(r).toContain("Para confirmar");
      expect(respostaPara("anotacao", { situacao: "duvida" }, vez)).toContain(
        "Não achei esse aluno",
      );
    }
  });
  it("sem citar ninguém: anotação da turma, também vai direto", () => {
    expect(
      situacaoDoAluno("a turma foi muito bem hoje", { aluno_id: null, aluno_nome: null }),
    ).toBe("turma");
    expect(situacaoDoAluno("Hoje a Turma fez a Prova", { aluno_id: null, aluno_nome: null })).toBe(
      "turma",
    );
    expect(respostaPara("anotacao", { situacao: "turma" })).toContain("registro da turma");
  });
  it("reconhece quando a frase cita uma pessoa pelo nome", () => {
    expect(pareceCitarAlguem("hoje o Heitor reconheceu as vogais")).toBe(true);
    expect(pareceCitarAlguem("a aluna Júlia faltou")).toBe(true);
    expect(pareceCitarAlguem("reunião com a Diretora na Sexta")).toBe(false);
    expect(pareceCitarAlguem("terminamos o capítulo de frações")).toBe(false);
  });
  it("leitura e escrita aparece também em Criança alfabetizada", () => {
    expect(falaDeLeituraEEscrita("O Bento leu a palavra bola sozinho")).toBe(true);
    expect(falaDeLeituraEEscrita("Está no nível silábico")).toBe(true);
    expect(falaDeLeituraEEscrita("O Bento chorou na entrada")).toBe(false);
  });
  it("áudio e foto recebem um pedido gentil para escrever", () => {
    expect(respostaSoTexto("ana paula", 0)).toContain("Ana");
    expect(respostaSoTexto(null, 1)).toMatch(/escrita|Escreve|texto/);
  });
});

import {
  nomeIncerto,
  quantosAlunosCitados,
} from "../../../supabase/functions/whatsapp-webhook/logica";

describe("casos em que guardar direto seria arriscado", () => {
  const sala = [
    { id: "1", nome: "Vitória Lima" },
    { id: "2", nome: "Bento Xavier" },
    { id: "3", nome: "Lia Souza" },
  ];
  it("nome que também é palavra comum, em minúscula, fica para confirmar", () => {
    const frase = "a turma teve uma vitória no campeonato";
    const achado = alunoCitado(frase, sala);
    expect(achado.aluno_id).toBe("1");
    expect(nomeIncerto(frase, achado.aluno_nome)).toBe(true);
    expect(situacaoDoAluno(frase, achado, sala)).toBe("duvida");
  });
  it("com maiúscula no meio da frase ou com sobrenome, vai direto", () => {
    const a = "hoje a Vitória leu sozinha";
    expect(situacaoDoAluno(a, alunoCitado(a, sala), sala)).toBe("certo");
    const b = "vitória lima leu sozinha";
    expect(situacaoDoAluno(b, alunoCitado(b, sala), sala)).toBe("certo");
    const c = "bento leu sozinho";
    expect(situacaoDoAluno(c, alunoCitado(c, sala), sala)).toBe("certo");
  });
  it("dois alunos na mesma mensagem ficam para confirmar", () => {
    const frase = "o Bento ajudou a Lia na leitura";
    expect(quantosAlunosCitados(frase, sala)).toBe(2);
    expect(situacaoDoAluno(frase, alunoCitado(frase, sala), sala)).toBe("duvida");
    expect(
      respostaPara("anotacao", { alunoNome: "Bento Xavier", situacao: "duvida", achouUm: true }),
    ).toContain("ter certeza de qual aluno");
  });
});

import {
  dataDoLembrete,
  ehLembrete,
  nomeForaDaLista,
  quandoDoLembrete,
  respostaDaAgenda,
  tipoDoLembrete,
  tituloDoLembrete,
} from "../../../supabase/functions/whatsapp-webhook/logica";

describe("lembrete vai para a Agenda", () => {
  // Segunda-feira, 14/12/2026, 21h em Brasília (00h UTC do dia 15).
  const agora = new Date("2026-12-15T00:00:00Z");
  it("entende o dia dito de vários jeitos, no horário de Brasília", () => {
    expect(dataDoLembrete("reunião hoje às 10h", agora)).toEqual({
      data: "2026-12-14",
      hora: "10:00",
    });
    expect(dataDoLembrete("Reunião de pais amanhã às 14h30", agora)).toEqual({
      data: "2026-12-15",
      hora: "14:30",
    });
    expect(dataDoLembrete("prova depois de amanhã", agora)).toEqual({
      data: "2026-12-16",
      hora: null,
    });
    expect(dataDoLembrete("conselho de classe sexta-feira 8:00", agora)).toEqual({
      data: "2026-12-18",
      hora: "08:00",
    });
    expect(dataDoLembrete("lembrar da reunião segunda", agora)?.data).toBe("2026-12-21");
    expect(dataDoLembrete("entregar pareceres dia 20", agora)?.data).toBe("2026-12-20");
    expect(dataDoLembrete("entregar notas dia 5", agora)?.data).toBe("2027-01-05");
    expect(dataDoLembrete("festa junina 12/06", agora)?.data).toBe("2027-06-12");
    expect(dataDoLembrete("formação dia 3 de fevereiro às 9 horas", agora)).toEqual({
      data: "2027-02-03",
      hora: "09:00",
    });
    expect(dataDoLembrete("reunião 22/12/2026", agora)?.data).toBe("2026-12-22");
  });
  it("sem dia nem hora, não é lembrete com data", () => {
    expect(dataDoLembrete("a reunião foi ótima", agora)).toBeNull();
    expect(dataDoLembrete("reunião dia 31/02", agora)).toBeNull();
  });
  it("separa compromisso de anotação do que já aconteceu", () => {
    expect(ehLembrete("Reunião de pais amanhã às 14h")).toBe(true);
    expect(ehLembrete("não esquecer de entregar os pareceres dia 20")).toBe(true);
    expect(ehLembrete("a turma foi muito bem hoje")).toBe(false);
  });
  it("monta título, tipo e a frase de resposta", () => {
    expect(tituloDoLembrete("lembrar de reunião de pais amanhã às 14h.")).toBe(
      "Reunião de pais amanhã às 14h",
    );
    expect(tipoDoLembrete("reunião de pais")).toBe("meeting");
    expect(tipoDoLembrete("prova de matemática")).toBe("eval");
    expect(tipoDoLembrete("festa junina")).toBe("personal");
    expect(quandoDoLembrete({ data: "2026-12-18", hora: "10:00" })).toBe("sexta, 18/12, às 10:00");
    expect(respostaDaAgenda({ data: "2026-12-18", hora: null }, "ana", 0)).toBe(
      "Ok, Ana. Coloquei na sua Agenda: sexta, 18/12. Bom trabalho por aí! 💛",
    );
  });
});

describe("nome de aluno que não está na lista, em minúscula", () => {
  const sala = [{ nome: "Bento Xavier" }, { nome: "Lia Souza" }];
  it("percebe o nome e deixa para confirmar", () => {
    expect(nomeForaDaLista("a valentina chorou na entrada", sala)).toBe(true);
    expect(
      situacaoDoAluno("a valentina chorou na entrada", { aluno_id: null, aluno_nome: null }, sala),
    ).toBe("duvida");
  });
  it("não confunde com escola, professora ou palavra comum", () => {
    expect(nomeForaDaLista("reunião na escola são josé", sala)).toBe(false);
    expect(nomeForaDaLista("a professora paula substituiu hoje", sala)).toBe(false);
    expect(nomeForaDaLista("a turma teve uma vitória", sala)).toBe(false);
    expect(nomeForaDaLista("a turma foi bem na leitura", sala)).toBe(false);
    expect(
      situacaoDoAluno("a turma foi bem na leitura", { aluno_id: null, aluno_nome: null }, sala),
    ).toBe("turma");
  });
});

import {
  turmaDaAnotacao,
  turmasCitadas,
} from "../../../supabase/functions/whatsapp-webhook/logica";

describe("de qual turma é a anotação da turma", () => {
  const duas = [{ nome: "5º ano A" }, { nome: "5º ano B" }, { nome: "Maternal 2" }];
  it("sem turma cadastrada ou com uma só, vai direto", () => {
    expect(turmaDaAnotacao("a turma foi bem", [])).toEqual({ situacao: "certa", turma: null });
    expect(turmaDaAnotacao("a turma foi bem", [{ nome: "3º ano" }])).toEqual({
      situacao: "certa",
      turma: "3º ano",
    });
  });
  it("com mais de uma turma, fica para confirmar se a mensagem não diz qual", () => {
    expect(turmaDaAnotacao("a turma foi muito bem hoje", duas)).toEqual({ situacao: "duvida" });
    expect(turmaDaAnotacao("o 5º ano foi bem", duas)).toEqual({ situacao: "duvida" });
    expect(turmaDaAnotacao("5º ano A e 5º ano B foram bem", duas)).toEqual({ situacao: "duvida" });
  });
  it("quando a mensagem diz a turma, vai direto para ela", () => {
    expect(turmaDaAnotacao("O 5º ano B terminou o capítulo", duas)).toEqual({
      situacao: "certa",
      turma: "5º ano B",
    });
    expect(turmaDaAnotacao("quinto ano a foi muito bem", duas)).toEqual({
      situacao: "certa",
      turma: "5º ano A",
    });
    expect(turmaDaAnotacao("a turma do maternal 2 adorou a pintura", duas)).toEqual({
      situacao: "certa",
      turma: "Maternal 2",
    });
    expect(turmasCitadas("hoje a aula foi boa", duas)).toEqual([]);
  });
  it("a resposta diz a turma, ou pede para escolher", () => {
    expect(respostaPara("anotacao", { situacao: "turma", turma: "5º ano B" })).toContain(
      "registro da turma 5º ano B",
    );
    const r = respostaPara("anotacao", { situacao: "turma", faltaTurma: true });
    expect(r).toContain("de qual turma");
    expect(r).toContain("Para confirmar");
  });
});

import { temFecho } from "../../../supabase/functions/whatsapp-webhook/logica";

describe("carinho na medida certa", () => {
  const FECHO = /💛|🌻/;
  const dados = { nome: "Ana", alunoNome: "Bento Xavier", situacao: "certo" as const };
  it("a primeira mensagem do dia sempre leva o fecho e a frase do parecer", () => {
    for (let vez = 0; vez < 200; vez++) {
      const r = respostaPara("anotacao", dados, vez, true);
      expect(r).toMatch(FECHO);
      expect(r).toMatch(/parecer/);
    }
  });
  it("nas seguintes, o fecho vem em cerca de 1 a cada 4 e a resposta é curta", () => {
    let comFecho = 0;
    for (let vez = 0; vez < 2800; vez++) {
      const r = respostaPara("anotacao", dados, vez, false);
      expect(r).toContain("Ana");
      expect(r).toContain("na ficha de Bento Xavier.");
      expect(r).not.toMatch(/parecer/);
      if (FECHO.test(r)) comFecho++;
      expect(FECHO.test(r)).toBe(temFecho(vez, false));
    }
    expect(comFecho).toBe(700);
    expect(respostaPara("anotacao", dados, 7, false)).toBe(
      "Pronto, Ana. Guardei na ficha de Bento Xavier.",
    );
  });
  it("obrigado e aviso de limite continuam sempre carinhosos", () => {
    for (let vez = 0; vez < 60; vez++) {
      expect(respostaDoAgradecimento("ana", vez)).toMatch(FECHO);
      expect(respostaDoPdf("dia", { titulo: "Frações", outras: 0 }, vez, false)).toMatch(FECHO);
    }
    expect(respostaDaAgenda({ data: "2026-12-18", hora: null }, "ana", 7, false)).toBe(
      "Pronto, Ana. Já está na sua Agenda do AgilizaProf: sexta, 18/12.",
    );
  });
});

describe("pedido vago: pergunta antes de mandar o PDF", () => {
  const A: AtividadeVaga[] = [
    ["4º ano", "Matemática", "Frações do dia a dia", "Frações", ["a.pdf", 1, 1], null],
    ["4º ano", "Matemática", "Comparando frações", "Frações", ["a.pdf", 2, 1], null],
    ["4º ano", "Matemática", "Medidas de tempo", "Medidas", ["a.pdf", 3, 1], null],
    ["3º ano", "Matemática", "Frações do dia a dia", "Frações", ["b.pdf", 1, 1], null],
  ];
  it("sem ano é vago", () => {
    expect(pedidoVago("quero atividade de medidas de tempo", A)).toBe(true);
  });
  it("com ano e empate entre duas é vago", () => {
    expect(pedidoVago("atividade de frações 4º ano", A)).toBe(true);
  });
  it("com ano e uma vencedora clara não é vago", () => {
    expect(pedidoVago("atividade comparando frações 4º ano", A)).toBe(false);
    expect(pedidoVago("atividade de medidas de tempo quarto ano", A)).toBe(false);
  });
  it("entende sim e não curtos", () => {
    for (const t of ["Sim", "sim, por favor", "pode mandar", "Quero!", "manda", "ok"])
      expect(simOuNao(t)).toBe("sim");
    for (const t of ["não", "Nao precisa", "agora não", "depois eu vejo"])
      expect(simOuNao(t)).toBe("nao");
    for (const t of [
      "O João leu bem hoje",
      "simulado do 5º ano na sexta feira dia 20 às 10h",
      "podemos marcar reunião amanhã com os pais da turma",
    ])
      expect(simOuNao(t)).toBe(null);
  });
  it("a oferta diz a atividade e pede o sim", () => {
    const r = respostaDaOferta(
      { titulo: "Frações do dia a dia", ano: "4º ano", outras: 1, nome: "Ana Lima" },
      0,
    );
    expect(r).toContain("Frações do dia a dia");
    expect(r).toContain("4º ano");
    expect(r.toLowerCase()).toContain("sim");
    expect(respostaDaRecusa("Ana Lima", 0)).toContain("AgilizaProf");
  });
});

import {
  pedeVideo,
  respostaDosVideos,
  respostaVideoSemPro,
  videoDaChave,
  videosDoPedido,
} from "../../../supabase/functions/whatsapp-webhook/logica";

describe("WhatsApp: vídeos com link que expira", () => {
  const chaves = [
    "4º ano/Matemática/Aulas no quadro/Frações – ler, escrever e comparar.mp4",
    "4º ano/Matemática/matematica_4ano_fracoes.mp4",
    "5º ano/Matemática/Aulas no quadro/Comparar frações.mp4",
    "5º ano/Ciências/ciencias_5ano_caminho_agua.mp4",
    "Apresentação/Cadernos e simulados AgilizaProf.mp4",
  ];

  it("reconhece o pedido de vídeo", () => {
    expect(pedeVideo("me manda o vídeo de frações")).toBe(true);
    expect(pedeVideo("tem documentário sobre a água?")).toBe(true);
    expect(pedeVideo("quero a aula no quadro de frações")).toBe(true);
    expect(pedeVideo("quero uma atividade de frações")).toBe(false);
    expect(pedeVideo("o Bento faltou hoje")).toBe(false);
  });

  it("lê título, ano e disciplina do caminho", () => {
    expect(videoDaChave(chaves[1])).toMatchObject({
      titulo: "Fracoes",
      ano: "4º ano",
      disciplina: "Matemática",
    });
  });

  it("acha pelo assunto, o ano citado vem primeiro, sem a apresentação", () => {
    const r = videosDoPedido(chaves, "me manda o vídeo de frações do 5º ano");
    expect(r[0].ano).toBe("5º ano");
    expect(r).toHaveLength(3);
    expect(videosDoPedido(chaves, "vídeo do caminho da água")[0].disciplina).toBe("Ciências");
    expect(videosDoPedido(chaves, "vídeo dos cadernos")).toEqual([]);
    expect(videosDoPedido(chaves, "manda um vídeo")).toEqual([]);
  });

  it("a resposta leva os links e diz por quantas horas valem", () => {
    const t = respostaDosVideos(
      [{ titulo: "Comparar frações", ano: "5º ano", url: "https://x/y" }],
      24,
      "Ana Souza",
    );
    expect(t).toContain("Comparar frações (5º ano)");
    expect(t).toContain("https://x/y");
    expect(t).toContain("24 horas");
    expect(respostaVideoSemPro("Ana")).toContain("plano PRO");
  });
});

describe("parecer pelo WhatsApp", () => {
  it("reconhece o pedido de parecer ou relatório", () => {
    expect(pedeParecer("Sofia, manda o parecer do João")).toBe(true);
    expect(pedeParecer("pode gerar o relatório da Maria?")).toBe(true);
    expect(pedeParecer("quero o parecer da Ana em PDF")).toBe(true);
    // Anotação que só cita a palavra não é pedido.
    expect(pedeParecer("Hoje a Ana leu o relatório da feira com a turma")).toBe(false);
    expect(pedeParecer("O João fez a atividade de frações")).toBe(false);
  });

  it("tira registros repetidos e vazios", () => {
    const r = registrosUnicos([
      { when: "2026-12-01", cat: "ped", body: "Leu sozinho a primeira frase." },
      { when: "2026-12-02", cat: "ped", body: "leu sozinho a primeira  frase." },
      { when: "2026-12-03", cat: "ped", body: " " },
      { when: "2026-12-04", cat: "com", body: "Ajudou um colega." },
    ]);
    expect(r.map((x) => x.body)).toEqual(["Ajudou um colega.", "leu sozinho a primeira frase."]);
  });

  it("com poucos registros, pede mais informações e não promete o parecer", () => {
    const t = respostaParecerPoucosRegistros("João Silva", 3, "Ana Paula", 0);
    expect(t).toContain(`pelo menos ${MINIMO_DE_REGISTROS} informações`);
    expect(t).toContain("tenho só 3 informações registradas sobre João");
    expect(t).toContain("mais 2 anotações");
    expect(respostaParecerPoucosRegistros("Bia", 0)).toContain(
      "nenhuma informação registrada sobre Bia",
    );
    expect(respostaParecerPoucosRegistros("Bia", 4)).toContain("mais 1 anotação ");
  });

  it("deixa o texto pronto para a fonte do PDF e quebra as linhas", () => {
    expect(textoParaPdf("“Ótimo” — avanço… 💛")).toBe('"Ótimo" - avanço...');
    const linhas = quebrarLinhas("um dois três quatro cinco", (l) => l.length <= 9);
    expect(linhas).toEqual(["um dois", "três", "quatro", "cinco"]);
  });
});
