import { Image, StyleSheet, View } from 'react-native';

const journeys = {
  friends: require('../../assets/map-friends.jpg'),
  streak: require('../../assets/map-streak.jpg'),
  goal: require('../../assets/map-goal.jpg'),
};

export function JourneyArt({ scene }: { scene: keyof typeof journeys }) {
  return <View style={[styles.frame, { backgroundColor: scene === 'friends' ? '#E2DDE3' : scene === 'streak' ? '#EFEAED' : '#FFF9F5' }]}>
    <Image accessible={false} source={journeys[scene]} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
  </View>;
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 2.38, borderRadius: 23, overflow: 'hidden' },
});
