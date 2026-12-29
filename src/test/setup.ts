import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach } from "vitest";
import { blockedMessage, installNetworkGuard, takeBlockedRequests } from "./network-guard";

installNetworkGuard();

// Code under test may catch the fetch error and fall back, so fail the test here too.
function failOnBlockedRequests() {
  const origins = takeBlockedRequests();
  if (origins.length) throw new Error(blockedMessage([...new Set(origins)].join(", ")));
}
afterEach(failOnBlockedRequests);
afterAll(failOnBlockedRequests);

if (typeof window !== "undefined") {
  Object.defineProperty(window, "scrollTo", {
    writable: true,
    value: () => {},
  });

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });
}
