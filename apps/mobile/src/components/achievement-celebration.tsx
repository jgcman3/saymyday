import { useEffect, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, useColorScheme, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { TargetLanguage } from '../../../../packages/contracts';
import type { GoalLevel, StreakTitle } from '../../../../packages/domain/progress';
import { useAppLanguage } from '../lib/app-language';
import { useApp, type EntryAchievements } from '../lib/state';
import { translateMilestone } from '../lib/translation';
import { StreakOrnament } from './achievement-ornaments';
import { GoalBadge } from './goal-badge';
import { Icon } from './icon';
import { Button, Label, Panel } from './ui';

type Checkpoint = { streakDays?: number; levelTargets?: Partial<Record<TargetLanguage, number>> };
type Notice = { title?: StreakTitle; level?: GoalLevel; checkpoint: Checkpoint };

const checkpoints = new Map<string, Checkpoint>();
const cardColors = {
  light: { paper: '#FFFAF0', ink: '#272B23', muted: '#605849', accent: '#7C592C', rule: '#D9C5A2', edge: '#E4D4B8' },
  dark: { paper: '#262922', ink: '#FFF6E8', muted: '#D0C6B5', accent: '#E1BE87', rule: '#625743', edge: '#534D3D' },
};
const gold = '#E1BE87';

function validTarget(value: number | undefined) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

async function readCheckpoint(key: string): Promise<Checkpoint> {
  const cached = checkpoints.get(key);
  if (cached) return cached;
  try {
    const raw = Platform.OS === 'web' ? localStorage.getItem(key) : await SecureStore.getItemAsync(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return checkpoints.get(key) ?? (parsed && typeof parsed === 'object' ? parsed as Checkpoint : {});
  } catch { return {}; }
}

async function rememberCheckpoint(key: string, checkpoint: Checkpoint) {
  checkpoints.set(key, checkpoint);
  try {
    const value = JSON.stringify(checkpoint);
    if (Platform.OS === 'web') localStorage.setItem(key, value);
    else await SecureStore.setItemAsync(key, value);
  } catch { /* Keep the acknowledged milestones available for this app session. */ }
}

export function AchievementCelebration() {
  const { entryAchievements } = useApp();
  return entryAchievements ? <EntryCelebration key={entryAchievements.id} entry={entryAchievements} /> : null;
}

function EntryCelebration({ entry }: { entry: EntryAchievements }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const storageKey = `saymyday.celebrations.${entry.userId}`;

  useEffect(() => {
    let active = true;
    void readCheckpoint(storageKey).then(saved => {
      if (!active) return;
      const previousStreak = validTarget(saved.streakDays);
      const previousLevel = validTarget(saved.levelTargets?.[entry.language]);
      const streakDays = entry.title?.days ?? 0;
      const levelTarget = entry.level.target;
      const checkpoint = {
        streakDays: Math.max(previousStreak ?? 0, streakDays),
        levelTargets: { ...saved.levelTargets, [entry.language]: Math.max(previousLevel ?? 0, levelTarget) },
      };
      const title = previousStreak !== undefined && streakDays > previousStreak ? entry.title : undefined;
      const level = previousLevel !== undefined && levelTarget > previousLevel ? entry.level : undefined;
      if (title || level) setNotice({ title, level, checkpoint });
      else if (previousStreak === undefined || previousLevel === undefined) void rememberCheckpoint(storageKey, checkpoint);
    });
    return () => { active = false; };
  }, [entry, storageKey]);

  if (!notice) return null;
  const { title, level, checkpoint } = notice;
  function dismiss() {
    void rememberCheckpoint(storageKey, checkpoint);
    setNotice(null);
  }

  return <CelebrationCard title={title} level={level} onContinue={dismiss} />;
}

function CelebrationCard({ title, level, onContinue }: Pick<Notice, 'title' | 'level'> & { onContinue: () => void }) {
  const { language, t } = useAppLanguage();
  const colors = useColorScheme() === 'dark' ? cardColors.dark : cardColors.light;
  const both = Boolean(title && level);
  const heading = both ? t('두 가지 기록, 축하해요!') : level ? t('레벨 {level} 달성, 축하해요!', { level: level.number }) : t('새 칭호를 축하해요!');
  const number = new Intl.NumberFormat(language);
  const levelMessage = level && (level.badge === 'medal'
    ? t('레벨 {level}까지 이어 온 연습이 {count}문장으로 쌓였어요.', { level: level.number, count: number.format(level.target) })
    : translateMilestone(language, level.celebration.message));
  const levelNote = level && `${levelMessage}\n${translateMilestone(language, level.celebration.tip)}`;
  const note = [title && translateMilestone(language, title.celebration.message), levelNote].filter(Boolean).join('\n\n');
  const milestones = [
    title && { name: translateMilestone(language, title.name), detail: t('연속 {days}일 달성', { days: number.format(title.days) }) },
    level && { name: translateMilestone(language, level.title), detail: [both && t('레벨 {level}', { level: level.number }),
      t('완벽 {count}문장', { count: number.format(level.target) })].filter(Boolean).join(' · ') },
  ].filter(milestone => milestone !== undefined);
  const badgeSize = both ? 76 : 96;

  return <Modal transparent animationType="fade" accessibilityLabel={heading} onRequestClose={onContinue}>
    <ScrollView style={celebration.backdrop} contentContainerStyle={celebration.center}>
      <View accessibilityViewIsModal style={celebration.dialog} onAccessibilityEscape={onContinue}>
        <Panel style={{ ...celebration.panel, backgroundColor: colors.paper, borderColor: colors.edge }}>
          <View aria-hidden pointerEvents="none" style={celebration.cover}>
            <View style={celebration.coverFrame} />
            <View style={celebration.halo}><View style={celebration.haloCenter} /></View>
            <View style={celebration.leftSpark}><Icon name="sparkles" size={22} color={gold} /></View>
            <View style={celebration.rightSpark}><Icon name="sparkles" size={16} color={gold} /></View>
            <View style={celebration.badges}>
              {title && <StreakOrnament days={title.days} size={badgeSize + 12} onDark />}
              {level && <GoalBadge level={level} status="earned" size={badgeSize} />}
            </View>
          </View>
          <View style={celebration.letter}>
            <Label accessibilityRole="header" style={[celebration.heading, { color: colors.ink }]}>{heading}</Label>
            <View style={celebration.milestones}>
              {milestones.map(milestone => <View key={milestone.detail} style={celebration.milestone}>
                <Label style={[celebration.detail, { color: colors.accent }]}>{milestone.detail}</Label>
                <Label style={[celebration.name, { color: colors.ink }]}>{milestone.name}</Label>
              </View>)}
            </View>
            <View aria-hidden style={celebration.divider}>
              <View style={[celebration.rule, { backgroundColor: colors.rule }]} />
              <View style={[celebration.diamond, { backgroundColor: colors.rule }]} />
              <View style={[celebration.rule, { backgroundColor: colors.rule }]} />
            </View>
            <Label lineBreakStrategyIOS="hangul-word" style={[celebration.note, { color: colors.muted }]}>{note}</Label>
            <Button title={t('계속하기')} onPress={onContinue} />
          </View>
        </Panel>
      </View>
    </ScrollView>
  </Modal>;
}

const celebration = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(16,22,18,0.66)' },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 28 },
  dialog: { width: '100%', maxWidth: 368 },
  panel: { borderRadius: 27, gap: 0, padding: 0, overflow: 'hidden' },
  cover: { height: 172, alignItems: 'center', justifyContent: 'center', backgroundColor: '#243028' },
  coverFrame: {
    position: 'absolute', top: 9, right: 9, bottom: 9, left: 9,
    borderWidth: 1, borderRadius: 19, borderColor: '#B79B644D',
  },
  halo: {
    position: 'absolute', top: 18, left: '50%', marginLeft: -68,
    width: 136, height: 136, borderRadius: 68, borderWidth: 1, borderColor: '#B79B6440',
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#29372D',
  },
  haloCenter: { width: 112, height: 112, borderRadius: 56, borderWidth: 1, borderColor: '#B79B6438', backgroundColor: '#324034' },
  leftSpark: { position: 'absolute', top: 45, left: '16%' },
  rightSpark: { position: 'absolute', bottom: 41, right: '16%' },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  letter: { padding: 22, gap: 14 },
  heading: { fontSize: 24, lineHeight: 33, letterSpacing: -0.9, fontWeight: '700', textAlign: 'center' },
  milestones: { flexDirection: 'row', gap: 12 },
  milestone: { flex: 1, minWidth: 0, gap: 2 },
  detail: { fontSize: 12, lineHeight: 18, fontWeight: '600', textAlign: 'center' },
  name: { fontSize: 16, lineHeight: 23, fontWeight: '700', textAlign: 'center', letterSpacing: -0.35 },
  divider: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: 10 },
  rule: { height: 1, width: 20 },
  diamond: { width: 5, height: 5, transform: [{ rotate: '45deg' }] },
  note: {
    alignSelf: 'center', maxWidth: 274, fontSize: 14, lineHeight: 23, textAlign: 'center', marginBottom: 5,
    ...Platform.select({ web: { wordBreak: 'keep-all' } }),
  },
});
