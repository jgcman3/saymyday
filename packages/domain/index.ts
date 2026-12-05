export type StudyEvent = { id: string; day: string; success: boolean; exposed: boolean };
const DAY = 86_400_000;
export function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY).toISOString().slice(0, 10);
}
export function localDay(instant: string | Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(instant));
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function quotaAvailable(signupRemaining: number, exhaustedDay: string | null, dailyUsed: number, today: string): number {
  if (signupRemaining > 0) return signupRemaining;
  if (!exhaustedDay || today <= exhaustedDay) return 0;
  return Math.max(0, 10 - dailyUsed);
}
/** Events must be in authoritative chronological order, including per-device order. */
export function projectStudy(card: { createdDay: string }, events: readonly StudyEvent[]) {
  const ids = new Set<string>();
  const seenDays = new Set<string>();
  const successDays: string[] = [];
  let memoryDays: string[] = [];
  let dueDay = addDays(card.createdDay, 1);
  let step = 0;
  let failures = 0;
  const intervals = [1, 3, 7, 14, 30];
  for (const event of events) {
    if (ids.has(event.id)) continue;
    ids.add(event.id);
    const first = !seenDays.has(event.day);
    seenDays.add(event.day);
    const eligible = first && event.success && !event.exposed && event.day > card.createdDay;
    if (eligible) successDays.push(event.day);
    if (!event.success) {
      failures++;
      memoryDays = [];
      step = 0;
      dueDay = addDays(event.day, 1);
    } else if (eligible) {
      memoryDays.push(event.day);
      if (event.day >= dueDay) {
        dueDay = addDays(event.day, intervals[step]);
        step = Math.min(step + 1, intervals.length - 1);
      }
    }
  }
  const remembered = memoryDays.length >= 3 && memoryDays.at(-1)! >= addDays(memoryDays[0], 7);
  return { successDays, memoryDays, remembered, dueDay, attempts: ids.size, failures };
}
