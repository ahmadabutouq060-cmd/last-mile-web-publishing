import { AiError } from "./clinical-ai.server";

/**
 * Per-user request limits held in this server process's memory. They do NOT hold across several
 * server instances or survive a restart: each instance counts on its own. A guarantee across
 * instances needs a database constraint or function.
 */
export type RequestLimit = { perMinute: number; concurrent: number };

export const REQUEST_LIMITS = {
  patient: { perMinute: 20, concurrent: 1 },
  // One at a time, so the hint count cannot be read twice before either hint is saved.
  hint: { perMinute: 6, concurrent: 1 },
  transcribe: { perMinute: 10, concurrent: 1 },
  speak: { perMinute: 20, concurrent: 2 },
} satisfies Record<string, RequestLimit>;

const WINDOW_MS = 60_000;
const started = new Map<string, number[]>();
const running = new Map<string, number>();

export async function withRequestLimit<T>(
  kind: keyof typeof REQUEST_LIMITS,
  userId: string,
  run: () => Promise<T>,
): Promise<T> {
  const limit = REQUEST_LIMITS[kind];
  const key = `${kind}:${userId}`;
  const now = Date.now();
  // Everything up to the first await is atomic within one process.
  if (started.size > 1000)
    for (const [other, times] of started)
      if (times.every((time) => now - time >= WINDOW_MS)) started.delete(other);
  const recent = (started.get(key) ?? []).filter((time) => now - time < WINDOW_MS);
  const active = running.get(key) ?? 0;
  if (active >= limit.concurrent)
    throw new AiError(
      "Your previous request is still in progress. Please wait for it to finish / طلبك السابق قيد التنفيذ؛ انتظر حتى يكتمل.",
    );
  if (recent.length >= limit.perMinute)
    throw new AiError(
      "Too many requests. Please wait a minute and try again / طلبات كثيرة؛ انتظر دقيقة ثم أعد المحاولة.",
    );
  started.set(key, [...recent, now]);
  running.set(key, active + 1);
  try {
    return await run();
  } finally {
    const left = (running.get(key) ?? 1) - 1;
    if (left > 0) running.set(key, left);
    else running.delete(key);
  }
}
