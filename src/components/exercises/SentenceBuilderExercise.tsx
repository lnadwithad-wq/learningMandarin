import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, Volume2 } from 'lucide-react';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import { useLearner } from '../../context/LearnerContext';
import { pickText, tr } from '../../utils/i18n';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeZh(s: string): string {
  return s.replace(/[\s，。！？,.!?;；：:、\-—]/g, '').trim();
}

/** Listen-to-Build Hanzi (Audio -> Tap scrambled tokens to reconstruct sentence) */
export function ListenBuildHanzi({
  items,
  onResult,
}: {
  items: Array<{ zh: string; tokens: string[] }>;
  onResult?: (zh: string, correct: boolean) => void;
}) {
  const { uiLang } = useLearner();
  const [idx, setIdx] = useState(0);
  const current = items[idx];

  const [tiles, setTiles] = useState<Array<{ uid: string; text: string; used: boolean }>>([]);
  const [picked, setPicked] = useState<Array<{ uid: string; text: string }>>([]);
  const [status, setStatus] = useState<null | 'ok' | 'err'>(null);

  useEffect(() => {
    if (!current) return;
    const raw = (current.tokens || []).filter((t) => !/^[，。！？,.!?、]$/.test(t));
    setTiles(shuffle(raw.map((text, i) => ({ uid: `${idx}_${i}`, text, used: false }))));
    setPicked([]);
    setStatus(null);
  }, [idx, current]);

  if (!items.length) return null;

  if (!current) {
    return (
      <div className="card surface-char stack-sm" style={{ textAlign: 'center' }}>
        <div className="eyebrow">{tr(uiLang, 'Nghe & Ghép câu chữ Hán', 'Listen & Build Sentence')}</div>
        <h3>
          <CheckCircle2 size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
          {tr(uiLang, `Đã hoàn thành tất cả ${items.length} câu!`, `Completed all ${items.length} sentences!`)}
        </h3>
        <div>
          <button type="button" className="sm" onClick={() => setIdx(0)}>
            <RotateCcw size={14} /> {tr(uiLang, 'Làm lại', 'Retry')}
          </button>
        </div>
      </div>
    );
  }

  const pickTile = (uid: string) => {
    if (status === 'ok') return;
    const tile = tiles.find((t) => t.uid === uid && !t.used);
    if (!tile) return;
    playPop();
    setTiles((prev) => prev.map((t) => (t.uid === uid ? { ...t, used: true } : t)));
    setPicked((prev) => [...prev, { uid: tile.uid, text: tile.text }]);
    setStatus(null);
  };

  const removePicked = (uid: string) => {
    if (status === 'ok') return;
    playPop();
    setPicked((prev) => prev.filter((p) => p.uid !== uid));
    setTiles((prev) => prev.map((t) => (t.uid === uid ? { ...t, used: false } : t)));
    setStatus(null);
  };

  const handleCheck = () => {
    const built = normalizeZh(picked.map((p) => p.text).join(''));
    const target = normalizeZh(current.zh);
    const ok = built === target;
    setStatus(ok ? 'ok' : 'err');
    if (ok) {
      playCorrect();
      speakChinese(current.zh);
    } else {
      playWrong();
    }
    onResult?.(current.zh, ok);
  };

  return (
    <div className="card surface-char stack-md">
      <div className="row-between">
        <div>
          <h3>{tr(uiLang, 'Nghe & ghép câu', 'Listen & Build')} ({idx + 1}/{items.length})</h3>
        </div>
        <button type="button" className="primary sm" onClick={() => speakChinese(current.zh)}>
          <Volume2 size={15} /> {tr(uiLang, 'Nghe câu', 'Listen')}
        </button>
      </div>

      {/* Assembly drop zone */}
      <div
        className="card-flat row-wrap"
        style={{
          minHeight: 64,
          padding: 12,
          background: 'rgba(255,255,255,0.9)',
          borderStyle: 'dashed',
          borderColor: 'var(--ice)',
        }}
      >
        {picked.length === 0 ? (
          <span className="muted" style={{ fontSize: 13.5 }}>
            {tr(
              uiLang,
              'Bấm “Nghe câu”, sau đó chọn các mảnh chữ Hán bên dưới theo đúng thứ tự...',
              'Click "Listen", then tap the character tiles below in the right order...'
            )}
          </span>
        ) : (
          picked.map((p) => (
            <button
              key={p.uid}
              type="button"
              className="zh primary sm"
              style={{ fontSize: 19, padding: '6px 13px' }}
              onClick={() => removePicked(p.uid)}
            >
              {p.text}
            </button>
          ))
        )}
      </div>

      {/* Scrambled tile bank */}
      <div className="row-wrap" style={{ gap: 8 }}>
        {tiles.map((t) => (
          <button
            key={t.uid}
            type="button"
            className="zh"
            disabled={t.used}
            style={{
              fontSize: 19,
              padding: '7px 14px',
              opacity: t.used ? 0.28 : 1,
            }}
            onClick={() => pickTile(t.uid)}
          >
            {t.text}
          </button>
        ))}
      </div>

      <div className="row-between">
        <button
          type="button"
          className="ghost sm"
          onClick={() => {
            setTiles((prev) => prev.map((t) => ({ ...t, used: false })));
            setPicked([]);
            setStatus(null);
          }}
        >
          <RotateCcw size={14} /> {tr(uiLang, 'Xếp lại', 'Reset')}
        </button>
        <div className="row" style={{ gap: 8 }}>
          {status !== 'ok' ? (
            <button
              type="button"
              className="primary"
              disabled={picked.length === 0}
              onClick={handleCheck}
            >
              {tr(uiLang, 'Kiểm tra', 'Check')}
            </button>
          ) : (
            <button type="button" className="jade" onClick={() => setIdx((i) => i + 1)}>
              {idx + 1 < items.length
                ? tr(uiLang, 'Câu tiếp theo →', 'Next →')
                : tr(uiLang, 'Hoàn thành', 'Finish')}
            </button>
          )}
        </div>
      </div>

      {status && (
        <div className={`feedback-banner ${status === 'ok' ? 'ok' : 'err'}`}>
          {status === 'ok' ? (
            <span>
              {tr(uiLang, 'Chính xác!', 'Correct!')} <strong className="zh" style={{ fontSize: 18 }}>{current.zh}</strong>
            </span>
          ) : (
            <span>
              {tr(uiLang, 'Chưa đúng thứ tự — nghe lại và thử điều chỉnh nhé! (Đáp án:', 'Not quite the right order — listen again and adjust! (Answer:')}{' '}
              <strong className="zh">{current.zh}</strong>)
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** Sentence Translation Prompts (Vietnamese/English -> Chinese via Tile Builder OR Keyboard) */
export function SentenceTranslationDeck({
  prompts,
  onResult,
}: {
  prompts: Array<{ vi: string; en?: string; answer_zh: string }>;
  onResult?: (answerZh: string, correct: boolean) => void;
}) {
  const { uiLang } = useLearner();
  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState<'tiles' | 'type'>('tiles');
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState<null | 'ok' | 'err'>(null);

  const current = prompts[idx];
  const charList = useMemo(() => {
    if (!current) return [];
    const chars = [...normalizeZh(current.answer_zh)];
    return shuffle(chars.map((ch, i) => ({ uid: `${idx}_${i}`, ch })));
  }, [idx, current]);

  const [usedUids, setUsedUids] = useState<string[]>([]);

  useEffect(() => {
    setUsedUids([]);
    setTyped('');
    setStatus(null);
  }, [idx]);

  if (!prompts.length) return null;
  if (!current) {
    return (
      <div className="card surface-word stack-sm" style={{ textAlign: 'center' }}>
        <div className="eyebrow">{tr(uiLang, 'Dịch câu sang tiếng Trung', 'Translate to Chinese')}</div>
        <h3>
          {tr(uiLang, `Hoàn thành tất cả ${prompts.length} câu dịch!`, `Completed all ${prompts.length} translations!`)}
        </h3>
        <div>
          <button type="button" className="sm" onClick={() => setIdx(0)}>
            <RotateCcw size={14} /> {tr(uiLang, 'Làm lại', 'Retry')}
          </button>
        </div>
      </div>
    );
  }

  const builtFromTiles = usedUids
    .map((u) => charList.find((c) => c.uid === u)?.ch ?? '')
    .join('');

  const handleCheck = () => {
    const attempt = normalizeZh(mode === 'tiles' ? builtFromTiles : typed);
    const expected = normalizeZh(current.answer_zh);
    const ok = attempt === expected;
    setStatus(ok ? 'ok' : 'err');
    if (ok) {
      playCorrect();
      speakChinese(current.answer_zh);
    } else {
      playWrong();
    }
    onResult?.(current.answer_zh, ok);
  };

  return (
    <div className="card surface-word stack-md">
      <div className="row-between">
        <div>
          <div className="eyebrow">{tr(uiLang, 'Dịch câu sang tiếng Trung', 'Translate to Chinese')}</div>
          <h3 style={{ marginTop: 2 }}>
            {tr(uiLang, 'Câu', 'Q')} {idx + 1} / {prompts.length}
          </h3>
        </div>
        <div className="segmented">
          <button
            type="button"
            className={mode === 'tiles' ? 'active' : ''}
            onClick={() => setMode('tiles')}
          >
            {tr(uiLang, 'Ghép chữ', 'Word Tiles')}
          </button>
          <button
            type="button"
            className={mode === 'type' ? 'active' : ''}
            onClick={() => setMode('type')}
          >
            {tr(uiLang, 'Gõ phím', 'Type')}
          </button>
        </div>
      </div>

      <div className="card-flat" style={{ background: 'rgba(255,255,255,0.92)' }}>
        <div style={{ fontWeight: 800, fontSize: 17 }}>{pickText(uiLang, current.vi, current.en)}</div>
      </div>

      {mode === 'tiles' ? (
        <div className="stack-sm">
          <div
            className="card-flat row-wrap"
            style={{
              minHeight: 58,
              borderStyle: 'dashed',
              borderColor: 'var(--word)',
              background: 'rgba(255,255,255,0.9)',
            }}
          >
            {usedUids.length === 0 ? (
              <span className="muted" style={{ fontSize: 13 }}>
                {tr(
                  uiLang,
                  'Chọn các chữ Hán bên dưới để ghép thành câu hoàn chỉnh...',
                  'Tap characters below to build the complete sentence...'
                )}
              </span>
            ) : (
              usedUids.map((u) => {
                const item = charList.find((c) => c.uid === u);
                if (!item) return null;
                return (
                  <button
                    key={u}
                    type="button"
                    className="zh jade sm"
                    style={{ fontSize: 19, padding: '5px 11px' }}
                    onClick={() => setUsedUids((prev) => prev.filter((x) => x !== u))}
                  >
                    {item.ch}
                  </button>
                );
              })
            )}
          </div>
          <div className="row-wrap" style={{ gap: 7 }}>
            {charList.map((c) => {
              const isUsed = usedUids.includes(c.uid);
              return (
                <button
                  key={c.uid}
                  type="button"
                  className="zh"
                  disabled={isUsed}
                  style={{ fontSize: 19, padding: '7px 12px', opacity: isUsed ? 0.25 : 1 }}
                  onClick={() => {
                    playPop();
                    setUsedUids((prev) => [...prev, c.uid]);
                    setStatus(null);
                  }}
                >
                  {c.ch}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <input
          type="text"
          className="zh"
          style={{ width: '100%', fontSize: 19 }}
          placeholder={tr(uiLang, 'Gõ câu tiếng Trung tại đây...', 'Type the Chinese sentence here...')}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setStatus(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && typed.trim()) handleCheck();
          }}
        />
      )}

      <div className="row-between">
        <button
          type="button"
          className="ghost sm"
          onClick={() => {
            setUsedUids([]);
            setTyped('');
            setStatus(null);
          }}
        >
          <RotateCcw size={14} /> {tr(uiLang, 'Xóa', 'Clear')}
        </button>
        <div className="row" style={{ gap: 8 }}>
          {status !== 'ok' ? (
            <button
              type="button"
              className="primary"
              disabled={mode === 'tiles' ? usedUids.length === 0 : !typed.trim()}
              onClick={handleCheck}
            >
              {tr(uiLang, 'Kiểm tra', 'Check')}
            </button>
          ) : (
            <button type="button" className="jade" onClick={() => setIdx((i) => i + 1)}>
              {idx + 1 < prompts.length
                ? tr(uiLang, 'Câu tiếp theo →', 'Next →')
                : tr(uiLang, 'Hoàn thành', 'Finish')}
            </button>
          )}
        </div>
      </div>

      {status && (
        <div className={`feedback-banner ${status === 'ok' ? 'ok' : 'err'}`}>
          <div className="row-between">
            <span>
              {status === 'ok'
                ? tr(uiLang, 'Chính xác! ', 'Correct! ')
                : tr(uiLang, 'Đáp án mẫu: ', 'Model answer: ')}
              <strong className="zh" style={{ fontSize: 18 }}>{current.answer_zh}</strong>
            </span>
            <button type="button" className="sm" onClick={() => speakChinese(current.answer_zh)}>
              <Volume2 size={14} /> {tr(uiLang, 'Nghe', 'Listen')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
