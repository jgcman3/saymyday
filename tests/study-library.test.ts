import { expect, it } from 'vitest';
import type { Card, StoredStudyEvent } from '../packages/contracts';
import { buildStudyCatalog, buildStudyQueue, emptyStudyHistory, insertStudyEvent, type StudyHistory } from '../apps/mobile/src/lib/study-library';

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
  expect(buildStudyQueue(catalog, 'due', initial, initial, today)).toEqual([card.id]);

  const history = new Map([[card.id, insertStudyEvent(emptyStudyHistory, success)]]);
  expect(buildStudyQueue(catalog, 'due', initial, history, today)).toEqual([]);
  expect(buildStudyQueue(catalog, 'today-replay', initial, history, today)).toEqual([card.id]);
  expect(catalog.groups['1-day']).toHaveLength(1);
  expect(buildStudyCatalog([card], history, '2026-12-12').groups['3-day']).toHaveLength(1);
});

it('merges a saved attempt using the database order and preserves its stored result on retries', () => {
  const failure = { ...success, id: 'second', success: false, created_at: `${today}T11:00:01Z` };
  const history = insertStudyEvent([failure], success);
  expect(history).toEqual([success, failure]);
  expect(insertStudyEvent(history, { ...success, exposed: true })).toBe(history);
});
