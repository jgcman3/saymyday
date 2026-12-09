import { View } from 'react-native';
import type { GoalLevel } from '../../../../packages/domain/progress';
import { Icon } from './icon';
import { Label, usePalette } from './ui';

const badgeColors = {
  seed: { surface: '#F2E5D2', ink: '#704F36', edge: '#C0A17D' },
  sprout: { surface: '#E4E8CA', ink: '#3A5739', edge: '#A7B58C' },
  speechBubble: { surface: '#DAE8EC', ink: '#365766', edge: '#95B7BE' },
  paperPlane: { surface: '#F9DFCD', ink: '#6C4133', edge: '#D49C80' },
  bridge: { surface: '#EADBC1', ink: '#624B32', edge: '#B99B72' },
  wave: { surface: '#D8ECE2', ink: '#34645C', edge: '#85B5A5' },
  compass: { surface: '#F5DBCF', ink: '#763C35', edge: '#CB8B7B' },
  openBook: { surface: '#ECE0C9', ink: '#634634', edge: '#B7A08A' },
  lantern: { surface: '#F7E5B0', ink: '#654F29', edge: '#C5A55F' },
  globe: { surface: '#DDE1F3', ink: '#3B4B73', edge: '#A3ABD1' },
  feather: { surface: '#EEDDEB', ink: '#694962', edge: '#C4A2BB' },
  mountain: { surface: '#DDE1E7', ink: '#44516B', edge: '#9BA9BF' },
  wing: { surface: '#F5E6D1', ink: '#724B32', edge: '#CDAB86' },
  prism: { surface: '#E5DEF2', ink: '#584775', edge: '#AEA0CA' },
  mic: { surface: '#F4D9D3', ink: '#793F3C', edge: '#CB948E' },
  coffeeCup: { surface: '#EFDDCD', ink: '#6C4835', edge: '#C29D82' },
  chainLink: { surface: '#DCE9DB', ink: '#3D5D4C', edge: '#95B29F' },
  musicNote: { surface: '#F0E0EA', ink: '#76475F', edge: '#C59BB3' },
  key: { surface: '#F4E6B9', ink: '#6F562A', edge: '#C6AD6C' },
  constellation: { surface: '#DCE3F4', ink: '#3E4B75', edge: '#A5B3D3' },
  sun: { surface: '#FFE2B8', ink: '#78421F', edge: '#D4A26D' },
  lighthouse: { surface: '#DBE8F3', ink: '#365671', edge: '#93B3CC' },
  gem: { surface: '#D7EEE9', ink: '#34625E', edge: '#88B8AD' },
  laurel: { surface: '#FAE8B1', ink: '#735019', edge: '#C9A458' },
  medal: { surface: '#F0E7C2', ink: '#665328', edge: '#B8A366' },
} satisfies Record<GoalLevel['badge'], { surface: string; ink: string; edge: string }>;

export function GoalBadge({ level, status, size = 88 }: {
  level: GoalLevel; status: 'earned' | 'target' | 'locked'; size?: number;
}) {
  const c = usePalette();
  const colors = badgeColors[level.badge];
  const earned = status === 'earned';
  const target = status === 'target';
  const numbered = level.badge === 'medal';
  const edge = earned ? colors.edge : c.border;
  const ink = earned ? colors.ink : c.muted;
  const lockSize = Math.round(size * 0.28);
  return <View style={{ width: size, height: size, borderRadius: size / 2, padding: Math.round(size / 14),
    borderWidth: target ? 2 : 1, borderColor: target ? c.muted : edge,
    backgroundColor: earned ? edge : c.background }}>
    <View style={{ flex: 1, borderRadius: size / 2, borderBottomWidth: Math.round(size / 18), borderBottomColor: edge,
      backgroundColor: earned ? colors.surface : c.card, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={level.badge} color={ink} size={Math.round(size * (numbered ? 0.34 : 0.43))} />
      {numbered && <Label style={{ color: ink, fontSize: size * 0.16, lineHeight: size * 0.18, fontWeight: '700' }}>{level.number}</Label>}
    </View>
    {!earned && <View style={{ position: 'absolute', right: 0, bottom: 0, width: lockSize, height: lockSize,
      borderRadius: lockSize / 2, backgroundColor: c.background, borderWidth: 1, borderColor: edge,
      alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="lock" size={Math.round(lockSize * 0.65)} color={ink} />
    </View>}
  </View>;
}
