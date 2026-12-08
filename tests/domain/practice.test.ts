import { expect, it } from 'vitest';
import { classifyCards, practiceQueue, advanceQueue } from '../../packages/domain/practice';
const cards = ['new', 'learning', 'remembered'].map(id => ({ id, created_day: '2026-11-01' }));
const events = [
  { id: '1', card_id: 'learning', day: '2026-12-01', success: false, exposed: false },
  ...['2026-11-02', '2026-11-05', '2026-11-10'].map((day, i) => ({ id: `r${i}`, card_id: 'remembered', day, success: true, exposed: false })),
];
it('keeps memory groups separate from the due attribute', () => {
  const state = classifyCards(cards, events, '2026-12-05');
  expect(state.map(s => s.group)).toEqual(['new', 'learning', 'remembered']);
  expect(state.map(s => s.due)).toEqual([false, true, true]);
});
it('prioritizes overdue reviews and keeps group practice within its chosen group', () => {
  const state = classifyCards(cards, events, '2026-12-05');
  expect(practiceQueue(state, 'due')).toEqual(['remembered', 'learning']);
  expect(practiceQueue(state, 'new')).toEqual(['new']);
  expect(practiceQueue(state, 'all')).toEqual(['learning', 'new', 'remembered']);
});
it('removes every assessed card without requeueing and finishes after the last card', () => {
  const original = ['a', 'b', 'c'];
  const next = advanceQueue(original);
  expect(next).toEqual(['b', 'c']);
  expect(original).toEqual(['a', 'b', 'c']);
  expect(advanceQueue(advanceQueue(next))).toEqual([]);
  expect(advanceQueue(['a'])).toEqual([]);
  expect(advanceQueue([])).toEqual([]);
});
