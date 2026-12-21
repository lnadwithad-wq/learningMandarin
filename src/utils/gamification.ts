import type { MasterData } from '../types/hsk';
import type { UiLang } from './i18n';

export type DeckOutcomeTier = 'S' | 'A' | 'B' | 'C';

export interface DeckOutcome {
  tier: DeckOutcomeTier;
  zh: string;
  pinyin: string;
  vi: string;
  en: string;
  subVi: string;
  emoji: string;
  confetti: 'high' | 'medium' | 'soft' | 'none';
}

export interface DeckMetrics {
  correct: number;
  total: number;
  accuracyPct: number;
  accuracyLabel: string;
  elapsedSeconds: number;
  avgSecondsPerCard: number;
  maxStreak: number;
  xp: number;
  outcome: DeckOutcome;
}

export function getDeckOutcome(accuracyPct: number, _lang?: UiLang): DeckOutcome {
  if (accuracyPct >= 90) {
    return {
      tier: 'S',
      zh: '太棒了！',
      pinyin: 'Tài bàng le!',
      vi: 'Xuất sắc quá!',
      en: 'Outstanding!',
      subVi: '',
      emoji: '🏆',
      confetti: 'high',
    };
  }
  if (accuracyPct >= 70) {
    return {
      tier: 'A',
      zh: '真厉害！',
      pinyin: 'Zhēn lìhai!',
      vi: 'Quá giỏi!',
      en: 'Awesome work!',
      subVi: '',
      emoji: '✨',
      confetti: 'medium',
    };
  }
  if (accuracyPct >= 50) {
    return {
      tier: 'B',
      zh: '不错哦！',
      pinyin: 'Bùcuò o!',
      vi: 'Khá lắm, cố thêm chút nữa nhé!',
      en: 'Good effort, keep going!',
      subVi: '',
      emoji: '🌱',
      confetti: 'soft',
    };
  }
  return {
    tier: 'C',
    zh: '加油！',
    pinyin: 'Jiāyóu!',
    vi: 'Cố lên nhé, thử lại nào!',
    en: 'Keep it up, try again!',
    subVi: '',
    emoji: '💪',
    confetti: 'none',
  };
}

export function computeDeckMetrics(params: {
  correct: number;
  total: number;
  elapsedSeconds: number;
  maxStreak?: number;
}): DeckMetrics {
  const safeTotal = Math.max(0, params.total);
  const safeCorrect = Math.min(safeTotal, Math.max(0, params.correct));
  const rawPct = safeTotal > 0 ? (safeCorrect / safeTotal) * 100 : 100;
  const accuracyPct = Math.round(rawPct * 10) / 10;
  const accuracyLabel = Number.isInteger(accuracyPct) ? `${accuracyPct}%` : `${accuracyPct.toFixed(1)}%`;
  const elapsedSeconds = Math.max(1, Math.round(params.elapsedSeconds));
  const avgSecondsPerCard = safeTotal > 0 ? Math.round((elapsedSeconds / safeTotal) * 10) / 10 : 0;
  const maxStreak = Math.max(0, params.maxStreak ?? safeCorrect);
  const tierBonus = accuracyPct >= 90 ? 25 : accuracyPct >= 70 ? 15 : accuracyPct >= 50 ? 5 : 0;
  const xp = Math.max(5, safeCorrect * 10 + maxStreak * 3 + tierBonus);
  const outcome = getDeckOutcome(accuracyPct);

  return {
    correct: safeCorrect,
    total: safeTotal,
    accuracyPct,
    accuracyLabel,
    elapsedSeconds,
    avgSecondsPerCard,
    maxStreak,
    xp,
    outcome,
  };
}

export function formatDeckTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem}s`;
  return `${m}m ${String(rem).padStart(2, '0')}s`;
}

// =========================================================
// CHINESE SPEECH PRONUNCIATION SCORING ENGINE (DP ALIGNMENT)
// =========================================================

const DIGIT_TO_ZH: Record<string, string> = {
  '0': '零',
  '1': '一',
  '2': '二',
  '3': '三',
  '4': '四',
  '5': '五',
  '6': '六',
  '7': '七',
  '8': '八',
  '9': '九',
};

function convertArabicNumbersToZh(text: string): string {
  return text.replace(/\d+/g, (numStr) => {
    const n = Number(numStr);
    if (!Number.isFinite(n)) return numStr;
    if (n === 10) return '十';
    if (n > 10 && n < 20) return `十${DIGIT_TO_ZH[String(n % 10)] || ''}`;
    if (n >= 20 && n < 100 && numStr.length === 2) {
      const tens = DIGIT_TO_ZH[numStr[0]] || '';
      const ones = numStr[1] === '0' ? '' : DIGIT_TO_ZH[numStr[1]] || '';
      return `${tens}十${ones}`;
    }
    return [...numStr].map((d) => DIGIT_TO_ZH[d] ?? d).join('');
  });
}

export function cleanZhSpeech(text: string): string {
  return convertArabicNumbersToZh(text)
    .replace(/[\s.,!?，。！？、；："'“”‘’（）()\-—~…·]/g, '')
    .trim();
}

function stripPinyinTones(py: string): string {
  return py
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ü/g, 'v')
    .replace(/[^a-z]/g, '');
}

export interface PinyinLookup {
  exact: Map<string, string>;    // char -> lowercase accented pinyin (e.g. "tā")
  toneless: Map<string, string>; // char -> toneless syllable (e.g. "ta")
}

// Common HSK 1-3 homophones / STT confusions even if character isn't in master DB
const EXTRA_HOMOPHONES: Record<string, string> = {
  他: 'tā', 她: 'tā', 它: 'tā',
  的: 'de', 得: 'de', 地: 'de',
  两: 'liǎng', 俩: 'liǎ',
  呢: 'ne', 吗: 'ma', 嘛: 'ma', 吧: 'ba', 啊: 'a',
  哪: 'nǎ', 那: 'nà',
  在: 'zài', 再: 'zài',
  做: 'zuò', 作: 'zuò', 坐: 'zuò',
  事: 'shì', 是: 'shì',
  零: 'líng', 〇: 'líng',
};

export function buildPinyinLookup(master: MasterData | null): PinyinLookup {
  const exact = new Map<string, string>();
  const toneless = new Map<string, string>();

  for (const [ch, py] of Object.entries(EXTRA_HOMOPHONES)) {
    exact.set(ch, py.toLowerCase());
    toneless.set(ch, stripPinyinTones(py));
  }

  if (master) {
    for (const entry of Object.values(master.characters)) {
      const ch = [...entry.char][0];
      if (!ch || !entry.pinyin) continue;
      const py = entry.pinyin.split(/[\s/,]+/)[0].toLowerCase();
      exact.set(ch, py);
      toneless.set(ch, stripPinyinTones(py));
    }
  }
  return { exact, toneless };
}

function charMatchCredit(targetCh: string, heardCh: string, lookup?: PinyinLookup): number {
  if (targetCh === heardCh) return 1.0;
  // STT often converts 两 <-> 二
  if ((targetCh === '两' && heardCh === '二') || (targetCh === '二' && heardCh === '两')) {
    return 0.95;
  }
  if (!lookup) return 0;
  const tExact = lookup.exact.get(targetCh);
  const hExact = lookup.exact.get(heardCh);
  if (tExact && hExact && tExact === hExact) return 0.95; // exact homophone (他/她)
  const tBase = lookup.toneless.get(targetCh);
  const hBase = lookup.toneless.get(heardCh);
  if (tBase && hBase && tBase === hBase) return 0.72; // right syllable, different tone
  return 0;
}

export interface SpeechCharDiff {
  char: string;
  status: 'exact' | 'close' | 'miss';
}

export interface SpeechScoreResult {
  scorePct: number;
  verdict: 'exact' | 'close' | 'miss';
  bestHeard: string;
  charDiff: SpeechCharDiff[];
}

/**
 * Computes optimal Needleman-Wunsch / Levenshtein alignment between target Chinese characters
 * and Web Speech API candidate transcripts, accounting for digits & homophones.
 */
export function scoreChineseSpeech(
  heardList: string[],
  targetZh: string,
  lookup?: PinyinLookup
): SpeechScoreResult {
  const targetClean = cleanZhSpeech(targetZh);
  const targetChars = [...targetClean];

  if (targetChars.length === 0) {
    return { scorePct: 100, verdict: 'exact', bestHeard: heardList[0] || '', charDiff: [] };
  }

  let bestScore = -1;
  let bestHeard = heardList[0] || '';
  let bestDiff: SpeechCharDiff[] = targetChars.map((char) => ({ char, status: 'miss' }));

  const candidates = heardList.length > 0 ? heardList : [''];

  for (const raw of candidates) {
    const heardClean = cleanZhSpeech(raw);
    const heardChars = [...heardClean];
    const m = targetChars.length;
    const n = heardChars.length;

    if (n === 0) {
      if (bestScore < 0) {
        bestScore = 0;
        bestHeard = raw;
      }
      continue;
    }

    // Fast exact/substring check
    if (heardClean === targetClean) {
      return {
        scorePct: 100,
        verdict: 'exact',
        bestHeard: raw,
        charDiff: targetChars.map((char) => ({ char, status: 'exact' })),
      };
    }

    // DP alignment maximizing match credit with mild insertion/deletion penalties
    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    const back: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0)); // 1=diag, 2=up(del), 3=left(ins)

    const GAP_DEL = -0.15;
    const GAP_INS = -0.08;

    for (let i = 1; i <= m; i++) {
      dp[i][0] = i * GAP_DEL;
      back[i][0] = 2;
    }
    for (let j = 1; j <= n; j++) {
      dp[0][j] = j * GAP_INS;
      back[0][j] = 3;
    }

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const credit = charMatchCredit(targetChars[i - 1], heardChars[j - 1], lookup);
        const diag = dp[i - 1][j - 1] + (credit > 0 ? credit : -0.25);
        const up = dp[i - 1][j] + GAP_DEL;
        const left = dp[i][j - 1] + GAP_INS;
        if (diag >= up && diag >= left) {
          dp[i][j] = diag;
          back[i][j] = 1;
        } else if (up >= left) {
          dp[i][j] = up;
          back[i][j] = 2;
        } else {
          dp[i][j] = left;
          back[i][j] = 3;
        }
      }
    }

    // Backtrack per-target-character credits
    const charCredits = new Array<number>(m).fill(0);
    let i = m;
    let j = n;
    while (i > 0 || j > 0) {
      const move = back[i][j];
      if (move === 1 && i > 0 && j > 0) {
        charCredits[i - 1] = charMatchCredit(targetChars[i - 1], heardChars[j - 1], lookup);
        i--;
        j--;
      } else if (move === 2 && i > 0) {
        charCredits[i - 1] = 0;
        i--;
      } else if (j > 0) {
        j--;
      } else {
        break;
      }
    }

    const sumCredit = charCredits.reduce((a, b) => a + b, 0);
    // Mild penalty if user spoke a much longer unrelated sentence
    const extraChars = Math.max(0, n - m - 2);
    const lengthPenalty = extraChars * 0.04;
    const normalized = Math.max(0, Math.min(1, sumCredit / m - lengthPenalty));
    const pct = Math.round(normalized * 100);

    if (pct > bestScore) {
      bestScore = pct;
      bestHeard = raw;
      bestDiff = targetChars.map((char, idx) => ({
        char,
        status: charCredits[idx] >= 0.9 ? 'exact' : charCredits[idx] >= 0.65 ? 'close' : 'miss',
      }));
    }
  }

  const finalPct = Math.max(0, Math.min(100, bestScore < 0 ? 0 : bestScore));
  const verdict: 'exact' | 'close' | 'miss' =
    finalPct >= 80 ? 'exact' : finalPct >= 50 ? 'close' : 'miss';

  return {
    scorePct: finalPct,
    verdict,
    bestHeard,
    charDiff: bestDiff,
  };
}
