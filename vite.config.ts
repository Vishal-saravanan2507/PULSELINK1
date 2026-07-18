import { defineConfig, loadEnv, type UserConfig } from "vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";

// Plain, hand-written replacement for the previous Lovable-managed config
// (@lovable.dev/vite-tanstack-config). This wires up the same plugin stack
// the app actually depends on to build/run — tailwindcss, path-alias
// resolution, TanStack Start, React, and the TanStack build adapter (nitro)
// — without importing from a Lovable package. Lovable-sandbox-only pieces
// (asset proxying to a Lovable preview host, HMR gating, the dev-server
// bridge, in-editor component tagging, build-error diagnostics piped back
// to the Lovable UI) are intentionally dropped: they only ever did anything
// inside Lovable's own hosted editor and are inert/no-ops anywhere else.
export default defineConfig(async ({ command, mode }): Promise<UserConfig> => {
  const isDevBuild = command === "build" && mode === "development";

  const plugins = [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      // Keep failing fast on server-only code leaking into client bundles —
      // this is a TanStack Start safety feature, not a Lovable one.
      importProtection: {
        behavior: "error",
        client: {
          files: ["**/server/**"],
          specifiers: ["server-only"],
        },
      },
      // Route TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
      server: { entry: "server" },
    }),
    viteReact(),
  ];

  // Build-only: nitro is what actually produces the deployable server
  // output. Kept optional (try/catch) so a local `vite build` without the
  // `nitro` package installed doesn't hard-fail — matches the previous
  // config's own fallback behavior.
  if (command === "build") {
    try {
      const { nitro } = await import("nitro/vite");
      // Pick the server output format based on where the build is actually
      // running. Hardcoding "cloudflare-module" here would force a
      // Cloudflare Workers-shaped output on every platform, including
      // Vercel, which can't run that format. Vercel and most other CI
      // platforms set process.env.VERCEL; fall back to Cloudflare
      // (Pages/Workers set CF_PAGES) otherwise.
      const preset = process.env.VERCEL ? "vercel" : "cloudflare-module";
      plugins.push(nitro({ defaultPreset: preset }));
    } catch {
      console.warn(
        "[vite.config] `nitro` package not found — building without the nitro/server adapter.",
      );
    }
  }

  // Dev-only: TanStack's own devtools overlay (unrelated to Lovable).
  if (mode === "development") {
    try {
      const { devtools } = await import("@tanstack/devtools-vite");
      plugins.push(
        devtools({
          logging: false,
          eventBusConfig: { enabled: false },
          enhancedLogs: { enabled: false },
          consolePiping: { enabled: false },
          removeDevtoolsOnBuild: false,
          injectSource: { enabled: true },
        }),
      );
    } catch {
      // Devtools package not installed — skip silently, it's optional tooling.
    }
  }

  // Inject VITE_*-prefixed env vars as import.meta.env.* replacements at build time.
  const loadedEnv = loadEnv(mode, process.cwd(), "VITE_");
  const envDefine: Record<string, string> = {};
  for (const [key, value] of Object.entries(loadedEnv)) {
    envDefine[`import.meta.env.${key}`] = JSON.stringify(value);
  }

  return {
    define: envDefine,
    ...(isDevBuild
      ? {
          // Client-scoped so React DevTools gets the dev react-dom build; a
          // global NODE_ENV flip would emit jsxDEV, which the SSR runtime
          // can't resolve.
          environments: {
            client: { define: { "process.env.NODE_ENV": JSON.stringify("development") } },
          },
        }
      : {}),
    // Vite uses PostCSS in dev and Lightning CSS at build by default; forcing
    // Lightning CSS in both keeps dev preview and the built output consistent.
    css: { transformer: "lightningcss" },
    resolve: {
      alias: {
        "@": `${process.cwd()}/src`,
      },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
      ],
      ignoreOutdatedRequests: true,
    },
    server: {
      host: "::",
      port: 8080,
      watch: {
        awaitWriteFinish: { stabilityThreshold: 1000, pollInterval: 100 },
      },
    },
    plugins,
  };
});
