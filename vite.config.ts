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
import netlify from "@netlify/vite-plugin-tanstack-start";

const deployToNetlify = process.env["DENTBRIDGE_DEPLOY_TARGET"] === "netlify";

export default defineConfig({
  // Netlify's TanStack adapter packages the Start server as a Function. Disable
  // the wrapper's Nitro deployment adapter for this target to avoid competing
  // server outputs. The default Vercel build keeps its existing Nitro preset.
  nitro: deployToNetlify ? false : { preset: "vercel" },
  vite: {
    plugins: deployToNetlify ? [netlify({ target: "function" })] : [],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
