import { describe, expect, it } from 'vitest';
import { projectStudy, localDay, quotaAvailable } from '../../packages/domain/index';

const card = { createdDay: '2026-12-01' };
const event = (id: string, day: string, success = true, exposed = false) => ({ id, day, success, exposed });
describe('daily learning and memory', () => {
  it('excludes creation-day, exposed-answer and failure-then-success from first success', () => {
    expect(projectStudy(card, [event('1', '2026-12-01')]).successDays).toEqual([]);
    expect(projectStudy(card, [event('1', '2026-12-02', true, true), event('2', '2026-12-02')]).successDays).toEqual([]);
    expect(projectStudy(card, [event('1', '2026-12-02', false), event('2', '2026-12-02')]).successDays).toEqual([]);
  });
  it('requires three separate first-success days and at least seven elapsed days', () => {
    const early = [event('1', '2026-12-02'), event('2', '2026-12-03'), event('3', '2026-12-04')];
    expect(projectStudy(card, early).remembered).toBe(false);
    expect(projectStudy(card, [...early, event('4', '2026-12-09')]).remembered).toBe(true);
  });
  it('demotes on later failure without erasing that day’s first success', () => {
    const state = projectStudy(card, [event('1', '2026-12-02'), event('2', '2026-12-04'), event('3', '2026-12-09'), event('4', '2026-12-09', false)]);
    expect(state.successDays).toEqual(['2026-12-02', '2026-12-04', '2026-12-09']);
    expect(state.remembered).toBe(false);
    expect(state.memoryDays).toEqual([]);
    expect(state.dueDay).toBe('2026-12-10');
  });
  it('does not count a retransmitted event twice', () => {
    const e = event('same', '2026-12-02');
    expect(projectStudy(card, [e, e]).attempts).toBe(1);
  });
  it('uses the account timezone across midnight', () => {
    expect(localDay('2026-12-01T15:00:00Z', 'Asia/Seoul')).toBe('2026-12-02');
    expect(localDay('2026-12-01T15:00:00Z', 'America/Los_Angeles')).toBe('2026-12-01');
  });
});
describe('free creation quota', () => {
  it('consumes signup credits first and starts daily allowance the next day', () => {
    expect(quotaAvailable(2, null, 0, '2026-12-02')).toBe(2);
    expect(quotaAvailable(0, '2026-12-02', 0, '2026-12-02')).toBe(0);
    expect(quotaAvailable(0, '2026-12-02', 3, '2026-12-03')).toBe(7);
    expect(quotaAvailable(0, '2026-12-02', 0, '2027-03-03')).toBe(10);
  });
});
