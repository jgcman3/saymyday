import { expect, it } from 'vitest';
import { assessReviewCard, classifyCard, indexStudyEvents, practiceQueue, repeatPreviousCard, restartReview, reviewNoteCards, reviewStageLabel, startReview, syncReview, todayReplayQueue } from '../../packages/domain/practice';
import type { StudyEvent } from '../../packages/domain';

function classifyCards<T extends Parameters<typeof classifyCard>[0]>(cards: readonly T[], events: readonly (StudyEvent & { card_id: string })[], today: string) {
  const byCard = indexStudyEvents(events);
  return cards.map(card => classifyCard(card, byCard.get(card.id) ?? [], today));
}

const cards = ['new', 'daily', 'three', 'seven', 'fourteen', 'remembered', 'three-later', 'three-practiced']
  .map(id => ({ id, created_day: '2026-11-01' }));
const scheduled = ['2026-11-01', '2026-11-03', '2026-11-07', '2026-11-14'];
const events = [
  { id: 'miss', card_id: 'daily', day: '2026-12-26', success: false, exposed: false },
  ...cards.slice(2, 6).flatMap(({ id }, index) => scheduled.slice(0, index + 1).map((day, attempt) => ({
    id: `${id}-${attempt}`, card_id: id, day, success: true, exposed: false,
  }))),
  { id: 'late-first', card_id: 'three-later', day: '2026-12-26', success: true, exposed: false },
  { id: 'practiced-first', card_id: 'three-practiced', day: '2026-12-25', success: true, exposed: false },
  { id: 'practiced-exposed', card_id: 'three-practiced', day: '2026-12-27', success: true, exposed: true },
];
it('assigns each sentence a review stage independently of whether a review is due', () => {
  const state = classifyCards(cards, events, '2026-12-27');
  expect(state.map(s => s.group)).toEqual(['1-day', '1-day', '3-day', '7-day', '14-day', 'remembered', '3-day', '3-day']);
  expect(state.map(({ study }) => reviewStageLabel(study))).toEqual([
    '새 문장', '매일 연습', '3일차', '7일차', '14일차', '완벽', '3일차', '3일차',
  ]);
  expect(state.map(s => s.due)).toEqual([true, true, true, true, true, false, false, false]);
  expect(state.find(s => s.card.id === 'three-later')?.study.dueDay).toBe('2026-12-28');
  expect(state.find(s => s.card.id === 'three-practiced')).toMatchObject({ practicedToday: true, study: { dueDay: '2026-12-27' } });
});
it('includes milestone cards in home practice starting on their exact review dates', () => {
  for (const [id, yesterday, due] of [
    ['three', '2026-11-02', '2026-11-03'],
    ['seven', '2026-11-06', '2026-11-07'],
    ['fourteen', '2026-11-13', '2026-11-14'],
    ['remembered', '2026-12-28', '2026-12-29'],
  ]) {
    const card = cards.filter(item => item.id === id);
    expect(practiceQueue(classifyCards(card, events, yesterday), 'due')).toEqual([]);
    expect(practiceQueue(classifyCards(card, events, due), 'due')).toEqual([id]);
  }
});
it('removes a completed mastery review from the due queue while keeping its group', () => {
  const mastered = cards.filter(card => card.id === 'remembered');
  const today = '2026-12-29';
  const history = [...events, { id: 'miss-mastered', card_id: 'remembered', day: today, success: false, exposed: false }];
  const current = classifyCards(mastered, history, today);
  expect(practiceQueue(current, 'due')).toEqual([]);
  expect(practiceQueue(current, 'remembered')).toEqual(['remembered']);
  expect(classifyCards(mastered, history, '2026-12-30')[0]).toMatchObject({ group: 'remembered', due: false });
});
it('prioritizes overdue reviews and keeps group practice within its chosen group', () => {
  const state = classifyCards(cards, events, '2026-12-27');
  expect(practiceQueue(state, 'due')).toEqual(['three', 'seven', 'fourteen', 'daily', 'new']);
  expect(practiceQueue(state, '1-day')).toEqual(['daily', 'new']);
  expect(practiceQueue(state, '14-day')).toEqual(['fourteen']);
  expect(practiceQueue(state, 'remembered')).toEqual(['remembered']);
});
it('replays the daily group and all of today’s scheduled cards, including ones completed earlier', () => {
  const today = '2026-12-27';
  const history = [...events,
    { id: 'daily-retry', card_id: 'daily', day: today, success: false, exposed: false },
    { id: 'three-first-miss', card_id: 'three', day: today, success: false, exposed: false },
    { id: 'three-later-success', card_id: 'three', day: today, success: true, exposed: false },
    { id: 'advance', card_id: 'seven', day: today, success: true, exposed: false },
    { id: 'graduate', card_id: 'fourteen', day: today, success: true, exposed: false },
    { id: 'early', card_id: 'three-later', day: today, success: true, exposed: false },
  ];
  const state = classifyCards(cards, history, today);
  expect(practiceQueue(state, 'due')).toEqual(['new']);
  expect(state.map(({ group }) => group)).toEqual(['1-day', '1-day', '3-day', '7-day', '14-day', 'remembered', '3-day', '3-day']);
  expect(todayReplayQueue(state)).toEqual(['daily', 'new', 'three', 'seven', 'fourteen', 'three-practiced']);

  const tomorrow = classifyCards(cards, history, '2026-12-28');
  expect(tomorrow.map(({ group }) => group)).toEqual(['1-day', '1-day', '3-day', '14-day', 'remembered', 'remembered', '3-day', '3-day']);
  const dueTomorrow = practiceQueue(tomorrow, 'due');
  for (const id of ['three', 'three-practiced']) {
    expect(dueTomorrow).toContain(id);
    expect(tomorrow.find(({ card }) => card.id === id)?.study.dueDay).toBe('2026-12-28');
  }
});
it('advances through 10,000 sentences without copying or reordering the review queue', () => {
  const order = Array.from({ length: 10_000 }, (_, index) => `card-${index}`);
  let round = startReview(order);
  for (const id of order) round = assessReviewCard(round, id, false);
  expect(round.order).toBe(order);
  expect(round.order[round.cursor]).toBeUndefined();
  expect(round).toMatchObject({ cursor: 10_000, sentences: 10_000, successes: 0, failures: 10_000 });
});
it('restarts a completed round and can replay the day after reopening with an empty queue', () => {
  const round = startReview(['first', 'second']);
  const finished = assessReviewCard(assessReviewCard(round, 'first', true), 'second', false);
  expect(restartReview(finished, ['unrelated'])).toEqual(round);
  expect(restartReview(startReview([]), ['first', 'second'])).toEqual(round);
});
it('repeats a passed card and then resumes the pending cards, counting each attempt once', () => {
  const first = assessReviewCard(startReview(['a', 'b']), 'a', false);
  const previous = repeatPreviousCard(first);
  expect(previous).toMatchObject({ order: ['a', 'b'], cursor: 0, sentences: 1, successes: 0, failures: 1 });
  const repeated = assessReviewCard(previous, 'a', true);
  expect(repeated).toMatchObject({ cursor: 1, sentences: 1, successes: 1, failures: 1 });
  expect(assessReviewCard(repeated, 'a', true)).toBe(repeated);
  const finished = assessReviewCard(repeated, 'b', true);
  expect(repeatPreviousCard(finished)).toMatchObject({ cursor: 1, sentences: 2 });
  expect(repeatPreviousCard(repeatPreviousCard(finished)).cursor).toBe(0);
});
it('skips deleted cards and appends only new cards when a home review refreshes', () => {
  const initial = startReview(['a', 'deleted-passed', 'b', 'deleted-pending']);
  const progressed = assessReviewCard(assessReviewCard(initial, 'a', true), 'deleted-passed', false);
  const synced = syncReview(progressed, new Set(['a', 'b', 'c']), ['a', 'b', 'c']);
  expect(synced).toMatchObject({ order: ['a', 'b', 'c'], cursor: 1, sentences: 2 });
  const repeated = assessReviewCard(repeatPreviousCard(synced), 'a', true);
  expect(repeated.sentences).toBe(2);
  expect(assessReviewCard(repeated, 'b', true).sentences).toBe(3);
  expect(syncReview(progressed, new Set(['a', 'b', 'c']))).toMatchObject({ order: ['a', 'b'], cursor: 1 });
});

it('lists each missed sentence once even after a correct retry, and resets the note for a new round', () => {
  const speech = { transcript: 'Give me two coffees, please.', explanation: '한 잔 대신 두 잔을 요청했어요.' };
  let round = startReview(['a', 'b', 'c']);
  round = assessReviewCard(round, 'a', false, speech);
  round = assessReviewCard(round, 'b', false);
  round = assessReviewCard(repeatPreviousCard(repeatPreviousCard(round)), 'a', false);
  round = assessReviewCard(round, 'b', true);
  round = assessReviewCard(round, 'c', true);
  expect(round.failures).toBe(3);
  expect(reviewNoteCards(round.mistakes)).toEqual([{ cardId: 'a', speech }, { cardId: 'b' }]);
  expect(reviewNoteCards(restartReview(round).mistakes)).toEqual([]);
});

it('keeps accepted spoken alternatives in the note alongside any misses from the same round', () => {
  const paraphrase = { transcript: 'Give me a coffee, please.' };
  const pronunciation = { transcript: 'Can I put this back here?', acceptedWord: 'bag' };
  const missed = assessReviewCard(startReview(['a', 'b', 'c']), 'a', false);
  const retried = assessReviewCard(repeatPreviousCard(missed), 'a', true, paraphrase);
  const exact = assessReviewCard(retried, 'b', true);
  const round = assessReviewCard(exact, 'c', true, pronunciation);
  expect(reviewNoteCards(round.mistakes)).toEqual([{ cardId: 'a' }]);
  expect(reviewNoteCards(round.acceptedAlternatives)).toEqual([
    { cardId: 'a', speech: paraphrase }, { cardId: 'c', speech: pronunciation },
  ]);
  expect(reviewNoteCards(restartReview(round).acceptedAlternatives)).toEqual([]);
});
