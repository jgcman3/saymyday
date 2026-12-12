import { localDay } from '../../../../packages/domain';

const minuteMs = 60_000;
const rotationMs = 30 * minuteMs;

export function studyWidgetTimeline(sentences: readonly string[], today: string, timezone: string, now: Date) {
  const pool = [...new Set(sentences)];
  if (!pool.length || localDay(now, timezone) !== today) return [{ date: now, sentence: undefined }];

  // Find the next local day even when the time zone switches to or from daylight saving time.
  let lastMinuteToday = Math.floor(now.getTime() / minuteMs);
  let firstMinuteTomorrow = lastMinuteToday + 36 * 60;
  while (firstMinuteTomorrow - lastMinuteToday > 1) {
    const middle = Math.floor((lastMinuteToday + firstMinuteTomorrow) / 2);
    if (localDay(new Date(middle * minuteMs), timezone) === today) lastMinuteToday = middle;
    else firstMinuteTomorrow = middle;
  }
  const tomorrow = firstMinuteTomorrow * minuteMs;
  const entries: { date: Date; sentence?: string }[] = [];
  for (let at = now.getTime(); at < tomorrow; at += rotationMs) {
    const index = entries.length % pool.length;
    if (entries.length < pool.length) {
      const other = index + Math.floor(Math.random() * (pool.length - index));
      [pool[index], pool[other]] = [pool[other], pool[index]];
    }
    entries.push({ date: new Date(at), sentence: pool[index] });
  }
  entries.push({ date: new Date(tomorrow) });
  return entries;
}
