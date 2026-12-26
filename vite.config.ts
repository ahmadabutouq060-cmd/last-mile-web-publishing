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

// Public Lovable Cloud connection values (address and publishable key only, never a private key).
// The .env file that normally carries them is not saved with the project, so a freshly built copy
// would start without a backend connection. Environment values win whenever they are present.
const PUBLIC_CLOUD_DEFAULTS = {
  VITE_SUPABASE_URL: "https://c--6ac61c7a-2648-4741-a411-f77246393399-prod.lovable.cloud",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_bCGhQkmDVaU5c3SPx9MZ7g_ZCYB4SBT",
  VITE_SUPABASE_PROJECT_ID: "odmpbxolfqmbtgqosrqd",
} as const;

function publicCloudDefines(mode: string) {
  const fileEnv = loadEnv(mode, process.cwd(), "VITE_");
  const define: Record<string, string> = {};
  for (const [key, fallback] of Object.entries(PUBLIC_CLOUD_DEFAULTS)) {
    if (!process.env[key] && !fileEnv[key]) {
      define[`import.meta.env.${key}`] = JSON.stringify(fallback);
    }
  }
  return define;
}

export default defineConfig({
  vite: {
    define: publicCloudDefines(
      process.env["NODE_ENV"] === "development" ? "development" : "production",
    ),
  },
  // Lovable hosting needs the default build target; only a build running on Vercel switches to
  // Vercel's layout. Forcing the Vercel target everywhere breaks the Lovable-published site.
  ...(process.env["VERCEL"] ? { nitro: { preset: "vercel" as const } } : {}),
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
