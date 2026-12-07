import Svg, { Path } from 'react-native-svg';
const paths = {
  home: 'M3 10 12 3l9 7M5 9v11h5v-6h4v6h5V9',
  cards: 'M7 3h12a2 2 0 0 1 2 2v12M5 7h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM7 12h6M7 16h4',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  chevron: 'm9 5 7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  flame: 'M12 3c1 5 5 5 5 9 1-1 2-2 2-4 4 8 0 13-7 13-5 0-8-3-8-7 0-4 4-6 4-9 1 3 1 5 2 6 2-2 2-5 2-8Z',
  flag: 'M5 21V3m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  logout: 'M9 3H4v18h5M9 12h12m-4-4 4 4-4 4',
} as const;
export type IconName = keyof typeof paths;
export function Icon({ name, color, size = 22 }: { name: IconName; color: string; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden><Path d={paths[name]} /></Svg>;
}
