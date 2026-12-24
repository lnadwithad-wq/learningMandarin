import React, { useState } from 'react';
import { Check, Copy, Eye, Mic, RotateCcw, Volume2 } from 'lucide-react';
import type {
  ExtraCheckpointReviewPage,
  ExtraErrorCorrectionPage,
  ExtraListeningReadingPage,
  ExtraSoundsWarmup,
  ExtraUnscrambleItem,
  ExtraWordsExBBlock,
} from '../../types/hsk';
import { useLearner } from '../../context/LearnerContext';
import { lookupCharByGlyph } from '../../data/hskLoader';
import { AudioTrackPlayer } from '../AudioTrackPlayer';
import { FreezeDragCloze } from '../exercises/FreezeDragCloze';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import { pickText, tr } from '../../utils/i18n';
import type { InspectorTarget } from '../TokenInspectorDrawer';

function normalizeZh(s: string): string {
  return s.replace(/[\s，。！？,.!?;；：:、\-—""''（）()]/g, '').trim();
}

function parseOptionChoice(raw: string): { key: string; text: string } {
  const trimmed = String(raw).trim();
  const mParen = trimmed.match(/^\(([a-fA-F])\)\s*(.+)$/);
  if (mParen) return { key: mParen[1].toLowerCase(), text: mParen[2].trim() };
  const mDot = trimmed.match(/^([a-fA-F])[.、\s]+(.+)$/);
  if (mDot) return { key: mDot[1].toLowerCase(), text: mDot[2].trim() };
  return { key: trimmed.toLowerCase(), text: trimmed };
}

/** 1. Sounds Warmup (HSK 1 L01 -> Phần 3 -> 听力辨音) */
export function SoundsWarmupSection({
  warmup,
  storageKey,
  lessonId,
  onDone,
}: {
  warmup: ExtraSoundsWarmup;
  storageKey: string;
  lessonId: string;
  onDone?: () => void;
}) {
  const { snapshot, setExerciseState, logAttempt, uiLang } = useLearner();
  const persisted = (snapshot.exerciseState[storageKey] as
    | {
        tones: Record<number, number>;
        sim: Record<number, string>;
        sandhi: Record<number, string>;
        checkedTones?: boolean;
        checkedSim?: boolean;
        checkedSandhi?: boolean;
      }
    | undefined) ?? { tones: {}, sim: {}, sandhi: {} };

  const tones = persisted.tones || {};
  const sim = persisted.sim || {};
  const sandhi = persisted.sandhi || {};
  const checkedTones = Boolean(persisted.checkedTones);
  const checkedSim = Boolean(persisted.checkedSim);
  const checkedSandhi = Boolean(persisted.checkedSandhi);

  const checkAllWarmupDone = (cT: boolean, cS: boolean, cSa: boolean) => {
    const needT = Boolean(warmup.tone_marks?.length);
    const needS = Boolean(warmup.similar_syllables?.length);
    const needSa = Boolean(warmup.tone_sandhi?.length);
    if ((!needT || cT) && (!needS || cS) && (!needSa || cSa)) {
      onDone?.();
    }
  };

  const toneLabels = [
    { num: 1, mark: '1 (ā)' },
    { num: 2, mark: '2 (á)' },
    { num: 3, mark: '3 (ǎ)' },
    { num: 4, mark: '4 (à)' },
  ];

  return (
    <div className="stack-lg">
      {warmup.tone_marks && warmup.tone_marks.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Nghe & chọn thanh điệu đúng', 'Listen & Choose the Right Tone')}</h3>
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => setExerciseState(storageKey, { ...persisted, tones: {}, checkedTones: false })}
              aria-label="Làm lại"
            >
              <RotateCcw size={15} />
            </button>
          </div>
          <div className="stack-sm">
            {warmup.tone_marks.map((it) => {
              const picked = tones[it.no];
              const isRight = checkedTones && picked === it.tone;
              return (
                <div
                  key={it.no}
                  className="card-flat stack-xs"
                  style={{
                    background:
                      !checkedTones ? undefined : isRight ? 'var(--word-soft)' : 'var(--rev-soft)',
                  }}
                >
                  <div className="row-between">
                    <div className="row" style={{ gap: 10 }}>
                      <strong className="zh" style={{ fontSize: 26 }}>
                        {it.zh}
                      </strong>
                      <span className="pill">{it.base}</span>
                    </div>
                    <button
                      type="button"
                      className="sm"
                      onClick={() => speakChinese(it.zh)}
                      aria-label="Nghe"
                    >
                      <Volume2 size={15} />
                    </button>
                  </div>
                  <div className="row-wrap" style={{ gap: 7 }}>
                    {toneLabels.map((tl) => {
                      const cls = !checkedTones
                        ? picked === tl.num
                          ? 'primary'
                          : ''
                        : tl.num === it.tone
                        ? 'jade'
                        : picked === tl.num
                        ? 'pink'
                        : '';
                      return (
                        <button
                          key={tl.num}
                          type="button"
                          className={`sm ${cls}`}
                          disabled={checkedTones}
                          onClick={() =>
                            setExerciseState(storageKey, {
                              ...persisted,
                              tones: { ...tones, [it.no]: tl.num },
                              checkedTones: false,
                            })
                          }
                        >
                          {tl.mark}
                        </button>
                      );
                    })}
                    {checkedTones && (
                      <span className="pill pill-char" style={{ fontSize: 13 }}>
                        {it.answer}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="primary"
              disabled={Object.keys(tones).length < warmup.tone_marks.length || checkedTones}
              onClick={() => {
                setExerciseState(storageKey, { ...persisted, checkedTones: true });
                let okCount = 0;
                for (const it of warmup.tone_marks!) {
                  const ok = tones[it.no] === it.tone;
                  if (ok) okCount++;
                  logAttempt({
                    skill: 'listening',
                    exType: 'sounds_warmup_tone',
                    lessonId,
                    itemId: `tone_${it.no}`,
                    correct: ok,
                  });
                }
                if (okCount === warmup.tone_marks!.length) playCorrect();
                else playWrong();
                checkAllWarmupDone(true, checkedSim, checkedSandhi);
              }}
            >
              <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
            </button>
          </div>
        </section>
      )}

      {warmup.similar_syllables && warmup.similar_syllables.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Nghe & phân biệt âm gần giống', 'Listen & Distinguish Similar Syllables')}</h3>
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => setExerciseState(storageKey, { ...persisted, sim: {}, checkedSim: false })}
              aria-label="Làm lại"
            >
              <RotateCcw size={15} />
            </button>
          </div>
          <div className="stack-sm">
            {warmup.similar_syllables.map((it) => {
              const picked = sim[it.no];
              const isRight = checkedSim && picked === it.answer.toLowerCase();
              return (
                <div
                  key={it.no}
                  className="card-flat row-between"
                  style={{
                    background:
                      !checkedSim ? undefined : isRight ? 'var(--word-soft)' : 'var(--rev-soft)',
                  }}
                >
                  <div className="row" style={{ gap: 10 }}>
                    <strong className="zh" style={{ fontSize: 24 }}>
                      {it.zh}
                    </strong>
                    <button
                      type="button"
                      className="ghost icon-only"
                      onClick={() => speakChinese(it.zh)}
                      aria-label="Nghe"
                    >
                      <Volume2 size={15} />
                    </button>
                  </div>
                  <div className="row-wrap" style={{ gap: 8 }}>
                    {it.options.map((rawOpt) => {
                      const opt = parseOptionChoice(rawOpt);
                      const cls = !checkedSim
                        ? picked === opt.key
                          ? 'primary'
                          : ''
                        : opt.key === it.answer.toLowerCase()
                        ? 'jade'
                        : picked === opt.key
                        ? 'pink'
                        : '';
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          className={`sm ${cls}`}
                          disabled={checkedSim}
                          onClick={() =>
                            setExerciseState(storageKey, {
                              ...persisted,
                              sim: { ...sim, [it.no]: opt.key },
                              checkedSim: false,
                            })
                          }
                        >
                          {opt.text}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="primary"
              disabled={Object.keys(sim).length < warmup.similar_syllables.length || checkedSim}
              onClick={() => {
                setExerciseState(storageKey, { ...persisted, checkedSim: true });
                let okCount = 0;
                for (const it of warmup.similar_syllables!) {
                  const ok = sim[it.no] === it.answer.toLowerCase();
                  if (ok) okCount++;
                  logAttempt({
                    skill: 'listening',
                    exType: 'sounds_warmup_syllable',
                    lessonId,
                    itemId: `sim_${it.no}`,
                    correct: ok,
                  });
                }
                if (okCount === warmup.similar_syllables!.length) playCorrect();
                else playWrong();
                checkAllWarmupDone(checkedTones, true, checkedSandhi);
              }}
            >
              <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
            </button>
          </div>
        </section>
      )}

      {warmup.tone_sandhi && warmup.tone_sandhi.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Nghe & chọn biến điệu đúng', 'Listen & Choose the Tone Sandhi')}</h3>
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => setExerciseState(storageKey, { ...persisted, sandhi: {}, checkedSandhi: false })}
              aria-label="Làm lại"
            >
              <RotateCcw size={15} />
            </button>
          </div>
          <div className="stack-sm">
            {warmup.tone_sandhi.map((it) => {
              const picked = sandhi[it.no];
              const isRight = checkedSandhi && picked === it.answer.toLowerCase();
              return (
                <div
                  key={it.no}
                  className="card-flat row-between"
                  style={{
                    background:
                      !checkedSandhi ? undefined : isRight ? 'var(--word-soft)' : 'var(--rev-soft)',
                  }}
                >
                  <div className="row" style={{ gap: 10 }}>
                    <strong className="zh" style={{ fontSize: 22 }}>
                      {it.zh}
                    </strong>
                    <button
                      type="button"
                      className="ghost icon-only"
                      onClick={() => speakChinese(it.zh)}
                      aria-label="Nghe"
                    >
                      <Volume2 size={15} />
                    </button>
                  </div>
                  <div className="row-wrap" style={{ gap: 8 }}>
                    {it.options.map((rawOpt) => {
                      const opt = parseOptionChoice(rawOpt);
                      const cls = !checkedSandhi
                        ? picked === opt.key
                          ? 'primary'
                          : ''
                        : opt.key === it.answer.toLowerCase()
                        ? 'jade'
                        : picked === opt.key
                        ? 'pink'
                        : '';
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          className={`sm ${cls}`}
                          disabled={checkedSandhi}
                          onClick={() =>
                            setExerciseState(storageKey, {
                              ...persisted,
                              sandhi: { ...sandhi, [it.no]: opt.key },
                              checkedSandhi: false,
                            })
                          }
                        >
                          {opt.text}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="primary"
              disabled={Object.keys(sandhi).length < warmup.tone_sandhi.length || checkedSandhi}
              onClick={() => {
                setExerciseState(storageKey, { ...persisted, checkedSandhi: true });
                let okCount = 0;
                for (const it of warmup.tone_sandhi!) {
                  const ok = sandhi[it.no] === it.answer.toLowerCase();
                  if (ok) okCount++;
                  logAttempt({
                    skill: 'listening',
                    exType: 'sounds_warmup_sandhi',
                    lessonId,
                    itemId: `sandhi_${it.no}`,
                    correct: ok,
                  });
                }
                if (okCount === warmup.tone_sandhi!.length) playCorrect();
                else playWrong();
                checkAllWarmupDone(checkedTones, checkedSim, true);
              }}
            >
              <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

/** 2. Extra Words Ex B (HSK 1 -> Phần 2 -> 综合练习: word_cloze OR odd_one_out) */
export function ExtraWordsExBSection({
  blocks,
  storagePrefix,
  lessonId,
  onDone,
}: {
  blocks: ExtraWordsExBBlock[];
  storagePrefix: string;
  lessonId: string;
  onDone: () => void;
}) {
  const { snapshot, setExerciseState, logAttempt, uiLang } = useLearner();

  return (
    <div className="stack-lg">
      {blocks.map((block, bIdx) => {
        if (block.type === 'odd_one_out') {
          const oddKey = `${storagePrefix}:odd_v2_${bIdx}`;
          const oddState = (snapshot.exerciseState[oddKey] as
            | { picked: Record<number, string>; checked: boolean }
            | undefined) ?? { picked: {}, checked: false };
          const pickedMap = oddState.picked || {};
          const oddChecked = Boolean(oddState.checked);
          return (
            <section key={oddKey} className="card stack-md">
              <div className="row-between">
                <div>
                  <h3>{tr(uiLang, 'Chọn từ khác loại', 'Odd One Out')}</h3>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {tr(
                      uiLang,
                      'Chọn 1 từ không cùng nhóm nghĩa với các từ còn lại',
                      'Pick the one word that does not belong to the same group'
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="ghost icon-only"
                  onClick={() => setExerciseState(oddKey, { picked: {}, checked: false })}
                  aria-label={tr(uiLang, 'Làm lại', 'Reset')}
                >
                  <RotateCcw size={15} />
                </button>
              </div>
              <div className="stack-sm">
                {block.items.map((it) => {
                  const chosen = pickedMap[it.no];
                  const isQRight = oddChecked && chosen === it.answer;
                  return (
                    <div
                      key={it.no}
                      className="card-flat stack-xs"
                      style={{
                        background: !oddChecked
                          ? undefined
                          : isQRight
                          ? 'var(--word-soft)'
                          : 'var(--rev-soft)',
                      }}
                    >
                      <div className="row-between">
                        <strong>{tr(uiLang, 'Câu', 'Q')} {it.no}</strong>
                        {oddChecked && (
                          <span className={`pill ${isQRight ? 'pill-word' : 'pill-rev'}`}>
                            {isQRight
                              ? tr(uiLang, 'Đúng', 'Correct')
                              : `${tr(uiLang, 'Đáp án', 'Answer')}: ${it.answer}`}
                          </span>
                        )}
                      </div>
                      <div className="row-wrap" style={{ gap: 8 }}>
                        {(it.items || []).map((word) => {
                          const cls = !oddChecked
                            ? chosen === word
                              ? 'primary'
                              : ''
                            : word === it.answer
                            ? 'jade'
                            : chosen === word
                            ? 'pink'
                            : '';
                          return (
                            <button
                              key={word}
                              type="button"
                              className={`zh ${cls}`}
                              style={{ fontSize: 17, padding: '7px 16px' }}
                              disabled={oddChecked}
                              onClick={() => {
                                speakChinese(word);
                                setExerciseState(oddKey, {
                                  picked: { ...pickedMap, [it.no]: word },
                                  checked: false,
                                });
                              }}
                            >
                              {word}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="primary"
                  disabled={Object.keys(pickedMap).length < block.items.length || oddChecked}
                  onClick={() => {
                    setExerciseState(oddKey, { picked: pickedMap, checked: true });
                    let okCount = 0;
                    for (const it of block.items) {
                      const ok = pickedMap[it.no] === it.answer;
                      if (ok) okCount++;
                      logAttempt({
                        skill: 'reading',
                        exType: 'odd_one_out',
                        lessonId,
                        itemId: `${oddKey}_${it.no}`,
                        correct: ok,
                      });
                    }
                    if (okCount === block.items.length) playCorrect();
                    else playWrong();
                    onDone();
                  }}
                >
                  <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
                </button>
              </div>
            </section>
          );
        }

        // word_cloze -> FreezeDragCloze!
        const opts = (block.cloze_box || []).map((w) => ({ key: w, label: w, speakText: w }));
        return (
          <FreezeDragCloze
            key={`${storagePrefix}:exb_${bIdx}`}
            storageKey={`${storagePrefix}:exb_${bIdx}`}
            title={
              blocks.length > 1
                ? tr(uiLang, `Điền từ nhanh (Phần ${bIdx + 1})`, `Quick Cloze (Part ${bIdx + 1})`)
                : tr(uiLang, 'Điền từ nhanh', 'Quick Cloze')
            }
            subtitle={tr(
              uiLang,
              'Kéo thả từ bên trên vào ô trống (bấm ô đã điền để tháo)',
              'Drag or click words above into each blank (click a filled blank to remove)'
            )}
            showKeyBadge={false}
            options={opts}
            items={block.items.map((it) => ({
              id: String(it.no),
              labelPrefix: `${it.no}.`,
              prompt: it.sentence || '',
              answer: it.answer,
            }))}
            onChecked={(results) => {
              let allOk = true;
              for (const r of results) {
                if (!r.correct) allOk = false;
                logAttempt({
                  skill: 'reading',
                  exType: 'words_ex_b',
                  lessonId,
                  itemId: `${storagePrefix}_${bIdx}_${r.id}`,
                  correct: r.correct,
                });
              }
              if (allOk) onDone();
            }}
          />
        );
      })}
    </div>
  );
}

/** 3. Grammar Error Correction (HSK 1–3 -> Phần 2 -> 语法改错) */
export function ErrorCorrectionView({
  page,
  lessonId,
  onSignal,
}: {
  page: ExtraErrorCorrectionPage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const { snapshot, setExerciseState, logAttempt, markMastery, uiLang } = useLearner();
  const stateKey = `${page.page_id}:ec`;
  const persisted = (snapshot.exerciseState[stateKey] as
    | { drafts: Record<string, string>; checked: Record<string, 'ok' | 'err'> }
    | undefined) ?? { drafts: {}, checked: {} };

  const drafts = persisted.drafts || {};
  const checked = persisted.checked || {};
  const [micKey, setMicKey] = useState<string | null>(null);

  const startMic = (id: string) => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setMicKey(id);
    rec.onresult = (ev: any) => {
      const text = ev.results?.[0]?.[0]?.transcript || '';
      if (text) {
        setExerciseState(stateKey, {
          drafts: { ...drafts, [id]: text },
          checked,
        });
      }
      setMicKey(null);
    };
    rec.onerror = () => setMicKey(null);
    rec.onend = () => setMicKey(null);
    try {
      rec.start();
    } catch {
      setMicKey(null);
    }
  };

  const checkItem = (
    idx: number,
    item: {
      no: number;
      wrong: string;
      wrong_vi?: string;
      en?: string;
      vi?: string;
      answer: string;
      accepted_answers?: string[];
    }
  ) => {
    const id = String(idx);
    const attempt = normalizeZh(drafts[id] || '');
    const acceptedList = [
      item.answer,
      ...(Array.isArray(item.accepted_answers) ? item.accepted_answers : []),
    ]
      .map((a) => normalizeZh(a))
      .filter(Boolean);
    const ok = Boolean(attempt) && acceptedList.includes(attempt);
    if (ok) {
      playCorrect();
      speakChinese(item.answer);
    } else {
      playWrong();
    }
    const nextChecked: Record<string, 'ok' | 'err'> = { ...checked, [id]: ok ? 'ok' : 'err' };
    setExerciseState(stateKey, { drafts, checked: nextChecked });
    logAttempt({
      skill: 'grammar',
      exType: 'error_correction',
      lessonId,
      itemId: `${page.page_id}_${idx}`,
      correct: ok,
    });
    if (!ok) {
      markMastery({
        itemId: `ec_${page.page_id}_${idx}`,
        kind: 'sentence',
        glyph: item.answer,
        meaning: `${tr(uiLang, 'Sửa lỗi câu', 'Fix sentence')}: ${item.wrong}`,
        lessonId,
        outcome: 'wrong',
        enrollInReview: true,
      });
    }
    if (Object.keys(nextChecked).length >= page.items.length) {
      onSignal('ec_done');
    }
  };

  return (
    <div className="stack-lg">
      <section className="card stack-md">
        <div className="row-between">
          <div>
            <h3>{tr(uiLang, 'Tìm và sửa lỗi ngữ pháp', 'Grammar Error Correction')}</h3>
            <div className="muted" style={{ fontSize: 13 }}>
              {tr(
                uiLang,
                'Viết lại câu tiếng Trung đúng ngữ pháp (có thể bấm biểu tượng chép để sửa nhanh từ câu gốc)',
                'Rewrite each sentence with correct grammar (click copy to start from the original sentence)'
              )}
            </div>
          </div>
          <button
            type="button"
            className="ghost icon-only"
            onClick={() => setExerciseState(stateKey, { drafts: {}, checked: {} })}
            aria-label={tr(uiLang, 'Làm lại', 'Reset')}
          >
            <RotateCcw size={15} />
          </button>
        </div>

        <div className="stack-sm">
          {page.items.map((item, idx) => {
            const id = String(idx);
            const val = drafts[id] || '';
            const status = checked[id];
            return (
              <div
                key={id}
                className="card-flat stack-sm"
                style={{
                  background:
                    status === 'ok'
                      ? 'var(--word-soft)'
                      : status === 'err'
                      ? 'var(--rev-soft)'
                      : undefined,
                }}
              >
                <div className="row-between">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="pill pill-rev">{tr(uiLang, 'Câu', 'Q')} {idx + 1}</span>
                    <span className="zh" style={{ fontSize: 18, fontWeight: 700, color: 'var(--rev-ink)' }}>
                      {uiLang === 'en' ? item.wrong : item.wrong_vi || item.wrong}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ghost sm"
                    title={tr(uiLang, 'Chép câu gốc vào ô nhập để sửa', 'Copy original sentence to edit')}
                    onClick={() => {
                      playPop();
                      setExerciseState(stateKey, {
                        drafts: { ...drafts, [id]: item.wrong },
                        checked: { ...checked, [id]: undefined as any },
                      });
                    }}
                  >
                    <Copy size={13} /> {tr(uiLang, 'Sửa từ câu này', 'Copy & Edit')}
                  </button>
                </div>

                {pickText(uiLang, item.vi, item.en) && (
                  <div className="muted" style={{ fontSize: 13 }}>
                    {pickText(uiLang, item.vi, item.en)}
                  </div>
                )}

                <div className="row" style={{ gap: 7 }}>
                  <input
                    type="text"
                    className="zh"
                    style={{ flex: 1, fontSize: 16.5 }}
                    placeholder={tr(uiLang, 'Gõ câu đã sửa đúng...', 'Type the corrected sentence...')}
                    value={val}
                    onChange={(e) => {
                      const nextC = { ...checked };
                      delete nextC[id];
                      setExerciseState(stateKey, {
                        drafts: { ...drafts, [id]: e.target.value },
                        checked: nextC,
                      });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && val.trim()) checkItem(idx, item);
                    }}
                  />
                  <button
                    type="button"
                    className={`icon-only ${micKey === id ? 'pink' : ''}`}
                    onClick={() => startMic(id)}
                    aria-label={tr(uiLang, 'Nói câu đúng', 'Speak sentence')}
                    title={tr(uiLang, 'Nói câu đúng', 'Speak sentence')}
                  >
                    <Mic size={15} />
                  </button>
                  <button
                    type="button"
                    className="primary sm"
                    disabled={!val.trim()}
                    onClick={() => checkItem(idx, item)}
                  >
                    <Check size={14} /> {tr(uiLang, 'Kiểm tra', 'Check')}
                  </button>
                </div>

                {status && (
                  <div className="row-between" style={{ fontSize: 13.5 }}>
                    <span style={{ fontWeight: 700 }}>
                      {status === 'ok'
                        ? tr(uiLang, 'Chính xác. ', 'Correct. ')
                        : tr(uiLang, 'Câu đúng: ', 'Correct sentence: ')}
                      <strong className="zh" style={{ fontSize: 16.5 }}>
                        {item.answer}
                      </strong>
                    </span>
                    <button
                      type="button"
                      className="ghost icon-only"
                      onClick={() => speakChinese(item.answer)}
                      aria-label="Nghe câu đúng"
                    >
                      <Volume2 size={15} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/** 4. Sentence Unscramble (Used in Phần 4 -> 造句 Step 1 AND Phần 5 -> 阶段测试) */
export function SentenceUnscrambleDeck({
  items,
  storageKey,
  lessonId,
  title,
  onAllCompleted,
}: {
  items: ExtraUnscrambleItem[];
  storageKey: string;
  lessonId: string;
  title?: string;
  onAllCompleted?: () => void;
}) {
  const { snapshot, setExerciseState, logAttempt, markMastery, uiLang } = useLearner();
  const heading = title || tr(uiLang, 'Xếp từ thành câu hoàn chỉnh', 'Unscramble Sentences');
  const persisted = (snapshot.exerciseState[storageKey] as
    | { pickedIndices: Record<number, number[]>; checked: Record<number, 'ok' | 'err'> }
    | undefined) ?? { pickedIndices: {}, checked: {} };

  const pickedMap = persisted.pickedIndices || {};
  const checkedMap = persisted.checked || {};

  const updateRow = (rowIdx: number, nextPicked: number[], clearCheck = true) => {
    const nextC = { ...checkedMap };
    if (clearCheck) delete nextC[rowIdx];
    setExerciseState(storageKey, {
      pickedIndices: { ...pickedMap, [rowIdx]: nextPicked },
      checked: nextC,
    });
  };

  const handleCheck = (rowIdx: number, item: ExtraUnscrambleItem) => {
    const indices = pickedMap[rowIdx] || [];
    const built = indices.map((i) => item.tiles[i]).join('');
    const ok = normalizeZh(built) === normalizeZh(item.answer);
    if (ok) {
      playCorrect();
      speakChinese(item.answer);
    } else {
      playWrong();
    }
    const nextC: Record<number, 'ok' | 'err'> = { ...checkedMap, [rowIdx]: ok ? 'ok' : 'err' };
    setExerciseState(storageKey, { pickedIndices: pickedMap, checked: nextC });
    logAttempt({
      skill: 'grammar',
      exType: 'sentence_unscramble',
      lessonId,
      itemId: `${storageKey}_${rowIdx}`,
      correct: ok,
    });
    if (!ok) {
      markMastery({
        itemId: `unscr_${storageKey}_${rowIdx}`,
        kind: 'sentence',
        glyph: item.answer,
        meaning: pickText(uiLang, item.vi, item.en, tr(uiLang, 'Xếp từ thành câu', 'Unscramble sentence')),
        lessonId,
        outcome: 'wrong',
        enrollInReview: true,
      });
    }
    if (Object.values(nextC).filter((v) => v === 'ok').length >= items.length) {
      onAllCompleted?.();
    }
  };

  return (
    <section className="card stack-md">
      <div className="row-between">
        <div>
          <h3>{heading}</h3>
          <div className="muted" style={{ fontSize: 13 }}>
            {tr(
              uiLang,
              'Bấm các thẻ từ theo đúng trật tự câu (bấm từ trong khung để bỏ ra)',
              'Tap word tiles in the right order (tap a placed tile to remove it)'
            )}
          </div>
        </div>
        <button
          type="button"
          className="ghost icon-only"
          onClick={() => setExerciseState(storageKey, { pickedIndices: {}, checked: {} })}
          aria-label={tr(uiLang, 'Làm lại', 'Reset')}
        >
          <RotateCcw size={15} />
        </button>
      </div>

      <div className="stack-md">
        {items.map((item, rowIdx) => {
          const picked = pickedMap[rowIdx] || [];
          const status = checkedMap[rowIdx];
          return (
            <div
              key={rowIdx}
              className="card-flat stack-sm"
              style={{
                background:
                  status === 'ok'
                    ? 'var(--word-soft)'
                    : status === 'err'
                    ? 'var(--rev-soft)'
                    : undefined,
              }}
            >
              <div className="row-between">
                <strong>{tr(uiLang, 'Câu', 'Q')} {rowIdx + 1}</strong>
                {pickText(uiLang, item.vi, item.en) && (
                  <span className="muted" style={{ fontSize: 13 }}>
                    {pickText(uiLang, item.vi, item.en)}
                  </span>
                )}
              </div>

              {/* Answer tray */}
              <div
                className="card-flat row-wrap"
                style={{
                  minHeight: 50,
                  padding: '8px 12px',
                  borderStyle: 'dashed',
                  borderColor: 'var(--ice)',
                  background: 'rgba(255, 255, 255, 0.92)',
                }}
              >
                {picked.length === 0 ? (
                  <span className="muted" style={{ fontSize: 13 }}>
                    {tr(uiLang, 'Chọn các thẻ từ bên dưới...', 'Tap word tiles below...')}
                  </span>
                ) : (
                  picked.map((tileIdx, pos) => (
                    <button
                      key={`${tileIdx}_${pos}`}
                      type="button"
                      className="zh primary sm"
                      style={{ fontSize: 17 }}
                      onClick={() => {
                        playPop();
                        updateRow(
                          rowIdx,
                          picked.filter((_, p) => p !== pos)
                        );
                      }}
                    >
                      {uiLang === 'en' ? item.tiles[tileIdx] : item.tiles_vi?.[tileIdx] || item.tiles[tileIdx]}
                    </button>
                  ))
                )}
              </div>

              {/* Tile bank (freezes used tiles!) */}
              <div className="row-wrap" style={{ gap: 7 }}>
                {item.tiles.map((tile, tileIdx) => {
                  const isUsed = picked.includes(tileIdx);
                  return (
                    <button
                      key={tileIdx}
                      type="button"
                      className={`zh cloze-bank-chip ${isUsed ? 'frozen' : ''}`}
                      disabled={isUsed}
                      style={{ fontSize: 17, padding: '6px 13px' }}
                      onClick={() => {
                        playPop();
                        updateRow(rowIdx, [...picked, tileIdx]);
                      }}
                    >
                      {uiLang === 'en' ? tile : item.tiles_vi?.[tileIdx] || tile}
                    </button>
                  );
                })}
              </div>

              <div className="row-between">
                <button
                  type="button"
                  className="ghost icon-only"
                  onClick={() => updateRow(rowIdx, [])}
                  aria-label={tr(uiLang, 'Xếp lại', 'Reset')}
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  className="primary sm"
                  disabled={picked.length === 0}
                  onClick={() => handleCheck(rowIdx, item)}
                >
                  <Check size={14} /> {tr(uiLang, 'Kiểm tra', 'Check')}
                </button>
              </div>

              {status && (
                <div className="row-between" style={{ fontSize: 13.5 }}>
                  <span style={{ fontWeight: 700 }}>
                    {status === 'ok'
                      ? tr(uiLang, 'Chính xác. ', 'Correct. ')
                      : tr(uiLang, 'Đáp án: ', 'Answer: ')}
                    <strong className="zh" style={{ fontSize: 16.5 }}>
                      {item.answer}
                    </strong>
                  </span>
                  <button
                    type="button"
                    className="ghost icon-only"
                    onClick={() => speakChinese(item.answer)}
                    aria-label="Nghe"
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** 5. Listening & Reading Stories (HSK 1–3 -> Phần 5 -> 听力短文) */
export function ListeningReadingStoryView({
  page,
  lessonId,
  onInspect,
  onSignal,
}: {
  page: ExtraListeningReadingPage;
  lessonId: string;
  onInspect: (target: InspectorTarget) => void;
  onSignal: (signal: string) => void;
}) {
  const { master, snapshot, setExerciseState, logAttempt, uiLang } = useLearner();
  const stateKey = `${page.page_id}:lr_v2`;
  const persisted = (snapshot.exerciseState[stateKey] as
    | {
        tf: Record<string, boolean>;
        mcq: Record<string, string>;
        checkedStories?: Record<number, boolean>;
      }
    | undefined) ?? { tf: {}, mcq: {}, checkedStories: {} };

  const tfAns = persisted.tf || {};
  const mcqAns = persisted.mcq || {};
  const checkedStories = persisted.checkedStories || {};
  const [openText, setOpenText] = useState<Record<number, boolean>>({});

  return (
    <div className="stack-lg">
      {page.stories.map((story, sIdx) => {
        const showText = Boolean(openText[sIdx]);
        const storyChecked = Boolean(checkedStories[sIdx]);
        const tfList = story.questions_tf ?? [];
        const mcqList = story.questions_mcq ?? [];
        const storyTotalQs = tfList.length + mcqList.length;
        const storyAnsweredQs =
          tfList.filter((q) => tfAns[`${sIdx}_tf_${q.no}`] !== undefined).length +
          mcqList.filter((q) => mcqAns[`${sIdx}_mcq_${q.no}`] !== undefined).length;
        return (
          <section key={sIdx} className="card stack-md">
            <div className="row-between">
              <div>
                <h3>
                  {page.stories.length > 1
                    ? `${tr(uiLang, 'Bài nghe', 'Audio Story')} ${sIdx + 1}: ${pickText(uiLang, story.title_vi, story.title)}`
                    : pickText(uiLang, story.title_vi, story.title)}
                </h3>
              </div>
              <button
                type="button"
                className="sm"
                onClick={() => setOpenText((p) => ({ ...p, [sIdx]: !p[sIdx] }))}
              >
                <Eye size={14} />{' '}
                {showText
                  ? tr(uiLang, 'Ẩn lời thoại', 'Hide transcript')
                  : tr(uiLang, 'Hiện lời thoại', 'Show transcript')}
              </button>
            </div>

            <AudioTrackPlayer
              src={story.audio}
              fallbackText={story.text}
              onPlayed={() => onSignal('lr_audio')}
            />

            {showText && (
              <div className="card-flat stack-xs" style={{ background: 'var(--ice-mist)' }}>
                {story.text.split('\n').map((line, lIdx) => (
                  <div key={lIdx} className="zh" style={{ fontSize: 18, lineHeight: 1.85, fontWeight: 600 }}>
                    {[...line].map((ch, cIdx) => {
                      if (!/[\u4e00-\u9fff]/.test(ch)) return <span key={cIdx}>{ch}</span>;
                      const found = master ? lookupCharByGlyph(master, ch) : null;
                      return (
                        <button
                          key={cIdx}
                          type="button"
                          className="token-btn"
                          onClick={() => {
                            if (found) onInspect({ type: 'char', id: found.char_id });
                            else speakChinese(ch);
                          }}
                        >
                          {ch}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            {/* True / False questions */}
            {tfList.length > 0 && (
              <div className="stack-sm">
                <div className="eyebrow">{tr(uiLang, 'Phán đoán Đúng / Sai', 'True or False')}</div>
                {tfList.map((q) => {
                  const qKey = `${sIdx}_tf_${q.no}`;
                  const picked = tfAns[qKey];
                  const isRight = storyChecked && picked === q.answer;
                  return (
                    <div
                      key={qKey}
                      className="card-flat row-between"
                      style={{
                        background: !storyChecked
                          ? undefined
                          : isRight
                          ? 'var(--word-soft)'
                          : 'var(--rev-soft)',
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div className="zh" style={{ fontSize: 16.5, fontWeight: 700 }}>
                          {q.no}. {q.statement}
                        </div>
                        {pickText(uiLang, q.vi, q.en) && storyChecked && (
                          <div className="muted" style={{ fontSize: 12.5 }}>
                            {pickText(uiLang, q.vi, q.en)}
                          </div>
                        )}
                      </div>
                      <div className="row" style={{ gap: 6 }}>
                        {[true, false].map((val) => {
                          const cls = !storyChecked
                            ? picked === val
                              ? 'primary'
                              : ''
                            : val === q.answer
                            ? 'jade'
                            : picked === val
                            ? 'pink'
                            : '';
                          return (
                            <button
                              key={String(val)}
                              type="button"
                              className={`sm ${cls}`}
                              disabled={storyChecked}
                              onClick={() =>
                                setExerciseState(stateKey, {
                                  ...persisted,
                                  tf: { ...tfAns, [qKey]: val },
                                })
                              }
                            >
                              {val ? tr(uiLang, 'Đúng', 'True') : tr(uiLang, 'Sai', 'False')}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Multiple choice questions */}
            {mcqList.length > 0 && (
              <div className="stack-sm">
                <div className="eyebrow">{tr(uiLang, 'Chọn đáp án đúng', 'Choose the right answer')}</div>
                {mcqList.map((q) => {
                  const qKey = `${sIdx}_mcq_${q.no}`;
                  const picked = mcqAns[qKey];
                  const isQRight = storyChecked && picked === q.answer.toLowerCase();
                  return (
                    <div
                      key={qKey}
                      className="card-flat stack-sm"
                      style={{
                        background: !storyChecked
                          ? undefined
                          : isQRight
                          ? 'var(--word-soft)'
                          : 'var(--rev-soft)',
                      }}
                    >
                      <div className="zh" style={{ fontSize: 16.5, fontWeight: 700 }}>
                        {q.no}. {q.q}
                      </div>
                      <div className="row-wrap" style={{ gap: 8 }}>
                        {q.options.map((rawOpt) => {
                          const opt = parseOptionChoice(rawOpt);
                          const isRight = opt.key === q.answer.toLowerCase();
                          const isPicked = picked === opt.key;
                          const cls = !storyChecked
                            ? isPicked
                              ? 'primary'
                              : ''
                            : isRight
                            ? 'jade'
                            : isPicked
                            ? 'pink'
                            : '';
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              className={`sm ${cls}`}
                              disabled={storyChecked}
                              onClick={() =>
                                setExerciseState(stateKey, {
                                  ...persisted,
                                  mcq: { ...mcqAns, [qKey]: opt.key },
                                })
                              }
                            >
                              <strong>{opt.key.toUpperCase()}.</strong>{' '}
                              <span className="zh">{opt.text}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {storyTotalQs > 0 && (
              <div className="row-between">
                <button
                  type="button"
                  className="ghost icon-only"
                  onClick={() => {
                    const nextTf = { ...tfAns };
                    const nextMcq = { ...mcqAns };
                    tfList.forEach((q) => delete nextTf[`${sIdx}_tf_${q.no}`]);
                    mcqList.forEach((q) => delete nextMcq[`${sIdx}_mcq_${q.no}`]);
                    setExerciseState(stateKey, {
                      tf: nextTf,
                      mcq: nextMcq,
                      checkedStories: { ...checkedStories, [sIdx]: false },
                    });
                  }}
                  aria-label={tr(uiLang, 'Làm lại', 'Reset')}
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={storyAnsweredQs < storyTotalQs || storyChecked}
                  onClick={() => {
                    const nextCheckedStories = { ...checkedStories, [sIdx]: true };
                    setExerciseState(stateKey, {
                      ...persisted,
                      checkedStories: nextCheckedStories,
                    });
                    let okCount = 0;
                    for (const q of tfList) {
                      const qKey = `${sIdx}_tf_${q.no}`;
                      const ok = tfAns[qKey] === q.answer;
                      if (ok) okCount++;
                      logAttempt({
                        skill: 'listening',
                        exType: 'listening_reading_tf',
                        lessonId,
                        itemId: qKey,
                        correct: ok,
                      });
                    }
                    for (const q of mcqList) {
                      const qKey = `${sIdx}_mcq_${q.no}`;
                      const ok = mcqAns[qKey] === q.answer.toLowerCase();
                      if (ok) okCount++;
                      logAttempt({
                        skill: 'listening',
                        exType: 'listening_reading_mcq',
                        lessonId,
                        itemId: qKey,
                        correct: ok,
                      });
                    }
                    if (okCount === storyTotalQs) playCorrect();
                    else playWrong();
                    const allStoriesChecked = page.stories.every(
                      (st, idx) =>
                        ((st.questions_tf?.length ?? 0) + (st.questions_mcq?.length ?? 0) === 0) ||
                        Boolean(nextCheckedStories[idx])
                    );
                    if (allStoriesChecked) onSignal('lr_done');
                  }}
                >
                  <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** 6. Checkpoint Review (HSK 1–3 -> Phần 5 -> 阶段测试) */
export function CheckpointReviewView({
  page,
  lessonId,
  onSignal,
}: {
  page: ExtraCheckpointReviewPage;
  lessonId: string;
  onSignal: (signal: string) => void;
}) {
  const { snapshot, setExerciseState, logAttempt, uiLang } = useLearner();
  const stateKey = `${page.page_id}:chk_v2`;
  const persisted = (snapshot.exerciseState[stateKey] as
    | {
        reply: Record<number, string>;
        read: Record<number, string>;
        checkedReply?: boolean;
        checkedRead?: boolean;
      }
    | undefined) ?? { reply: {}, read: {} };

  const replyAns = persisted.reply || {};
  const readAns = persisted.read || {};
  const checkedReply = Boolean(persisted.checkedReply);
  const checkedRead = Boolean(persisted.checkedRead);
  const cleanTitle = pickText(uiLang, page.title_vi, page.title).replace(/\s*·\s*/g, ': ');

  const checkAllChkDone = (cReply: boolean, cRead: boolean) => {
    const needReply = Boolean(page.best_reply?.length);
    const needRead = Boolean(page.reading_mcq?.length);
    if ((!needReply || cReply) && (!needRead || cRead)) {
      onSignal('chk_done');
    }
  };

  return (
    <div className="stack-lg">
      <div className="card-flat" style={{ background: 'var(--ice-soft)' }}>
        <h2 style={{ color: 'var(--ice-dark)' }}>{cleanTitle}</h2>
      </div>

      {/* Part 1: Best Reply */}
      {page.best_reply && page.best_reply.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Chọn câu trả lời phù hợp', 'Choose the Best Reply')}</h3>
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => setExerciseState(stateKey, { ...persisted, reply: {}, checkedReply: false })}
              aria-label="Làm lại"
            >
              <RotateCcw size={15} />
            </button>
          </div>
          <div className="stack-sm">
            {page.best_reply.map((q) => {
              const picked = replyAns[q.no];
              const isQRight = checkedReply && picked === q.answer.toLowerCase();
              return (
                <div
                  key={q.no}
                  className="card-flat stack-sm"
                  style={{
                    background: !checkedReply
                      ? undefined
                      : isQRight
                      ? 'var(--word-soft)'
                      : 'var(--rev-soft)',
                  }}
                >
                  <div className="row-between">
                    <div className="zh" style={{ fontSize: 17, fontWeight: 700 }}>
                      {q.no}. {q.prompt}
                    </div>
                    <button
                      type="button"
                      className="ghost icon-only"
                      onClick={() => speakChinese(q.prompt)}
                      aria-label="Nghe"
                    >
                      <Volume2 size={15} />
                    </button>
                  </div>
                  <div className="row-wrap" style={{ gap: 8 }}>
                    {q.options.map((rawOpt) => {
                      const opt = parseOptionChoice(rawOpt);
                      const isRight = opt.key === q.answer.toLowerCase();
                      const isPicked = picked === opt.key;
                      const cls = !checkedReply
                        ? isPicked
                          ? 'primary'
                          : ''
                        : isRight
                        ? 'jade'
                        : isPicked
                        ? 'pink'
                        : '';
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          className={`sm ${cls}`}
                          disabled={checkedReply}
                          onClick={() =>
                            setExerciseState(stateKey, {
                              ...persisted,
                              reply: { ...replyAns, [q.no]: opt.key },
                              checkedReply: false,
                            })
                          }
                        >
                          <strong>{opt.key.toUpperCase()}.</strong>{' '}
                          <span className="zh">{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="primary"
              disabled={Object.keys(replyAns).length < page.best_reply.length || checkedReply}
              onClick={() => {
                setExerciseState(stateKey, { ...persisted, checkedReply: true });
                let okCount = 0;
                for (const q of page.best_reply!) {
                  const ok = replyAns[q.no] === q.answer.toLowerCase();
                  if (ok) okCount++;
                  logAttempt({
                    skill: 'reading',
                    exType: 'checkpoint_best_reply',
                    lessonId,
                    itemId: `${page.review_id}_reply_${q.no}`,
                    correct: ok,
                  });
                }
                if (okCount === page.best_reply!.length) playCorrect();
                else playWrong();
                checkAllChkDone(true, checkedRead);
              }}
            >
              <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
            </button>
          </div>
        </section>
      )}

      {/* Part 2: FreezeDragCloze */}
      {page.cloze && page.cloze.length > 0 && page.cloze_box && page.cloze_box.length > 0 && (
        <FreezeDragCloze
          storageKey={`${page.page_id}:chk_cloze`}
          title={tr(uiLang, 'Điền từ vào chỗ trống', 'Fill in the Blanks')}
          subtitle={tr(
            uiLang,
            'Kéo thả từ bên trên vào ô trống (bấm ô đã điền để tháo)',
            'Drag or click words above into each blank (click a filled blank to remove)'
          )}
          showKeyBadge={false}
          options={page.cloze_box.map((w) => ({ key: w, label: w, speakText: w }))}
          items={page.cloze.map((it) => ({
            id: String(it.no),
            labelPrefix: `${it.no}.`,
            prompt: it.sentence,
            answer: it.answer,
          }))}
          onChecked={(results) => {
            for (const r of results) {
              logAttempt({
                skill: 'reading',
                exType: 'checkpoint_cloze',
                lessonId,
                itemId: `${page.review_id}_cloze_${r.id}`,
                correct: r.correct,
              });
            }
            onSignal('chk_done');
          }}
        />
      )}

      {/* Part 3: Reading MCQ */}
      {page.reading_mcq && page.reading_mcq.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Đọc hiểu đoạn ngắn', 'Short Reading Comprehension')}</h3>
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => setExerciseState(stateKey, { ...persisted, read: {}, checkedRead: false })}
              aria-label="Làm lại"
            >
              <RotateCcw size={15} />
            </button>
          </div>
          <div className="stack-sm">
            {page.reading_mcq.map((q) => {
              const picked = readAns[q.no];
              const isQRight = checkedRead && picked === q.answer.toLowerCase();
              return (
                <div
                  key={q.no}
                  className="card-flat stack-sm"
                  style={{
                    background: !checkedRead
                      ? undefined
                      : isQRight
                      ? 'var(--word-soft)'
                      : 'var(--rev-soft)',
                  }}
                >
                  <div className="zh" style={{ fontSize: 16.5, fontWeight: 700 }}>
                    {q.passage}
                  </div>
                  <div className="zh muted" style={{ fontSize: 15.5, fontWeight: 700 }}>
                    {q.no}. {q.q}
                  </div>
                  <div className="row-wrap" style={{ gap: 8 }}>
                    {q.options.map((rawOpt) => {
                      const opt = parseOptionChoice(rawOpt);
                      const isRight = opt.key === q.answer.toLowerCase();
                      const isPicked = picked === opt.key;
                      const cls = !checkedRead
                        ? isPicked
                          ? 'primary'
                          : ''
                        : isRight
                        ? 'jade'
                        : isPicked
                        ? 'pink'
                        : '';
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          className={`sm ${cls}`}
                          disabled={checkedRead}
                          onClick={() =>
                            setExerciseState(stateKey, {
                              ...persisted,
                              read: { ...readAns, [q.no]: opt.key },
                              checkedRead: false,
                            })
                          }
                        >
                          <strong>{opt.key.toUpperCase()}.</strong>{' '}
                          <span className="zh">{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="primary"
              disabled={Object.keys(readAns).length < page.reading_mcq.length || checkedRead}
              onClick={() => {
                setExerciseState(stateKey, { ...persisted, checkedRead: true });
                let okCount = 0;
                for (const q of page.reading_mcq!) {
                  const ok = readAns[q.no] === q.answer.toLowerCase();
                  if (ok) okCount++;
                  logAttempt({
                    skill: 'reading',
                    exType: 'checkpoint_reading',
                    lessonId,
                    itemId: `${page.review_id}_read_${q.no}`,
                    correct: ok,
                  });
                }
                if (okCount === page.reading_mcq!.length) playCorrect();
                else playWrong();
                checkAllChkDone(checkedReply, true);
              }}
            >
              <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
            </button>
          </div>
        </section>
      )}

      {/* Part 4: Sentence Unscramble */}
      {page.unscramble && page.unscramble.length > 0 && (
        <SentenceUnscrambleDeck
          items={page.unscramble}
          storageKey={`${page.page_id}:chk_unscr`}
          lessonId={lessonId}
          title={tr(uiLang, 'Xếp từ thành câu', 'Unscramble Sentences')}
          onAllCompleted={() => onSignal('chk_done')}
        />
      )}
    </div>
  );
}
