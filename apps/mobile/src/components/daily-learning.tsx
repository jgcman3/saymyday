import { useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import type { ActiveFriend, TodayLearningProgress } from '../../../../packages/contracts';
import { dailyLearningProgress, dailyRegistrationGoal } from '../../../../packages/domain/progress';
import { useAppLanguage } from '../lib/app-language';
import { practiceReminderOptedIn, practiceRemindersSupported, requestPracticeReminders, syncPracticeReminders } from '../lib/practice-reminder';
import { useApp } from '../lib/state';
import { FriendAvatar } from './friend-avatar';
import { Icon } from './icon';
import { Label, Panel, usePalette } from './ui';

export function DailyLearning({ progress, homeReviewed, friends, onOpenFriends }: {
  progress?: TodayLearningProgress | 'unavailable'; homeReviewed: boolean; friends: ActiveFriend[];
  onOpenFriends(): void;
}) {
  const { home: { daily: tone } } = usePalette();
  const { t } = useAppLanguage();
  const navigation = useNavigation();
  const [expanded, setExpanded] = useState(false);
  useEffect(() => navigation.addListener('blur', () => setExpanded(false)), [navigation]);
  const completion = progress && progress !== 'unavailable' ? dailyLearningProgress(progress.registered, homeReviewed) : undefined;
  const friendCount = friends[0]?.active_total ?? 0;
  return <Panel style={{ ...learning.panel, ...(expanded ? learning.openPanel : undefined), backgroundColor: tone.surface }}>
    <Pressable accessibilityRole="button" aria-expanded={expanded} hitSlop={7} onPress={() => setExpanded(value => !value)}
      style={({ pressed }) => [learning.summary, { opacity: pressed ? 0.65 : 1 }]}>
      <Label style={[learning.heading, { color: tone.ink }]}>{t('오늘의 학습')}</Label>
      {completion && <Label style={[learning.percentage, { color: tone.ink }]}>{completion.percentage}%</Label>}
      <View style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}>
        <Icon name="chevron" size={13} color={tone.muted} />
      </View>
    </Pressable>
    {expanded && <>
      {completion ? <LearningGoals completion={completion} homeReviewed={homeReviewed} />
        : <Label style={[learning.caption, { color: tone.muted }]}>{t(progress === 'unavailable' ? '불러오지 못했어요' : '불러오는 중')}</Label>}
      {(friendCount > 0 || practiceRemindersSupported) && <View style={learning.actions}>
        {friendCount > 0 && <Pressable accessibilityRole="button" hitSlop={5}
          accessibilityLabel={`${t('오늘 활동한 친구 {count}명', { count: friendCount })}, ${t('친구 목록 보기')}`}
          onPress={onOpenFriends} style={({ pressed }) => [learning.friendLink, { opacity: pressed ? 0.65 : 1 }]}>
          <FriendPreview friends={friends} total={friendCount} />
        </Pressable>}
        {practiceRemindersSupported && <LearningReminderAction />}
      </View>}
    </>}
  </Panel>;
}

function LearningReminderAction() {
  const { home: { daily: tone } } = usePalette();
  const { language, t } = useAppLanguage();
  const { profile } = useApp();
  const userId = profile?.id;
  const [offerFor, setOfferFor] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void practiceReminderOptedIn(userId).then(enabled => { if (active) setOfferFor(enabled ? undefined : userId); }).catch(() => {});
    return () => { active = false; };
  }, [userId]);
  if (!userId || offerFor !== userId) return null;

  async function enable(id: string) {
    setBusy(true);
    try {
      if (await requestPracticeReminders(id, language, true)) {
        await syncPracticeReminders(id, language);
        setOfferFor(undefined);
      } else Alert.alert(t('연습 알림 받기'), t('연습 알림을 받으려면 기기 설정에서 알림을 허용해 주세요.'));
    } catch { Alert.alert(t('연습 알림 받기'), t('알림을 설정하지 못했어요.')); }
    finally { setBusy(false); }
  }

  return <Pressable accessibilityRole="button" accessibilityLabel={t('연습 알림 받기')}
    disabled={busy} hitSlop={7} onPress={() => void enable(userId)}
    style={({ pressed }) => [learning.reminderButton, { opacity: busy || pressed ? 0.65 : 1 }]}>
    <Icon name="bell" size={16} color={tone.muted} />
  </Pressable>;
}

function LearningGoals({ completion, homeReviewed }: {
  completion: ReturnType<typeof dailyLearningProgress>; homeReviewed: boolean;
}) {
  const { background, home: { daily: tone, learningProgress } } = usePalette();
  const { t } = useAppLanguage();
  const { registeredTowardGoal, percentage } = completion;
  return <View style={learning.goals}>
    <View accessibilityRole="progressbar" accessibilityLabel={t('오늘의 학습 진행률')}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}
      style={[learning.progress, { backgroundColor: learningProgress.track }]}>
      <View style={[learning.progressFill, { width: `${percentage}%`, backgroundColor: learningProgress.fill }]} />
    </View>
    <View style={learning.metrics}>
      <View style={learning.metric}>
        <Label style={[learning.metricLabel, { color: tone.muted }]}>{t('문장 등록')}</Label>
        <Label style={[learning.metricValue, { color: tone.ink }]}>{registeredTowardGoal}/{dailyRegistrationGoal}</Label>
      </View>
      <View style={learning.metric}>
        <Label style={[learning.metricLabel, { color: tone.muted }]}>{t('복습 상태')}</Label>
        <Label style={[learning.status, { backgroundColor: background, color: tone.ink }]}>{t(homeReviewed ? '완료' : '미완료')}</Label>
      </View>
    </View>
  </View>;
}

function FriendPreview({ friends, total }: { friends: ActiveFriend[]; total: number }) {
  const c = usePalette();
  const shown = friends.slice(0, 2);
  const remaining = total - shown.length;
  return <View aria-hidden style={learning.avatarPreview}>
    {shown.map(friend => <FriendAvatar key={friend.friend_id} friend={friend} size={20} />)}
    {remaining > 0 && <View style={[learning.avatar, learning.avatarCount, { backgroundColor: c.background }]}>
      <Label style={[learning.countText, { color: c.muted }]}>{remaining > 99 ? '99+' : `+${remaining}`}</Label>
    </View>}
  </View>;
}

const learning = StyleSheet.create({
  panel: { minHeight: 48, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 13, gap: 8, borderRadius: 18 },
  openPanel: { minHeight: 174, justifyContent: 'flex-start', paddingTop: 12, paddingBottom: 10 },
  summary: { minHeight: 30, marginHorizontal: -2, flexDirection: 'row', alignItems: 'center', gap: 4 },
  heading: { flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: '700', lineHeight: 19, letterSpacing: -0.35 },
  percentage: { fontSize: 12, fontWeight: '700', lineHeight: 18, fontVariant: ['tabular-nums'] },
  caption: { fontSize: 12, lineHeight: 18 },
  goals: { gap: 8 },
  progress: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  metrics: { gap: 10, paddingTop: 12 },
  metric: { minHeight: 22, flexDirection: 'row', alignItems: 'center', gap: 6 },
  metricLabel: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 17, fontWeight: '500' },
  metricValue: { fontSize: 12, lineHeight: 17, fontWeight: '600', fontVariant: ['tabular-nums'] },
  status: { flexShrink: 1, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 10, fontSize: 11, lineHeight: 16, fontWeight: '600' },
  actions: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4 },
  friendLink: { minHeight: 34, flexDirection: 'row', alignItems: 'center' },
  reminderButton: { width: 30, minHeight: 34, marginLeft: 'auto', alignItems: 'center', justifyContent: 'center' },
  avatarPreview: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarCount: { width: 20, height: 20, borderRadius: 10 },
  countText: { fontSize: 10, lineHeight: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
