import { localDay } from '../../../../packages/domain';

const minuteMs = 60_000;

export function studyWidgetTimeline(sentence: string, today: string, timezone: string, now: Date) {
  if (!sentence || localDay(now, timezone) !== today) return [{ date: now, sentence: undefined }];

  // Find the next local day even when the time zone switches to or from daylight saving time.
  let lastMinuteToday = Math.floor(now.getTime() / minuteMs);
  let firstMinuteTomorrow = lastMinuteToday + 36 * 60;
  while (firstMinuteTomorrow - lastMinuteToday > 1) {
    const middle = Math.floor((lastMinuteToday + firstMinuteTomorrow) / 2);
    if (localDay(new Date(middle * minuteMs), timezone) === today) lastMinuteToday = middle;
    else firstMinuteTomorrow = middle;
  }
  return [{ date: now, sentence }, { date: new Date(firstMinuteTomorrow * minuteMs), sentence: undefined }];
}
