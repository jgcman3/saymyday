import { projectStudy, type ReviewInterval, type StudyEvent } from './index';
export type CardGroup = `${ReviewInterval}-day` | 'remembered';
export type PracticeGroup = CardGroup | 'due' | 'all';
export const groupNames: Record<PracticeGroup, string> = {
  all: '전체', due: '복습 필요', '1-day': '매일 복습', '3-day': '3일차', '7-day': '7일차',
  '14-day': '14일차', remembered: '완벽',
};

export function reviewStageLabel({ attempts, reviewInterval }: Pick<ReturnType<typeof projectStudy>, 'attempts' | 'reviewInterval'>) {
  if (attempts === 0) return '새 문장';
  if (reviewInterval === null) return groupNames.remembered;
  return reviewInterval === 1 ? '매일 연습' : groupNames[`${reviewInterval}-day`];
}

export function classifyCards<T extends { id: string; created_day: string; review_restart_day?: string | null }>(cards: readonly T[], events: readonly (StudyEvent & { card_id: string })[], today: string) {
  const byCard = new Map<string, StudyEvent[]>();
  for (const event of events) {
    const list = byCard.get(event.card_id) ?? [];
    list.push(event); byCard.set(event.card_id, list);
  }
  return cards.map(card => {
    const history = byCard.get(card.id) ?? [];
    const study = projectStudy({ createdDay: card.created_day, restartDay: card.review_restart_day }, history, today);
    const group: CardGroup = study.reviewInterval === null ? 'remembered' : `${study.reviewInterval}-day`;
    const practicedToday = history.some(event => event.day === today);
    const scheduled = study.dueDay !== null && study.dueDay <= today;
    return { card, study, group, practicedToday, scheduled, due: scheduled && !practicedToday };
  });
}
export type ClassifiedCard = ReturnType<typeof classifyCards>[number];
export function inGroup(item: ClassifiedCard, group: PracticeGroup) {
  return group === 'all' || (group === 'due' ? item.due : item.group === group);
}
export function practiceQueue(items: readonly ClassifiedCard[], group: PracticeGroup): string[] {
  const weakness = (item: ClassifiedCard) => item.study.failures / Math.max(1, item.study.attempts);
  return items.filter(item => inGroup(item, group)).sort((a, b) => {
    const dueOrder = group === 'due'
      ? Number(a.study.attempts === 0) - Number(b.study.attempts === 0) || (a.study.dueDay ?? '').localeCompare(b.study.dueDay ?? '')
      : 0;
    return dueOrder || weakness(b) - weakness(a) || a.study.memoryDays.length - b.study.memoryDays.length || a.card.created_day.localeCompare(b.card.created_day) || a.card.id.localeCompare(b.card.id);
  }).map(item => item.card.id);
}

export function todayReplayQueue(items: readonly ClassifiedCard[]): string[] {
  const scheduled = items.map(item => ({ ...item, due: item.scheduled }));
  return [...new Set([...practiceQueue(items, '1-day'), ...practiceQueue(scheduled, 'due')])];
}

/** Every saved assessment advances; unknown cards return in a later session. */
export function advanceQueue(queue: readonly string[]): string[] {
  return queue.slice(1);
}

export type ReviewProgress = {
  queue: string[];
  passed: string[];
  completed: string[];
  successes: number;
  failures: number;
};

export function startReview(queue: readonly string[]): ReviewProgress {
  return { queue: [...queue], passed: [], completed: [], successes: 0, failures: 0 };
}

export function restartReview(progress: ReviewProgress, replayWhenEmpty: readonly string[] = []): ReviewProgress {
  const round = [...progress.passed, ...progress.queue];
  return startReview(round.length ? round : replayWhenEmpty);
}

export function syncReview(progress: ReviewProgress, available: ReadonlySet<string>, additions: readonly string[] = []): ReviewProgress {
  const queue = progress.queue.filter(id => available.has(id));
  const passed = progress.passed.filter(id => available.has(id));
  const known = new Set([...queue, ...passed]);
  return { ...progress, queue: [...queue, ...additions.filter(id => available.has(id) && !known.has(id))], passed };
}

export function assessReviewCard(progress: ReviewProgress, id: string, success: boolean): ReviewProgress {
  if (progress.queue[0] !== id) return progress;
  return {
    queue: advanceQueue(progress.queue),
    passed: [...progress.passed, id],
    completed: progress.completed.includes(id) ? progress.completed : [...progress.completed, id],
    successes: progress.successes + (success ? 1 : 0),
    failures: progress.failures + (success ? 0 : 1),
  };
}

export function repeatPreviousCard(progress: ReviewProgress): ReviewProgress {
  const previous = progress.passed.at(-1);
  if (previous === undefined) return progress;
  return { ...progress, queue: [previous, ...progress.queue], passed: progress.passed.slice(0, -1) };
}
