import { test, expect } from "@playwright/test";
import { bancoInicial, entrar, larguras, ligar, CONTA } from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — página de Agenda mais fácil.
 *
 * O topo tem uma ação principal e quatro botões pequenos, a situação fica numa
 * faixa curta, o filtro é a própria legenda das cores e o calendário aparece
 * logo. No formulário, o tipo é escolhido com um toque e o campo "Dia" muda o
 * evento de dia (também no celular, onde não dá para arrastar). Nada foi tirado.
 */

const ACOES = [
  "Novo evento",
  "Importar calendário",
  "Trazer do planejamento",
  "Lembretes no celular",
  "Imprimir",
];

const dia = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const evento = (id: string, n: number, titulo: string, tipo: string, hora: string | null) => ({
  id,
  user_id: CONTA,
  titulo,
  data_evento: dia(n),
  hora,
  tipo,
  notas: null,
  data: {},
});

for (const [nome, tela] of [
  ["computador", { width: 1280, height: 800 }],
  ["celular", { width: 390, height: 800 }],
] as const) {
  test(`agenda no ${nome}: todas as ações, filtro nas cores e evento muda de dia pelo formulário`, async ({
    browser,
  }) => {
    const banco = bancoInicial();
    banco.agenda_eventos = [
      evento("ev-1", 0, "Reunião de pais", "meeting", "18:30"),
      evento("ev-2", 1, "Prova de matemática", "eval", "08:00"),
    ];
    const context = await browser.newContext({ viewport: tela });
    const servidor = await ligar(context, { banco });
    const page = await context.newPage();
    await entrar(page, "/agenda");

    for (const acao of ACOES) {
      await expect(page.locator(".ag-action", { hasText: acao })).toBeVisible();
    }
    // Situação numa faixa curta: hoje, amanhã, semana e prazos.
    await expect(page.locator(".ag-sit-card", { hasText: "Hoje" })).toContainText("1");
    await expect(page.locator(".ag-sit-card", { hasText: "Prazos" })).toContainText(
      "Prova de matemática",
    );

    // O calendário começa sem precisar rolar a tela inteira.
    const cal = await page.locator(".ag-cal-card").boundingBox();
    expect(cal!.y).toBeLessThan(tela.height);
    const { conteudo, janela } = await larguras(page);
    expect(conteudo).toBeLessThanOrEqual(janela);

    // Filtro = legenda: tocar numa cor esconde aquele tipo; "Mostrar todos" volta.
    const reuniao = page.locator(".ag-filtro-chip", { hasText: "Reunião" });
    await reuniao.click();
    await expect(reuniao).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".ag-sit-card", { hasText: "Hoje" })).toContainText("0");
    await page.getByRole("button", { name: "Mostrar todos" }).click();
    await expect(reuniao).toHaveAttribute("aria-pressed", "true");

    // Novo evento: tipo com um toque.
    await page.locator(".ag-action.main").click();
    const painel = page.locator(".ag-panel");
    await painel.getByPlaceholder("Ex.: Reunião de pais 5ºA").fill("Conselho de classe");
    await painel.getByRole("button", { name: "Entrega", exact: true }).click();
    await expect(painel.getByRole("button", { name: "Entrega", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await painel.getByRole("button", { name: "Adicionar evento" }).click();
    await expect(
      painel.locator(".ag-panel-event", { hasText: "Conselho de classe" }),
    ).toBeVisible();
    const criado = servidor.banco.agenda_eventos.find((l) => l.titulo === "Conselho de classe");
    expect(criado?.tipo).toBe("report");
    expect(criado?.data_evento).toBe(dia(0));

    // Editar e mudar de dia pelo campo "Dia".
    await painel
      .locator(".ag-panel-event", { hasText: "Reunião de pais" })
      .getByRole("button", { name: "Editar" })
      .click();
    await painel.getByLabel("Dia", { exact: true }).fill(dia(2));
    await painel.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(painel.locator(".ag-panel-event", { hasText: "Reunião de pais" })).toHaveCount(0);
    await expect
      .poll(() => servidor.banco.agenda_eventos.find((l) => l.id === "ev-1")?.data_evento)
      .toBe(dia(2));

    await context.close();
  });
}
