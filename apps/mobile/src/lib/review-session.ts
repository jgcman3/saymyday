import { useEffect, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { assessReviewCard, repeatPreviousCard, restartReview, startReview, syncReview, type ReviewProgress } from '../../../../packages/domain/practice';
import { supabase } from './supabase';

export function useReviewSession(cardIds: () => readonly string[], available: ReadonlySet<string>, {
  additions, replayQueue,
}: { additions?: readonly string[]; replayQueue?(): readonly string[] } = {}) {
  const [session, setSession] = useState<{ id: string; progress: ReviewProgress; completedSessionId?: string }>(
    () => ({ id: randomUUID(), progress: startReview(cardIds()) }),
  );
  const progress = syncReview(session.progress, available, additions);
  const currentCard = progress.queue[0];

  function assess(success: boolean) {
    if (!currentCard) return;
    setSession(previous => {
      if (previous.id !== session.id) return previous;
      const current = syncReview(previous.progress, available, additions);
      const next = assessReviewCard(current, currentCard, success);
      if (next === current) return previous;
      return { ...previous, progress: next, completedSessionId: next.queue.length ? previous.completedSessionId : previous.id };
    });
  }

  function previousCard() {
    setSession(previous => {
      const current = syncReview(previous.progress, available, additions);
      return { ...previous, progress: repeatPreviousCard(current) };
    });
  }

  function restart() {
    const id = randomUUID();
    const replay = replayQueue?.();
    setSession(previous => ({
      ...previous,
      id,
      progress: replay ? startReview(replay) : restartReview(syncReview(previous.progress, available, additions)),
    }));
  }

  return {
    completedSessionId: !progress.queue.length && progress.completed.length ? session.id : session.completedSessionId,
    cardKey: `${session.id}:${currentCard}`,
    currentCard,
    cardPosition: currentCard ? { current: progress.passed.length + 1, total: progress.passed.length + progress.queue.length } : undefined,
    sentences: progress.completed.length,
    successes: progress.successes,
    failures: progress.failures,
    assess,
    previousCard: progress.passed.length ? previousCard : undefined,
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
