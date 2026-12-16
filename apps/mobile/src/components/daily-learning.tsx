import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import type { ActiveFriend } from '../../../../packages/contracts';
import { dailyLearningProgress, dailyRegistrationGoal } from '../../../../packages/domain/progress';
import { useAppLanguage } from '../lib/app-language';
import { practiceReminderOptedIn, practiceRemindersSupported, requestPracticeReminders, syncPracticeReminders } from '../lib/practice-reminder';
import { useApp } from '../lib/state';
import { FriendAvatar } from './friend-avatar';
import { Icon } from './icon';
import { Label, Panel, usePalette } from './ui';

export function DailyLearning({ completion, unavailable, friends, onOpenFriends }: {
  completion?: ReturnType<typeof dailyLearningProgress>; unavailable: boolean; friends: ActiveFriend[];
  onOpenFriends(): void;
}) {
  const { home: { daily: tone } } = usePalette();
  const { t } = useAppLanguage();
  const friendCount = friends[0]?.active_total ?? 0;
  return <Panel style={learning.panel}>
    {completion ? <LearningGoals completion={completion} />
      : <Label style={[learning.caption, { color: tone.muted }]}>{t(unavailable ? '불러오지 못했어요' : '불러오는 중')}</Label>}
    {(friendCount > 0 || practiceRemindersSupported) && <View style={learning.actions}>
      {friendCount > 0 && <Pressable accessibilityRole="button" hitSlop={5}
        accessibilityLabel={`${t('오늘 활동한 친구 {count}명', { count: friendCount })}, ${t('친구 목록 보기')}`}
        onPress={onOpenFriends} style={({ pressed }) => [learning.friendLink, { opacity: pressed ? 0.65 : 1 }]}>
        <FriendPreview friends={friends} total={friendCount} />
      </Pressable>}
      {practiceRemindersSupported && <LearningReminderAction />}
    </View>}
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

function LearningGoals({ completion }: { completion: ReturnType<typeof dailyLearningProgress> }) {
  const { home: { daily: tone } } = usePalette();
  const { t } = useAppLanguage();
  const { registeredTowardGoal, review } = completion;
  return <View style={learning.metrics}>
    <View style={learning.metric}>
      <Label style={[learning.metricLabel, { color: tone.muted }]}>{t('오늘의 문장')}</Label>
      <Label style={[learning.metricValue, { color: tone.ink }]}>{review.completed}/{review.total}</Label>
    </View>
    <View style={learning.metric}>
      <Label style={[learning.metricLabel, { color: tone.muted }]}>{t('문장 등록')}</Label>
      <Label style={[learning.metricValue, { color: tone.ink }]}>{registeredTowardGoal}/{dailyRegistrationGoal}</Label>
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
  panel: { paddingHorizontal: 19, paddingVertical: 15, gap: 0, borderRadius: 17 },
  caption: { fontSize: 13, lineHeight: 19 },
  metrics: { gap: 6 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  metricLabel: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 22, fontWeight: '500' },
  metricValue: { fontSize: 15, lineHeight: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  friendLink: { minHeight: 34, flexDirection: 'row', alignItems: 'center' },
  reminderButton: { width: 30, minHeight: 34, marginLeft: 'auto', alignItems: 'center', justifyContent: 'center' },
  avatarPreview: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarCount: { width: 20, height: 20, borderRadius: 10 },
  countText: { fontSize: 10, lineHeight: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
