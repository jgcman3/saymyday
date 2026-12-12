import { describe, expect, it } from 'vitest';
import { addDays, projectStudy, localDay, summarizeStudyEvents } from '../../packages/domain/index';

const card = { createdDay: '2026-12-01' };
const event = (id: string, day: string, success = true, exposed = false) => ({ id, day, success, exposed });
const scheduledSuccesses = ['2026-12-01', '2026-12-03', '2026-12-07', '2026-12-14']
  .map((day, index) => event(`pass-${index}`, day));
describe('daily learning and memory', () => {
  it('keeps a new sentence in daily practice through its first successful day', () => {
    const attempts = [event('same-day', card.createdDay)];
    expect(projectStudy(card, attempts, card.createdDay)).toMatchObject({ reviewInterval: 1, dueDay: card.createdDay, attempts: 1 });
    expect(projectStudy(card, attempts, '2026-12-02')).toMatchObject({
      reviewInterval: 3, dueDay: '2026-12-03', memoryDays: [card.createdDay],
    });
  });
  it('advances on days 1, 3, 7 and 14 and graduates after day 14', () => {
    expect(projectStudy(card, [], card.createdDay)).toMatchObject({ reviewInterval: 1, dueDay: '2026-12-01' });
    expect(projectStudy(card, scheduledSuccesses.slice(0, 2), '2026-12-04')).toMatchObject({ reviewInterval: 7, dueDay: '2026-12-07', remembered: false });
    expect(projectStudy(card, scheduledSuccesses, '2026-12-14')).toMatchObject({ reviewInterval: 14, dueDay: '2026-12-14', remembered: false });
    expect(projectStudy(card, scheduledSuccesses, '2026-12-15')).toMatchObject({ reviewInterval: null, dueDay: '2027-01-28', remembered: true });
  });
  it.each([false, true])('keeps the original date after early practice with answer revealed: %s', (exposed) => {
    const events = [scheduledSuccesses[0], event('early', '2026-12-02', true, exposed)];
    expect(projectStudy(card, events, '2026-12-03')).toMatchObject({
      reviewInterval: 3, dueDay: '2026-12-03', memoryDays: ['2026-12-01'],
    });
    expect(projectStudy(card, [...events, event('late', '2026-12-04')], '2026-12-05')).toMatchObject({ reviewInterval: 7, dueDay: '2026-12-08' });
  });
  it('repeats the same stage tomorrow after a first success with the answer revealed', () => {
    const history = [scheduledSuccesses[0], event('exposed-pass', '2026-12-03', true, true)];
    expect(projectStudy(card, history, '2026-12-03')).toMatchObject({ reviewInterval: 3, dueDay: '2026-12-03' });
    expect(projectStudy(card, history, '2026-12-04')).toMatchObject({ reviewInterval: 3, dueDay: '2026-12-04', memoryDays: ['2026-12-01'] });
    expect(projectStudy(card, [...history, event('next-day-pass', '2026-12-04')], '2026-12-05')).toMatchObject({ reviewInterval: 7, dueDay: '2026-12-08' });
  });
  it('still advances if extra successful attempts follow an unaided first success', () => {
    const history = [...scheduledSuccesses.slice(0, 2), event('extra-pass', '2026-12-03', true, true)];
    expect(projectStudy(card, history, '2026-12-04')).toMatchObject({ reviewInterval: 7, dueDay: '2026-12-07' });
  });
  it('returns to daily review the day after a final failure before mastery', () => {
    for (const [index, attempt] of scheduledSuccesses.entries()) {
      const history = [...scheduledSuccesses.slice(0, index + 1), event('failure', attempt.day, false)];
      expect(projectStudy(card, history, attempt.day)).toMatchObject({ memoryDays: scheduledSuccesses.slice(0, index).map(({ day }) => day) });
      expect(projectStudy(card, history, addDays(attempt.day, 1))).toMatchObject({ reviewInterval: 1, dueDay: addDays(attempt.day, 1), memoryDays: [] });
    }
  });
  it('repeats the same stage tomorrow after failing on the first attempt and succeeding later', () => {
    const history = [scheduledSuccesses[0], event('failure', '2026-12-03', false), scheduledSuccesses[1]];
    expect(projectStudy(card, history, '2026-12-03')).toMatchObject({ reviewInterval: 3, failures: 1 });
    expect(projectStudy(card, history, '2026-12-04')).toMatchObject({ reviewInterval: 3, dueDay: '2026-12-04', memoryDays: ['2026-12-01'] });
  });
  it('requires a successful last attempt on the day the sentence reaches mastery', () => {
    const state = projectStudy(card, [...scheduledSuccesses, event('failure', '2026-12-14', false)], '2026-12-15');
    expect(state).toMatchObject({ remembered: false, memoryDays: [], reviewInterval: 1, dueDay: '2026-12-15', attempts: 5, failures: 1 });
  });
  it.each([true, false])('keeps mastery and the original 45-day cadence after an overdue result of %s', succeeded => {
    const early = event('early-mastered-review', '2027-01-18', false);
    const eventual = event('late-mastered-review', '2027-02-04', succeeded);
    const history = [...scheduledSuccesses, early, eventual];
    expect(projectStudy(card, history, eventual.day)).toMatchObject({ remembered: true, dueDay: '2027-01-28' });
    expect(projectStudy(card, history, '2027-02-05')).toMatchObject({
      remembered: true, reviewInterval: null, dueDay: '2027-03-14', memoryDays: scheduledSuccesses.map(({ day }) => day),
    });
  });
  it('restarts a perfect sentence without discarding any past attempts', () => {
    const reset = { ...card, restartDay: '2026-12-16' };
    expect(projectStudy(reset, scheduledSuccesses, reset.restartDay)).toMatchObject({
      reviewInterval: 1, dueDay: reset.restartDay, memoryDays: [], remembered: false, attempts: 4,
    });
    expect(projectStudy(reset, [...scheduledSuccesses, event('new-first', reset.restartDay)], '2026-12-17')).toMatchObject({
      reviewInterval: 3, dueDay: '2026-12-18', memoryDays: [reset.restartDay], attempts: 5,
    });
  });
  it('does not count a retransmitted event twice', () => {
    const e = event('same', '2026-12-02');
    expect(projectStudy(card, [e, e], '2026-12-03').attempts).toBe(1);
  });
  it('keeps the first attempt of each date available for sentence history', () => {
    const firstMiss = event('first-miss', '2026-12-02', false);
    const retry = event('retry', firstMiss.day);
    const firstExposed = event('first-exposed', '2026-12-03', true, true);
    const { days } = summarizeStudyEvents([firstMiss, retry, firstMiss, firstExposed]);
    expect(days).toEqual([{ first: firstMiss, last: retry }, { first: firstExposed, last: firstExposed }]);
  });
  it('uses the account timezone across midnight', () => {
    expect(localDay('2026-12-01T15:00:00Z', 'Asia/Seoul')).toBe('2026-12-02');
    expect(localDay('2026-12-01T15:00:00Z', 'America/Los_Angeles')).toBe('2026-12-01');
  });
});
