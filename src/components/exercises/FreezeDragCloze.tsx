import React, { useMemo, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { useLearner } from '../../context/LearnerContext';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import { tr } from '../../utils/i18n';

export interface ClozeBankOption {
  key: string;
  label: string;
  speakText?: string;
}

export interface ClozeBankItem {
  id: string;
  labelPrefix?: string;
  prompt: string;
  sub?: string;
  answer?: string | string[];
}

interface PersistedClozeState {
  filled: Record<string, string[]>;
  checked: boolean;
}

export function FreezeDragCloze({
  storageKey,
  title,
  subtitle,
  options,
  items,
  showKeyBadge = true,
  onChecked,
}: {
  storageKey: string;
  title?: string;
  subtitle?: string;
  options: ClozeBankOption[];
  items: ClozeBankItem[];
  showKeyBadge?: boolean;
  onChecked?: (results: Array<{ id: string; correct: boolean; expected?: string[] }>) => void;
}) {
  const { snapshot, setExerciseState, uiLang } = useLearner();
  const persisted = (snapshot.exerciseState[storageKey] as PersistedClozeState | undefined) ?? {
    filled: {},
    checked: false,
  };

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);

  const filled = persisted.filled || {};
  const checked = Boolean(persisted.checked);

  const updatePersisted = (nextFilled: Record<string, string[]>, nextChecked: boolean) => {
    setExerciseState(storageKey, { filled: nextFilled, checked: nextChecked });
  };

  // Compute stock per option key: usually 1 (freeze once placed), or >1 only if expected answers reuse it
  const maxStock = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const opt of options) counts[opt.key] = 1;
    const expectedFreq: Record<string, number> = {};
    for (const item of items) {
      const exp = Array.isArray(item.answer) ? item.answer : item.answer ? [item.answer] : [];
      for (const k of exp) expectedFreq[k] = (expectedFreq[k] || 0) + 1;
    }
    for (const [k, cnt] of Object.entries(expectedFreq)) {
      if (cnt > (counts[k] || 1)) counts[k] = cnt;
    }
    return counts;
  }, [options, items]);

  const usedCount = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const arr of Object.values(filled)) {
      for (const k of arr) {
        if (k) counts[k] = (counts[k] || 0) + 1;
      }
    }
    return counts;
  }, [filled]);

  const isKeyFrozen = (k: string) => (usedCount[k] || 0) >= (maxStock[k] || 1);

  const getOptionLabel = (k: string) => options.find((o) => o.key === k)?.label ?? k;

  const placeInBlank = (itemId: string, blankIdx: number, totalBlanks: number, keyVal: string) => {
    if (keyVal && isKeyFrozen(keyVal)) return;
    playPop();
    const curArr = [...(filled[itemId] ?? Array(totalBlanks).fill(''))];
    curArr[blankIdx] = keyVal;
    const nextFilled = { ...filled, [itemId]: curArr };
    updatePersisted(nextFilled, false);
    if (keyVal && (usedCount[keyVal] || 0) + 1 >= (maxStock[keyVal] || 1)) {
      if (selectedKey === keyVal) setSelectedKey(null);
    }
  };

  const handleBlankClick = (itemId: string, blankIdx: number, totalBlanks: number) => {
    const existing = filled[itemId]?.[blankIdx];
    // Clicking a filled blank unfreezes & returns the tile to the bank
    if (existing) {
      placeInBlank(itemId, blankIdx, totalBlanks, '');
      return;
    }
    if (selectedKey && !isKeyFrozen(selectedKey)) {
      placeInBlank(itemId, blankIdx, totalBlanks, selectedKey);
    }
  };

  // Helper to evaluate whether a cloze item's filled blanks match expected answer(s)
  const isItemCorrect = (item: ClozeBankItem, userArr: string[], totalBlanks: number): boolean => {
    const exp = Array.isArray(item.answer)
      ? item.answer
      : item.answer
      ? item.answer.includes('/') && totalBlanks === 1
        ? item.answer.split('/').map((s) => s.trim()).filter(Boolean)
        : [item.answer]
      : [];
    if (exp.length === 0) return userArr.some(Boolean);
    // Single blank with multiple accepted alternatives
    if (totalBlanks === 1) {
      const filledVal = (userArr[0] || '').trim();
      return Boolean(filledVal) && exp.some((ans) => ans.trim() === filledVal);
    }
    return exp.every((ans, i) => (userArr[i] || '').trim() === ans.trim());
  };

  const handleCheck = () => {
    updatePersisted(filled, true);
    let okCount = 0;
    const results: Array<{ id: string; correct: boolean; expected?: string[] }> = [];
    for (const item of items) {
      const hasInlineBlank = /_{2,}|（\s*）|\(\s*\)/.test(item.prompt);
      const segments = hasInlineBlank
        ? item.prompt.split(/_{2,}|（\s*）|\(\s*\)/g)
        : [item.prompt, ''];
      const totalBlanks = Math.max(1, segments.length - 1);
      const exp = Array.isArray(item.answer) ? item.answer : item.answer ? [item.answer] : [];
      const userArr = filled[item.id] ?? [];
      const ok = isItemCorrect(item, userArr, totalBlanks);
      if (ok) okCount++;
      results.push({ id: item.id, correct: ok, expected: exp });
    }
    if (okCount === items.length && items.length > 0) playCorrect();
    else playWrong();
    onChecked?.(results);
  };

  const handleReset = () => {
    playPop();
    setSelectedKey(null);
    updatePersisted({}, false);
  };

  return (
    <section className="card stack-md">
      <div className="row-between">
        <div>
          {title && <h3>{title}</h3>}
          <div className="muted" style={{ fontSize: 13 }}>
            {subtitle ||
              tr(
                uiLang,
                'Kéo thả từ bên trên vào ô trống (bấm ô đã điền để tháo ra)',
                'Drag or click words above into each blank (click a filled blank to remove)'
              )}
          </div>
        </div>
        <button
          type="button"
          className="ghost icon-only"
          onClick={handleReset}
          aria-label={tr(uiLang, 'Làm lại', 'Reset')}
          title={tr(uiLang, 'Làm lại', 'Reset')}
        >
          <RotateCcw size={15} />
        </button>
      </div>

      {/* Single Shared Bank — Tiles FREEZE (turn gray) once dropped */}
      <div className="card-flat row-wrap" style={{ gap: 8 }}>
        {options.map((opt) => {
          const frozen = isKeyFrozen(opt.key);
          const active = !frozen && selectedKey === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              draggable={!frozen}
              disabled={frozen}
              onDragStart={(e) => {
                if (frozen) {
                  e.preventDefault();
                  return;
                }
                setDraggingKey(opt.key);
                e.dataTransfer.setData('text/plain', opt.key);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={() => {
                setDraggingKey(null);
                setDragOverSlot(null);
              }}
              className={`cloze-bank-chip ${active ? 'primary' : ''} ${frozen ? 'frozen' : ''}`}
              onClick={() => {
                if (frozen) return;
                playPop();
                if (opt.speakText) speakChinese(opt.speakText);
                setSelectedKey(active ? null : opt.key);
              }}
            >
              {showKeyBadge && (
                <span style={{ opacity: 0.65, fontSize: 12, fontWeight: 800 }}>{opt.key}.</span>
              )}
              <span className="zh" style={{ fontSize: 16.5 }}>
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Sentences with crisp wide Cloud-Skin blank dropzones */}
      <div className="stack-sm">
        {items.map((item, idx) => {
          const exp = Array.isArray(item.answer) ? item.answer : item.answer ? [item.answer] : [];
          const hasInlineBlank = /_{2,}|（\s*）|\(\s*\)/.test(item.prompt);
          const segments = hasInlineBlank
            ? item.prompt.split(/_{2,}|（\s*）|\(\s*\)/g)
            : [item.prompt, ''];
          const totalBlanks = Math.max(1, segments.length - 1);
          const userArr = filled[item.id] ?? [];
          const allRight = checked && isItemCorrect(item, userArr, totalBlanks);

          return (
            <div
              key={item.id}
              className="card-flat stack-xs"
              style={{
                background: checked
                  ? allRight
                    ? 'var(--word-soft)'
                    : 'var(--rev-soft)'
                  : undefined,
              }}
            >
              <div
                className="zh"
                style={{
                  fontSize: 17.5,
                  lineHeight: 2.15,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <strong style={{ fontFamily: 'var(--ui)', fontSize: 13.5, marginRight: 2 }}>
                  {item.labelPrefix || `${idx + 1}.`}
                </strong>
                {segments.map((seg, sIdx) => {
                  const slotId = `${item.id}_${sIdx}`;
                  const val = userArr[sIdx] || '';
                  const isTarget = dragOverSlot === slotId;
                  return (
                    <React.Fragment key={sIdx}>
                      {seg && <span>{seg}</span>}
                      {sIdx < segments.length - 1 && (
                        <button
                          type="button"
                          className={`blank-dropzone sm ${val ? 'filled' : ''} ${
                            isTarget ? 'drag-over' : ''
                          }`}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverSlot !== slotId) setDragOverSlot(slotId);
                          }}
                          onDragLeave={() => {
                            if (dragOverSlot === slotId) setDragOverSlot(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const dropped = e.dataTransfer.getData('text/plain') || draggingKey;
                            setDragOverSlot(null);
                            setDraggingKey(null);
                            if (dropped && !isKeyFrozen(dropped)) {
                              placeInBlank(item.id, sIdx, totalBlanks, dropped);
                            }
                          }}
                          onClick={() => handleBlankClick(item.id, sIdx, totalBlanks)}
                          title={
                            val
                              ? tr(uiLang, 'Bấm để tháo từ trả lại kho', 'Click to return word to bank')
                              : tr(uiLang, 'Thả từ vào đây', 'Drop word here')
                          }
                        >
                          {val ? (
                            <span className="zh" style={{ fontSize: 16 }}>
                              {showKeyBadge && options.some((o) => o.label.length > 6)
                                ? `${val}. ${getOptionLabel(val)}`
                                : getOptionLabel(val)}
                            </span>
                          ) : (
                            <span aria-hidden="true">&nbsp;</span>
                          )}
                        </button>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              {item.sub && (
                <div className="muted" style={{ fontSize: 13 }}>
                  {item.sub}
                </div>
              )}

              {checked && !allRight && exp.length > 0 && (
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--rev-ink)' }}>
                  {tr(uiLang, 'Đáp án', 'Answer')}:{' '}
                  <span className="zh">
                    {exp.map((k) => `${showKeyBadge ? `${k}. ` : ''}${getOptionLabel(k)}`).join(' / ')}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div>
        <button type="button" className="primary" onClick={handleCheck}>
          <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
        </button>
      </div>
    </section>
  );
}
