import { ActivityIndicator, Image, View } from 'react-native';
import { Label, usePalette } from './ui';

const mark = require('../../assets/saymyday-mark.png');

export function BrandMark({ size }: { size: number }) {
  return <Image accessible={false} source={mark} style={{ width: size, height: size }} resizeMode="contain" />;
}

export function LaunchScreen() {
  const c = usePalette();
  return <View accessible accessibilityRole="progressbar" accessibilityLabel="SayMyDay 불러오는 중"
    style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: c.background }}>
    <BrandMark size={124} />
    <Label style={{ fontSize: 28, lineHeight: 36, fontWeight: '700', letterSpacing: -1 }}>SayMyDay</Label>
    <ActivityIndicator size="small" color={c.muted} />
  </View>;
}
