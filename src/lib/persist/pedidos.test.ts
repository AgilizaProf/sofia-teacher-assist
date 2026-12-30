import { describe, expect, it } from "vitest";
import { acompanharPedidos } from "./pedidos";

describe("acompanharPedidos", () => {
  it("o valor inicial não é mudança feita aqui", () => {
    const pedidos = acompanharPedidos("normal");
    expect(pedidos.guardar("normal")).toBe(false);
    expect(pedidos.mudancaACaminho()).toBe(false);
  });

  it("o que a professora muda fica a caminho até ser guardado, e é reconhecido como feito aqui", () => {
    const pedidos = acompanharPedidos<string[]>([]);
    const novo = pedidos.mexer(["registro novo"]);
    expect(pedidos.mudancaACaminho()).toBe(true);
    expect(pedidos.guardar(novo)).toBe(true);
    expect(pedidos.mudancaACaminho()).toBe(false);
  });

  it("escolher de novo o valor que já estava não deixa mudança a caminho", () => {
    const pedidos = acompanharPedidos("normal");
    pedidos.guardar("normal");
    pedidos.mexer("normal");
    expect(pedidos.mudancaACaminho()).toBe(false);
    pedidos.mexer((antes) => antes);
    expect(pedidos.mudancaACaminho()).toBe(false);
  });

  it("mudar e desfazer antes de guardar não deixa mudança a caminho", () => {
    const pedidos = acompanharPedidos("normal");
    pedidos.guardar("normal");
    pedidos.mexer("grande");
    pedidos.mexer("normal");
    expect(pedidos.mudancaACaminho()).toBe(false);
  });

  it("duas mudanças seguidas: a segunda parte da primeira, mesmo antes de ela ser guardada", () => {
    const pedidos = acompanharPedidos<string[]>([]);
    pedidos.mexer((lista) => [...lista, "primeiro"]);
    expect(pedidos.mexer((lista) => [...lista, "segundo"])).toEqual(["primeiro", "segundo"]);
  });

  it("o que chega de fora (releitura do aparelho, outra tela, cópia da conta) não é mudança feita aqui", () => {
    const pedidos = acompanharPedidos<string[]>([]);
    const daConta = ["registro do celular"];
    pedidos.receber(daConta);
    expect(pedidos.mudancaACaminho()).toBe(false);
    expect(pedidos.guardar(daConta)).toBe(false);
  });

  it("se ela mexe logo depois de chegar algo de fora, a mudança dela é feita em cima do que chegou", () => {
    const pedidos = acompanharPedidos<string[]>([]);
    pedidos.receber(["da conta"]);
    const novo = pedidos.mexer((lista) => [...lista, "dela"]);
    expect(novo).toEqual(["da conta", "dela"]);
    expect(pedidos.guardar(novo)).toBe(true);
  });

  it("repetir o valor que chegou de fora não o transforma em mudança feita aqui", () => {
    const pedidos = acompanharPedidos<string[]>([]);
    const daConta = ["da conta"];
    pedidos.receber(daConta);
    pedidos.mexer((lista) => lista);
    expect(pedidos.guardar(daConta)).toBe(false);
  });

  it("se chega algo de fora depois de ela mexer, fica o que chegou", () => {
    const pedidos = acompanharPedidos<string[]>([]);
    pedidos.mexer(["dela"]);
    const deOutraTela = ["de outra tela"];
    pedidos.receber(deOutraTela);
    expect(pedidos.mudancaACaminho()).toBe(false);
    expect(pedidos.guardar(deOutraTela)).toBe(false);
  });

  it("um estado do meio do caminho não é guardado: quem vale é o último pedido", () => {
    const pedidos = acompanharPedidos<string[]>([]);
    const primeiro = pedidos.mexer(["primeiro"]);
    const segundo = pedidos.mexer(["segundo"]);
    expect(pedidos.guardar(primeiro)).toBe(false);
    expect(pedidos.mudancaACaminho()).toBe(true);
    expect(pedidos.guardar(segundo)).toBe(true);
    expect(pedidos.mudancaACaminho()).toBe(false);
  });
});
