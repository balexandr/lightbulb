// Server-side env parsing shared by API routes. Read per call (not at
// module load) so a Render env change + restart is the only thing needed
// to flip behavior, and so tests can toggle values between cases.

export function parseBoolEnv(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true';
}

export function parseNonNegativeIntEnv(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}
