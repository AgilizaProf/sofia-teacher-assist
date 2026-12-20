import { defineConfig as defineLovableConfig } from "@lovable.dev/vite-tanstack-config";
import { defineConfig as defineViteConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";

/**
 * Dois jeitos de montar o app:
 *  - Com BUILD_SEM_LOVABLE=1: build próprio para a Cloudflare, sem nenhum
 *    pacote do Lovable (é o que vale depois da saída do Lovable).
 *  - Sem a variável: a configuração do Lovable, igual a antes.
 * Os dois geram a mesma saída (.output, preset cloudflare-module).
 */
/**
 * Quando a Cloudflare monta o ramo main (site oficial, desde a virada de
 * 20/12/2026) ou o ramo da migração (versão de teste), o app usa o Supabase
 * próprio, sem Lovable. Fora da Cloudflare (Lovable, computador local) nada muda.
 * A chave abaixo é a pública (anon), a mesma que vai no navegador.
 */
const RAMO_DE_TESTE = "claude/project-thread-lls3io";
const SUPABASE_NOVO = {
  url: "https://gjftrodlmttuyvqnftou.supabase.co",
  projeto: "gjftrodlmttuyvqnftou",
  chavePublica:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdqZnRyb2RsbXR0dXl2cW5mdG91Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkzOTU1NjMsImV4cCI6MjA5NDk3MTU2M30.rlWzug9P07_j7eMnfIe1L8pz2XmIYDNH6J8JOC5Jono",
};
const GOOGLE_CLIENT_ID = "955686224145-2i3ogpognn86t4u045l4nv0d7t9kgt7k.apps.googleusercontent.com";
const RAMO_OFICIAL = "main";
const versaoDeTeste =
  process.env.WORKERS_CI_BRANCH === RAMO_DE_TESTE || process.env.WORKERS_CI_BRANCH === RAMO_OFICIAL;
if (versaoDeTeste) {
  process.env.VITE_SUPABASE_URL = SUPABASE_NOVO.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = SUPABASE_NOVO.chavePublica;
  process.env.VITE_SUPABASE_PROJECT_ID = SUPABASE_NOVO.projeto;
  process.env.VITE_OAUTH_DIRECT = "true";
  // Botão oficial do Google na própria página (a tela do Google deixa de
  // mostrar o endereço do Supabase). O ID do cliente é público.
  process.env.VITE_GOOGLE_CLIENT_ID = GOOGLE_CLIENT_ID;
}

const semLovable = process.env.BUILD_SEM_LOVABLE === "1" || versaoDeTeste;

const configPropria = defineViteConfig(({ mode }) => {
  // Mesmo comportamento do Lovable: as variáveis VITE_* entram no código.
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const define = Object.fromEntries(
    Object.entries(env).map(([k, v]) => [`import.meta.env.${k}`, JSON.stringify(v)]),
  );
  return {
    define,
    plugins: [
      tailwindcss(),
      tsconfigPaths({ projects: ["./tsconfig.json"] }),
      tanstackStart({
        importProtection: {
          behavior: "error",
          client: { files: ["**/server/**"], specifiers: ["server-only"] },
        },
      }),
      nitro({
        preset: "cloudflare-module",
        cloudflare: {
          nodeCompat: true,
          deployConfig: true,
          // Na Cloudflare, o servidor também aponta para o Supabase próprio.
          ...(versaoDeTeste && {
            wrangler: {
              vars: {
                SUPABASE_URL: SUPABASE_NOVO.url,
                SUPABASE_PUBLISHABLE_KEY: SUPABASE_NOVO.chavePublica,
                VITE_SUPABASE_URL: SUPABASE_NOVO.url,
                VITE_SUPABASE_PUBLISHABLE_KEY: SUPABASE_NOVO.chavePublica,
                VITE_SUPABASE_PROJECT_ID: SUPABASE_NOVO.projeto,
                AI_PROVIDER: "google",
              },
            },
          }),
        },
      }),
      viteReact(),
    ],
    resolve: {
      alias: { "@": `${process.cwd()}/src` },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    server: { host: "::", port: 8080 },
  };
});

const configLovable = defineLovableConfig({
  plugins: [tailwindcss(), tsconfigPaths()],
  vite: {
    resolve: {
      alias: {
        "@": "/src",
      },
    },
    build: {
      outDir: "dist",
    },
  },
});

export default semLovable ? configPropria : configLovable;
