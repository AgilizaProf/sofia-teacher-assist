import { describe, expect, it } from "vitest";
import { nomeDestino, nomeSecao, ordenarSecoes } from "./nomesLanding";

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
