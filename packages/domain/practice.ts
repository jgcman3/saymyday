import { projectStudy, type StudyEvent } from './index';
export type CardGroup = 'new' | 'learning' | 'remembered';
export type PracticeGroup = CardGroup | 'due' | 'all';
export const groupNames: Record<PracticeGroup, string> = { all: '전체', new: '미학습', learning: '학습 중', remembered: '기억한 문장', due: '복습 필요' };
export function classifyCards<T extends { id: string; created_day: string }>(cards: readonly T[], events: readonly (StudyEvent & { card_id: string })[], today: string) {
  const byCard = new Map<string, StudyEvent[]>();
  for (const event of events) {
    const list = byCard.get(event.card_id) ?? [];
    list.push(event); byCard.set(event.card_id, list);
  }
  return cards.map(card => {
    const study = projectStudy({ createdDay: card.created_day }, byCard.get(card.id) ?? []);
    const group: CardGroup = !study.attempts ? 'new' : study.remembered ? 'remembered' : 'learning';
    return { card, study, group, due: study.attempts > 0 && study.dueDay <= today };
  });
}
export type ClassifiedCard = ReturnType<typeof classifyCards>[number];
export function inGroup(item: ClassifiedCard, group: PracticeGroup) {
  return group === 'all' || (group === 'due' ? item.due : item.group === group);
}
export function practiceQueue(items: readonly ClassifiedCard[], group: PracticeGroup): string[] {
  const weakness = (item: ClassifiedCard) => item.study.failures / Math.max(1, item.study.attempts);
  return items.filter(item => inGroup(item, group)).sort((a, b) => {
    if (group === 'due' && a.study.dueDay !== b.study.dueDay) return a.study.dueDay.localeCompare(b.study.dueDay);
    return weakness(b) - weakness(a) || a.study.memoryDays.length - b.study.memoryDays.length || a.card.created_day.localeCompare(b.card.created_day) || a.card.id.localeCompare(b.card.id);
  }).map(item => item.card.id);
}
export function advanceQueue(queue: readonly string[], success: boolean): string[] {
  if (!queue.length) return [];
  return success ? queue.slice(1) : [...queue.slice(1), queue[0]];
}
