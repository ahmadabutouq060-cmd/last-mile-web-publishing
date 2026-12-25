/** Resolve the canonical application origin used in account emails. */
export function canonicalAppOrigin(
  configured: string | undefined,
  requestUrl?: string,
  allowLocalDevelopment = false,
): string {
  const value = configured?.trim();
  if (value) return validateOrigin(value, allowLocalDevelopment);

  // Local development can use its loopback origin. Never trust a hosted request
  // Host header to create account links when APP_URL has not been configured.
  if (allowLocalDevelopment && requestUrl) {
    const request = new URL(requestUrl);
    const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
    if (localHosts.has(request.hostname) && request.protocol === "http:") return request.origin;
  }

  throw new Error("APP_URL must be configured before sending account emails.");
}

function validateOrigin(value: string, allowLocalDevelopment: boolean): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("APP_URL must be a valid application origin.");
  }

  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ? !allowLocalDevelopment
      : url.protocol !== "https:") ||
    (url.protocol !== "https:" && !(allowLocalDevelopment && url.protocol === "http:"))
  ) {
    throw new Error(
      "APP_URL must be an HTTPS origin (HTTP is allowed only for loopback development).",
    );
  }

  return url.origin;
}
