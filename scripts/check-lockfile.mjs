// Fails when bun.lock holds a Replit-internal package address. Replit can download from it,
// so installs pass here and only break on Netlify and Lovable.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const lockfile = process.argv[2] ?? fileURLToPath(new URL("../bun.lock", import.meta.url));
const internalAddress = /https?:\/\/[^/"\s]*(?:\.replit\.(?:internal|local)|package-firewall)/i;

const badLines = readFileSync(lockfile, "utf8")
  .split("\n")
  .flatMap((text, index) => (internalAddress.test(text) ? [{ text, line: index + 1 }] : []));

if (badLines.length > 0) {
  const examples = badLines
    .slice(0, 5)
    .map(({ text, line }) => `  line ${line}: ${text.trim().slice(0, 160)}`)
    .join("\n");
  console.error(
    `bun.lock has Replit-internal package addresses on ${badLines.length} line(s). ` +
      `Netlify and Lovable cannot reach them, so their builds would fail.\n${examples}\n` +
      `Fix: restore the previous bun.lock, add only the new entries with an empty address ("") ` +
      `as their second field, then confirm with: npx --yes bun install --frozen-lockfile`,
  );
  process.exitCode = 1;
} else {
  console.log("bun.lock has no Replit-internal package addresses.");
}
