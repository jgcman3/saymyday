import { projectStudy, type ReviewInterval, type StudyEvent } from './index';
export type CardGroup = `${ReviewInterval}-day` | 'remembered';
export type PracticeGroup = CardGroup | 'due' | 'all';
export const groupNames = {
  all: '전체', due: '복습 필요', '1-day': '매일 복습', '3-day': '3일차', '7-day': '7일차',
  '14-day': '14일차', remembered: '완벽',
} as const satisfies Record<PracticeGroup, string>;

export function reviewStageLabel({ attempts, reviewInterval }: Pick<ReturnType<typeof projectStudy>, 'attempts' | 'reviewInterval'>) {
  if (attempts === 0) return '새 문장' as const;
  if (reviewInterval === null) return groupNames.remembered;
  return reviewInterval === 1 ? '매일 연습' as const : groupNames[`${reviewInterval}-day`];
}

type ReviewableCard = { id: string; created_day: string; review_restart_day?: string | null };

export function indexStudyEvents<T extends StudyEvent & { card_id: string }>(events: readonly T[]) {
  const byCard = new Map<string, T[]>();
  for (const event of events) {
    const history = byCard.get(event.card_id);
    if (history) history.push(event);
    else byCard.set(event.card_id, [event]);
  }
  return byCard;
}

export function classifyCard<T extends ReviewableCard>(card: T, history: readonly StudyEvent[], today: string) {
  const study = projectStudy({ createdDay: card.created_day, restartDay: card.review_restart_day }, history, today);
  const group: CardGroup = study.reviewInterval === null ? 'remembered' : `${study.reviewInterval}-day`;
  const practicedToday = history.some(event => event.day === today);
  const scheduled = study.dueDay <= today;
  return { card, study, group, practicedToday, scheduled, due: scheduled && !practicedToday };
}

export function classifyCards<T extends ReviewableCard>(cards: readonly T[], events: readonly (StudyEvent & { card_id: string })[], today: string) {
  const byCard = indexStudyEvents(events);
  return cards.map(card => classifyCard(card, byCard.get(card.id) ?? [], today));
}

export type ClassifiedCard<T extends ReviewableCard = ReviewableCard> = ReturnType<typeof classifyCard<T>>;
export function inGroup(item: ClassifiedCard, group: PracticeGroup) {
  return group === 'all' || (group === 'due' ? item.due : item.group === group);
}
function compareKey(a: string, b: string) { return a < b ? -1 : a > b ? 1 : 0; }

function sortQueue(items: ClassifiedCard[], byDueDay: boolean): string[] {
  return items.sort((a, b) => {
    const dueOrder = byDueDay
      ? Number(a.study.attempts === 0) - Number(b.study.attempts === 0) || compareKey(a.study.dueDay, b.study.dueDay)
      : 0;
    return dueOrder || b.study.failures / Math.max(1, b.study.attempts) - a.study.failures / Math.max(1, a.study.attempts)
      || a.study.memoryDays.length - b.study.memoryDays.length || compareKey(a.card.created_day, b.card.created_day) || compareKey(a.card.id, b.card.id);
  }).map(item => item.card.id);
}

export function practiceQueue(items: readonly ClassifiedCard[], group: PracticeGroup): string[] {
  return sortQueue(items.filter(item => inGroup(item, group)), group === 'due');
}

export function todayReplayQueue(items: readonly ClassifiedCard[]): string[] {
  return [...practiceQueue(items, '1-day'), ...sortQueue(items.filter(item => item.scheduled && item.group !== '1-day'), true)];
}

export type ReviewSpeech = { transcript: string; explanation?: string; acceptedWord?: string };
type ReviewNoteDetail = { cardId: string; speech?: ReviewSpeech };
export type ReviewNote = ReviewNoteDetail & { previous: ReviewNote | null };

export function reviewNoteCards(notes: ReviewNote | null): ReviewNoteDetail[] {
  const attempts: ReviewNote[] = [];
  for (let note = notes; note; note = note.previous) attempts.push(note);
  const byCard = new Map<string, ReviewNoteDetail>();
  for (const { cardId, speech } of attempts.reverse()) {
    if (speech || !byCard.has(cardId)) byCard.set(cardId, { cardId, speech });
  }
  return [...byCard.values()];
}

export type ReviewProgress = {
  order: readonly string[];
  cursor: number;
  completedThrough: number;
  sentences: number;
  successes: number;
  failures: number;
  mistakes: ReviewNote | null;
  acceptedAlternatives: ReviewNote | null;
};

export function startReview(queue: readonly string[]): ReviewProgress {
  return { order: queue, cursor: 0, completedThrough: 0, sentences: 0, successes: 0, failures: 0, mistakes: null, acceptedAlternatives: null };
}

export function restartReview(progress: ReviewProgress, replayWhenEmpty: readonly string[] = []): ReviewProgress {
  return startReview(progress.order.length ? progress.order : replayWhenEmpty);
}

export function syncReview(progress: ReviewProgress, available: { has(id: string): boolean }, additions: readonly string[] = []): ReviewProgress {
  let cursor = progress.cursor;
  let completedThrough = progress.completedThrough;
  const order = progress.order.filter((id, index) => {
    if (available.has(id)) return true;
    if (index < progress.cursor) cursor--;
    if (index < progress.completedThrough) completedThrough--;
    return false;
  });
  if (additions.length) {
    const known = new Set(order);
    for (const id of additions) {
      if (!available.has(id) || known.has(id)) continue;
      order.push(id);
      known.add(id);
    }
  }
  return order.length === progress.order.length && order.every((id, index) => id === progress.order[index])
    ? progress : { ...progress, order, cursor, completedThrough };
}

export function assessReviewCard(progress: ReviewProgress, id: string, success: boolean, speech?: ReviewSpeech): ReviewProgress {
  if (progress.order[progress.cursor] !== id) return progress;
  const cursor = progress.cursor + 1;
  return {
    ...progress, cursor, completedThrough: Math.max(progress.completedThrough, cursor),
    sentences: progress.sentences + Number(cursor > progress.completedThrough),
    successes: progress.successes + (success ? 1 : 0),
    failures: progress.failures + (success ? 0 : 1),
    mistakes: success ? progress.mistakes : { cardId: id, speech, previous: progress.mistakes },
    acceptedAlternatives: success && speech ? { cardId: id, speech, previous: progress.acceptedAlternatives } : progress.acceptedAlternatives,
  };
}

export function repeatPreviousCard(progress: ReviewProgress): ReviewProgress {
  return progress.cursor ? { ...progress, cursor: progress.cursor - 1 } : progress;
}
