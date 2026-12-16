import type { Card, StoredStudyEvent } from '../../../../packages/contracts';
import { classifyCard, practiceQueue, todayReplayQueue, type CardGroup, type ClassifiedCard, type PracticeGroup } from '../../../../packages/domain/practice';

export const emptyStudyHistory: readonly StoredStudyEvent[] = [];
export type StudyHistory = ReadonlyMap<string, readonly StoredStudyEvent[]>;

export function buildStudyCatalog(cards: readonly Card[], history: StudyHistory, today: string) {
  const items: ClassifiedCard<Card>[] = [];
  const groups: Record<CardGroup | 'all', ClassifiedCard<Card>[]> = {
    all: items, '1-day': [], '3-day': [], '7-day': [], '14-day': [], remembered: [],
  };
  let canReplay = false;
  for (const card of cards) {
    const item = classifyCard(card, history.get(card.id) ?? emptyStudyHistory, today);
    items.push(item);
    groups[item.group].push(item);
    if (item.group === '1-day' || item.scheduled) canReplay = true;
  }
  return { groups, canReplay, history, today };
}

export type QueueGroup = PracticeGroup | 'today-replay';

type Catalog = ReturnType<typeof buildStudyCatalog>;

export function todayReviewCounts(catalog: Catalog, history: StudyHistory) {
  let completed = 0;
  let total = 0;
  for (const item of catalog.groups.all) {
    if (!item.scheduled) continue;
    total++;
    // Immutable history arrays are shared for every card that has not changed.
    const attempts = history.get(item.card.id);
    const practiced = attempts === catalog.history.get(item.card.id)
      ? item.practicedToday : attempts?.some(event => event.day === catalog.today);
    if (practiced) completed++;
  }
  return { completed, total };
}

export function buildStudyQueue(catalog: Catalog, group: QueueGroup, history: StudyHistory) {
  const { history: catalogHistory, today } = catalog;
  const items = group === 'due' || group === 'today-replay' ? catalog.groups.all : catalog.groups[group];
  const current = history === catalogHistory ? items : items.map(item => {
    const updated = history.get(item.card.id);
    return updated === catalogHistory.get(item.card.id) ? item : classifyCard(item.card, updated ?? emptyStudyHistory, today);
  });
  return group === 'today-replay' ? todayReplayQueue(current) : practiceQueue(current, group);
}

export function insertStudyEvent(history: readonly StoredStudyEvent[], event: StoredStudyEvent): readonly StoredStudyEvent[] {
  if (history.some(attempt => attempt.id === event.id)) return history;
  // A retried response can arrive after a more recent attempt.
  const next = history.findIndex(attempt => attempt.created_at > event.created_at
    || (attempt.created_at === event.created_at && attempt.id > event.id));
  return next === -1 ? [...history, event] : [...history.slice(0, next), event, ...history.slice(next)];
}
