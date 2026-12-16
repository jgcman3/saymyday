import { createContext, useContext } from 'react';
import { Platform } from 'react-native';

export const HomeFocusModeContext = createContext<{ focused: boolean; setFocused(value: boolean): void } | null>(null);

export const hiddenHomeChromeProps = {
  pointerEvents: 'none',
  'aria-hidden': true,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  ...(Platform.OS === 'web' ? { inert: true } : {}),
} as const;

export const hiddenHomeChromeStyle = { opacity: 0 } as const;

export function useHomeFocusMode() {
  const mode = useContext(HomeFocusModeContext);
  if (!mode) throw new Error('Missing HomeFocusModeContext');
  return mode;
}
