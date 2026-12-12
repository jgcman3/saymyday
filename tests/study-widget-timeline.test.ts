import { describe, expect, it } from 'vitest';
import { studyWidgetTimeline } from '../apps/mobile/src/lib/study-widget-timeline';

describe('study widget timeline', () => {
  it('rotates through different sentences every 30 minutes until the local day ends', () => {
    const start = new Date('2026-12-12T13:23:00Z');
    const sentences = ['좋은 아침이에요.', '잠시만 기다려 주세요.', '내일 다시 만나요.'];
    const entries = studyWidgetTimeline([...sentences, sentences[0]], '2026-12-12', 'Asia/Seoul', start);
    expect(entries.map(entry => entry.date.toISOString())).toEqual([
      '2026-12-12T13:23:00.000Z', '2026-12-12T13:53:00.000Z', '2026-12-12T14:23:00.000Z', '2026-12-12T14:53:00.000Z', '2026-12-12T15:00:00.000Z',
    ]);
    expect(new Set(entries.slice(0, 3).map(entry => entry.sentence))).toEqual(new Set(sentences));
    expect(entries[3].sentence).toBe(entries[0].sentence);
    expect(entries.at(-1)?.sentence).toBeUndefined();
  });

  it('finds midnight even when a day has 25 hours and clears stale lists', () => {
    const start = new Date('2026-11-01T04:00:00Z');
    const entries = studyWidgetTimeline(['Good morning.'], '2026-11-01', 'America/New_York', start);
    expect(entries.at(-1)?.date.toISOString()).toBe('2026-11-02T05:00:00.000Z');
    const stale = studyWidgetTimeline(['Yesterday’s sentence.'], '2026-10-31', 'America/New_York', start);
    expect(stale).toEqual([{ date: start }]);
  });
});
