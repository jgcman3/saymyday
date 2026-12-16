import { describe, expect, it } from 'vitest';
import { dailyLearningProgress, goalProgress, streakProgress, streakTitleProgress, streakTitles } from '../../packages/domain/progress';
describe('progress history', () => {
  it('combines individual reviews and up to five registrations', () => {
    expect(dailyLearningProgress(1, { completed: 1, total: 18 }).percentage).toBe(9);
    expect(dailyLearningProgress(2, { completed: 10, total: 15 }).percentage).toBe(60);
    expect(dailyLearningProgress(8, { completed: 18, total: 18 })).toMatchObject({ registeredTowardGoal: 5, percentage: 100 });
    expect(dailyLearningProgress(5, { completed: 1817, total: 1818 }).percentage).toBe(99);
  });
  it('uses only the registration goal on days without scheduled reviews', () => {
    expect(dailyLearningProgress(0, { completed: 0, total: 0 }).percentage).toBe(0);
    expect(dailyLearningProgress(2, { completed: 0, total: 0 }).percentage).toBe(40);
  });
  it('shows only the next title ahead of the best streak, up to Legend', () => {
    expect(streakTitleProgress(0)).toMatchObject({ displayTitle: '도전 중', nextTitle: { days: 3 } });
    expect(streakTitleProgress(7)).toMatchObject({ currentTitle: { days: 7 }, nextTitle: { days: 10 } });
    expect(streakTitleProgress(1000)).toMatchObject({ displayTitle: '레전드', nextTitle: undefined });
  });
  it('keeps cleared levels when remembered count falls', () => {
    expect(goalProgress(55, 60)).toMatchObject({ currentLevel: 3, next: 100, nextLevel: { number: 4, badge: 'paperPlane' }, cleared: [0, 30, 60] });
    expect(goalProgress(0, 0).next).toBe(30);
    expect(goalProgress(301, 300).next).toBe(400);
  });
  it('starts at level one with a seed badge and makes First Confidence the next goal', () => {
    const progress = goalProgress(0, 0);
    expect(progress).toMatchObject({ currentLevel: 1, nextLevel: { number: 2, target: 30, title: '첫 번째 자신감', badge: 'sprout' }, cleared: [0] });
    const { levels } = progress;
    expect(levels[0]).toMatchObject({ number: 1, target: 0, title: '첫걸음', badge: 'seed', badgeName: '씨앗' });
    expect(levels.map(level => level.target)).toEqual([
      0, 30, 60, 100, 150, 200, 300, 400, 500, 600, 700, 800, 900,
      1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000,
    ]);
    expect(levels[7]).toMatchObject({ number: 8, title: '이야기를 잇는 말', badge: 'openBook', badgeName: '펼친 책' });
    expect(levels[20]).toMatchObject({ number: 21, title: '말로 여는 세계', badge: 'sun', badgeName: '태양' });
    expect(levels[23]).toMatchObject({ number: 24, title: '내 것이 된 언어', badge: 'laurel', badgeName: '월계관' });
    expect(new Set(levels.map(level => level.badge)).size).toBe(24);
  });
  it('earns each level after the starter only at that level’s sentence target', () => {
    for (const level of goalProgress(0, 0).levels.slice(1)) {
      const before = goalProgress(level.target - 1, 0);
      expect(before).toMatchObject({ currentLevel: level.number - 1, nextLevel: level });
      expect(before.cleared).not.toContain(level.target);

      const earned = goalProgress(level.target, 0);
      expect(earned).toMatchObject({ currentLevel: level.number, nextLevel: { number: level.number + 1 } });
      expect(earned.cleared).toContain(level.target);
    }
  });
  it('continues to unlock 100-sentence goals with numbered medals beyond the named levels', () => {
    expect(goalProgress(800, 900)).toMatchObject({ next: 1000, nextLevel: { number: 14, badge: 'prism' }, percentage: 80 });
    expect(goalProgress(1690, 1700)).toMatchObject({ next: 1800, nextLevel: { number: 22, badge: 'lighthouse' }, percentage: 93 });
    expect(goalProgress(1980, 2000)).toMatchObject({ next: 2100, nextLevel: { number: 25, badge: 'medal' }, percentage: 94 });
    const progress = goalProgress(2100, 2200);
    expect(progress.nextLevel).toMatchObject({ number: 27, target: 2300, badgeName: '레벨 27 메달' });
    expect(progress.cleared.slice(-3)).toEqual([2000, 2100, 2200]);
  });
  it('gives each streak title and level its own celebration message', () => {
    const { levels } = goalProgress(2200, 0);
    const milestones = [...streakTitles, ...levels];
    const messages = milestones.map(({ celebration }) => celebration.message.trim());
    expect(messages).not.toContain('');
    expect(new Set(messages).size).toBe(milestones.length);
    expect(levels.every(({ celebration }) => celebration.tip.trim().length > 0)).toBe(true);
  });
  it('counts success or failure days, keeping yesterday active until today ends', () => {
    expect(streakProgress(['2026-12-01', '2026-12-02', '2026-12-02'], '2026-12-03')).toEqual({ current: 2, longest: 2, practicedToday: false });
    expect(streakProgress(['2026-12-01', '2026-12-02', '2026-12-04'], '2026-12-04')).toEqual({ current: 1, longest: 2, practicedToday: true });
    expect(streakProgress(['2026-12-01'], '2026-12-04').current).toBe(0);
  });
});
