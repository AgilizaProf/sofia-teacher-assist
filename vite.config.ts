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
const semLovable = process.env.BUILD_SEM_LOVABLE === "1";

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
        cloudflare: { nodeCompat: true, deployConfig: true },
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
