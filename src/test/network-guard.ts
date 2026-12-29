// Stops unit tests from reaching real services (for example, live AI providers).
// Tests that need a response stub fetch with vi.stubGlobal or vi.spyOn.
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const blocked: string[] = [];

/** Returns and clears the requests blocked so far. */
export function takeBlockedRequests(): string[] {
  return blocked.splice(0);
}

export function installNetworkGuard() {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    let url: URL | undefined;
    try {
      url = new URL(input instanceof Request ? input.url : input);
    } catch {
      // A relative address cannot leave the machine; let fetch handle it.
    }
    if (url && /^https?:$/.test(url.protocol) && !LOOPBACK.has(url.hostname)) {
      // Leave out the path and query, which can carry keys.
      blocked.push(url.origin);
      throw new Error(blockedMessage(url.origin));
    }
    return realFetch(input, init);
  };
}

export function blockedMessage(origins: string) {
  return `Blocked a real network request from a unit test to ${origins}. Stub fetch in the test, for example vi.stubGlobal("fetch", vi.fn()).`;
}
