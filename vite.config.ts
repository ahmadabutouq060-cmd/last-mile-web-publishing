// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";
import { cloudBuildDefines } from "./src/lib/cloud-build-config";

const deployToNetlify = process.env["DENTBRIDGE_DEPLOY_TARGET"] === "netlify";
const deployToNode = process.env["DENTBRIDGE_DEPLOY_TARGET"] === "node";
const replitDevDomain = process.env["REPLIT_DEV_DOMAIN"];
// Netlify's plugin installs Node runtime globals when imported. Load it only for
// that deployment target, never while Lovable evaluates this config for preview.
const deploymentPlugins = deployToNetlify
  ? [(await import("@netlify/vite-plugin-tanstack-start")).default({ target: "function" })]
  : [];

// Public Lovable Cloud connection values (address and publishable key only, never a private key).
// The .env file that normally carries them is not saved with the project, so a freshly built copy
// would start without a backend connection. Environment values win whenever they are present.
function publicCloudDefines(mode: string) {
  const fileEnv = loadEnv(mode, process.cwd(), "VITE_");
  return cloudBuildDefines(process.env, fileEnv);
}

export default defineConfig({
  ...(deployToNetlify
    ? { nitro: false }
    : deployToNode
      ? { nitro: { preset: "node-server" as const } }
      : process.env["VERCEL"]
        ? { nitro: { preset: "vercel" as const } }
        : {}),
  vite: {
    server: {
      // Trust only the exact hostname assigned to this Replit development instance.
      ...(replitDevDomain ? { allowedHosts: [replitDevDomain] } : {}),
      fs: {
        // Replit development previews must not serve the reproducible answer-key fixtures.
        deny: [
          "**/.env",
          "**/.env.*",
          "**/*.{crt,pem}",
          "**/.git/**",
          "**/data/demo-cases.*",
          "**/data/live-*.json",
        ],
      },
    },
    define: publicCloudDefines(
      process.env["NODE_ENV"] === "development" ? "development" : "production",
    ),
    plugins: deploymentPlugins,
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
