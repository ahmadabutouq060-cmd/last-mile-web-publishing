import { PGlite, type PGliteOptions } from "@electric-sql/pglite";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inject } from "vitest";

declare module "vitest" {
  export interface ProvidedContext {
    pgliteSnapshotDir: string;
  }
}

// Initialising PostgreSQL is CPU-heavy. The first test that needs a database does it once
// per run and saves the empty result; every database is then loaded from its own copy.
async function emptyDatabase() {
  const dir = inject("pgliteSnapshotDir");
  const snapshot = join(dir, "empty.tar");
  const failed = join(dir, "failed");
  try {
    mkdirSync(join(dir, "lock")); // Atomic: only one test process gets to build it.
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    while (!existsSync(snapshot)) {
      if (existsSync(failed)) throw new Error("Another test could not create the test database");
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return new Blob([readFileSync(snapshot)]);
  }
  try {
    const db = new PGlite();
    await db.waitReady; // dumpDataDir never settles if called before this.
    const data = await db.dumpDataDir("none");
    await db.close();
    // Rename so that waiting processes never read a half-written file.
    writeFileSync(`${snapshot}.partial`, Buffer.from(await data.arrayBuffer()));
    renameSync(`${snapshot}.partial`, snapshot);
    return data;
  } catch (error) {
    writeFileSync(failed, "");
    throw error;
  }
}

let cached: Promise<Blob> | undefined;

/** A new, empty, isolated database. Nothing is shared between the databases returned. */
export async function createTestDb(options: Pick<PGliteOptions, "extensions"> = {}) {
  cached ??= emptyDatabase();
  const db = new PGlite({ ...options, loadDataDir: await cached });
  await db.waitReady;
  return db;
}
