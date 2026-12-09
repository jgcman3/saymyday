import { Pressable, View } from 'react-native';
import type { TodayLearningProgress } from '../../../../packages/contracts';
import { dailyLearningProgress, dailyRegistrationGoal } from '../../../../packages/domain/progress';
import { Icon } from './icon';
import { Label, Panel, usePalette } from './ui';

const panelStyle = { padding: 0, gap: 0 };
const summaryStyle = { minHeight: 46, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row',
  alignItems: 'center', justifyContent: 'space-between', gap: 12 } as const;
const headingStyle = { fontWeight: '600', lineHeight: 22 } as const;

export function DailyLearning({ progress, homeReviewed, expanded, onToggle }: {
  progress?: TodayLearningProgress | 'unavailable'; homeReviewed: boolean; expanded: boolean; onToggle(): void;
}) {
  const c = usePalette();
  if (!progress || progress === 'unavailable') return <Panel style={panelStyle}>
    <View style={summaryStyle}>
      <Label accessibilityRole="header" style={headingStyle}>오늘의 학습</Label>
      <Label style={{ fontSize: 13, lineHeight: 18, color: c.muted }}>
        {progress === 'unavailable' ? '불러오지 못했어요' : '불러오는 중'}
      </Label>
    </View>
  </Panel>;

  const { registeredTowardGoal, percentage } = dailyLearningProgress(progress.registered, homeReviewed);
  const goals = [
    { title: '사용한 표현 등록하기', done: registeredTowardGoal === dailyRegistrationGoal, status: `${registeredTowardGoal}/${dailyRegistrationGoal}` },
    { title: '오늘의 문장 외우기', done: homeReviewed, status: homeReviewed ? '완료' : '미완료' },
  ];

  return <Panel style={panelStyle}>
    <Pressable accessibilityRole="button" accessibilityLabel={`오늘의 학습 ${percentage}%`} aria-expanded={expanded}
      onPress={onToggle} style={({ pressed }) => [summaryStyle, { opacity: pressed ? 0.65 : 1 }]}>
      <Label style={headingStyle}>오늘의 학습</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Label style={[headingStyle, { fontVariant: ['tabular-nums'] }]}>{percentage}%</Label>
        <View style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}>
          <Icon name="chevron" size={16} color={c.muted} />
        </View>
      </View>
    </Pressable>
    {expanded && <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}>
      <View accessibilityRole="progressbar" accessibilityLabel="오늘의 학습 진행률"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}
        style={{ height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: c.border }}>
        <View style={{ height: '100%', width: `${percentage}%`, borderRadius: 3, backgroundColor: c.ink }} />
      </View>
      <View style={{ gap: 4 }}>
        {goals.map(goal => <View key={goal.title} accessible accessibilityLabel={`${goal.title}, ${goal.status}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1,
            borderColor: goal.done ? c.ink : c.border, backgroundColor: goal.done ? c.ink : c.card,
            alignItems: 'center', justifyContent: 'center' }}>
            {goal.done && <Icon name="check" size={13} color={c.background} />}
          </View>
          <Label style={{ flex: 1, fontSize: 14, lineHeight: 18 }}>{goal.title}</Label>
          <Label style={{ fontSize: 13, lineHeight: 18, color: c.muted, fontVariant: ['tabular-nums'] }}>{goal.status}</Label>
        </View>)}
      </View>
    </View>}
  </Panel>;
}
