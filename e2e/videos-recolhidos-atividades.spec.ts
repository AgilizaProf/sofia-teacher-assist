import { test, expect } from "@playwright/test";
import { bancoInicial, entrar, ligar, CONTA } from "./apoio/inclusao/servidorDeMentira";

/**
 * E2E — Atividades prontas para imprimir: a caixa de vídeos começa sempre
 * recolhida, só com o título e o botão "Ver vídeos". Ao tocar, os vídeos
 * aparecem; numa busca nova, a caixa volta a ficar recolhida.
 */

const VIDEOS = [
  { chave: "3º ano/Matemática/Documentários/Frações no dia a dia.mp4", tamanho: 1000 },
  { chave: "3º ano/Matemática/Aulas no quadro/Frações com pizza.mp4", tamanho: 1000 },
  { chave: "4º ano/Ciências/Documentários/O ciclo da água.mp4", tamanho: 1000 },
];

for (const [nome, tela] of [
  ["computador", { width: 1280, height: 800 }],
  ["celular", { width: 390, height: 800 }],
] as const) {
  test(`atividades prontas no ${nome}: vídeos recolhidos com botão para expandir`, async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: tela });
    // Conta com o PRO aberto (administradora), para ver a página de atividades.
    const banco = bancoInicial();
    banco.user_roles = [{ user_id: CONTA, role: "admin" }];
    await ligar(context, { banco, sofia: { "abrir-video": () => ({ videos: VIDEOS }) } });
    const page = await context.newPage();
    await entrar(page, "/cadernos?q=frações");

    const caixa = page.locator("section.vnc.pagina");
    const botao = caixa.locator("button.vnc-abrir");
    await expect(botao).toBeVisible();
    await expect(botao).toContainText("vídeos do AgilizaProf sobre isso");
    await expect(botao).toContainText("Ver vídeos");
    await expect(botao).toHaveAttribute("aria-expanded", "false");
    await expect(caixa.locator(".vnc-item")).toHaveCount(0);
    await page.screenshot({ path: `test-results/videos-recolhidos-${nome}.png` });

    await botao.click();
    await expect(botao).toHaveAttribute("aria-expanded", "true");
    await expect(botao).toContainText("Esconder vídeos");
    await expect(caixa.locator(".vnc-item").first()).toBeVisible();
    await expect(caixa.getByText("Ver todos os vídeos")).toBeVisible();
    await page.screenshot({ path: `test-results/videos-abertos-${nome}.png` });

    await botao.click();
    await expect(caixa.locator(".vnc-item")).toHaveCount(0);

    // Busca nova: volta recolhida.
    await botao.click();
    await page.locator('input[type="search"]').fill("fração");
    await expect(page.locator("section.vnc.pagina button.vnc-abrir")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await context.close();
  });
}
