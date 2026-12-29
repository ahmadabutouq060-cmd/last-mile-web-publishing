# Known security flaws in packages

## Running the check

`npm run audit:deps` compares every package in `bun.lock` with the published security advisories. It fails on **high** or **critical** findings, and also if it cannot reach the advisory service. The `audit` validation check runs the same command. Nothing runs it on a timer, so a flaw published between runs shows up at the next run.

`npx --yes bun audit` also lists moderate and low findings.

## When it fails

1. Run `npx --yes bun audit fix --dry-run` to see which upgrades stay within the declared version ranges.
2. If a parent package blocks the fix, add an entry to `overrides` in `package.json` and test what uses that package, or record below why the finding is accepted and pass `--ignore=<GHSA id>` in the `audit:deps` script.
3. After changing packages, keep Replit-internal download addresses out of `bun.lock`.

Do not add to `minimumReleaseAgeExcludes` in `bunfig.toml` without the project owner's agreement.

## Findings on 29 December 2026

The first run reported 29 findings: 22 high, 5 moderate and 2 low. None of the high ones were in production packages.

### Fixed (all 22 high, and 1 moderate)

| Package | Was | Now | Pulled in by | How |
| --- | --- | --- | --- | --- |
| `tar` | 7.5.24 | 8.2.3 | Netlify build tooling | `overrides`: `^8.2.1` |
| `parse5` | 7.3.0 | 8.1.1 | `jsdom` (tests only) | `overrides`: `^8.1.1` |

Both overrides cross a major version that the parent package does not ask for. Remove each one once its parent accepts the fixed version itself.

### Accepted (4 moderate, 2 low)

These are below the level that fails the check.

| Package | Severity | Where | Why it is left |
| --- | --- | --- | --- |
| `esbuild` 0.18.20 ([GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99)) | moderate | `drizzle-kit` | Affects esbuild's own development server, which the app's scripts do not start. The parent pins the old version. |
| `glob` 13.0.7 ([GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c)) | moderate | Netlify build tooling | Denial of service through crafted file patterns. The app passes no user input to it. |
| `minimatch` 10.2.6 ([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4)) | moderate (2) | Build and lint tooling | Concerns file patterns, which come from the project and its tools, not from users. The fix is a new major version. |
| `minimatch` 11.0.9 ([GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w)) | low | Build and lint tooling | As above. |
| `katex` 0.16.47 ([GHSA-238p-pmpm-9mq7](https://github.com/advisories/GHSA-238p-pmpm-9mq7)) | low | `mermaid`, **shipped in the app** | Only matters if another flaw has already polluted JavaScript object prototypes. `mermaid` does not yet accept the fixed version. |
