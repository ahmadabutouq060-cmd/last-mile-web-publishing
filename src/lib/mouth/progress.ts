import { z } from "zod";
import { PRACTICE_TEETH, toothByFdi } from "./teeth";

/** Only what the mirror exercise itself records. Kept in this browser; never sent anywhere. */
const recordSchema = z.object({
  attempts: z.number().int().min(0),
  completions: z.number().int().min(0),
  bestMs: z.number().min(0).nullable(),
  lastMs: z.number().min(0).nullable(),
  lastAt: z.string(),
});
const skillsSchema = z.object({
  version: z.literal(1),
  teeth: z.record(z.string(), recordSchema),
});
export type ToothRecord = z.infer<typeof recordSchema>;
export type Skills = z.infer<typeof skillsSchema>;
export const EMPTY_SKILLS: Skills = { version: 1, teeth: {} };
export const skillsKey = (owner: string) => `dentbridge:mouth:v1:${owner}`;

export function loadSkills(owner: string): Skills {
  try {
    const raw = window.localStorage.getItem(skillsKey(owner));
    return raw ? skillsSchema.parse(JSON.parse(raw)) : EMPTY_SKILLS;
  } catch {
    return EMPTY_SKILLS;
  }
}

/** Returns false when the browser refuses to store it. */
export function saveSkills(owner: string, skills: Skills): boolean {
  try {
    window.localStorage.setItem(skillsKey(owner), JSON.stringify(skills));
    return true;
  } catch {
    return false;
  }
}

export function clearSkills(owner: string) {
  try {
    window.localStorage.removeItem(skillsKey(owner));
  } catch {
    /* nothing was stored */
  }
}

const record = (skills: Skills, fdi: number): ToothRecord =>
  skills.teeth[fdi] ?? { attempts: 0, completions: 0, bestMs: null, lastMs: null, lastAt: "" };

export function recordAttempt(skills: Skills, fdi: number): Skills {
  const before = record(skills, fdi);
  return {
    version: 1,
    teeth: {
      ...skills.teeth,
      [fdi]: { ...before, attempts: before.attempts + 1, lastAt: new Date().toISOString() },
    },
  };
}

export function recordCompletion(skills: Skills, fdi: number, ms: number): Skills {
  const before = record(skills, fdi);
  return {
    version: 1,
    teeth: {
      ...skills.teeth,
      [fdi]: {
        ...before,
        completions: before.completions + 1,
        lastMs: ms,
        bestMs: before.bestMs === null ? ms : Math.min(before.bestMs, ms),
        lastAt: new Date().toISOString(),
      },
    },
  };
}

/** Suggestions that follow directly from the records, each saying why it is made. */
export function suggestions(skills: Skills): [en: string, ar: string][] {
  const list: [string, string][] = [];
  for (const fdi of PRACTICE_TEETH) {
    const found = skills.teeth[fdi];
    const [en, ar] = toothByFdi(fdi).name;
    if (!found)
      list.push([
        `Try the mirror exercise on ${fdi} (${en}): no attempt is recorded yet.`,
        `جرّب تمرين المرآة على ${fdi} (${ar}): لا توجد محاولة مسجّلة بعد.`,
      ]);
    else if (found.completions < found.attempts)
      list.push([
        `Repeat ${fdi}: ${found.attempts - found.completions} of ${found.attempts} attempts were not completed.`,
        `أعد ${fdi}: لم تكتمل ${found.attempts - found.completions} من ${found.attempts} محاولات.`,
      ]);
  }
  return list;
}
