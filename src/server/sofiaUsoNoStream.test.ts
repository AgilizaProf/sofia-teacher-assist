import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callGateway, gatewayBody, usoNoStream } from "./sofia-chat.server";

const MSGS = [{ role: "user", content: "oi" }];

describe("tokens reais no chat em tempo real", () => {
  it("pede o uso só no streaming e só quando solicitado", () => {
    expect(JSON.parse(gatewayBody("m", MSGS, true, true, true)).stream_options).toEqual({
      include_usage: true,
    });
    expect(JSON.parse(gatewayBody("m", MSGS, false, true, true)).stream_options).toBeUndefined();
    expect(JSON.parse(gatewayBody("m", MSGS, true, true)).stream_options).toBeUndefined();
  });

  describe("chamada ao provedor", () => {
    const corpos: Array<Record<string, unknown>> = [];
    let respostas: Response[] = [];
    beforeEach(() => {
      corpos.length = 0;
      usoNoStream.recusado = false;
      vi.stubEnv("AI_PROVIDER", "google");
      vi.stubEnv("GOOGLE_API_KEY", "chave-de-teste");
      vi.stubGlobal(
        "fetch",
        vi.fn(async (_url: string, init: RequestInit) => {
          corpos.push(JSON.parse(String(init.body)));
          return respostas.shift() ?? new Response("{}", { status: 200 });
        }),
      );
    });
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    });

    it("no Gemini direto, o streaming pede o uso", async () => {
      respostas = [new Response("data: [DONE]\n", { status: 200 })];
      const res = await callGateway("google/gemini-2.5-flash-lite", MSGS, true);
      expect(res.ok).toBe(true);
      expect(corpos).toHaveLength(1);
      expect(corpos[0].stream_options).toEqual({ include_usage: true });
      expect(corpos[0].model).toBe("gemini-2.5-flash-lite");
    });

    it("se o provedor recusar, repete sem o pedido de uso e não pede mais", async () => {
      respostas = [
        new Response('{"error":{"message":"Unknown name \\"stream_options\\""}}', { status: 400 }),
        new Response("data: [DONE]\n", { status: 200 }),
      ];
      const res = await callGateway("google/gemini-2.5-flash-lite", MSGS, true);
      expect(res.ok).toBe(true);
      expect(corpos).toHaveLength(2);
      expect(corpos[0].stream_options).toBeDefined();
      expect(corpos[1].stream_options).toBeUndefined();
      expect(usoNoStream.recusado).toBe(true);

      respostas = [new Response("data: [DONE]\n", { status: 200 })];
      await callGateway("google/gemini-2.5-flash-lite", MSGS, true);
      expect(corpos).toHaveLength(3);
      expect(corpos[2].stream_options).toBeUndefined();
    });

    it("erro 400 por outro motivo continua sendo erro e não desliga o pedido de uso", async () => {
      respostas = [
        new Response('{"error":{"message":"bad request"}}', { status: 400 }),
        new Response('{"error":{"message":"bad request"}}', { status: 400 }),
      ];
      await expect(callGateway("google/gemini-2.5-flash-lite", MSGS, true)).rejects.toThrow(
        /não conseguiu ler essa mensagem/,
      );
      expect(usoNoStream.recusado).toBe(false);
    });

    it("sem streaming não pede o uso (a resposta inteira já traz)", async () => {
      respostas = [new Response("{}", { status: 200 })];
      await callGateway("google/gemini-2.5-flash-lite", MSGS, false);
      expect(corpos[0].stream_options).toBeUndefined();
    });

    it("pelo gateway do Lovable não pede o uso", async () => {
      vi.stubEnv("AI_PROVIDER", "");
      vi.stubEnv("LOVABLE_API_KEY", "chave-de-teste");
      respostas = [new Response("data: [DONE]\n", { status: 200 })];
      await callGateway("google/gemini-2.5-flash-lite", MSGS, true);
      expect(corpos[0].stream_options).toBeUndefined();
    });
  });
});
