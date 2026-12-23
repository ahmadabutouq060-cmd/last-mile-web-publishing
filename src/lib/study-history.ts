import { z } from "zod";
import { studyTurnSchema } from "./assistant-attachments";

export type StudyTurn = z.infer<typeof studyTurnSchema>;
const savedSchema = z.object({
  version: z.literal(1),
  owner: z.string(),
  turns: z.array(studyTurnSchema).max(60),
});
export const studyHistoryPrefix = "dentbridge:study:v1:";
export const studyHistoryKey = (owner: string) => `${studyHistoryPrefix}${owner}`;
export const odontogramStoragePrefix = "dentbridge:odontogram:";
export function clearOdontogramStorage(storage: Pick<Storage, "length" | "key" | "removeItem">) {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key?.startsWith(odontogramStoragePrefix)) keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
}

/** Removes tab-local study chat history for all accounts on sign-out. */
export function clearStudyHistoryStorage(storage: Pick<Storage, "length" | "key" | "removeItem">) {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key?.startsWith(studyHistoryPrefix)) keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
}
export function readStudyHistory(raw: string | null, owner: string): StudyTurn[] {
  if (!raw) return [];
  try {
    const parsed = savedSchema.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.owner === owner ? parsed.data.turns : [];
  } catch {
    return [];
  }
}
export function writeStudyHistory(owner: string, turns: StudyTurn[]) {
  return JSON.stringify({ version: 1, owner, turns: turns.slice(-60) });
}
export function studyTranscript(turns: StudyTurn[]) {
  return turns
    .map(
      (t) =>
        `### ${t.role === "user" ? "Student / الطالب" : "DENTBRIDGE"}\n\n${t.content}${t.attachments?.length ? "\n\nFiles: " + t.attachments.map((a) => a.name).join(", ") : ""}`,
    )
    .join("\n\n---\n\n");
}
