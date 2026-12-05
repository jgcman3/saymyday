import { router, useLocalSearchParams } from 'expo-router';
import { PracticeCard } from '../../components/practice-card';
export default function CardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PracticeCard key={id} id={id} onComplete={() => router.replace('/(tabs)/cards')} />;
}
