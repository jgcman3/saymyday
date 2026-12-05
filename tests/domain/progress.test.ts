import { describe, expect, it } from 'vitest';
import { goalProgress, streakProgress } from '../../packages/domain/progress';
describe('progress history', () => {
  it('keeps cleared levels when remembered count falls', () => {
    expect(goalProgress(55, 60)).toMatchObject({ next: 100, cleared: [30, 60] });
    expect(goalProgress(0, 0).next).toBe(30);
    expect(goalProgress(301, 300).next).toBe(400);
  });
  it('counts success or failure days, keeping yesterday active until today ends', () => {
    expect(streakProgress(['2026-12-01', '2026-12-02', '2026-12-02'], '2026-12-03')).toEqual({ current: 2, longest: 2, practicedToday: false });
    expect(streakProgress(['2026-12-01', '2026-12-02', '2026-12-04'], '2026-12-04')).toEqual({ current: 1, longest: 2, practicedToday: true });
    expect(streakProgress(['2026-12-01'], '2026-12-04').current).toBe(0);
  });
});
