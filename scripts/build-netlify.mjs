import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const viteCli = resolve(projectRoot, "node_modules/vite/bin/vite.js");
const result = spawnSync(process.execPath, [viteCli, "build"], {
  cwd: projectRoot,
  env: { ...process.env, DENTBRIDGE_DEPLOY_TARGET: "netlify" },
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
