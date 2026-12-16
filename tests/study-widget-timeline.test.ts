import { describe, expect, it } from 'vitest';
import { studyWidgetTimeline } from '../apps/mobile/src/lib/study-widget-timeline';

describe('study widget timeline', () => {
  it('keeps the current home sentence until the next update or local midnight', () => {
    const start = new Date('2026-12-12T13:23:00Z');
    for (const sentence of ['좋은 아침이에요.', '잠시만 기다려 주세요.', '좋은 아침이에요.', '오늘의 문장을 마쳤어요.']) {
      expect(studyWidgetTimeline(sentence, '2026-12-12', 'Asia/Seoul', start)).toEqual([
        { date: start, sentence }, { date: new Date('2026-12-12T15:00:00Z') },
      ]);
    }
  });

  it('finds midnight even when a day has 25 hours and clears stale or missing content', () => {
    const start = new Date('2026-11-01T04:00:00Z');
    const entries = studyWidgetTimeline('Good morning.', '2026-11-01', 'America/New_York', start);
    expect(entries.at(-1)?.date.toISOString()).toBe('2026-11-02T05:00:00.000Z');
    expect(studyWidgetTimeline('Yesterday’s sentence.', '2026-10-31', 'America/New_York', start)).toEqual([{ date: start }]);
    expect(studyWidgetTimeline('', '2026-11-01', 'America/New_York', start)).toEqual([{ date: start }]);
  });
});
