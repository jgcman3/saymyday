import { StyleSheet, useColorScheme, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { GoalLevel, StreakTitle } from '../../../../packages/domain/progress';
import { Icon, type IconName } from './icon';
import { usePalette } from './ui';

const tones = {
  neutral: ['#806F60', '#C9B5A2'],
  rose: ['#994758', '#EC9D9D'],
  bronze: ['#995732', '#D89C71'],
  silver: ['#57697B', '#B6C4D6'],
  gold: ['#8F641D', '#EBC477'],
  violet: ['#66508D', '#C7A8F3'],
} as const;

const circle = 'M32 18a14 14 0 1 1-28 0 14 14 0 0 1 28 0Z';
type FrameStyle = { path: string; outline: boolean; inset?: string; dash?: string };
const frames = {
  plain: { path: circle, outline: false },
  ring: { path: circle, outline: true },
  double: { path: circle, outline: true, inset: 'M29.5 18a11.5 11.5 0 1 1-23 0 11.5 11.5 0 0 1 23 0Z' },
  dotted: { path: circle, outline: true, dash: '1 2.4' },
  hex: { path: 'M18 3 31 10.5v15L18 33 5 25.5v-15Z', outline: true },
  bevel: {
    path: 'm11 4 13-1q6-.5 7 5l2 16q1 6-5 7l-16 2q-6 .5-7-5L3 12q-1-6 8-8Z',
    outline: true,
    inset: 'm12 6 12-1q4-.5 5 4l2 15q.5 4-4 5l-15 2q-4 .5-5-4L5 12q-.5-4 7-6Z',
  },
} satisfies Record<string, FrameStyle>;

const accessoryPositions = {
  topRight: [0.68, 0],
  lowerRight: [0.68, 0.69],
  lowerLeft: [0, 0.69],
  top: [0.34, 0],
  left: [0, 0.46],
  right: [0.69, 0.46],
} as const;

type OrnamentStyle = {
  tone: keyof typeof tones;
  frame: keyof typeof frames;
  accessories?: readonly (readonly [IconName, keyof typeof accessoryPositions])[];
};

const leaves = [['seed', 'left'], ['seed', 'right']] as const;
const streakOrnaments = {
  3: { tone: 'rose', frame: 'plain', accessories: [['ribbon', 'lowerRight']] },
  7: { tone: 'gold', frame: 'plain', accessories: [['star', 'topRight']] },
  10: { tone: 'gold', frame: 'plain', accessories: [['star', 'topRight'], ['star', 'lowerLeft']] },
  20: { tone: 'bronze', frame: 'ring' },
  30: { tone: 'silver', frame: 'double' },
  40: { tone: 'silver', frame: 'double', accessories: [['star', 'topRight']] },
  50: { tone: 'gold', frame: 'ring' },
  100: { tone: 'gold', frame: 'double', accessories: [['sparkles', 'topRight'], ['star', 'lowerLeft']] },
  200: { tone: 'violet', frame: 'dotted', accessories: [['constellation', 'topRight']] },
  300: { tone: 'silver', frame: 'ring', accessories: [['feather', 'left'], ['feather', 'right']] },
  500: { tone: 'gold', frame: 'bevel', accessories: [['crown', 'top']] },
  1000: { tone: 'gold', frame: 'double', accessories: leaves },
} satisfies Record<StreakTitle['days'], OrnamentStyle>;

const levelFrames = [
  { through: 6, tone: 'neutral', frame: 'ring' },
  { through: 12, tone: 'bronze', frame: 'hex' },
  { through: 18, tone: 'silver', frame: 'double' },
  { through: 23, tone: 'gold', frame: 'bevel' },
  { through: Infinity, tone: 'gold', frame: 'double', accessories: leaves },
] as const satisfies readonly (OrnamentStyle & { through: number })[];

function Ornament({ appearance, icon, size, onDark = false }: {
  appearance: OrnamentStyle; icon: IconName; size: number; onDark?: boolean;
}) {
  const c = usePalette();
  const dark = useColorScheme() === 'dark' || onDark;
  const color = tones[appearance.tone][dark ? 1 : 0];
  const surface = onDark ? '#2C2B27' : c.background;
  const ink = icon === 'flame' ? (dark ? c.accent : '#A14830') : c.ink;
  const { path, outline, inset, dash }: FrameStyle = frames[appearance.frame];
  const accessorySize = Math.round(size * 0.31);

  return <View pointerEvents="none" aria-hidden style={[ornamentStyles.mark, { width: size, height: size }]}>
    <Svg width={size} height={size} viewBox="0 0 36 36" style={StyleSheet.absoluteFill} aria-hidden>
      <Path d={path} fill={color} fillOpacity={0.14} stroke={outline ? color : 'none'} strokeWidth={1}
        strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} />
      {inset && <Path d={inset} fill="none" stroke={color} strokeWidth={0.85} opacity={0.8} />}
    </Svg>
    <Icon name={icon} color={ink} size={Math.round(size * 0.48)} />
    {appearance.accessories?.map(([name, anchor]) => {
      const [left, top] = accessoryPositions[anchor];
      return <View key={anchor} style={[ornamentStyles.accessory, {
        left: Math.round(left * size), top: Math.round(top * size), width: accessorySize, height: accessorySize,
        borderRadius: accessorySize / 2, backgroundColor: surface, transform: [{ scaleX: anchor === 'right' ? -1 : 1 }],
      }]}><Icon name={name} color={color} size={accessorySize} /></View>;
    })}
  </View>;
}

export function StreakOrnament({ days, size = 34, onDark }: { days: StreakTitle['days']; size?: number; onDark?: boolean }) {
  return <Ornament appearance={streakOrnaments[days]} icon="flame" size={size} onDark={onDark} />;
}

export function GoalLevelPin({ level }: { level: GoalLevel }) {
  const appearance = levelFrames.find(frame => level.number <= frame.through)!;
  return <Ornament appearance={appearance} icon={level.badge} size={34} />;
}

const ornamentStyles = StyleSheet.create({
  mark: { flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  accessory: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
