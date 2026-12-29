// Read-only check that a build and its server settings reach the same working backend.
// It only sends GET requests and asks for zero rows, so no data is read or changed.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const requestTimeoutMs = 15_000;

// The address and public key that the built browser scripts actually contain.
export function browserSettings(assetDirectory) {
  const scripts = readdirSync(assetDirectory)
    .filter((name) => name.endsWith(".js"))
    .map((name) => readFileSync(join(assetDirectory, name), "utf8"))
    .join("\n");
  const only = (pattern, label) => {
    const found = [...new Set(scripts.match(pattern))];
    if (found.length !== 1) {
      throw new Error(`Expected one backend ${label} in the browser build, found ${found.length}.`);
    }
    return found[0];
  };
  return {
    url: only(/https:\/\/[A-Za-z0-9.-]+\.(?:supabase\.co|lovable\.cloud)/g, "address"),
    key: only(/sb_publishable_[A-Za-z0-9_-]+/g, "publishable key"),
  };
}

async function get(label, baseUrl, path, key) {
  let response;
  try {
    const headers = { apikey: key };
    // Older JWT keys are also sent as a bearer token; new sb_ keys must not be.
    if (!key.startsWith("sb_")) headers.Authorization = `Bearer ${key}`;
    response = await fetch(new URL(path, baseUrl), {
      headers,
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    await response.arrayBuffer();
  } catch {
    // The underlying error can quote a header value, so it is not repeated.
    throw new Error(`${label} could not be reached.`);
  }
  if (response.status !== 200) throw new Error(`${label} returned HTTP ${response.status}.`);
}

export async function checkBackendConnection(browser, env) {
  for (const name of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
    if (!env[name]) throw new Error(`The server setting ${name} is missing.`);
  }
  // The server may use another address for the same backend, but never another public key.
  if (env.SUPABASE_PUBLISHABLE_KEY !== browser.key) {
    throw new Error("The browser build and the server use different publishable keys.");
  }

  const signIn = "/auth/v1/settings";
  await get("The browser's sign-in service", browser.url, signIn, browser.key);
  await get("The server's sign-in service", env.SUPABASE_URL, signIn, browser.key);
  // limit=0 proves the table can be queried without returning any row.
  await get(
    "The server's data service",
    env.SUPABASE_URL,
    "/rest/v1/profiles?select=id&limit=0",
    env.SUPABASE_SERVICE_ROLE_KEY,
  );
}
