import type { ExpressionUsage } from '../../../../packages/contracts';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useAppLanguage } from '../lib/app-language';
import { Icon } from './icon';
import { Label, sentenceTypography, usePalette } from './ui';

export function AnswerUsage({ usage, compact = false }: { usage: ExpressionUsage; compact?: boolean }) {
  const c = usePalette();
  const { language } = useAppLanguage();
  if (!usage.tone && !usage.description) return null;
  return <Label accessibilityLanguage={language} lineBreakStrategyIOS="hangul-word"
    style={{ marginTop: 5, fontSize: 13, lineHeight: 19, color: compact ? c.muted : c.home.deck.detail }}>
    {!!usage.tone && <Text style={{ fontWeight: '700' }}>{usage.tone}</Text>}
    {usage.tone && usage.description ? ' · ' : ''}{usage.description}
  </Label>;
}

export function SentenceAnswer({ text, language, visible, centered = false }: {
  text: string; language: string; visible: boolean; centered?: boolean;
}) {
  const c = usePalette();
  // Keep room for the full translation before revealing it, including wrapped lines.
  return <View aria-hidden={!visible} accessibilityElementsHidden={!visible}
    importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'} pointerEvents="none"
    style={{ opacity: visible ? 1 : 0 }}>
    <Label accessibilityLanguage={language} accessibilityLiveRegion={visible ? 'polite' : 'none'}
      style={[sentenceTypography, { fontSize: 15, lineHeight: 22, color: c.muted, textAlign: centered ? 'center' : undefined }]}>{text}</Label>
  </View>;
}

export function AnswerToggle({ expanded, expandedLabel, disabled = false, pending = false, compact = false, tabIndex, onPress }: {
  expanded: boolean; expandedLabel?: string; disabled?: boolean; pending?: boolean; compact?: boolean;
  tabIndex?: 0 | -1; onPress(): void;
}) {
  const { t } = useAppLanguage();
  const label = expanded ? expandedLabel ?? t('정답 가리기') : t('정답 보기');
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded, disabled, busy: pending }}
    disabled={disabled} tabIndex={tabIndex} onPress={onPress}
    style={({ pressed }) => ({ alignSelf: 'flex-start', minHeight: 44, minWidth: 0, maxWidth: '100%', flexShrink: 1,
      flexDirection: 'row', alignItems: 'center', gap: compact ? 4 : 6,
      paddingHorizontal: compact ? 6 : 8, opacity: pressed || (disabled && !pending) ? 0.55 : 1 })}>
    <AnswerToggleLabel label={label} expanded={expanded} pending={pending} compact={compact} />
  </Pressable>;
}

export function AnswerToggleLabel({ label, expanded, pending = false, compact = false, color }: {
  label: string; expanded: boolean; pending?: boolean; compact?: boolean; color?: string;
}) {
  const c = usePalette();
  return <>
    <Label numberOfLines={1} style={{ flexShrink: 1, color: color ?? c.ink, fontSize: compact ? 12 : 13, lineHeight: compact ? 18 : 20, fontWeight: '600' }}>{label}</Label>
    {pending ? <ActivityIndicator size="small" color={color ?? c.muted} />
      : <View style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}>
        <Icon name="chevron" size={compact ? 13 : 15} color={color ?? c.muted} />
      </View>}
  </>;
}
