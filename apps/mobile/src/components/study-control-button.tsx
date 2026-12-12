import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { Icon, type IconName } from './icon';
import { usePalette } from './ui';

export const reviewControlTones = {
  failure: { face: '#F4BFC1', edge: '#D48C90', highlight: '#FFE4E5', base: '#B34D55', ink: '#72272E' },
  success: { face: '#C6E4CE', edge: '#8AB69A', highlight: '#EDF8EE', base: '#37815B', ink: '#23543A' },
} as const;

type StudyControlButtonProps = PropsWithChildren<Pick<PressableProps, 'onPress' | 'onPressIn' | 'onPressOut' | 'accessibilityHint'> & {
  accessibilityLabel: string;
  icon: IconName;
  tone: 'mic' | keyof typeof reviewControlTones;
  active?: boolean;
  disabled?: boolean;
  locked?: boolean;
}>;

export function StudyControlButton({ icon, tone, active = false, disabled = false, locked = false, children, ...press }: StudyControlButtonProps) {
  const { accent } = usePalette();
  const primary = tone === 'mic';
  const colors = primary
    ? { face: accent, edge: '#CE8C70', highlight: '#FFD4BF', base: '#B97151', ink: '#442618' }
    : reviewControlTones[tone];
  const size = primary ? 64 : 52;
  const surface = { width: size, height: size, borderRadius: size / 2 };
  const blocked = disabled || locked;

  return <Pressable {...press} accessibilityRole="button" accessibilityState={{ disabled: blocked }} disabled={blocked}
    style={{ width: size, height: size, opacity: disabled ? 0.46 : 1 }}>
    {({ pressed }) => {
      const sunken = pressed || active;
      const shadow = sunken
        ? `inset 0px 3px 6px ${colors.base}73`
        : `inset 0px 2px 3px rgba(255,255,255,0.42), inset 0px -3px 5px ${colors.base}50`;
      return <View pointerEvents="none" style={[surface, styles.face, {
        backgroundColor: colors.face, borderColor: colors.edge, borderTopColor: colors.highlight, boxShadow: shadow,
      }, sunken && styles.pressedFace]}>
        {children}
        <Icon name={icon} color={colors.ink} size={primary ? 28 : 23} />
      </View>;
    }}
  </Pressable>;
}

const styles = StyleSheet.create({
  face: { borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  pressedFace: { transform: [{ scale: 0.95 }] },
});
