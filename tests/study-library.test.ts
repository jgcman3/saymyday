import { expect, it } from 'vitest';
import type { Card, StoredStudyEvent } from '../packages/contracts';
import { buildStudyCatalog, buildStudyQueue, emptyStudyHistory, insertStudyEvent, todayReviewCounts, type StudyHistory } from '../apps/mobile/src/lib/study-library';

const today = '2026-12-11';
const card: Card = {
  id: 'coffee', source: '커피 한 잔 주세요.', answer: 'Could I have a coffee, please?',
  target_language: 'en', created_day: today, created_at: `${today}T10:00:00Z`,
};
const success: StoredStudyEvent = {
  id: 'first', card_id: card.id, day: today, success: true, exposed: false, created_at: `${today}T11:00:00Z`,
};

it('uses new attempts for the home queue immediately and advances the group on the next day', () => {
  const initial: StudyHistory = new Map();
  const catalog = buildStudyCatalog([card], initial, today);
  expect(buildStudyQueue(catalog, 'due', initial)).toEqual([card.id]);

  const history = new Map([[card.id, insertStudyEvent(emptyStudyHistory, success)]]);
  expect(buildStudyQueue(catalog, 'due', history)).toEqual([]);
  expect(buildStudyQueue(catalog, 'today-replay', history)).toEqual([card.id]);
  expect(catalog.groups['1-day']).toHaveLength(1);
  expect(buildStudyCatalog([card], history, '2026-12-12').groups['3-day']).toHaveLength(1);
});

it('counts each scheduled sentence once across retries, reloads, and new registrations', () => {
  const later = { ...card, id: 'later', review_restart_day: '2026-12-12' };
  const cards = [card, later];
  const initial = buildStudyCatalog(cards, new Map(), today);
  const history: StudyHistory = new Map([
    [card.id, [{ ...success, success: false }]],
    [later.id, [{ ...success, card_id: later.id }]],
  ]);
  expect(todayReviewCounts(initial, new Map())).toEqual({ completed: 0, total: 1 });
  expect(todayReviewCounts(initial, history)).toEqual({ completed: 1, total: 1 });
  const replay = new Map(history).set(card.id, [...history.get(card.id)!, { ...success, id: 'retry' }]);
  const updated = buildStudyCatalog([...cards, { ...card, id: 'new' }], replay, today);
  expect(todayReviewCounts(updated, replay)).toEqual({ completed: 1, total: 2 });
});

it('merges a saved attempt using the database order and preserves its stored result on retries', () => {
  const failure = { ...success, id: 'second', success: false, created_at: `${today}T11:00:01Z` };
  const history = insertStudyEvent([failure], success);
  expect(history).toEqual([success, failure]);
  expect(insertStudyEvent(history, { ...success, exposed: true })).toBe(history);
});

it('reuses the classification of unchanged cards and checks only new history for today', () => {
  let dayReads = 0;
  const tracked = [{ ...success, get day() { dayReads++; return today; } }];
  const second = { ...card, id: 'second' };
  const initial = new Map([[card.id, tracked]]);
  const catalog = buildStudyCatalog([card, second], initial, today);
  dayReads = 0;
  const updated = new Map(initial).set(second.id, [{ ...success, card_id: second.id }]);
  expect(todayReviewCounts(catalog, updated)).toEqual({ completed: 2, total: 2 });
  expect(dayReads).toBe(0);
  expect(buildStudyQueue(catalog, '1-day', updated)).toHaveLength(2);
  expect(todayReviewCounts(catalog, new Map())).toEqual({ completed: 0, total: 2 });
  expect(buildStudyQueue(catalog, 'due', new Map())).toContain(card.id);
});

it('orders simultaneous attempts by event id and appends later attempts', () => {
  const late = { ...success, id: 'z' };
  expect(insertStudyEvent([late], success)).toEqual([success, late]);
  expect(insertStudyEvent([success], late)).toEqual([success, late]);
});
