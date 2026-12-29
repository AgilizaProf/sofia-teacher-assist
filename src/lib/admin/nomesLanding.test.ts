import { describe, expect, it } from "vitest";
import {
  linhasDaAmostra,
  nomeDestino,
  nomeOrigem,
  nomeSecao,
  notaDaAmostra,
  ordenarSecoes,
} from "./nomesLanding";

// Nomes e ordem que o painel "Página de vendas" mostra. Os códigos (data-secao,
// destino do clique) vêm da página de vendas, pelo medicao.js.

const lista = (...nomes: string[]) => nomes.map((secao) => ({ secao }));
const ordem = (...nomes: string[]) => ordenarSecoes(lista(...nomes)).map((s) => s.secao);

describe("seções da página de vendas no painel", () => {
  it("aparecem na ordem da página, não na ordem em que o banco devolve", () => {
    expect(ordem("rodape", "duvidas", "topo", "gratis", "video")).toEqual([
      "topo",
      "video",
      "gratis",
      "duvidas",
      "rodape",
    ]);
  });
  it("a seção do plano PRO fica entre o preço e as dúvidas, onde está na página", () => {
    expect(ordem("duvidas", "plano-pro", "gratis")).toEqual(["gratis", "plano-pro", "duvidas"]);
  });
  it("a vitrine do material pronto e o WhatsApp da Sofia ficam entre 'o que faz' e os recursos", () => {
    expect(ordem("recursos", "whatsapp", "o-que-faz", "material-pronto")).toEqual([
      "o-que-faz",
      "material-pronto",
      "whatsapp",
      "recursos",
    ]);
  });
  it("a página com a vitrine sai inteira na ordem dela", () => {
    const pagina = [
      "topo",
      "dor",
      "video",
      "o-que-faz",
      "material-pronto",
      "whatsapp",
      "recursos",
      "sofia",
      "depoimentos",
      "parceria",
      "imprensa",
      "gratis",
      "plano-pro",
      "duvidas",
      "carta",
      "compartilhar",
      "chamada-final",
      "rodape",
    ];
    expect(ordem(...[...pagina].reverse())).toEqual(pagina);
  });
  it("seção que o painel ainda não conhece vai para o fim, e não para a frente do topo", () => {
    expect(ordem("secao-nova", "topo", "outra-nova", "rodape")).toEqual([
      "topo",
      "rodape",
      "secao-nova",
      "outra-nova",
    ]);
  });
  it("não altera a lista recebida", () => {
    const recebida = lista("rodape", "topo");
    ordenarSecoes(recebida);
    expect(recebida.map((s) => s.secao)).toEqual(["rodape", "topo"]);
  });
  it("têm nome de gente, inclusive a do plano PRO e a antiga 'em breve'", () => {
    expect(nomeSecao("topo")).toBe("Primeira tela");
    expect(nomeSecao("plano-pro")).toBe("Plano PRO");
    expect(nomeSecao("em-breve")).toBe("Em breve");
    expect(nomeSecao("aviso-cookies")).toBe("Aviso de cookies");
  });
  it("as duas seções da vitrine têm o nome que a página dá a elas", () => {
    expect(nomeSecao("material-pronto")).toBe("Material pronto");
    expect(nomeSecao("whatsapp")).toBe("WhatsApp da Sofia");
  });
  it("sem nome conhecido, mostra o próprio código; sem seção, um traço", () => {
    expect(nomeSecao("secao-nova")).toBe("secao-nova");
    expect(nomeSecao(null)).toBe("—");
  });
});

describe("cliques da página de vendas no painel", () => {
  it("os botões do aviso de cookies têm nome", () => {
    expect(nomeDestino("cookies-aceitar")).toBe("Cookies: aceitou");
    expect(nomeDestino("cookies-recusar")).toBe("Cookies: recusou");
    expect(nomeDestino("cookies-abrir")).toBe("Cookies: abriu as preferências");
  });
  it("links que pulam para outra parte da página dizem para onde", () => {
    expect(nomeDestino("ancora:plano-pro")).toBe("Pular para: Plano PRO");
    expect(nomeDestino("ancora:material-pronto")).toBe("Pular para: Material pronto");
    expect(nomeDestino("ancora:como-funciona")).toBe("Pular para: Vídeo");
    expect(nomeDestino("ancora:parte-nova")).toBe("Pular para: parte-nova");
  });
  it("os de sempre continuam com o mesmo nome; o desconhecido mostra o código", () => {
    expect(nomeDestino("cadastro")).toBe("Criar conta (usar grátis)");
    expect(nomeDestino("whatsapp-duvidas")).toBe("WhatsApp: dúvidas");
    expect(nomeDestino("botao-novo")).toBe("botao-novo");
  });
});

// A amostra grátis da página: um PDF para baixar e um documentário. A página
// grava os dois no lugar "amostra"; o clique no PDF sai como "amostra-pdf".
describe("amostra grátis da página de vendas no painel", () => {
  const amostra = {
    usaram: 3,
    baixaram_pdf: 2,
    clicaram_cadastro: 1,
    video: [
      { etapa: "play", sessoes: 2 },
      { etapa: "25%", sessoes: 1 },
      { etapa: "50%", sessoes: 1 },
    ],
  };
  const ninguem = {
    usaram: 0,
    baixaram_pdf: 0,
    clicaram_cadastro: 0,
    video: [{ etapa: "play", sessoes: 0 }],
  };

  it("o lugar da amostra e o clique no PDF aparecem com nome", () => {
    expect(nomeSecao("amostra")).toBe("Amostra grátis");
    expect(nomeDestino("amostra-pdf")).toBe("Baixar a amostra (PDF)");
  });

  it("os links da página que levam até a amostra dizem para onde vão", () => {
    expect(nomeDestino("ancora:amostra")).toBe("Pular para: Amostra grátis");
  });

  it("quem chega pelo link ou pelo QR code que estão dentro do PDF aparece com nome na origem", () => {
    expect(nomeOrigem("amostra_pdf")).toBe("PDF da amostra grátis (link ou QR code do PDF)");
    expect(nomeOrigem("direto")).toBe("Direto (digitou o endereço ou link sem etiqueta)");
    expect(nomeOrigem("instagram")).toBe("instagram");
  });
  it("o quadro mostra quem usou, quem baixou o PDF e até onde assistiram ao documentário", () => {
    expect(linhasDaAmostra(amostra)).toEqual([
      { k: "Usaram a amostra (PDF ou documentário)", v: 3 },
      { k: "Baixaram o PDF", v: 2 },
      { k: "Deram play no documentário", v: 2 },
      { k: "Assistiram 25% do documentário", v: 1 },
      { k: "Assistiram 50% do documentário", v: 1 },
    ]);
  });
  it("a frase diz quantas das visitas que usaram a amostra clicaram para criar conta", () => {
    expect(notaDaAmostra(amostra)).toBe(
      "Das visitas que usaram a amostra, 33% clicaram para criar conta (1 de 3).",
    );
  });
  it("sem ninguém usando a amostra no período, o quadro fica vazio e sem frase", () => {
    expect(linhasDaAmostra(ninguem)).toEqual([]);
    expect(notaDaAmostra(ninguem)).toBeNull();
  });
  it("banco que ainda não manda a amostra: quadro vazio, sem erro", () => {
    expect(linhasDaAmostra(undefined)).toEqual([]);
    expect(notaDaAmostra(undefined)).toBeNull();
  });
});
