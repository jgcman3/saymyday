import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import type { ActiveFriend, TodayLearningProgress } from '../../../../packages/contracts';
import { dailyLearningProgress, dailyRegistrationGoal } from '../../../../packages/domain/progress';
import { useAppLanguage } from '../lib/app-language';
import { practiceReminderOptedIn, practiceRemindersSupported, requestPracticeReminders, syncPracticeReminders } from '../lib/practice-reminder';
import { useApp } from '../lib/state';
import { FriendAvatar } from './friend-avatar';
import { Icon } from './icon';
import { Label, Panel, usePalette } from './ui';

export function DailyLearning({ progress, homeReviewed, friends, expanded, onToggle, onOpenFriends }: {
  progress?: TodayLearningProgress | 'unavailable'; homeReviewed: boolean; friends: ActiveFriend[];
  expanded: boolean; onToggle(): void; onOpenFriends(): void;
}) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const completion = progress && progress !== 'unavailable' ? dailyLearningProgress(progress.registered, homeReviewed) : undefined;
  const friendCount = friends[0]?.active_total ?? 0;
  const friendsLabel = friendCount > 0 ? t('오늘 활동한 친구 {count}명', { count: friendCount }) : '';
  const progressLabel = completion ? `${completion.percentage}%` : t(progress === 'unavailable' ? '불러오지 못했어요' : '불러오는 중');

  if (!completion && !friendCount) return <Panel style={learning.panel}>
    <View style={learning.summary}>
      <Label accessibilityRole="header" style={learning.heading}>{t('오늘의 학습')}</Label>
      <Label style={[learning.caption, { color: c.muted }]}>{progressLabel}</Label>
    </View>
  </Panel>;

  return <Panel style={learning.panel}>
    <Pressable accessibilityRole="button"
      accessibilityLabel={`${t('오늘의 학습')} ${progressLabel}${friendsLabel ? `, ${friendsLabel}` : ''}`}
      aria-expanded={expanded} onPress={onToggle}
      style={({ pressed }) => [learning.summary, { opacity: pressed ? 0.65 : 1 }]}>
      <Label numberOfLines={1} style={learning.heading}>{t('오늘의 학습')}</Label>
      <View style={learning.summaryValue}>
        {!expanded && friendCount > 0 && <FriendPreview friends={friends} total={friendCount} />}
        <Label style={learning.percentage}>{completion ? progressLabel : '—'}</Label>
        <View style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}>
          <Icon name="chevron" size={16} color={c.muted} />
        </View>
      </View>
    </Pressable>
    {expanded && <View style={learning.details}>
      {completion && <LearningGoals completion={completion} homeReviewed={homeReviewed} />}
      {friendCount > 0 && <View style={[learning.friendSection, { borderColor: c.border }]}>
        <FlatList horizontal showsHorizontalScrollIndicator={false} data={friends} keyExtractor={friend => friend.friend_id}
          style={learning.friendList} contentContainerStyle={learning.friendAvatars}
          renderItem={({ item }) => <View accessible accessibilityLabel={item.display_name}>
            <FriendAvatar friend={item} size={34} />
          </View>} />
        <Pressable accessibilityRole="button" accessibilityLabel={`${friendsLabel}, ${t('친구 목록 보기')}`}
          onPress={onOpenFriends} style={({ pressed }) => [learning.friendLink, { opacity: pressed ? 0.65 : 1 }]}>
          <Icon name="user" size={16} color={c.muted} />
          <Label style={[learning.caption, { color: c.muted }]}>{t('{count}명', { count: friendCount })}</Label>
          <Icon name="chevron" size={13} color={c.muted} />
        </Pressable>
      </View>}
      {practiceRemindersSupported && <LearningReminderAction />}
    </View>}
  </Panel>;
}

function LearningReminderAction() {
  const c = usePalette();
  const { language, t } = useAppLanguage();
  const { profile } = useApp();
  const userId = profile?.id;
  const [offerFor, setOfferFor] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<'알림을 설정하지 못했어요.' | '연습 알림을 받으려면 기기 설정에서 알림을 허용해 주세요.'>();
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void practiceReminderOptedIn(userId).then(enabled => { if (active) setOfferFor(enabled ? undefined : userId); }).catch(() => {});
    return () => { active = false; };
  }, [userId]);
  if (!userId || offerFor !== userId) return null;

  async function enable(id: string) {
    setBusy(true); setMessage(undefined);
    try {
      if (await requestPracticeReminders(id, language, true)) {
        await syncPracticeReminders(id, language);
        setOfferFor(undefined);
      } else setMessage('연습 알림을 받으려면 기기 설정에서 알림을 허용해 주세요.');
    } catch { setMessage('알림을 설정하지 못했어요.'); }
    finally { setBusy(false); }
  }

  return <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void enable(userId)}
      style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: busy || pressed ? 0.65 : 1 })}>
      <Icon name="bell" size={17} color={c.muted} />
      <Label style={{ flex: 1, fontSize: 14, fontWeight: '600' }}>{t('연습 알림 받기')}</Label>
      <Icon name="chevron" size={14} color={c.muted} />
    </Pressable>
    {message && <Label accessibilityRole="alert" style={[learning.caption, { color: c.muted }]}>{t(message)}</Label>}
  </View>;
}

function LearningGoals({ completion, homeReviewed }: {
  completion: ReturnType<typeof dailyLearningProgress>; homeReviewed: boolean;
}) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const { registeredTowardGoal, percentage } = completion;
  const goals = [
    { title: t('사용한 표현 등록하기'), done: registeredTowardGoal === dailyRegistrationGoal, status: `${registeredTowardGoal}/${dailyRegistrationGoal}` },
    { title: t('오늘의 문장 외우기'), done: homeReviewed, status: t(homeReviewed ? '완료' : '미완료') },
  ];
  return <View style={{ gap: 8 }}>
    <View accessibilityRole="progressbar" accessibilityLabel={t('오늘의 학습 진행률')}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}
      style={{ height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: c.border }}>
      <View style={{ height: '100%', width: `${percentage}%`, borderRadius: 3, backgroundColor: c.ink }} />
    </View>
    <View style={{ gap: 4 }}>
      {goals.map(goal => <View key={goal.title} accessible accessibilityLabel={`${goal.title}, ${goal.status}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1,
          borderColor: goal.done ? c.ink : c.border, backgroundColor: goal.done ? c.ink : 'transparent',
          alignItems: 'center', justifyContent: 'center' }}>
          {goal.done && <Icon name="check" size={13} color={c.background} />}
        </View>
        <Label style={{ flex: 1, fontSize: 14, lineHeight: 18 }}>{goal.title}</Label>
        <Label style={{ fontSize: 13, lineHeight: 18, color: c.muted, fontVariant: ['tabular-nums'] }}>{goal.status}</Label>
      </View>)}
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
  panel: { padding: 0, gap: 0 },
  summary: { minHeight: 46, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heading: { minWidth: 0, flexShrink: 1, fontWeight: '600', lineHeight: 22 },
  summaryValue: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  percentage: { fontWeight: '600', lineHeight: 22, fontVariant: ['tabular-nums'] },
  caption: { fontSize: 12, lineHeight: 18 },
  details: { paddingHorizontal: 16, paddingBottom: 12, gap: 10 },
  friendSection: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 4, flexDirection: 'row', alignItems: 'center', gap: 10 },
  friendList: { flex: 1, minWidth: 0 },
  friendAvatars: { alignItems: 'center', gap: 8 },
  friendLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: 5 },
  avatarPreview: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarCount: { width: 20, height: 20, borderRadius: 10 },
  countText: { fontSize: 10, lineHeight: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
