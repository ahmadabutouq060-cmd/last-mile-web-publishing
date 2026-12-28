export function normalizeUniversityCode(code: string): string {
  return code.replace(/\s+/g, "").toUpperCase();
}

export function isUniversityCode(code: string): boolean {
  // ASU uses a short institutional code. Other universities keep the existing format.
  return code === "ASU" || /^[A-Z0-9-]{8,20}$/.test(code);
}
