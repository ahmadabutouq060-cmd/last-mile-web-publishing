// Builds the app as the Replit deployment does, starts it with `npm start` on a free
// port and checks that the home page and its scripts and styles load. It then opens the home
// and sign-in screens in Chromium, where any browser error fails the check. Last, it checks
// that the build can reach its sign-in and data service.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
import { browserSettings, checkBackendConnection } from "./check-backend-connection.mjs";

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

// Replit names its Chromium here; elsewhere, use one installed on PATH.
function findChromium() {
  return (
    process.env.REPLIT_PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
    spawnSync("which", ["chromium"], { encoding: "utf8" }).stdout?.trim()
  );
}

// Server-rendered HTML looks right even when the browser code is broken, so each screen
// must also respond to a click that only works once that code is running.
async function checkInBrowser(url) {
  const browser = await chromium.launch({ executablePath: findChromium() || undefined });
  try {
    const context = await browser.newContext({ locale: "en-US", serviceWorkers: "block" });
    context.setDefaultTimeout(requestTimeoutMs);
    const origin = new URL(url).origin;
    // Nothing outside the built server is contacted, so no live AI or data service is called.
    await context.route(
      (target) => target.origin !== origin,
      (route) => route.fulfill({ status: 200, body: "" }),
    );
    await context.routeWebSocket(/.*/, () => {});

    const errors = [];
    context.on("weberror", (event) => errors.push(event.error().message));
    context.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    context.on("requestfailed", (failed) => {
      errors.push(`${failed.url()} failed: ${failed.failure()?.errorText}`);
    });
    context.on("response", (response) => {
      if (response.status() >= 400)
        errors.push(`${response.url()} returned HTTP ${response.status()}.`);
    });

    const page = await context.newPage();
    async function checkScreen(name, path, render) {
      try {
        await page.goto(new URL(path, url).href, { waitUntil: "networkidle" });
        await render();
      } catch (error) {
        errors.push(error.message);
      }
      if (errors.length > 0) {
        throw new Error(`The ${name} screen failed in the browser:\n  ${errors.join("\n  ")}`);
      }
    }

    await checkScreen("home", "/", async () => {
      await page.getByRole("heading", { level: 1, name: /Take the history/ }).waitFor();
      await page.getByRole("button", { name: "Switch to Arabic" }).click();
      await page.locator('html[dir="rtl"]').waitFor();
      await page.getByRole("button", { name: "التبديل إلى الإنجليزية" }).click();
      await page.locator('html[dir="ltr"]').waitFor();
    });
    await checkScreen("sign-in", "/login", async () => {
      await page.getByRole("heading", { name: "Welcome to DENTBRIDGE" }).waitFor();
      await page.getByLabel("Email").waitFor();
      await page.getByLabel("Password").waitFor();
      await page.getByRole("button", { name: "Create student account" }).click();
      await page.getByRole("button", { name: "Back to sign in" }).waitFor();
    });
  } finally {
    await browser.close();
  }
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
  console.log(`The built server served the home page and ${count} scripts and styles.`);
  await checkInBrowser(`http://${host}:${port}/`);
  console.log("PASS: the home and sign-in screens work in a browser with no errors.");
  const assets = join(root, ".output/public/assets");
  await checkBackendConnection(browserSettings(assets), env);
  console.log("PASS: the build and server settings reach the sign-in and data service.");
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  stopServer();
}
