import { JourneyArt } from '../components/journey-art';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, View } from 'react-native';
import { Redirect, router, useIsFocused } from 'expo-router';
import type { FriendSummary } from '../../../../packages/contracts';
import { goalProgress, streakTitleProgress } from '../../../../packages/domain/progress';
import { FriendAvatar } from '../components/friend-avatar';
import { Icon } from '../components/icon';
import { LaunchScreen } from '../components/launch-screen';
import { Button, Label, Panel, Screen, styles, usePalette } from '../components/ui';
import { useAppLanguage } from '../lib/app-language';
import { languageNames } from '../lib/language-names';
import { useApp } from '../lib/state';
import { supabase } from '../lib/supabase';
import { translateMilestone } from '../lib/translation';

const pageSize = 100;

export default function Friends() {
  const { profile, ready, today } = useApp();
  if (!ready) return <LaunchScreen />;
  if (!profile) return <Redirect href="/" />;
  return <FriendList key={profile.id} today={today} />;
}

function FriendList({ today }: { today: string }) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const focused = useIsFocused();
  const [friends, setFriends] = useState<FriendSummary[]>();
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const load = useCallback(() => {
    const sequence = request.current + 1;
    request.current = sequence;
    void fetchFriends(() => sequence === request.current).then(rows => {
      if (!rows || sequence !== request.current) return;
      setFriends(rows);
      setFailed(false);
    }).catch(() => { if (sequence === request.current) setFailed(true); });
  }, []);

  useEffect(() => {
    if (!focused) return;
    load();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') load(); });
    return () => { request.current++; subscription.remove(); };
  }, [focused, load, today]);

  function finishReaction(friendId: string, usedToday: boolean) {
    if (usedToday) setFriends(previous => previous?.map(friend =>
      friend.friend_id === friendId ? { ...friend, reacted_today: true } : friend));
    load();
  }

  return <Screen headerTitle={t('친구')} onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/me')}>
    <JourneyArt scene="friends" />
    <Pressable accessibilityRole="button" onPress={() => router.push('/friend-invite')}
      style={({ pressed }) => [friendStyles.inviteButton, { backgroundColor: c.card, opacity: pressed ? 0.7 : 1 }]}>
      <Icon name="plus" size={17} color={c.ink} />
      <Label style={{ fontSize: 15, fontWeight: '600' }}>{t('친구 초대')}</Label>
      {friends && <Label style={styles.subtitle}>· {t('{count}명', { count: friends.length })}</Label>}
    </Pressable>
    {failed && <Panel>
      <Label accessibilityRole="alert">{t('친구 목록을 불러오지 못했어요.')}</Label>
      <Button title={t('다시 시도')} secondary onPress={load} />
    </Panel>}
    {!failed && !friends && <Label accessibilityLiveRegion="polite" style={styles.subtitle}>{t('친구 목록을 불러오는 중…')}</Label>}
    {friends?.length === 0 && <Label style={styles.subtitle}>{t('함께 연습하고 싶은 친구에게 초대 코드를 보내 보세요.')}</Label>}
    {!!friends?.length && <Panel style={friendStyles.list}>
      {friends.map((friend, index) => <FriendRow key={friend.friend_id} friend={friend} divider={index > 0}
        onReactionComplete={finishReaction} />)}
    </Panel>}
  </Screen>;
}

async function fetchFriends(isCurrent: () => boolean) {
  const rows: FriendSummary[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.rpc('list_friends').range(offset, offset + pageSize - 1);
    if (!isCurrent()) return;
    if (error || !Array.isArray(data)) throw error ?? new Error('invalid_friend_list');
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

function FriendRow({ friend, divider, onReactionComplete }: {
  friend: FriendSummary; divider: boolean; onReactionComplete(friendId: string, usedToday: boolean): void;
}) {
  const c = usePalette();
  const { language, t } = useAppLanguage();
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const { currentTitle } = streakTitleProgress(friend.longest_streak);
  const { currentLevel } = goalProgress(0, friend.peak_remembered);
  const studyLanguage = t(languageNames[friend.target_language]);
  const title = currentTitle ? translateMilestone(language, currentTitle.name) : t('칭호 도전 중');
  const description = [friend.display_name, t('학습 언어 {language}', { language: studyLanguage }), title,
    t('레벨 {level}', { level: currentLevel }), friend.studied_today && t('오늘 학습 중')].filter(Boolean).join(', ');
  const disabled = sending || friend.reacted_today;

  async function sendReaction() {
    if (friend.reacted_today || pending.current) return;
    pending.current = true;
    setSending(true);
    setMessage('');
    let usedToday = false;
    try {
      const { error } = await supabase.rpc('send_friend_cheer', { p_friend: friend.friend_id });
      usedToday = !error || error.message === 'reaction_already_sent';
      if (error?.message === 'reaction_already_sent') setMessage(t('이 친구에게 오늘 이미 응원을 보냈어요.'));
      else if (error) setMessage(t('응원을 보내지 못했어요. 다시 시도해 주세요.'));
    } catch {
      setMessage(t('응원을 보내지 못했어요. 다시 시도해 주세요.'));
    } finally {
      onReactionComplete(friend.friend_id, usedToday);
      pending.current = false;
      setSending(false);
    }
  }

  return <View style={divider && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
    <View style={friendStyles.row}>
      <View accessible accessibilityLabel={description}
        style={friendStyles.info}>
        <FriendAvatar friend={friend} size={32} active={friend.studied_today} />
        <View style={friendStyles.identity}>
          <Label numberOfLines={1} style={friendStyles.name}>{friend.display_name}</Label>
          <Label numberOfLines={1} style={[friendStyles.title, { color: c.muted }]}>
            {t('레벨 {level}', { level: currentLevel })} · {studyLanguage} · {title}
          </Label>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t(friend.reacted_today ? '{name}님에게 오늘 응원 보냄' : '{name}님에게 응원 보내기', { name: friend.display_name })}
        disabled={disabled} accessibilityState={{ disabled, busy: sending }} onPress={() => void sendReaction()}
        style={({ pressed }) => [friendStyles.reactionButton, { opacity: pressed ? 0.6 : 1 }]}>
        <View style={[friendStyles.reactionIcon, { backgroundColor: friend.reacted_today ? c.control : c.selected }]}>
          {sending ? <ActivityIndicator size="small" color={c.muted} /> : friend.reacted_today
            ? <Icon name="check" size={17} color={c.muted} />
            : <Label aria-hidden style={friendStyles.reactionText}>{t('응원하기')}</Label>}
        </View>
      </Pressable>
    </View>
    {!!message && <Label accessibilityLiveRegion="polite" style={[friendStyles.feedback, friendStyles.reactionFeedback, { color: c.muted }]}>{message}</Label>}
  </View>;
}

const friendStyles = StyleSheet.create({
  inviteButton: { minHeight: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  list: { paddingHorizontal: 16, paddingVertical: 0, gap: 0 },
  row: { minHeight: 67, flexDirection: 'row', alignItems: 'center', gap: 5 },
  info: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 15, lineHeight: 21, fontWeight: '700' },
  title: { fontSize: 12, lineHeight: 18 },
  reactionButton: { maxWidth: '30%', height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  reactionIcon: { paddingHorizontal: 10, minHeight: 34, minWidth: 34, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  reactionText: { fontSize: 12, lineHeight: 18, fontWeight: '600', textAlign: 'center' },
  reactionFeedback: { paddingBottom: 9, paddingRight: 6 },
  feedback: { fontSize: 13, lineHeight: 20 },
});
