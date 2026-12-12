import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Platform, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { friendCheer, type FriendCheer } from '../../../../packages/contracts';
import { useAppLanguage } from '../lib/app-language';
import { supabase } from '../lib/supabase';
import { FriendAvatar } from './friend-avatar';
import { Label, usePalette } from './ui';

const displayMs = 4_400;
const repeatMs = 20_000;
const refreshMs = 30_000;
type CheerFrame = { day: string; cheer: FriendCheer; startedAt: number };

export function useHomeFriendCheer(today: string) {
  const [frame, setFrame] = useState<CheerFrame>();
  const lastCheer = useRef<{ day: string; id: string }>(undefined);

  useFocusEffect(useCallback(() => {
    let active = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
    let version = 0;
    let cheers: FriendCheer[] = [];
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    let replayTimer: ReturnType<typeof setTimeout> | undefined;

    function showNext() {
      replayTimer = undefined;
      if (!active || !cheers.length) return;
      const lastIndex = lastCheer.current?.day === today ? cheers.findIndex(cheer => cheer.id === lastCheer.current?.id) : -1;
      const cheer = cheers[(lastIndex + 1) % cheers.length];
      lastCheer.current = { day: today, id: cheer.id };
      setFrame({ day: today, cheer, startedAt: Date.now() });
      hideTimer = setTimeout(() => setFrame(undefined), displayMs);
      replayTimer = setTimeout(showNext, repeatMs);
    }

    function stopPlayback() {
      clearTimeout(hideTimer);
      clearTimeout(replayTimer);
      replayTimer = undefined;
      setFrame(undefined);
    }

    async function refresh() {
      const request = ++version;
      const next: FriendCheer[] = [];
      try {
        const pageSize = 100;
        for (let offset = 0; ; offset += pageSize) {
          const { data, error } = await supabase.rpc('today_friend_cheers').range(offset, offset + pageSize - 1);
          if (!active || request !== version || error || !Array.isArray(data)) return;
          next.push(...data);
          if (data.length < pageSize) break;
        }
        cheers = next;
        if (!cheers.length) stopPlayback();
        else if (!replayTimer) showNext();
      } catch { /* Leave the home review available when cheers cannot be refreshed. */ }
    }

    if (active) void refresh();
    const poll = setInterval(() => { if (active) void refresh(); }, refreshMs);
    const subscription = AppState.addEventListener('change', state => {
      const next = state === 'active';
      if (active === next) return;
      active = next;
      if (active) void refresh();
      else { version++; stopPlayback(); }
    });
    return () => {
      active = false;
      version++;
      subscription.remove();
      clearInterval(poll);
      stopPlayback();
    };
  }, [today]));

  return frame?.day === today ? frame : undefined;
}

export function HomeFriendCheerSpace({ frame }: { frame?: CheerFrame }) {
  const [height, setHeight] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (mounted) setReduceMotion(enabled);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);

  return <View pointerEvents="none" style={styles.space} onLayout={event => setHeight(event.nativeEvent.layout.height)}>
    {frame && height >= 52 && <FloatingCheer key={frame.startedAt} frame={frame} travel={reduceMotion ? 0 : Math.min(42, height - 50)} />}
  </View>;
}

function FloatingCheer({ frame, travel }: { frame: CheerFrame; travel: number }) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const [progress] = useState(() => new Animated.Value(0));
  const { cheer, startedAt } = frame;

  useEffect(() => {
    const elapsed = Math.min(displayMs, Math.max(0, Date.now() - startedAt));
    progress.setValue(elapsed / displayMs);
    const animation = Animated.timing(progress, {
      toValue: 1, duration: displayMs - elapsed, easing: Easing.linear, isInteraction: false,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [progress, startedAt]);

  const opacity = progress.interpolate({ inputRange: [0, 0.1, 0.74, 1], outputRange: [0, 1, 1, 0] });
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [0, -travel] });
  const message = t(friendCheer.label);
  return <Animated.View accessible accessibilityLabel={t('{name}님의 응원. {message}', { name: cheer.display_name, message })}
    style={[styles.bubble, { backgroundColor: c.card, borderColor: c.border, opacity, transform: [{ translateY }] }]}>
    <FriendAvatar friend={cheer} size={24} />
    <Label aria-hidden numberOfLines={1} style={styles.name}>{cheer.display_name}</Label>
    <Label aria-hidden style={[styles.label, { color: c.muted }]}>{message} {friendCheer.emoji}</Label>
  </Animated.View>;
}

const styles = StyleSheet.create({
  space: { flexGrow: 1, overflow: 'hidden' },
  bubble: { position: 'absolute', left: 0, bottom: 4, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6,
    borderWidth: 1, borderRadius: 22, paddingLeft: 6, paddingRight: 10, paddingVertical: 5 },
  name: { flexShrink: 1, minWidth: 0, fontSize: 13, lineHeight: 20, fontWeight: '700' },
  label: { flexShrink: 0, fontSize: 13, lineHeight: 20 },
});
