import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";

// A fresh folder per run for the shared empty database (see pglite.ts), so it is never stale.
export default function setup(project: TestProject) {
  const dir = mkdtempSync(join(tmpdir(), "pglite-test-"));
  project.provide("pgliteSnapshotDir", dir);
  return () => rmSync(dir, { recursive: true, force: true });
}
