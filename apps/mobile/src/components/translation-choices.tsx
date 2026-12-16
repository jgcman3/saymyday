import { Pressable, StyleSheet, View } from 'react-native';
import type { Preview, TargetLanguage } from '../../../../packages/contracts';
import { useAppLanguage } from '../lib/app-language';
import { Icon } from './icon';
import { Label, sentenceTypography, usePalette } from './ui';

export function TranslationChoices({ answers, usage, language, selectedIndex, disabled, onSelect }: {
  answers: string[];
  usage: Preview['usage'];
  language: TargetLanguage;
  selectedIndex: number;
  disabled: boolean;
  onSelect(index: number): void;
}) {
  const { t } = useAppLanguage();
  const c = usePalette();
  const multiple = answers.length > 1;
  return <View accessibilityRole={multiple ? 'radiogroup' : undefined}
    accessibilityLabel={multiple ? t('학습할 문장 선택') : undefined} style={{ gap: 10 }}>
    {answers.map((answer, index) => {
      const selected = index === selectedIndex;
      const { tone, description } = usage?.[index] ?? {};
      const recommended = index === 0;
      const content = <>
        {(recommended || tone || multiple) && <View style={s.top}>
          {recommended && <View style={[s.badge, { backgroundColor: c.accent }]}>
            <Icon name="sparkles" size={13} color="#482919" />
            <Label style={[s.small, { color: '#482919' }]}>{t('추천')}</Label>
          </View>}
          {!!tone && <Label style={[s.small, { flexShrink: 1, color: c.home.deck.detail }]}>{tone}</Label>}
          {multiple && <View style={[s.check, { backgroundColor: selected ? c.ink : c.control }]}>
            {selected && <Icon name="check" size={16} color={c.background} />}
          </View>}
        </View>}
        <Label accessibilityLanguage={language} style={s.sentence}>{answer}</Label>
        {!!description && <Label lineBreakStrategyIOS="hangul-word"
          style={[s.description, { color: selected ? c.home.deck.detail : c.muted }]}>{description}</Label>}
      </>;
      const card = [s.card, { backgroundColor: selected ? c.selected : c.card }];
      if (!multiple) return <View key={answer} style={card}>{content}</View>;
      return <Pressable key={answer} accessibilityRole="radio"
        accessibilityLabel={[recommended && t('추천'), tone, answer, description].filter(Boolean).join(', ')}
        accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={() => onSelect(index)}
        style={({ pressed }) => [card, pressed && { opacity: 0.75 }]}>
        {content}
      </Pressable>;
    })}
  </View>;
}

const s = StyleSheet.create({
  card: { borderRadius: 21, paddingHorizontal: 17, paddingVertical: 14, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  check: { marginStart: 'auto', width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sentence: { ...sentenceTypography, fontSize: 19, lineHeight: 26, fontWeight: '600', writingDirection: 'ltr' },
  description: { fontSize: 14, lineHeight: 21 },
});
