// Builds the app as the Replit deployment does, starts it with `npm start` on a free
// port and checks that the home page and its scripts and styles load. It then opens the home,
// sign-in, password reset, privacy, terms and support screens in Chromium, and signs in as a
// stand-in student, doctor and admin to open each dashboard and the role's other screens listed
// with the stand-ins, including the case library, a case page, a patient interview and the
// doctor's case editor. Any browser error fails the check.
// Last, it checks that the build can reach its sign-in and data service.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
import { browserSettings, checkBackendConnection } from "./check-backend-connection.mjs";
import { roles } from "./verify-stand-ins.ts";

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

// The browser names a server function by an ID that only the build knows.
function serverFunctionNames() {
  const directory = new URL("../.output/server/", import.meta.url);
  const names = new Map();
  for (const file of readdirSync(directory)) {
    if (!file.includes("server-fn-resolver")) continue;
    const source = readFileSync(new URL(file, directory), "utf8");
    for (const [, id, name] of source.matchAll(
      /"([0-9a-f]+)": \{\s*functionName: "(\w+)_createServerFn_handler"/g,
    )) {
      names.set(id, name);
    }
  }
  if (names.size === 0) throw new Error("The build does not list any server functions.");
  return names;
}

function json(route, body, status = 200) {
  return route.fulfill({
    status,
    contentType: "application/json",
    headers: { "access-control-allow-origin": "*" },
    body: JSON.stringify(body),
  });
}

// What the sign-in service returns after a correct password.
function standInSession({ userId, email, profile }) {
  return {
    access_token: "stand-in.access.token",
    refresh_token: "stand-in-refresh-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: userId,
      email,
      aud: "authenticated",
      email_confirmed_at: new Date().toISOString(),
      app_metadata: {},
      user_metadata: { name: profile.display_name },
    },
  };
}

// A browser with its own storage, which records every error. `standIn` is the account that
// can sign in to it, if any.
async function openBrowserContext(browser, url, functionNames, standIn) {
  const context = await browser.newContext({ locale: "en-US", serviceWorkers: "block" });
  context.setDefaultTimeout(requestTimeoutMs);
  const origin = new URL(url).origin;
  const errors = [];
  // Nothing outside the built server is contacted, so no live AI or data service is called.
  await context.route(
    (target) => target.origin !== origin,
    (route) => route.fulfill({ status: 200, body: "" }),
  );
  await context.routeWebSocket(/.*/, () => {});
  if (standIn) {
    await context.route(
      (target) => target.origin !== origin && target.pathname === "/auth/v1/token",
      (route) => json(route, standInSession(standIn.account)),
    );
  }
  // Server functions would read live data, so none of them is allowed to reach the server.
  const replies = standIn ? { syncAccount: standIn.account, ...standIn.replies } : {};
  await context.route(
    (target) => target.origin === origin && target.pathname.startsWith("/_serverFn/"),
    (route) => {
      const id = new URL(route.request().url()).pathname.split("/").pop();
      const name = functionNames.get(id) ?? id;
      if (Object.hasOwn(replies, name)) return json(route, { result: replies[name] });
      errors.push(`No stand-in reply for the server function ${name}.`);
      return json(route, { message: "No stand-in reply." }, 500);
    },
  );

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
  return { page, checkScreen };
}

// Server-rendered HTML looks right even when the browser code is broken, so each public screen
// must also respond to a click that only works once that code is running.
async function checkPublicScreens(browser, url, functionNames) {
  const { page, checkScreen } = await openBrowserContext(browser, url, functionNames);
  async function switchLanguageAndBack() {
    await page.getByRole("button", { name: "Switch to Arabic" }).click();
    await page.locator('html[dir="rtl"]').waitFor();
    await page.getByRole("button", { name: "التبديل إلى الإنجليزية" }).click();
    await page.locator('html[dir="ltr"]').waitFor();
  }

  await checkScreen("home", "/", async () => {
    await page.getByRole("heading", { level: 1, name: /Take the history/ }).waitFor();
    await switchLanguageAndBack();
  });
  await checkScreen("sign-in", "/login", async () => {
    await page.getByRole("heading", { name: "Welcome to DENTBRIDGE" }).waitFor();
    await page.getByLabel("Email").waitFor();
    await page.getByLabel("Password").waitFor();
    await page.getByRole("button", { name: "Create student account" }).click();
    await page.getByRole("button", { name: "Back to sign in" }).waitFor();
  });
  // This screen has no control to click, so it must apply a saved language, which only
  // running browser code can do.
  await checkScreen("password reset", "/reset-password", async () => {
    await page.getByRole("heading", { level: 1, name: "Choose a new password" }).waitFor();
    await page.getByRole("link", { name: "Back to sign in" }).waitFor();
    await page.evaluate(() => localStorage.setItem("dentbridge-lang", "ar"));
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1, name: "اختر كلمة مرور جديدة" }).waitFor();
    await page.evaluate(() => localStorage.setItem("dentbridge-lang", "en"));
  });
  for (const [name, path, heading] of [
    ["privacy", "/privacy", "Your data in DENTBRIDGE"],
    ["terms", "/terms", "Learn with clear boundaries"],
    ["support", "/support", "Help and feedback"],
  ]) {
    await checkScreen(name, path, async () => {
      await page.getByRole("heading", { level: 1, name: heading }).waitFor();
      await switchLanguageAndBack();
    });
  }
}

// Signs in through the form, reloads the dashboard as a returning user would, then opens the
// role's other screens.
async function checkSignedInScreens(browser, url, functionNames, standIn) {
  const { role, path, account, shows, screens } = standIn;
  const { page, checkScreen } = await openBrowserContext(browser, url, functionNames, standIn);
  async function showsScreen(path, shows) {
    await page.waitForURL(new URL(path, url).href);
    for (const text of shows) await page.getByText(text).first().waitFor();
    await page.waitForLoadState("networkidle");
  }
  const showsDashboard = () => showsScreen(path, shows);
  await checkScreen(`${role} dashboard`, "/login", async () => {
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password").fill("stand-in-password");
    await page.locator('form button[type="submit"]').click();
    await showsDashboard();
  });
  await checkScreen(`reloaded ${role} dashboard`, path, showsDashboard);
  for (const screen of screens) {
    await checkScreen(screen.name, screen.path, () => showsScreen(screen.path, screen.shows));
  }
}

async function checkInBrowser(url) {
  const functionNames = serverFunctionNames();
  const browser = await chromium.launch({ executablePath: findChromium() || undefined });
  try {
    await checkPublicScreens(browser, url, functionNames);
    for (const standIn of roles) {
      await checkSignedInScreens(browser, url, functionNames, standIn);
    }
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
  console.log("PASS: the home, sign-in, public and signed-in screens work with no browser errors.");
  const assets = join(root, ".output/public/assets");
  await checkBackendConnection(browserSettings(assets), env);
  console.log("PASS: the build and server settings reach the sign-in and data service.");
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
} finally {
  stopServer();
}
