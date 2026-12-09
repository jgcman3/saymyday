import { router, useLocalSearchParams } from 'expo-router';
import { PracticeCard } from '../../components/practice-card';
export default function CardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const returnToCards = () => router.dismissTo('/(tabs)/cards');
  return <PracticeCard key={id} id={id} mode="practice" onExit={returnToCards} onComplete={returnToCards} />;
}
