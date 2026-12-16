import { createContext } from 'react';

export const bottomMenuSpacing = { railHeight: 62, top: 6 } as const;
export const BottomMenuInsetContext = createContext(0);

export function bottomMenuPadding(safeAreaBottom: number) {
  return Math.max(6, safeAreaBottom - 8);
}
