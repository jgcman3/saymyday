export type StudyEvent = { id: string; day: string; success: boolean; exposed: boolean };
const DAY = 86_400_000;
export const reviewDays = [1, 3, 7, 14] as const;
export const rememberedReviewDays = 45;
export type ReviewInterval = typeof reviewDays[number];
export function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY).toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY;
}
export function localDay(instant: string | Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(instant));
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
/** Events must be in authoritative chronological order, including per-device order. */
export function summarizeStudyEvents<T extends StudyEvent>(events: readonly T[]) {
  const ids = new Set<string>();
  const assessmentsByDay = new Map<string, { first: T; last: T }>();
  let failures = 0;
  for (const event of events) {
    if (ids.has(event.id)) continue;
    ids.add(event.id);
    const assessments = assessmentsByDay.get(event.day);
    if (assessments) assessments.last = event;
    else assessmentsByDay.set(event.day, { first: event, last: event });
    if (!event.success) failures++;
  }
  const days = [...assessmentsByDay.values()].sort((a, b) => a.first.day.localeCompare(b.first.day));
  return { days, attempts: ids.size, failures };
}

export function projectStudy(card: { createdDay: string; restartDay?: string | null }, events: readonly StudyEvent[], today: string) {
  const { days, attempts, failures } = summarizeStudyEvents(events);
  let memoryDays: string[] = [];
  let dueDay = card.restartDay ?? card.createdDay;
  for (const { first, last } of days) {
    const { day } = first;
    if (day >= today) break;
    if (card.restartDay && day < card.restartDay) continue;
    if (memoryDays.length === reviewDays.length) {
      if (day >= dueDay) {
        const rememberedOn = memoryDays[reviewDays.length - 1];
        const nextCycle = Math.floor(daysBetween(rememberedOn, day) / rememberedReviewDays) + 1;
        dueDay = addDays(rememberedOn, nextCycle * rememberedReviewDays);
      }
      continue;
    }
    if (!last.success) {
      memoryDays = [];
      dueDay = addDays(day, 1);
      continue;
    }
    if (day < dueDay) continue;
    if (!first.success || first.exposed) {
      dueDay = addDays(day, 1);
      continue;
    }
    const currentDay = reviewDays[memoryDays.length];
    memoryDays.push(day);
    const nextDay = reviewDays.at(memoryDays.length);
    dueDay = addDays(day, nextDay === undefined ? rememberedReviewDays : nextDay - currentDay);
  }
  const reviewInterval = reviewDays.at(memoryDays.length) ?? null;
  return { memoryDays, remembered: reviewInterval === null, reviewInterval, dueDay, attempts, failures };
}
