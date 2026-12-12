import { useCallback, useEffect, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { assessReviewCard, repeatPreviousCard, restartReview, startReview, syncReview, type ReviewProgress, type ReviewSpeech } from '../../../../packages/domain/practice';
import { supabase } from './supabase';

type AvailableCards = { has(id: string): boolean };

export function useReviewSession(cardIds: () => readonly string[], available: AvailableCards, {
  additions, replayQueue,
}: { additions?(): readonly string[]; replayQueue?(): readonly string[] } = {}) {
  const [session, setSession] = useState<{ id: string; progress: ReviewProgress; available: AvailableCards; completedSessionId?: string }>(
    () => ({ id: randomUUID(), progress: startReview(cardIds()), available }),
  );
  // Reconcile the order when the collection changes, never when only the cursor moves.
  let { progress } = session;
  if (session.available !== available) {
    progress = syncReview(session.progress, available, additions?.());
    setSession({ ...session, available, progress });
  }
  const currentCard = progress.order[progress.cursor];

  function assess(success: boolean, speech?: ReviewSpeech) {
    if (!currentCard) return;
    setSession(previous => {
      if (previous.id !== session.id) return previous;
      const next = assessReviewCard(previous.progress, currentCard, success, speech);
      if (next === previous.progress) return previous;
      return { ...previous, progress: next, completedSessionId: next.cursor === next.order.length ? previous.id : previous.completedSessionId };
    });
  }

  function previousCard() {
    setSession(previous => ({ ...previous, progress: repeatPreviousCard(previous.progress) }));
  }

  const restart = useCallback(() => {
    const id = randomUUID();
    const replay = replayQueue?.();
    setSession(previous => ({
      ...previous,
      id,
      progress: replay ? startReview(replay) : restartReview(previous.progress),
    }));
  }, [replayQueue]);

  return {
    completedSessionId: !currentCard && progress.sentences ? session.id : session.completedSessionId,
    cardKey: `${session.id}:${currentCard}`,
    currentCard,
    cardPosition: currentCard ? { current: progress.cursor + 1, total: progress.order.length } : undefined,
    sentences: progress.sentences,
    successes: progress.successes,
    failures: progress.failures,
    mistakes: progress.mistakes,
    acceptedAlternatives: progress.acceptedAlternatives,
    assess,
    previousCard: progress.cursor ? previousCard : undefined,
    restart,
  };
}

export function useReviewCompletion(sessionId?: string, homeRound = false, onRecorded?: () => void) {
  const [completed, setCompleted] = useState<{ sessionId: string; ordinal: number }>();
  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function record(id: string) {
      try {
        const result = await supabase.rpc('complete_review', { p_session: id, ...(homeRound ? { p_home_round: true } : {}) });
        if (!active) return;
        if (result.error) throw result.error;
        setCompleted({ sessionId: id, ordinal: result.data });
        onRecorded?.();
      } catch { if (active) timer = setTimeout(() => void record(id), 5000); }
    }
    void record(sessionId);
    return () => { active = false; clearTimeout(timer); };
  }, [sessionId, homeRound, onRecorded]);
  return completed?.sessionId === sessionId ? completed?.ordinal ?? null : null;
}
