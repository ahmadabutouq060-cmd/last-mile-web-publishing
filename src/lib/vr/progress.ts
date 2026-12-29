import { z } from "zod";

/** Kept in this browser only; never sent to the DENTBRIDGE account or server. */
const progressSchema = z.object({
  version: z.literal(1),
  exercise: z.object({ completedAt: z.string(), times: z.number().int().min(1) }).nullable(),
  assessment: z
    .object({ score: z.number().int().min(0), total: z.number().int().min(1), at: z.string() })
    .nullable(),
});
export type VrProgress = z.infer<typeof progressSchema>;
export const EMPTY_PROGRESS: VrProgress = { version: 1, exercise: null, assessment: null };
export const progressKey = (owner: string) => `dentbridge:vr:v1:${owner}`;

export function loadProgress(owner: string): VrProgress {
  try {
    const raw = window.localStorage.getItem(progressKey(owner));
    return raw ? progressSchema.parse(JSON.parse(raw)) : EMPTY_PROGRESS;
  } catch {
    return EMPTY_PROGRESS;
  }
}

/** Returns false when the browser refuses to store it (private mode or full storage). */
export function saveProgress(owner: string, progress: VrProgress): boolean {
  try {
    window.localStorage.setItem(progressKey(owner), JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function clearProgress(owner: string) {
  try {
    window.localStorage.removeItem(progressKey(owner));
  } catch {
    /* nothing was stored */
  }
}
