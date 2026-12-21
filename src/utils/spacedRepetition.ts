/**
 * Calendar-day Spaced Repetition (+0, +1, +3, +7, +14, +30) state machine.
 */

export const SR_INTERVALS = [0, 1, 3, 7, 14, 30] as const;
export const SR_GRADUATED_STAGE = SR_INTERVALS.length; // 6

export function getLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return getLocalDateKey(dt);
}

export type SrOutcome = 'pass' | 'close' | 'wrong' | 'snooze';

export interface SrState {
  stageIndex: number;
  nextReviewDate?: string;
  lastReviewedDate?: string;
  inReview: boolean;
}

export function computeNextReviewTransition(input: {
  currentStage?: number;
  currentNextReviewDate?: string;
  lastReviewedDate?: string;
  outcome: SrOutcome;
  todayKey?: string;
  allowSameDayAdvance?: boolean;
}): SrState {
  const today = input.todayKey ?? getLocalDateKey();
  const currStage = Math.max(0, Math.min(SR_GRADUATED_STAGE, input.currentStage ?? 0));

  if (input.outcome === 'wrong') {
    return { stageIndex: 0, nextReviewDate: today, lastReviewedDate: undefined, inReview: true };
  }

  if (input.outcome === 'snooze') {
    const base =
      input.currentNextReviewDate && input.currentNextReviewDate > today
        ? input.currentNextReviewDate
        : today;
    return {
      stageIndex: currStage >= SR_GRADUATED_STAGE ? 0 : currStage,
      nextReviewDate: addDaysToDateKey(base, 1),
      lastReviewedDate: input.lastReviewedDate,
      inReview: true,
    };
  }

  if (input.outcome === 'close') {
    return {
      stageIndex: 1,
      nextReviewDate: addDaysToDateKey(today, SR_INTERVALS[1]),
      lastReviewedDate: today,
      inReview: true,
    };
  }

  if (
    !input.allowSameDayAdvance &&
    input.lastReviewedDate === today &&
    input.currentNextReviewDate &&
    input.currentNextReviewDate > today
  ) {
    return {
      stageIndex: currStage,
      nextReviewDate: input.currentNextReviewDate,
      lastReviewedDate: input.lastReviewedDate,
      inReview: currStage < SR_GRADUATED_STAGE,
    };
  }

  const baseStage = currStage >= SR_GRADUATED_STAGE ? 0 : currStage;
  const nextStage = Math.min(SR_GRADUATED_STAGE, baseStage + 1);
  if (nextStage < SR_GRADUATED_STAGE) {
    return {
      stageIndex: nextStage,
      nextReviewDate: addDaysToDateKey(today, SR_INTERVALS[nextStage]),
      lastReviewedDate: today,
      inReview: true,
    };
  }
  return {
    stageIndex: SR_GRADUATED_STAGE,
    nextReviewDate: undefined,
    lastReviewedDate: today,
    inReview: false,
  };
}

export function isSrDueToday(
  stageIndex: number | undefined,
  nextReviewDate: string | undefined,
  todayKey = getLocalDateKey(),
  inReview = true
): boolean {
  if (!inReview) return false;
  const stage = stageIndex ?? 0;
  if (stage >= SR_GRADUATED_STAGE) return false;
  const dueDate = nextReviewDate ?? todayKey;
  return dueDate <= todayKey;
}
