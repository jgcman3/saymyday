import { addDays } from './index';
export function goalProgress(remembered: number, peak: number) {
  const reached = Math.max(remembered, peak);
  const goals = [30, 60, 100, 150, 200, 300];
  for (let value = 400; value <= reached + 100; value += 100) goals.push(value);
  const next = goals.find(goal => goal > reached)!;
  return { next, cleared: goals.filter(goal => goal <= reached), goals, percentage: Math.min(100, Math.floor(remembered / next * 100)) };
}
export function streakProgress(days: readonly string[], today: string) {
  const ordered = [...new Set(days.filter(day => day <= today))].sort();
  let run = 0, longest = 0, previous = '';
  for (const day of ordered) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run); previous = day;
  }
  return { current: previous === today || previous === addDays(today, -1) ? run : 0, longest, practicedToday: previous === today };
}
