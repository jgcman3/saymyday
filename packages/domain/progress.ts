import { addDays } from './index';

export const dailyRegistrationGoal = 5;

export function dailyLearningProgress(registered: number, review: { completed: number; total: number }) {
  const registeredTowardGoal = Math.min(registered, dailyRegistrationGoal);
  const done = registeredTowardGoal + review.completed;
  const total = dailyRegistrationGoal + review.total;
  // Rounding must not show completion while there are still tasks left.
  const percentage = done === total ? 100 : Math.min(99, Math.round(done * 100 / total));
  return { registeredTowardGoal, review, percentage };
}

const namedLevels = [
  {
    target: 0, title: '첫걸음', badge: 'seed', badgeName: '씨앗',
    celebration: {
      message: '새 언어로 말하기를 시작했어요.',
      tip: '오늘 실제로 쓴 말 한 문장을 등록해 봐요.',
    },
  },
  {
    target: 30, title: '첫 번째 자신감', badge: 'sprout', badgeName: '새싹',
    celebration: {
      message: '익힌 30문장이 첫 자신감이 됐어요.',
      tip: '다음 대화에서 한 문장을 써 봐요.',
    },
  },
  {
    target: 60, title: '익숙해지는 말', badge: 'speechBubble', badgeName: '말풍선',
    celebration: {
      message: '자주 쓰는 표현이 입에 붙기 시작했어요.',
      tip: '아침에 건넬 인사를 소리 내어 말해 봐요.',
    },
  },
  {
    target: 100, title: '내 말의 시작', badge: 'paperPlane', badgeName: '종이비행기',
    celebration: {
      message: '익힌 말로 내 하루를 전할 수 있어요.',
      tip: '오늘 한 일을 두 문장으로 말해 봐요.',
    },
  },
  {
    target: 150, title: '더 넓은 대화', badge: 'bridge', badgeName: '다리',
    celebration: {
      message: '대화를 이어 갈 말이 한층 많아졌어요.',
      tip: '인사를 건넨 뒤 질문을 하나 더 해 봐요.',
    },
  },
  {
    target: 200, title: '자연스러운 순간', badge: 'wave', badgeName: '물결',
    celebration: {
      message: '반복해 온 표현이 한결 자연스러워졌어요.',
      tip: '익숙한 문장을 평소 말하는 속도로 말해 봐요.',
    },
  },
  {
    target: 300, title: '유창함을 향해', badge: 'compass', badgeName: '나침반',
    celebration: {
      message: '스스로 말할 수 있는 문장이 어느새 300개예요.',
      tip: '짧은 질문에 바로 한 문장으로 답해 봐요.',
    },
  },
  {
    target: 400, title: '이야기를 잇는 말', badge: 'openBook', badgeName: '펼친 책',
    celebration: {
      message: '문장과 문장을 이어 이야기를 전할 수 있어요.',
      tip: '최근에 있었던 일을 순서대로 들려줘 봐요.',
    },
  },
  {
    target: 500, title: '깊어지는 대화', badge: 'lantern', badgeName: '등불',
    celebration: {
      message: '내 생각을 더 자세히 전할 표현이 생겼어요.',
      tip: '의견을 말한 뒤 그 이유도 덧붙여 봐요.',
    },
  },
  {
    target: 600, title: '세상과 나누는 말', badge: 'globe', badgeName: '지구본',
    celebration: {
      message: '다양한 사람에게 건넬 말이 많아졌어요.',
      tip: '새로 만난 사람에게 할 첫 질문을 연습해 봐요.',
    },
  },
  {
    target: 700, title: '나만의 말투', badge: 'feather', badgeName: '깃펜',
    celebration: {
      message: '같은 뜻도 내 말투로 표현할 수 있어요.',
      tip: '자주 하는 부탁을 평소 말투로 바꿔 봐요.',
    },
  },
  {
    target: 800, title: '넓어지는 시야', badge: 'mountain', badgeName: '산봉우리',
    celebration: {
      message: '표현이 늘어 낯선 주제도 이야기할 수 있어요.',
      tip: '잘 모르는 주제에서 궁금한 점을 물어봐요.',
    },
  },
  {
    target: 900, title: '경계를 넘는 말', badge: 'wing', badgeName: '날개',
    celebration: {
      message: '새로운 상황에 써 볼 표현이 900문장까지 쌓였어요.',
      tip: '낯선 길에서 방향을 묻는 말을 연습해 봐요.',
    },
  },
  {
    target: 1000, title: '다채로운 표현', badge: 'prism', badgeName: '프리즘',
    celebration: {
      message: '천 문장만큼 표현의 폭이 넓어졌어요.',
      tip: '같은 부탁을 편하게 한 번, 정중하게 한 번 해 봐요.',
    },
  },
  {
    target: 1100, title: '이야기꾼의 목소리', badge: 'mic', badgeName: '마이크',
    celebration: {
      message: '여러 문장을 모아 나만의 이야기를 할 수 있어요.',
      tip: '기억에 남는 일을 내 말로 들려줘 봐요.',
    },
  },
  {
    target: 1200, title: '일상이 된 대화', badge: 'coffeeCup', badgeName: '머그컵',
    celebration: {
      message: '일상에서 바로 꺼낼 수 있는 말이 부쩍 늘었어요.',
      tip: '오늘 했던 주문이나 약속을 이 언어로 다시 말해 봐요.',
    },
  },
  {
    target: 1300, title: '서로를 이해하는 말', badge: 'chainLink', badgeName: '연결 고리',
    celebration: {
      message: '상대의 뜻을 살피고 확인할 표현이 쌓였어요.',
      tip: '상대가 한 말을 짧게 바꿔 말하며 뜻을 확인해 봐요.',
    },
  },
  {
    target: 1400, title: '나만의 대화 리듬', badge: 'musicNote', badgeName: '음표',
    celebration: {
      message: '익숙한 표현으로 내 속도에 맞춰 말할 수 있어요.',
      tip: '짧은 문장 사이에 쉬는 곳을 정해 자연스럽게 읽어 봐요.',
    },
  },
  {
    target: 1500, title: '낯선 길을 여는 말', badge: 'key', badgeName: '열쇠',
    celebration: {
      message: '처음 겪는 상황에도 써 볼 표현을 익혔어요.',
      tip: '예상과 다른 일이 생겼을 때 도움을 구하는 말을 해 봐요.',
    },
  },
  {
    target: 1600, title: '새로운 무대', badge: 'constellation', badgeName: '별자리',
    celebration: {
      message: '새로운 자리에서 이야기를 시작할 말이 많아졌어요.',
      tip: '작은 모임을 떠올리며 관심사를 소개해 봐요.',
    },
  },
  {
    target: 1700, title: '말로 여는 세계', badge: 'sun', badgeName: '태양',
    celebration: {
      message: '내 경험을 더 풍부하게 나눌 수 있어요.',
      tip: '다른 문화의 습관을 묻고 내 경험도 전해 봐요.',
    },
  },
  {
    target: 1800, title: '대화의 지평', badge: 'lighthouse', badgeName: '등대',
    celebration: {
      message: '복잡한 상황도 차분히 풀어낼 표현이 쌓였어요.',
      tip: '일정이 바뀐 이유와 새 계획을 설명해 봐요.',
    },
  },
  {
    target: 1900, title: '깊이를 더하는 말', badge: 'gem', badgeName: '보석',
    celebration: {
      message: '의견의 차이를 섬세하게 표현할 수 있게 됐어요.',
      tip: '동의하는 점과 다른 점을 두 문장으로 나눠 말해 봐요.',
    },
  },
  {
    target: 2000, title: '내 것이 된 언어', badge: 'laurel', badgeName: '월계관',
    celebration: {
      message: '마침내 2,000문장을 내 말로 익혔어요.',
      tip: '처음에 비해 가장 크게 달라진 점을 이 언어로 이야기해 봐요.',
    },
  },
] as const;

export type GoalLevel = {
  number: number;
  target: number;
  title: string;
  badge: typeof namedLevels[number]['badge'] | 'medal';
  badgeName: string;
  celebration: { message: string; tip: string };
};

const definedLevels: readonly GoalLevel[] = namedLevels.map((level, index) => ({ ...level, number: index + 1 }));

export function goalProgress(remembered: number, peak: number) {
  const reached = Math.max(remembered, peak);
  const levels = [...definedLevels];
  const interval = 100;
  for (let target = levels.at(-1)!.target + interval; target <= reached + interval; target += interval) {
    const number = levels.length + 1;
    levels.push({
      number, target, title: '계속되는 나의 여정', badge: 'medal', badgeName: `레벨 ${number} 메달`,
      celebration: {
        message: `레벨 ${number}까지 이어 온 연습이 ${target.toLocaleString('ko-KR')}문장으로 쌓였어요.`,
        tip: '오래 기억한 문장을 새로운 상황에 맞게 바꿔 말해 봐요.',
      },
    });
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
  {
    days: 3, name: '작심삼일 졸업생',
    celebration: {
      message: '첫날의 마음을 사흘 동안 꾸준히 실천했어요. 매일 한 문장씩 익히며 내디딘 첫걸음을 축하해요.',
    },
  },
  {
    days: 7, name: '일주일 개근생',
    celebration: {
      message: '하루씩 낸 시간이 꼬박 일주일의 기록이 됐어요. 매일 나를 위해 배울 시간을 챙긴 게 참 멋져요.',
    },
  },
  {
    days: 10, name: '입 풀린 연습생',
    celebration: {
      message: '열흘 동안 쌓은 연습이 좋은 습관이 됐어요. 마음먹은 일을 일상에 자리 잡게 한 끈기가 돋보이는 기록이에요.',
    },
  },
  {
    days: 20, name: '시동 걸린 마우스',
    celebration: {
      message: '스무 날 동안 연습을 일상의 일부로 지켜 왔어요. 다른 일들 사이에서도 배움에 시간을 내 온 꾸준함을 축하해요.',
    },
  },
  {
    days: 30, name: '혼잣말도 외국어',
    celebration: {
      message: '하루씩 이어 온 연습이 어느새 한 달을 채웠어요. 시작하던 날의 내가 오늘의 기록을 본다면 정말 뿌듯해할 거예요.',
    },
  },
  {
    days: 40, name: '내머리속 번역기',
    celebration: {
      message: '마흔 날 동안 스스로 정한 연습을 이어 왔어요. 특별한 일이 없는 평범한 날에도 꾸준히 해낸 연습이라 더 뜻깊어요.',
    },
  },
  {
    days: 50, name: '뇌보다 빠른 입',
    celebration: {
      message: '쉰 날 동안 연습을 이어 온 건 정말 큰 성취예요. 배움을 오래 지속할 수 있다는 걸 스스로 보여 줬어요.',
    },
  },
  {
    days: 100, name: '꿈에서도 자동응답',
    celebration: {
      message: '매일 조금씩 쌓은 연습이 마침내 백일이 됐어요. 기록의 크기만큼이나 그 시간을 묵묵히 이어 온 마음이 멋져요.',
    },
  },
  {
    days: 200, name: '말문이 자동문',
    celebration: {
      message: '200일 동안 한결같이 새 언어를 익혀 왔어요. 지금 익숙해진 말 하나하나에 그동안의 노력과 시간이 담겨 있어요.',
    },
  },
  {
    days: 300, name: '티키타카 장인',
    celebration: {
      message: '300일 동안 매일 내 말로 표현할 기회를 만들었어요. 오래 배우는 동안에도 꾸준히 내 속도를 지켜 온 점을 축하해요.',
    },
  },
  {
    days: 500, name: '국경없는 수다꾼',
    celebration: {
      message: '500일 동안 배울 시간을 내 일상에서 소중히 지켜 왔어요. 평소의 말과 생각을 새 언어로 표현해 온 노력이 자랑스러운 기록으로 남았어요.',
    },
  },
  {
    days: 1000, name: '레전드',
    celebration: {
      message: '1,000일 동안 새 언어와 함께한 시간을 축하해요. 한 문장씩 내 말로 만들어 온 그 모든 날에 진심으로 박수를 보내요.',
    },
  },
] as const;

export type StreakTitle = (typeof streakTitles)[number];

export function streakTitleProgress(longest: number) {
  const currentTitle = streakTitles.filter(title => title.days <= longest).at(-1);
  const nextTitle = streakTitles.find(title => title.days > longest);
  return { currentTitle, nextTitle, displayTitle: currentTitle?.name ?? '도전 중' };
}
