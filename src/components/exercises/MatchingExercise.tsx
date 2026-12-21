import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, RotateCcw, Volume2 } from 'lucide-react';
import { speakChinese } from '../../utils/audioEngine';
import { playCelebration, playPop, playScaleNote, playWrong } from '../../utils/soundEngine';
import { useLearner } from '../../context/LearnerContext';
import { tr } from '../../utils/i18n';

export interface MatchPair {
  id: string;
  leftZh: string;
  leftSub?: string;
  rightText: string;
  rightSub?: string;
  speakLeft?: boolean;
}

interface MatchingExerciseProps {
  title: string;
  subtitle?: string;
  pairs: MatchPair[];
  onAllMatched?: (hadMistake: boolean) => void;
  onPairResult?: (pairId: string, correct: boolean) => void;
}

function shuffleIds(ids: string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildShuffledOrders(ids: string[]): { leftOrder: string[]; rightOrder: string[] } {
  let leftOrder = shuffleIds(ids);
  if (ids.length > 2 && leftOrder.every((id, i) => id === ids[i])) {
    leftOrder = [...leftOrder.slice(1), leftOrder[0]];
  }
  const rightOrder = shuffleIds(ids);
  // Nudge away any accidental same-row direct match
  if (rightOrder.length > 1) {
    for (let i = 0; i < leftOrder.length; i++) {
      if (leftOrder[i] === rightOrder[i]) {
        const swapIdx = (i + 1) % rightOrder.length;
        [rightOrder[i], rightOrder[swapIdx]] = [rightOrder[swapIdx], rightOrder[i]];
      }
    }
  }
  return { leftOrder, rightOrder };
}

export function MatchingExercise({
  title,
  subtitle,
  pairs,
  onAllMatched,
  onPairResult,
}: MatchingExerciseProps) {
  const { uiLang } = useLearner();
  const pairsKey = pairs.map((p) => p.id).join('|');
  const pairMap = useMemo(() => new Map(pairs.map((p) => [p.id, p])), [pairs]);

  const [orders, setOrders] = useState<{ leftOrder: string[]; rightOrder: string[] }>(() =>
    buildShuffledOrders(pairs.map((p) => p.id))
  );
  // Maps matched pair id -> 1-based pair number (frozen in place, never moves!)
  const [matchedMap, setMatchedMap] = useState<Record<string, number>>({});
  const [selLeft, setSelLeft] = useState<string | null>(null);
  const [selRight, setSelRight] = useState<string | null>(null);
  const [wrongPair, setWrongPair] = useState<{ l: string; r: string } | null>(null);
  const [dragState, setDragState] = useState<{ side: 'left' | 'right'; id: string } | null>(null);
  const [mistakes, setMistakes] = useState(0);

  const lastKeyRef = useRef(pairsKey);
  const wrongTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (lastKeyRef.current !== pairsKey) {
      lastKeyRef.current = pairsKey;
      setOrders(buildShuffledOrders(pairs.map((p) => p.id)));
      setMatchedMap({});
      setSelLeft(null);
      setSelRight(null);
      setWrongPair(null);
      setDragState(null);
      setMistakes(0);
    }
  }, [pairsKey, pairs]);

  useEffect(() => {
    return () => {
      if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
    };
  }, []);

  const evaluate = (lId: string | null, rId: string | null) => {
    if (!lId || !rId) return;
    // Ignore already frozen cards
    if (matchedMap[lId] !== undefined || matchedMap[rId] !== undefined) {
      setSelLeft(null);
      setSelRight(null);
      return;
    }

    setSelLeft(null);
    setSelRight(null);

    if (lId === rId) {
      const prevCount = Object.keys(matchedMap).length;
      const nextNum = prevCount + 1;
      const nextMap = { ...matchedMap, [lId]: nextNum };
      setMatchedMap(nextMap);
      setWrongPair(null);
      playScaleNote(prevCount, pairs.length);
      onPairResult?.(lId, true);
      if (nextNum === pairs.length) {
        window.setTimeout(() => playCelebration(), 150);
        onAllMatched?.(mistakes > 0);
      }
    } else {
      setMistakes((m) => m + 1);
      playWrong();
      onPairResult?.(lId, false);
      setWrongPair({ l: lId, r: rId });
      if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = window.setTimeout(() => setWrongPair(null), 440);
    }
  };

  const reset = () => {
    playPop();
    setOrders(buildShuffledOrders(pairs.map((p) => p.id)));
    setMatchedMap({});
    setSelLeft(null);
    setSelRight(null);
    setWrongPair(null);
    setDragState(null);
    setMistakes(0);
  };

  const matchedCount = Object.keys(matchedMap).length;
  const allDone = pairs.length > 0 && matchedCount === pairs.length;

  return (
    <div className="card stack-md">
      <div className="row-between">
        <div>
          <h3>{title}</h3>
          {subtitle && (
            <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
              {subtitle}
            </div>
          )}
        </div>
        <button
          type="button"
          className="ghost icon-only"
          onClick={reset}
          title={tr(uiLang, 'Làm lại', 'Reset')}
          aria-label={tr(uiLang, 'Làm lại', 'Reset')}
        >
          <RotateCcw size={15} />
        </button>
      </div>

      {/* Stable equal-height rows — NEVER re-shuffles on click or parent update */}
      <div className="match-rows">
        {orders.leftOrder.map((leftId, rowIdx) => {
          const left = pairMap.get(leftId);
          const rightId = orders.rightOrder[rowIdx];
          const right = rightId ? pairMap.get(rightId) : undefined;
          if (!left) return null;

          const lPairNum = matchedMap[left.id];
          const lMatched = lPairNum !== undefined;
          const lSelected = selLeft === left.id;
          const lWrong = wrongPair?.l === left.id;

          const rPairNum = right ? matchedMap[right.id] : undefined;
          const rMatched = rPairNum !== undefined;
          const rSelected = right ? selRight === right.id : false;
          const rWrong = right ? wrongPair?.r === right.id : false;

          return (
            <div key={`row-${left.id}-${right?.id ?? rowIdx}`} className="match-row-pair">
              <button
                type="button"
                draggable={!lMatched}
                className={`option-card ${
                  lMatched ? 'matched' : lWrong ? 'incorrect' : lSelected ? 'selected' : ''
                }`}
                disabled={lMatched}
                onDragStart={(e) => {
                  if (lMatched) {
                    e.preventDefault();
                    return;
                  }
                  setDragState({ side: 'left', id: left.id });
                  e.dataTransfer.setData('text/plain', `left:${left.id}`);
                }}
                onDragOver={(e) => {
                  if (!lMatched && dragState?.side === 'right') e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const payload = e.dataTransfer.getData('text/plain');
                  const rFromDrag =
                    dragState?.side === 'right'
                      ? dragState.id
                      : payload.startsWith('right:')
                      ? payload.slice(6)
                      : null;
                  setDragState(null);
                  if (rFromDrag && !lMatched) evaluate(left.id, rFromDrag);
                }}
                onDragEnd={() => setDragState(null)}
                onClick={() => {
                  if (lMatched) return;
                  playPop();
                  if (left.speakLeft !== false && left.leftZh) {
                    speakChinese(left.leftZh);
                  }
                  if (selRight) {
                    evaluate(left.id, selRight);
                  } else {
                    setSelLeft((curr) => (curr === left.id ? null : left.id));
                  }
                }}
              >
                <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
                  <span
                    className="zh"
                    style={{ fontSize: left.leftZh.length > 6 ? 16 : 21, fontWeight: 700 }}
                  >
                    {left.leftZh}
                  </span>
                  {left.speakLeft !== false && <Volume2 size={13} style={{ opacity: 0.42 }} />}
                  {lMatched && (
                    <span className="pill pill-word" style={{ padding: '1px 7px', fontSize: 11 }}>
                      {lPairNum}
                    </span>
                  )}
                </div>
                {left.leftSub && (
                  <span className="muted" style={{ fontSize: 12, fontWeight: 700 }}>
                    {left.leftSub}
                  </span>
                )}
              </button>

              {right && (
                <button
                  type="button"
                  draggable={!rMatched}
                  className={`option-card ${
                    rMatched ? 'matched' : rWrong ? 'incorrect' : rSelected ? 'selected' : ''
                  }`}
                  disabled={rMatched}
                  onDragStart={(e) => {
                    if (rMatched) {
                      e.preventDefault();
                      return;
                    }
                    setDragState({ side: 'right', id: right.id });
                    e.dataTransfer.setData('text/plain', `right:${right.id}`);
                  }}
                  onDragOver={(e) => {
                    if (!rMatched && dragState?.side === 'left') e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const payload = e.dataTransfer.getData('text/plain');
                    const lFromDrag =
                      dragState?.side === 'left'
                        ? dragState.id
                        : payload.startsWith('left:')
                        ? payload.slice(5)
                        : null;
                    setDragState(null);
                    if (lFromDrag && !rMatched) evaluate(lFromDrag, right.id);
                  }}
                  onDragEnd={() => setDragState(null)}
                  onClick={() => {
                    if (rMatched) return;
                    playPop();
                    if (selLeft) {
                      evaluate(selLeft, right.id);
                    } else {
                      setSelRight((curr) => (curr === right.id ? null : right.id));
                    }
                  }}
                >
                  <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.4 }}>
                      {right.rightText}
                    </span>
                    {rMatched && (
                      <span className="pill pill-word" style={{ padding: '1px 7px', fontSize: 11 }}>
                        {rPairNum}
                      </span>
                    )}
                  </div>
                  {right.rightSub && (
                    <span className="muted" style={{ fontSize: 11.5 }}>
                      {right.rightSub}
                    </span>
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {allDone && (
        <div className="feedback-banner ok">
          <div className="row" style={{ gap: 8 }}>
            <CheckCircle2 size={17} />
            <strong>{tr(uiLang, 'Hoàn thành!', 'All matched!')}</strong>
          </div>
        </div>
      )}
    </div>
  );
}
