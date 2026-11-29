/**
 * Marekebisho 2026-11-29 — the alertness cadences a scheduler may pick for a
 * guard's duty window. Kept in shared so the attendance DTO, the roster policy
 * and the web client all agree on the same five values.
 */
export const ALERTNESS_FREQUENCY_CHOICES = [30, 60, 120, 180, 240] as const;

export function isValidAlertnessFrequency(value: number): boolean {
  return (ALERTNESS_FREQUENCY_CHOICES as readonly number[]).includes(value);
}
