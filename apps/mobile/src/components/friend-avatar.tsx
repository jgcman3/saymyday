import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { FriendSummary } from '../../../../packages/contracts';
import { Label, usePalette } from './ui';

const avatarColors = [
  { background: '#F5DFD5', ink: '#744831' },
  { background: '#DCE8DA', ink: '#385C43' },
  { background: '#E9E0F0', ink: '#614A79' },
  { background: '#DBE9F2', ink: '#36596E' },
];

export function FriendAvatar({ friend, size, active = false }: {
  friend: Pick<FriendSummary, 'friend_id' | 'display_name' | 'avatar_url'>; size: number; active?: boolean;
}) {
  const c = usePalette();
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const colors = avatarColors[friend.friend_id.charCodeAt(0) % avatarColors.length];
  const photo = friend.avatar_url;

  return <View aria-hidden style={{ width: size, height: size, flexShrink: 0 }}>
    <View style={[avatar.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.background }]}>
      <Label style={{ color: colors.ink, fontSize: Math.round(size / 2.5), lineHeight: size, fontWeight: '700' }}>{Array.from(friend.display_name)[0]}</Label>
      {photo && photo !== failedPhoto && <Image source={{ uri: photo }} resizeMode="cover"
        onError={() => setFailedPhoto(photo)} style={avatar.photo} />}
    </View>
    {active && <View style={[avatar.active, { borderColor: c.card }]} />}
  </View>;
}

const avatar = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  active: { position: 'absolute', right: -1, bottom: -1, width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, backgroundColor: '#3B8A5A' },
});
