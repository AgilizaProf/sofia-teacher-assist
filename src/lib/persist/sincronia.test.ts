import { describe, expect, it } from "vitest";
import { juntarValores, type Juntar } from "./juntar";
import {
  confirmarEnvio,
  decidirPuxada,
  ficarEmDia,
  guardarCopiaDaNuvem,
  guardarJuncao,
  guardarMudancaDaqui,
  juntarComAConta,
  mesmoConteudo,
  temNaoEnviado,
  type Guarda,
} from "./sincronia";

/** Um aparelho de mentira: o que ele guarda fica só na memória do teste. */
function aparelho(inicial: Record<string, string> = {}): Guarda & { tudo: Map<string, string> } {
  const tudo = new Map(Object.entries(inicial));
  return {
    tudo,
    getItem: (k) => tudo.get(k) ?? null,
    setItem: (k, v) => void tudo.set(k, v),
    removeItem: (k) => void tudo.delete(k),
  };
}

const CHAVE = "aprof:inc_reg";
const ANA = "conta-da-ana";
const ONTEM = Date.parse("2026-12-29T10:00:00.000Z");
const HOJE = Date.parse("2026-12-30T10:00:00.000Z");

const registros = (...textos: string[]) => ({
  lucas: textos.map((t, i) => ({ id: `r${i}`, body: t })),
});
const daConta = (data: unknown, quando: number) => ({
  data,
  updated_at: new Date(quando).toISOString(),
});

describe("mesmoConteudo", () => {
  it("vê como iguais dois valores com as chaves em outra ordem (o banco reordena as chaves)", () => {
    expect(
      mesmoConteudo(
        { lucas: [{ id: "r1", body: "Leu bem." }], maria: "ok" },
        { maria: "ok", lucas: [{ body: "Leu bem.", id: "r1" }] },
      ),
    ).toBe(true);
  });

  it("vê como diferentes quando um registro a mais existe de um lado", () => {
    expect(mesmoConteudo(registros("a"), registros("a", "b"))).toBe(false);
  });

  it("vê como diferentes listas com os mesmos itens em outra ordem", () => {
    expect(mesmoConteudo(["a", "b"], ["b", "a"])).toBe(false);
  });

  it("não confunde lista vazia com objeto vazio nem com nada", () => {
    expect(mesmoConteudo([], {})).toBe(false);
    expect(mesmoConteudo({}, null)).toBe(false);
  });
});

const texto = (valor: unknown) => JSON.stringify(valor);
const guardado = (a: Guarda) => JSON.parse(a.getItem(CHAVE) ?? "null");

describe("guardarMudancaDaqui", () => {
  it("guarda o valor novo, a hora em que ele mudou e que ainda falta enviar", () => {
    const a = aparelho();
    expect(guardarMudancaDaqui(a, CHAVE, '{"lucas":[]}', HOJE, ANA)).toBe(true);
    expect(a.getItem(CHAVE)).toBe('{"lucas":[]}');
    expect(a.getItem(`${CHAVE}:ts`)).toBe(String(HOJE));
    expect(temNaoEnviado(a, CHAVE, ANA)).toBe(true);
  });

  it("o mesmo valor de antes não conta como mudança: a hora antiga fica e nada fica por enviar", () => {
    const a = aparelho({ [CHAVE]: '{"lucas":[]}', [`${CHAVE}:ts`]: String(ONTEM) });
    expect(guardarMudancaDaqui(a, CHAVE, '{"lucas":[]}', HOJE, ANA)).toBe(false);
    expect(a.getItem(`${CHAVE}:ts`)).toBe(String(ONTEM));
    expect(temNaoEnviado(a, CHAVE, ANA)).toBe(false);
  });

  it("o que foi feito antes de entrar na conta vale para a conta que entrar", () => {
    const a = aparelho();
    guardarMudancaDaqui(a, CHAVE, texto(registros("antes de entrar")), HOJE, null);
    expect(temNaoEnviado(a, CHAVE, ANA)).toBe(true);
  });

  describe("guardando o que havia antes (para juntar com a conta depois)", () => {
    it("guarda o que o aparelho tinha antes da primeira mudança por enviar", () => {
      const a = aparelho();
      guardarCopiaDaNuvem(a, CHAVE, daConta(registros("antigo"), ONTEM), ONTEM);
      guardarMudancaDaqui(a, CHAVE, texto(registros("antigo", "novo")), HOJE, ANA, true);
      expect(JSON.parse(a.getItem(`${CHAVE}:base`) ?? "null")).toEqual(registros("antigo"));
    });

    it("na segunda mudança seguida, continua valendo o que havia antes da primeira", () => {
      const a = aparelho();
      guardarCopiaDaNuvem(a, CHAVE, daConta(registros("antigo"), ONTEM), ONTEM);
      guardarMudancaDaqui(a, CHAVE, texto(registros("antigo", "um")), HOJE, ANA, true);
      guardarMudancaDaqui(a, CHAVE, texto(registros("antigo", "um", "dois")), HOJE + 1, ANA, true);
      expect(JSON.parse(a.getItem(`${CHAVE}:base`) ?? "null")).toEqual(registros("antigo"));
    });

    it("sem nada guardado antes, não há o que guardar", () => {
      const a = aparelho();
      guardarMudancaDaqui(a, CHAVE, texto(registros("primeiro")), HOJE, ANA, true);
      expect(a.getItem(`${CHAVE}:base`)).toBeNull();
    });

    it("só guarda quando pedido", () => {
      const a = aparelho();
      guardarCopiaDaNuvem(a, CHAVE, daConta(registros("antigo"), ONTEM), ONTEM);
      guardarMudancaDaqui(a, CHAVE, texto(registros("antigo", "novo")), HOJE, ANA);
      expect(a.getItem(`${CHAVE}:base`)).toBeNull();
    });
  });
});

describe("decidirPuxada", () => {
  it("aparelho sem nada guardado fica com a cópia da conta", () => {
    expect(decidirPuxada(aparelho(), CHAVE, daConta(registros("a"), ONTEM), ANA)).toBe("aplicar");
  });

  it("aparelho em dia e conta diferente: vale a conta, mesmo com o relógio do aparelho adiantado", () => {
    const a = aparelho();
    guardarCopiaDaNuvem(a, CHAVE, daConta(registros("antigo"), ONTEM), HOJE + 3_600_000);
    const novaNaConta = daConta(registros("antigo", "feito no celular"), HOJE);
    expect(decidirPuxada(a, CHAVE, novaNaConta, ANA)).toBe("aplicar");
  });

  it("aparelho com mudança que ainda não chegou à conta mantém o que tem", () => {
    const a = aparelho();
    guardarCopiaDaNuvem(a, CHAVE, daConta(registros("antigo"), ONTEM), ONTEM);
    guardarMudancaDaqui(a, CHAVE, texto(registros("antigo", "sem internet")), ONTEM + 1000, ANA);
    const novaNaConta = daConta(registros("antigo", "feito no celular"), HOJE);
    expect(decidirPuxada(a, CHAVE, novaNaConta, ANA)).toBe("manter");
  });

  it("aparelho e conta com o mesmo conteúdo já estão em dia", () => {
    const a = aparelho({
      [CHAVE]: JSON.stringify({ b: 1, a: [2] }),
      [`${CHAVE}:ts`]: String(ONTEM),
    });
    expect(decidirPuxada(a, CHAVE, daConta({ a: [2], b: 1 }, HOJE), ANA)).toBe("em-dia");
  });

  it("mudança por enviar que a conta já tem: já estão em dia", () => {
    const a = aparelho();
    guardarMudancaDaqui(a, CHAVE, texto(registros("novo")), HOJE, ANA);
    expect(decidirPuxada(a, CHAVE, daConta(registros("novo"), HOJE), ANA)).toBe("em-dia");
  });

  it("mudança não enviada de outra conta não segura a cópia da conta que entrou", () => {
    const a = aparelho();
    guardarCopiaDaNuvem(a, CHAVE, daConta(registros("da outra professora"), ONTEM), ONTEM);
    guardarMudancaDaqui(
      a,
      CHAVE,
      texto(registros("da outra professora", "mais um")),
      ONTEM + 1,
      "conta-de-outra-professora",
    );
    expect(decidirPuxada(a, CHAVE, daConta(registros("da ana"), HOJE), ANA)).toBe("aplicar");
  });

  describe("aparelho que ainda não sincronizou com esta versão do app", () => {
    const guardadoAntes = (quando: number) =>
      aparelho({ [CHAVE]: JSON.stringify(registros("antigo")), [`${CHAVE}:ts`]: String(quando) });

    it("fica com a cópia da conta quando ela é mais nova que a do aparelho", () => {
      const a = guardadoAntes(ONTEM);
      expect(decidirPuxada(a, CHAVE, daConta(registros("antigo", "novo"), HOJE), ANA)).toBe(
        "aplicar",
      );
    });

    it("mantém a do aparelho quando ela é mais nova que a da conta", () => {
      const a = guardadoAntes(HOJE);
      expect(decidirPuxada(a, CHAVE, daConta(registros("mais antigo ainda"), ONTEM), ANA)).toBe(
        "manter",
      );
    });

    it("depois de ficar em dia com a conta, passa a valer a conta quando ela mudar", () => {
      const a = guardadoAntes(HOJE);
      ficarEmDia(a, CHAVE, new Date(ONTEM).toISOString());
      const doOutroAparelho = daConta(registros("antigo", "feito no celular"), ONTEM + 60_000);
      expect(decidirPuxada(a, CHAVE, doOutroAparelho, ANA)).toBe("aplicar");
    });
  });

  describe("chave que sabe juntar os dois lados", () => {
    const emDia = () => {
      const a = aparelho();
      guardarCopiaDaNuvem(a, CHAVE, daConta(registros("antigo"), ONTEM), ONTEM);
      return a;
    };

    it("mudança por enviar e a conta mudou desde a última vez: junta os dois", () => {
      const a = emDia();
      guardarMudancaDaqui(a, CHAVE, texto(registros("antigo", "sem internet")), HOJE, ANA, true);
      const novaNaConta = daConta(registros("antigo", "feito no computador"), HOJE);
      expect(decidirPuxada(a, CHAVE, novaNaConta, ANA, true)).toBe("juntar");
    });

    it("mudança por enviar e a conta igual à da última vez: mantém, só falta enviar", () => {
      const a = emDia();
      guardarMudancaDaqui(a, CHAVE, texto(registros("antigo", "sem internet")), HOJE, ANA, true);
      expect(decidirPuxada(a, CHAVE, daConta(registros("antigo"), ONTEM), ANA, true)).toBe(
        "manter",
      );
    });

    it("sem nada por enviar e aparelho em dia: vale a conta", () => {
      const a = emDia();
      const novaNaConta = daConta(registros("antigo", "feito no celular"), HOJE);
      expect(decidirPuxada(a, CHAVE, novaNaConta, ANA, true)).toBe("aplicar");
    });

    it("aparelho que nunca se acertou com a conta e está diferente dela: junta, sem comparar as horas", () => {
      const a = aparelho({
        [CHAVE]: texto(registros("antigo", "nunca subiu")),
        [`${CHAVE}:ts`]: String(HOJE),
      });
      expect(decidirPuxada(a, CHAVE, daConta(registros("antigo"), ONTEM), ANA, true)).toBe(
        "juntar",
      );
      const maisVelho = aparelho({
        [CHAVE]: texto(registros("antigo")),
        [`${CHAVE}:ts`]: String(ONTEM),
      });
      expect(decidirPuxada(maisVelho, CHAVE, daConta(registros("novo"), HOJE), ANA, true)).toBe(
        "juntar",
      );
    });

    it("mudança por enviar num aparelho que nunca se acertou com a conta: junta", () => {
      const a = aparelho();
      guardarMudancaDaqui(a, CHAVE, texto(registros("feito antes de carregar")), HOJE, ANA, true);
      expect(decidirPuxada(a, CHAVE, daConta(registros("da conta"), ONTEM), ANA, true)).toBe(
        "juntar",
      );
    });
  });
});

describe("o que ainda não chegou à conta", () => {
  it("depois que a conta aceita o envio, o aparelho fica em dia e esquece o que havia antes", () => {
    const a = aparelho();
    guardarCopiaDaNuvem(a, CHAVE, daConta(registros("antigo"), ONTEM), ONTEM);
    const enviado = texto(registros("antigo", "novo"));
    guardarMudancaDaqui(a, CHAVE, enviado, HOJE, ANA, true);
    expect(temNaoEnviado(a, CHAVE, ANA)).toBe(true);
    confirmarEnvio(a, CHAVE, enviado, new Date(HOJE).toISOString(), true);
    expect(temNaoEnviado(a, CHAVE, ANA)).toBe(false);
    expect(a.getItem(`${CHAVE}:base`)).toBeNull();
  });

  it("se ela mexeu de novo enquanto o envio estava a caminho, continua faltando enviar", () => {
    const a = aparelho();
    const enviado = texto(registros("um"));
    guardarMudancaDaqui(a, CHAVE, enviado, HOJE, ANA);
    guardarMudancaDaqui(a, CHAVE, texto(registros("um", "dois")), HOJE + 500, ANA);
    confirmarEnvio(a, CHAVE, enviado, new Date(HOJE).toISOString());
    expect(temNaoEnviado(a, CHAVE, ANA)).toBe(true);
    expect(a.getItem(`${CHAVE}:base`)).toBeNull();
  });

  it("se ela mexeu de novo durante o envio, o que a conta aceitou passa a ser o que os dois têm em comum", () => {
    const a = aparelho();
    const enviado = texto(registros("um"));
    guardarMudancaDaqui(a, CHAVE, enviado, HOJE, ANA, true);
    guardarMudancaDaqui(a, CHAVE, texto(registros("um", "dois")), HOJE + 500, ANA, true);
    const versao = new Date(HOJE + 800).toISOString();
    confirmarEnvio(a, CHAVE, enviado, versao, true);
    expect(a.getItem(`${CHAVE}:base`)).toBe(enviado);
    expect(decidirPuxada(a, CHAVE, { data: registros("um"), updated_at: versao }, ANA, true)).toBe(
      "manter",
    );
  });

  it("se ela saiu da conta (o aparelho foi limpo) antes de a conta responder, o aparelho continua sem nada", () => {
    const a = aparelho();
    const enviado = texto(registros("um"));
    guardarMudancaDaqui(a, CHAVE, enviado, HOJE, ANA, true);
    a.tudo.clear(); // ela clicou em Sair: o app apaga o que este aparelho guardava
    confirmarEnvio(a, CHAVE, enviado, new Date(HOJE).toISOString(), true);
    expect([...a.tudo.keys()]).toEqual([]);
  });

  it("depois de um envio aceito, uma conta diferente na nuvem passa a valer", () => {
    const a = aparelho();
    const enviado = texto(registros("um"));
    guardarMudancaDaqui(a, CHAVE, enviado, HOJE, ANA);
    confirmarEnvio(a, CHAVE, enviado, new Date(HOJE).toISOString());
    const doOutroAparelho = daConta(registros("um", "feito no celular"), HOJE - 5000);
    expect(decidirPuxada(a, CHAVE, doOutroAparelho, ANA)).toBe("aplicar");
  });
});

describe("ficarEmDia", () => {
  it("anota a versão da conta e esquece o que estava por enviar e o que havia antes", () => {
    const a = aparelho();
    guardarCopiaDaNuvem(a, CHAVE, daConta(registros("antigo"), ONTEM), ONTEM);
    guardarMudancaDaqui(a, CHAVE, texto(registros("antigo", "novo")), HOJE, ANA, true);
    const versao = new Date(HOJE).toISOString();
    ficarEmDia(a, CHAVE, versao);
    expect(a.getItem(`${CHAVE}:rev`)).toBe(versao);
    expect(temNaoEnviado(a, CHAVE, ANA)).toBe(false);
    expect(a.getItem(`${CHAVE}:base`)).toBeNull();
  });
});

describe("guardarCopiaDaNuvem", () => {
  it("troca o que estava no aparelho pela cópia da conta e deixa o aparelho em dia", () => {
    const a = aparelho();
    guardarCopiaDaNuvem(a, CHAVE, daConta(registros("antigo"), ONTEM), ONTEM);
    guardarMudancaDaqui(a, CHAVE, texto(registros("velho")), ONTEM + 1, ANA, true);
    const copia = daConta(registros("da conta"), HOJE);
    guardarCopiaDaNuvem(a, CHAVE, copia, HOJE + 10);
    expect(guardado(a)).toEqual(registros("da conta"));
    expect(temNaoEnviado(a, CHAVE, ANA)).toBe(false);
    expect(a.getItem(`${CHAVE}:base`)).toBeNull();
    expect(decidirPuxada(a, CHAVE, copia, ANA)).toBe("em-dia");
  });
});

describe("juntar o aparelho com a conta", () => {
  const juntar: Juntar = (base, doAparelho, daNuvem, preferir) =>
    juntarValores(base, doAparelho, daNuvem, { preferir });
  const reg = (id: string) => ({ id, body: id });

  it("celular registrou sem internet e o computador registrou: no celular ficam os dois e o resultado fica por enviar", () => {
    const celular = aparelho();
    guardarCopiaDaNuvem(celular, CHAVE, daConta({ lucas: [reg("antigo")] }, ONTEM), ONTEM);
    guardarMudancaDaqui(
      celular,
      CHAVE,
      texto({ lucas: [reg("do celular"), reg("antigo")] }),
      HOJE,
      ANA,
      true,
    );
    const conta = daConta({ lucas: [reg("do computador"), reg("antigo")] }, HOJE + 1000);
    expect(decidirPuxada(celular, CHAVE, conta, ANA, true)).toBe("juntar");

    const junto = juntarComAConta(celular, CHAVE, conta, ANA, juntar);
    expect(junto).toEqual({ lucas: [reg("do celular"), reg("do computador"), reg("antigo")] });

    expect(guardarJuncao(celular, CHAVE, conta, junto, ANA, HOJE + 2000)).toBe(true);
    expect(guardado(celular)).toEqual(junto);
    expect(temNaoEnviado(celular, CHAVE, ANA)).toBe(true);
    // Já está em cima da versão nova da conta: enquanto ela não mudar de novo, só falta enviar.
    expect(decidirPuxada(celular, CHAVE, conta, ANA, true)).toBe("manter");

    const versaoNova = new Date(HOJE + 3000).toISOString();
    confirmarEnvio(celular, CHAVE, texto(junto), versaoNova, true);
    expect(temNaoEnviado(celular, CHAVE, ANA)).toBe(false);
    expect(decidirPuxada(celular, CHAVE, { data: junto, updated_at: versaoNova }, ANA, true)).toBe(
      "em-dia",
    );
  });

  it("registro apagado no computador não volta por causa do celular que estava sem internet", () => {
    const celular = aparelho();
    guardarCopiaDaNuvem(celular, CHAVE, daConta({ lucas: [reg("b"), reg("a")] }, ONTEM), ONTEM);
    guardarMudancaDaqui(
      celular,
      CHAVE,
      texto({ lucas: [reg("do celular"), reg("b"), reg("a")] }),
      HOJE,
      ANA,
      true,
    );
    const conta = daConta({ lucas: [reg("a")] }, HOJE + 1000);
    expect(juntarComAConta(celular, CHAVE, conta, ANA, juntar)).toEqual({
      lucas: [reg("do celular"), reg("a")],
    });
  });

  it("se a conta já tem tudo o que o aparelho mudou, o aparelho fica em dia e não há o que enviar", () => {
    const a = aparelho();
    guardarCopiaDaNuvem(a, CHAVE, daConta({ lucas: [reg("antigo")] }, ONTEM), ONTEM);
    guardarMudancaDaqui(a, CHAVE, texto({ lucas: [reg("novo"), reg("antigo")] }), HOJE, ANA, true);
    const conta = daConta({ lucas: [reg("novo"), reg("de lá"), reg("antigo")] }, HOJE + 1000);
    const junto = juntarComAConta(a, CHAVE, conta, ANA, juntar);
    expect(junto).toEqual(conta.data);
    expect(guardarJuncao(a, CHAVE, conta, junto, ANA, HOJE + 2000)).toBe(false);
    expect(guardado(a)).toEqual(conta.data);
    expect(temNaoEnviado(a, CHAVE, ANA)).toBe(false);
    expect(a.getItem(`${CHAVE}:base`)).toBeNull();
    expect(a.getItem(`${CHAVE}:rev`)).toBe(conta.updated_at);
  });

  it("aparelho antigo, sem nada por enviar: fica tudo o que existe em qualquer lado e, no que os dois têm diferente, vale a conta", () => {
    const antigo = aparelho({
      [CHAVE]: texto({ lucas: [reg("nunca subiu"), reg("antigo")], maria: { nota: "velha" } }),
      [`${CHAVE}:ts`]: String(HOJE),
    });
    const conta = daConta(
      { lucas: [reg("do celular"), reg("antigo")], maria: { nota: "nova" } },
      ONTEM,
    );
    expect(juntarComAConta(antigo, CHAVE, conta, ANA, juntar)).toEqual({
      lucas: [reg("nunca subiu"), reg("do celular"), reg("antigo")],
      maria: { nota: "nova" },
    });
  });

  it("aparelho antigo com uma mudança nova: a mudança fica, e o que ele tinha de velho não passa por cima da conta", () => {
    const antigo = aparelho({
      [CHAVE]: texto({ lucas: { nota: "velha" }, maria: { nota: "velha" } }),
      [`${CHAVE}:ts`]: String(ONTEM),
    });
    guardarMudancaDaqui(
      antigo,
      CHAVE,
      texto({ lucas: { nota: "velha" }, maria: { nota: "mudada agora" } }),
      HOJE,
      ANA,
      true,
    );
    const conta = daConta({ lucas: { nota: "nova do celular" }, maria: { nota: "velha" } }, ONTEM);
    expect(juntarComAConta(antigo, CHAVE, conta, ANA, juntar)).toEqual({
      lucas: { nota: "nova do celular" },
      maria: { nota: "mudada agora" },
    });
  });

  it("primeira coisa feita num aparelho novo, antes de a conta carregar: fica junto com o que a conta tem", () => {
    const novo = aparelho();
    guardarMudancaDaqui(novo, CHAVE, texto({ maria: [reg("feito agora")] }), HOJE, ANA, true);
    const conta = daConta({ lucas: [reg("da conta")] }, ONTEM);
    expect(juntarComAConta(novo, CHAVE, conta, ANA, juntar)).toEqual({
      maria: [reg("feito agora")],
      lucas: [reg("da conta")],
    });
  });
});
