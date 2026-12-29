import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const result = spawnSync(
  process.execPath,
  [resolve(root, "node_modules/vite/bin/vite.js"), "build"],
  {
    cwd: root,
    env: { ...process.env, DENTBRIDGE_DEPLOY_TARGET: "node" },
    stdio: "inherit",
  },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
