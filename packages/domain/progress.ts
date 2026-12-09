import { addDays } from './index';

export const dailyRegistrationGoal = 5;

export function dailyLearningProgress(registered: number, homeReviewed: boolean) {
  const registeredTowardGoal = Math.min(registered, dailyRegistrationGoal);
  const units = registeredTowardGoal / dailyRegistrationGoal + Number(homeReviewed);
  return { registeredTowardGoal, percentage: Math.round(units * 50) };
}

const namedLevels = [
  { target: 0, title: '첫걸음', badge: 'seed', badgeName: '씨앗' },
  { target: 30, title: '첫 번째 자신감', badge: 'sprout', badgeName: '새싹' },
  { target: 60, title: '익숙해지는 말', badge: 'speechBubble', badgeName: '말풍선' },
  { target: 100, title: '내 말의 시작', badge: 'paperPlane', badgeName: '종이비행기' },
  { target: 150, title: '더 넓은 대화', badge: 'bridge', badgeName: '다리' },
  { target: 200, title: '자연스러운 순간', badge: 'wave', badgeName: '물결' },
  { target: 300, title: '유창함을 향해', badge: 'compass', badgeName: '나침반' },
  { target: 400, title: '이야기를 잇는 말', badge: 'openBook', badgeName: '펼친 책' },
  { target: 500, title: '깊어지는 대화', badge: 'lantern', badgeName: '등불' },
  { target: 600, title: '세상과 나누는 말', badge: 'globe', badgeName: '지구본' },
  { target: 700, title: '나만의 말투', badge: 'feather', badgeName: '깃펜' },
  { target: 800, title: '넓어지는 시야', badge: 'mountain', badgeName: '산봉우리' },
  { target: 900, title: '경계를 넘는 말', badge: 'wing', badgeName: '날개' },
  { target: 1000, title: '다채로운 표현', badge: 'prism', badgeName: '프리즘' },
  { target: 1100, title: '이야기꾼의 목소리', badge: 'mic', badgeName: '마이크' },
  { target: 1200, title: '일상이 된 대화', badge: 'coffeeCup', badgeName: '머그컵' },
  { target: 1300, title: '서로를 이해하는 말', badge: 'chainLink', badgeName: '연결 고리' },
  { target: 1400, title: '나만의 대화 리듬', badge: 'musicNote', badgeName: '음표' },
  { target: 1500, title: '낯선 길을 여는 말', badge: 'key', badgeName: '열쇠' },
  { target: 1600, title: '새로운 무대', badge: 'constellation', badgeName: '별자리' },
  { target: 1700, title: '말로 여는 세계', badge: 'sun', badgeName: '태양' },
  { target: 1800, title: '대화의 지평', badge: 'lighthouse', badgeName: '등대' },
  { target: 1900, title: '깊이를 더하는 말', badge: 'gem', badgeName: '보석' },
  { target: 2000, title: '내 것이 된 언어', badge: 'laurel', badgeName: '월계관' },
] as const;

export type GoalLevel = {
  number: number;
  target: number;
  title: string;
  badge: typeof namedLevels[number]['badge'] | 'medal';
  badgeName: string;
};

const definedLevels: readonly GoalLevel[] = namedLevels.map((level, index) => ({ ...level, number: index + 1 }));

export function goalProgress(remembered: number, peak: number) {
  const reached = Math.max(remembered, peak);
  const levels = [...definedLevels];
  const interval = 100;
  for (let target = levels.at(-1)!.target + interval; target <= reached + interval; target += interval) {
    const number = levels.length + 1;
    levels.push({ number, target, title: '계속되는 나의 여정', badge: 'medal', badgeName: `레벨 ${number} 메달` });
  }
  const nextLevel = levels.find(level => level.target > reached)!;
  const next = nextLevel.target;
  const currentLevel = nextLevel.number - 1;
  return { next, nextLevel, currentLevel, cleared: levels.slice(0, currentLevel).map(level => level.target), levels,
    percentage: Math.min(100, Math.floor(remembered / next * 100)) };
}
export function streakProgress(days: readonly string[], today: string) {
  const ordered = [...new Set(days.filter(day => day <= today))].sort();
  let run = 0, longest = 0, previous = '';
  for (const day of ordered) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run); previous = day;
  }
  return { current: previous === today || previous === addDays(today, -1) ? run : 0, longest, practicedToday: previous === today };
}

export const streakTitles = [
  { days: 3, name: '연습을 이어가는 사람' },
  { days: 7, name: '꾸준한 학습자' },
  { days: 10, name: '습관을 만든 사람' },
  { days: 20, name: '학습이 일상인 사람' },
  { days: 30, name: '한 달을 채운 사람' },
  { days: 40, name: '매일의 실천가' },
  { days: 50, name: '꾸준함의 달인' },
  { days: 100, name: '백일을 지킨 사람' },
  { days: 200, name: '흔들림 없는 학습자' },
  { days: 300, name: '꾸준함의 본보기' },
  { days: 500, name: '습관의 대가' },
  { days: 1000, name: '천일의 전설' },
] as const;

export function streakTitleProgress(longest: number) {
  const currentTitle = streakTitles.filter(title => title.days <= longest).at(-1);
  const nextTitle = streakTitles.find(title => title.days > longest);
  return { currentTitle, nextTitle, displayTitle: currentTitle?.name ?? '첫 호칭에 도전 중' };
}
