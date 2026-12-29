// Builds the app as the Replit deployment does, starts it with `npm start` on a free
// port and checks that the home page and its scripts and styles load.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = fileURLToPath(new URL("..", import.meta.url));
const host = "127.0.0.1";
const startTimeoutMs = 30_000;
const requestTimeoutMs = 15_000;

// Without provider credentials, neither the build nor the server can reach a live AI service.
const env = { ...process.env, AI_PROVIDER: "lovable" };
for (const name of Object.keys(env)) {
  if (name.startsWith("GEMINI_") || name === "LOVABLE_API_KEY") delete env[name];
}

async function findFreePort() {
  const probe = createServer().listen(0, host);
  await once(probe, "listening");
  const { port } = probe.address();
  probe.close();
  await once(probe, "close");
  return port;
}

function request(url) {
  return fetch(url, { signal: AbortSignal.timeout(requestTimeoutMs) });
}

async function waitForHomePage(url, server) {
  const deadline = Date.now() + startTimeoutMs;
  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error("The server stopped before it answered a request.");
    }
    try {
      return await request(url);
    } catch (error) {
      // Retry only while nothing is listening yet.
      if (error.cause?.code !== "ECONNREFUSED") throw error;
      await delay(250);
    }
  }
  throw new Error(`The server did not answer within ${startTimeoutMs / 1000} seconds.`);
}

async function checkPublishedApp(url, server) {
  const page = await waitForHomePage(url, server);
  const html = await page.text();
  if (page.status !== 200) throw new Error(`The home page returned HTTP ${page.status}.`);
  if (!page.headers.get("content-type")?.includes("text/html")) {
    throw new Error("The home page did not return HTML.");
  }

  const assets = new Set(
    [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((match) => match[1]),
  );
  if (assets.size === 0) throw new Error("The home page does not reference any scripts or styles.");
  for (const path of assets) {
    const asset = await request(new URL(path, url));
    await asset.arrayBuffer();
    if (asset.status !== 200) throw new Error(`${path} returned HTTP ${asset.status}.`);
  }
  return assets.size;
}

const build = spawnSync("npm", ["run", "build:replit"], { cwd: root, env, stdio: "inherit" });
if (build.error) throw build.error;
if (build.status !== 0) {
  console.error("FAIL: build:replit did not succeed.");
  process.exit(1);
}

const port = String(await findFreePort());
// A separate process group lets us stop npm and the server it launches together.
const server = spawn("npm", ["start"], {
  cwd: root,
  env: { ...env, HOST: host, NITRO_HOST: host, PORT: port, NITRO_PORT: port },
  stdio: "inherit",
  detached: true,
});
await once(server, "spawn");

function stopServer() {
  try {
    process.kill(-server.pid, "SIGKILL");
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    stopServer();
    process.exit(1);
  });
}

try {
  const count = await checkPublishedApp(`http://${host}:${port}/`, server);
  console.log(`PASS: the built server served the home page and ${count} scripts and styles.`);
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  stopServer();
}
