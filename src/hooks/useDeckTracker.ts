import { useCallback, useRef, useState } from 'react';

export interface DeckStats {
  correct: number;
  total: number;
  streak: number;
  maxStreak: number;
  elapsedSeconds: number;
}

export function useDeckTracker() {
  const startedAtRef = useRef<number>(Date.now());
  const finishedAtRef = useRef<number | null>(null);
  const [counts, setCounts] = useState({
    correct: 0,
    total: 0,
    streak: 0,
    maxStreak: 0,
  });

  const record = useCallback((correct: boolean) => {
    setCounts((prev) => {
      const nextStreak = correct ? prev.streak + 1 : 0;
      return {
        correct: prev.correct + (correct ? 1 : 0),
        total: prev.total + 1,
        streak: nextStreak,
        maxStreak: Math.max(prev.maxStreak, nextStreak),
      };
    });
  }, []);

  const finish = useCallback(() => {
    if (finishedAtRef.current === null) {
      finishedAtRef.current = Date.now();
    }
  }, []);

  const reset = useCallback(() => {
    startedAtRef.current = Date.now();
    finishedAtRef.current = null;
    setCounts({ correct: 0, total: 0, streak: 0, maxStreak: 0 });
  }, []);

  const getElapsedSeconds = useCallback(() => {
    const end = finishedAtRef.current ?? Date.now();
    return Math.max(1, Math.round((end - startedAtRef.current) / 1000));
  }, []);

  return {
    ...counts,
    record,
    finish,
    reset,
    getElapsedSeconds,
  };
}
