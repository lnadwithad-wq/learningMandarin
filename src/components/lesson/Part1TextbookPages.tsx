import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Languages,
  Lightbulb,
  Mic,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import type { DialogueLessonPage, ObjectivesWarmupPage } from '../../types/hsk';
import { useLearner } from '../../context/LearnerContext';
import { getVocabMeaning, lookupCast, lookupVocab } from '../../data/hskLoader';
import { AudioTrackPlayer } from '../AudioTrackPlayer';
import { MatchingExercise } from '../exercises/MatchingExercise';
import { SpeakDeckExercise } from '../exercises/SpeakDeckExercise';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playWrong } from '../../utils/soundEngine';
import { pickText, tr } from '../../utils/i18n';
import type { InspectorTarget } from '../TokenInspectorDrawer';

export function ObjectivesWarmupView({
  page,
  lessonId,
  lessonStats,
  onSignal,
}: {
  page: ObjectivesWarmupPage;
  lessonId: string;
  lessonStats?: { vocabCount: number; charCount: number; grammarCount: number };
  onSignal: (signal: string) => void;
}) {
  const { showPinyin, logAttempt, uiLang } = useLearner();

  const summarySentence = (() => {
    if (!lessonStats) return null;
    const parts: string[] = [];
    if (uiLang === 'en') {
      if (lessonStats.vocabCount > 0) parts.push(`${lessonStats.vocabCount} new words`);
      if (lessonStats.charCount > 0) parts.push(`${lessonStats.charCount} characters`);
      if (lessonStats.grammarCount > 0)
        parts.push(
          `${lessonStats.grammarCount} grammar point${lessonStats.grammarCount === 1 ? '' : 's'}`
        );
      if (parts.length === 0) return null;
      if (parts.length === 1) return `Learn ${parts[0]}.`;
      const last = parts.pop();
      return `Learn ${parts.join(', ')}, and ${last}.`;
    }
    if (lessonStats.vocabCount > 0) parts.push(`${lessonStats.vocabCount} từ mới`);
    if (lessonStats.charCount > 0) parts.push(`${lessonStats.charCount} chữ Hán`);
    if (lessonStats.grammarCount > 0) parts.push(`${lessonStats.grammarCount} điểm ngữ pháp`);
    if (parts.length === 0) return null;
    if (parts.length === 1) return `Học ${parts[0]}.`;
    const last = parts.pop();
    return `Học ${parts.join(', ')} và ${last}.`;
  })();

  return (
    <div className="stack-lg">
      <section className="card stack-md">
        <div>
          <h2 className="zh">目标</h2>
          <div className="muted" style={{ fontSize: 12 }}>
            {tr(uiLang, 'Mục tiêu bài học', 'Learning Objectives')}
          </div>
        </div>
        {summarySentence && (
          <div
            className="card-flat row"
            style={{
              background: 'var(--ice-soft)',
              borderColor: 'rgba(130, 186, 226, 0.45)',
              gap: 10,
            }}
          >
            <BookOpen size={16} style={{ color: 'var(--ice-dark)', flexShrink: 0 }} />
            <div style={{ fontWeight: 800, fontSize: 14.5, color: 'var(--ice-deep)' }}>
              {summarySentence}
            </div>
          </div>
        )}
        <div className="stack-xs">
          {page.objectives.map((obj, idx) => (
            <div key={idx} className="card-flat row" style={{ alignItems: 'flex-start', gap: 10 }}>
              <CheckCircle2 size={17} style={{ color: 'var(--word)', flexShrink: 0, marginTop: 3 }} />
              <div style={{ fontWeight: 700, fontSize: 14.8 }}>
                {pickText(uiLang, obj.vi, obj.en)}
              </div>
            </div>
          ))}
        </div>
      </section>

      {page.warm_up && page.warm_up.pairs?.length > 0 && (
        <MatchingExercise
          title={tr(uiLang, 'Khởi động', 'Warm-up')}
          subtitle={tr(uiLang, 'Ghép từ với nghĩa tiếng Việt', 'Match each word with its English meaning')}
          pairs={page.warm_up.pairs.map((p, i) => ({
            id: p.key || `wu_${i}`,
            leftZh: p.zh,
            rightText: pickText(uiLang, p.vi, p.en),
          }))}
          onAllMatched={(hadMistake) => {
            logAttempt({
              skill: 'reading',
              exType: 'R05_WARMUP',
              lessonId,
              correct: !hadMistake,
            });
            onSignal('warmup');
          }}
        />
      )}
    </div>
  );
}

export function DialogueLessonView({
  page,
  lessonId,
  pageTitle,
  onInspect,
  onSignal,
}: {
  page: DialogueLessonPage;
  lessonId: string;
  pageTitle: string;
  onInspect: (target: InspectorTarget) => void;
  onSignal: (signal: string) => void;
}) {
  const { master, snapshot, showPinyin, logAttempt, markMastery, setExerciseState, uiLang } = useLearner();
  const [showPreListening, setShowPreListening] = useState(Boolean(page.pre_listening?.length));
  const preKey = `${page.page_id}:pre_v2`;
  const preState = (snapshot.exerciseState[preKey] as
    | { answers: Record<string, string>; checked: boolean }
    | undefined) ?? { answers: {}, checked: false };
  const preAnswers = preState.answers || {};
  const preChecked = Boolean(preState.checked);
  const setPreAnswer = (qid: string, val: string) => {
    setExerciseState(preKey, { answers: { ...preAnswers, [qid]: val }, checked: false });
  };

  const gpKey = `${page.page_id}:gp_practice`;
  const gpState =
    (snapshot.exerciseState[gpKey] as
      | { drafts: Record<string, string>; checked: Record<string, 'ok' | 'err'> }
      | undefined) ?? { drafts: {}, checked: {} };
  const updateGpState = (next: { drafts: Record<string, string>; checked: Record<string, 'ok' | 'err'> }) =>
    setExerciseState(gpKey, next);

  const [listeningPrKey, setListeningPrKey] = useState<string | null>(null);
  const [lineViOpen, setLineViOpen] = useState<Record<string, boolean>>({});
  const [openGrammar, setOpenGrammar] = useState<Record<string, boolean>>({});

  if (!master) return null;

  const normalizeZh = (s: string) => s.replace(/[\s，。！？,.!?;；：:、\-—]/g, '').trim();

  const startPracticeMic = (pk: string) => {
    const w = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) return;
    const rec = new SpeechRec();
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    setListeningPrKey(pk);
    rec.onresult = (e: any) => {
      setListeningPrKey(null);
      const heard = e.results?.[0]?.[0]?.transcript || '';
      if (heard) {
        updateGpState({
          drafts: { ...gpState.drafts, [pk]: heard },
          checked: { ...gpState.checked },
        });
      }
    };
    rec.onerror = () => setListeningPrKey(null);
    rec.onend = () => setListeningPrKey(null);
    try {
      rec.start();
    } catch {
      setListeningPrKey(null);
    }
  };

  const fullDialogueZh = page.lines.map((l) => l.zh).join(' ');
  const allViOpen = page.lines.length > 0 && page.lines.every((l) => lineViOpen[l.line_id]);

  return (
    <div className="stack-lg">
      {/* Scene (Vietnamese if present, else English) */}
      <section className="card stack-xs">
        <div className="eyebrow">{tr(uiLang, 'Bối cảnh', 'Scene')}</div>
        <div className="zh" style={{ fontSize: 17, fontWeight: 700 }}>
          {page.scene.zh}
        </div>
        {pickText(uiLang, page.scene.vi, page.scene.en) && (
          <div className="muted" style={{ fontSize: 14 }}>
            {pickText(uiLang, page.scene.vi, page.scene.en)}
          </div>
        )}
      </section>

      {/* Pre-Listening Comprehension (if present) */}
      {page.pre_listening && page.pre_listening.length > 0 && (
        <section className="card stack-md">
          <div className="row-between">
            <h3>{tr(uiLang, 'Nghe hiểu trước khi đọc', 'Pre-Listening Questions')}</h3>
            <button
              type="button"
              className="ghost icon-only"
              onClick={() => setShowPreListening((v) => !v)}
              aria-label={tr(uiLang, 'Thu gọn', 'Toggle')}
            >
              {showPreListening ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>

          {showPreListening && (
            <div className="stack-sm">
              <AudioTrackPlayer
                src={page.audio_dialogue}
                fallbackText={fullDialogueZh}
                compact
                onPlayed={() => onSignal('audio_dialogue')}
              />
              {page.pre_listening.map((q, qIdx) => {
                const picked = preAnswers[q.id];
                const isQRight = preChecked && picked === q.answer;
                return (
                  <div
                    key={q.id}
                    className="card-flat stack-sm"
                    style={{
                      background: !preChecked
                        ? undefined
                        : isQRight
                        ? 'var(--word-soft)'
                        : 'var(--rev-soft)',
                    }}
                  >
                    <div className="zh" style={{ fontSize: 16.5, fontWeight: 700 }}>
                      {qIdx + 1}. {q.question_zh}
                    </div>
                    <div className="row-wrap" style={{ gap: 8 }}>
                      {q.options.map((opt) => {
                        const isPicked = picked === opt.key;
                        const isRight = opt.key === q.answer;
                        const cls = !preChecked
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
                            disabled={preChecked}
                            onClick={() => setPreAnswer(q.id, opt.key)}
                          >
                            <strong>{opt.key}.</strong>
                            <span className="zh" style={{ fontSize: 15.5 }}>{opt.zh}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className="row-between">
                <button
                  type="button"
                  className="ghost icon-only"
                  onClick={() => setExerciseState(preKey, { answers: {}, checked: false })}
                  aria-label={tr(uiLang, 'Làm lại', 'Reset')}
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={Object.keys(preAnswers).length < page.pre_listening.length || preChecked}
                  onClick={() => {
                    setExerciseState(preKey, { answers: preAnswers, checked: true });
                    let okCount = 0;
                    for (const q of page.pre_listening!) {
                      const ok = preAnswers[q.id] === q.answer;
                      if (ok) okCount++;
                      logAttempt({
                        skill: 'listening',
                        exType: 'pre_listening',
                        lessonId,
                        itemId: q.id,
                        correct: ok,
                      });
                    }
                    if (okCount === page.pre_listening!.length) playCorrect();
                    else playWrong();
                    onSignal('pre_listening');
                  }}
                >
                  <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Zalo / Messenger Style Interactive Dialogue with Audio right inside */}
      <section className="card stack-md">
        <div className="row-between">
          <h3 className="zh">{pageTitle}</h3>
          <button
            type="button"
            className={`sm ${allViOpen ? 'primary' : 'ghost'}`}
            onClick={() => {
              const next: Record<string, boolean> = {};
              page.lines.forEach((l) => (next[l.line_id] = !allViOpen));
              setLineViOpen(next);
            }}
            title={tr(uiLang, 'Hiện/ẩn bản dịch', 'Show/hide translation')}
          >
            <Languages size={14} /> {tr(uiLang, 'Dịch', 'Translate')}
          </button>
        </div>

        <AudioTrackPlayer
          src={page.audio_dialogue}
          fallbackText={fullDialogueZh}
          onPlayed={() => onSignal('audio_dialogue')}
        />

        {showPinyin && !page.lines.some((l) => Boolean(l.pinyin?.trim())) && (
          <div className="hsk3-no-pinyin-note">
            {tr(uiLang, 'HSK 3 rồi, đọc chữ hoặc nghe đi!', "It's HSK 3 — read the characters or listen!")}
          </div>
        )}

        <div className="stack-md">
          {page.lines.map((line) => {
            const speaker = lookupCast(master, line.speaker_id);
            const showLineVi = Boolean(lineViOpen[line.line_id]);

            return (
              <div key={line.line_id} className="chat-row">
                <div className="chat-avatar" style={{ background: speaker.color }}>
                  {speaker.emoji}
                </div>

                <div className="chat-content">
                  {/* Chinese speaker name OUTSIDE bubble (Zalo / Messenger style) */}
                  <div className="chat-sender">{speaker.short_zh}</div>

                  <div className="chat-bubble">
                    <div className="chat-line-wrap">
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline' }}>
                        {line.tokens.map((tok, tIdx) => {
                          const charId = (tok as { char_id?: string | null }).char_id;
                          if (tok.ref_id) {
                            return (
                              <button
                                key={`${line.line_id}-${tIdx}`}
                                type="button"
                                className="token-btn"
                                onClick={() => {
                                  speakChinese(tok.text);
                                  const v = lookupVocab(master, tok.ref_id);
                                  if (v) {
                                    markMastery({
                                      itemId: v.word_group_id,
                                      kind: 'vocab',
                                      glyph: v.word,
                                      pinyin: v.pinyin,
                                      meaning: getVocabMeaning(v, uiLang),
                                      lessonId,
                                      outcome: 'encounter',
                                    });
                                  }
                                  onInspect({ type: 'vocab', id: tok.ref_id!, fallbackText: tok.text });
                                }}
                              >
                                {tok.text}
                              </button>
                            );
                          }
                          if (charId) {
                            return (
                              <button
                                key={`${line.line_id}-${tIdx}`}
                                type="button"
                                className="token-btn"
                                onClick={() => {
                                  speakChinese(tok.text);
                                  onInspect({ type: 'char', id: charId });
                                }}
                              >
                                {tok.text}
                              </button>
                            );
                          }
                          return (
                            <span key={`${line.line_id}-${tIdx}`} className="token-plain">
                              {tok.text}
                            </span>
                          );
                        })}
                      </div>

                      <div className="row" style={{ gap: 2, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="ghost icon-only"
                          style={{ width: 28, height: 28 }}
                          onClick={() =>
                            setLineViOpen((p) => ({ ...p, [line.line_id]: !p[line.line_id] }))
                          }
                          title={tr(uiLang, 'Dịch tiếng Việt', 'Translate')}
                          aria-label={tr(uiLang, 'Dịch tiếng Việt', 'Translate')}
                        >
                          <Languages size={14} />
                        </button>
                        <button
                          type="button"
                          className="ghost icon-only"
                          style={{ width: 28, height: 28 }}
                          onClick={() => speakChinese(line.zh)}
                          title={tr(uiLang, 'Nghe câu', 'Listen')}
                          aria-label={tr(uiLang, 'Nghe câu', 'Listen')}
                        >
                          <Volume2 size={14} />
                        </button>
                      </div>
                    </div>

                    {showPinyin && (
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ice-dark)' }}>
                        {line.pinyin}
                      </div>
                    )}
                    {showLineVi && (
                      <div className="muted" style={{ fontSize: 13.8 }}>
                        {pickText(uiLang, line.vi, line.en)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* New Words + Interactive Speaking Practice */}
      {page.new_vocab_ids && page.new_vocab_ids.length > 0 && (() => {
        const resolvedVocab = page.new_vocab_ids
          .map((vid) => lookupVocab(master, vid))
          .filter((v): v is NonNullable<typeof v> => Boolean(v));
        if (resolvedVocab.length === 0) return null;
        return (
          <section className="card stack-md">
            <div className="row-between">
              <h3>{tr(uiLang, 'Từ mới', 'New Words')}</h3>
              <span className="pill">
                {resolvedVocab.length} {tr(uiLang, 'từ', 'words')}
              </span>
            </div>

            {page.audio_vocab && (
              <AudioTrackPlayer src={page.audio_vocab} compact />
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
                gap: 10,
              }}
            >
              {resolvedVocab.map((v) => (
                <div
                  key={v.word_group_id}
                  className="card-flat stack-xs"
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    speakChinese(v.word);
                    markMastery({
                      itemId: v.word_group_id,
                      kind: 'vocab',
                      glyph: v.word,
                      pinyin: v.pinyin,
                      meaning: getVocabMeaning(v, uiLang),
                      lessonId,
                      outcome: 'encounter',
                    });
                    onInspect({ type: 'vocab', id: v.word_group_id });
                  }}
                >
                  <div className="row-between">
                    <span className="zh" style={{ fontSize: 21, fontWeight: 800 }}>
                      {v.word}
                    </span>
                    <Volume2 size={14} style={{ color: 'var(--muted)' }} />
                  </div>
                  {showPinyin && (
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ice-dark)' }}>
                      {v.pinyin}
                      {v.pinyin_spoken ? ` → ${v.pinyin_spoken}` : ''}
                    </div>
                  )}
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>{getVocabMeaning(v, uiLang)}</div>
                  {uiLang === 'vi' && v.han_viet && (
                    <div className="muted" style={{ fontSize: 11.5 }}>
                      Hán Việt: {v.han_viet}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="stack-xs" style={{ paddingTop: 8, borderTop: '1px solid var(--divider)' }}>
              <div className="eyebrow">
                {tr(uiLang, 'Luyện nói từ mới (nói hết các từ để hoàn thành)', 'Speak New Words (complete all words)')}
              </div>
              <SpeakDeckExercise
                items={resolvedVocab.map((v) => ({
                  zh: v.word,
                  pinyin: v.pinyin,
                  vi: getVocabMeaning(v, 'vi'),
                  en: getVocabMeaning(v, 'en'),
                }))}
                showPinyinGlobal={showPinyin}
                lessonId={lessonId}
                onRate={(item, rating) => {
                  logAttempt({
                    skill: 'speaking',
                    exType: 'W_SPEAK_NEW_VOCAB',
                    lessonId,
                    itemId: item.zh,
                    correct: rating !== 'again',
                  });
                }}
                onFinishDeck={() => onSignal('audio_vocab')}
              />
            </div>
          </section>
        );
      })()}

      {/* Xiaoyu Tips (colon instead of dot) */}
      {page.tips && page.tips.length > 0 && (
        <section className="stack-sm">
          {page.tips.map((tip, i) => {
            const tipTitle = pickText(uiLang, tip.title, tip.title_en).replace(/\s*·\s*/g, ': ');
            const tipBody = pickText(uiLang, tip.vi, tip.en);
            if (!tipTitle && !tipBody && !tip.zh) return null;
            return (
              <div key={i} className="card surface-char stack-xs">
                {tipTitle && (
                  <div className="row" style={{ gap: 7, color: 'var(--ice-deep)' }}>
                    <Lightbulb size={16} />
                    <strong>{tipTitle}</strong>
                  </div>
                )}
                {tip.zh && (
                  <div className="zh" style={{ fontSize: 15, fontWeight: 700 }}>
                    {tip.zh}
                  </div>
                )}
                {tipBody && <div style={{ fontSize: 14 }}>{tipBody}</div>}
              </div>
            );
          })}
        </section>
      )}

      {/* Quick Sentence Match (auto-completes dialogue page) */}
      {page.sentence_match && page.sentence_match.pairs?.length > 0 && (
        <MatchingExercise
          title={tr(uiLang, 'Kiểm tra nhanh', 'Quick Check')}
          subtitle={tr(uiLang, 'Ghép câu hội thoại với nghĩa tiếng Việt', 'Match each dialogue sentence with its meaning')}
          pairs={page.sentence_match.pairs.map((p, idx) => ({
            id: `sm_${idx}`,
            leftZh: p.zh,
            rightText: pickText(uiLang, p.vi, p.en),
          }))}
          onAllMatched={(hadMistake) => {
            logAttempt({
              skill: 'reading',
              exType: 'R05_SENTENCE',
              lessonId,
              correct: !hadMistake,
            });
            onSignal('match');
          }}
        />
      )}

      {/* Grammar Cards */}
      {page.grammar_points && page.grammar_points.length > 0 && (
        <section className="stack-sm">
          {page.grammar_points.map((gp, gpIdx) => {
            const gKey = gp.grammar_id || `gp_${gpIdx}`;
            const isOpen = openGrammar[gKey] ?? true;
            return (
              <div key={gKey} className="card stack-sm">
                <div
                  className="row-between"
                  style={{ cursor: 'pointer' }}
                  onClick={() => setOpenGrammar((p) => ({ ...p, [gKey]: !isOpen }))}
                >
                  <div className="row" style={{ gap: 8 }}>
                    <BookOpen size={16} style={{ color: 'var(--ice-dark)' }} />
                    <div>
                      <div className="zh" style={{ fontWeight: 800, fontSize: 17, color: 'var(--ink-deep)' }}>
                        {gp.title_zh}
                      </div>
                      {pickText(uiLang, gp.title_vi, gp.title_en) && (
                        <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--ice-dark)', marginTop: 1 }}>
                          {pickText(uiLang, gp.title_vi, gp.title_en)}
                        </div>
                      )}
                    </div>
                  </div>
                  {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </div>

                {isOpen && (
                  <div className="stack-sm" style={{ paddingTop: 4 }}>
                    {pickText(uiLang, gp.explanation_vi, gp.explanation_en) && (
                      <div className="grammar-explain-box">
                        <p style={{ fontSize: 14.2, lineHeight: 1.65, margin: 0 }}>
                          {pickText(uiLang, gp.explanation_vi, gp.explanation_en)}
                        </p>
                      </div>
                    )}

                    {gp.sub_points && gp.sub_points.length > 0 && (
                      <div className="stack-xs">
                        {gp.sub_points.map((sp, i) => (
                          <div key={i} className="card-flat" style={{ padding: '9px 12px', fontSize: 13.5 }}>
                            {typeof sp === 'string'
                              ? sp
                              : [sp.title, sp.zh, pickText(uiLang, sp.vi, sp.en), sp.note].filter(Boolean).join(' — ')}
                          </div>
                        ))}
                      </div>
                    )}

                    {gp.read_aloud && gp.read_aloud.length > 0 && (
                      <div className="stack-xs">
                        {gp.read_aloud.map((ex, i) => (
                          <div key={i} className="grammar-example-row">
                            <div>
                              <div className="zh" style={{ fontSize: 17, fontWeight: 700 }}>
                                {ex.zh}
                              </div>
                              {showPinyin && ex.pinyin && (
                                <div style={{ fontSize: 12.5, color: 'var(--ice-dark)', fontWeight: 700 }}>
                                  {ex.pinyin}
                                </div>
                              )}
                              {pickText(uiLang, ex.vi, ex.en) && (
                                <div className="muted" style={{ fontSize: 13 }}>
                                  {pickText(uiLang, ex.vi, ex.en)}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              className="ghost icon-only"
                              onClick={() => {
                                speakChinese(ex.zh);
                                markMastery({
                                  itemId: gKey,
                                  kind: 'grammar',
                                  glyph: gp.title_zh,
                                  meaning:
                                    pickText(uiLang, gp.title_vi, gp.title_en) ||
                                    pickText(uiLang, gp.explanation_vi, gp.explanation_en),
                                  lessonId,
                                  outcome: 'pass',
                                });
                              }}
                              aria-label={tr(uiLang, 'Nghe ví dụ', 'Listen to example')}
                            >
                              <Volume2 size={15} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {Array.isArray((gp as any).practice) && (gp as any).practice.length > 0 && (
                      <div className="stack-xs" style={{ marginTop: 6 }}>
                        <div className="eyebrow">
                          {tr(
                            uiLang,
                            'Luyện nhanh mẫu câu (Gõ hoặc nói rồi kiểm tra)',
                            'Quick Pattern Practice (Type or speak, then check)'
                          )}
                        </div>
                        {(gp as any).practice.map(
                          (pr: { a?: string; b?: string; sample?: string }, pIdx: number) => {
                            const pk = `${gKey}_pr_${pIdx}`;
                            const draft = gpState.drafts[pk] || '';
                            const status = gpState.checked[pk];
                            const isMicOn = listeningPrKey === pk;

                            const checkOne = () => {
                              const cleanDraft = normalizeZh(draft);
                              const cleanSample = normalizeZh(pr.sample || '');
                              const draftHanzi = [...cleanDraft].filter((c) => /[\u4e00-\u9fff]/.test(c));
                              const sampleHanzi = [...cleanSample].filter((c) => /[\u4e00-\u9fff]/.test(c));
                              const patternHanzi = [...normalizeZh(gp.title_zh || '')].filter((c) =>
                                /[\u4e00-\u9fff]/.test(c)
                              );
                              const hasEnoughHanzi =
                                draftHanzi.length >= 1 &&
                                draftHanzi.length / Math.max(1, [...cleanDraft].length) >= 0.5;
                              const sharedWithSample = sampleHanzi.filter((c) =>
                                draftHanzi.includes(c)
                              ).length;
                              const matchesPattern =
                                patternHanzi.length > 0 &&
                                patternHanzi.some((c) => draftHanzi.includes(c));
                              const ok =
                                hasEnoughHanzi &&
                                (!cleanSample ||
                                  cleanDraft.includes(cleanSample) ||
                                  cleanSample.includes(cleanDraft) ||
                                  (sampleHanzi.length > 0 &&
                                    sharedWithSample / sampleHanzi.length >= 0.4) ||
                                  (matchesPattern && draftHanzi.length >= Math.max(2, sampleHanzi.length - 1)));
                              if (ok) playCorrect();
                              else playWrong();
                              const nextChecked: Record<string, 'ok' | 'err'> = {
                                ...gpState.checked,
                                [pk]: ok ? 'ok' : 'err',
                              };
                              updateGpState({
                                drafts: gpState.drafts,
                                checked: nextChecked,
                              });
                              logAttempt({
                                skill: 'grammar',
                                exType: 'grammar_practice',
                                lessonId,
                                itemId: pk,
                                correct: ok,
                              });
                              const allPracticeKeys = page.grammar_points.flatMap((g, gi) => {
                                const k = g.grammar_id || `${page.page_id}_gp_${gi}`;
                                const list = Array.isArray((g as any).practice) ? (g as any).practice : [];
                                return list.map((_: unknown, idx: number) => `${k}_pr_${idx}`);
                              });
                              if (
                                allPracticeKeys.length > 0 &&
                                allPracticeKeys.every((k) => nextChecked[k] === 'ok')
                              ) {
                                onSignal('grammar_practice');
                              }
                            };

                            return (
                              <div
                                key={pk}
                                className="card-flat stack-xs"
                                style={{
                                  background:
                                    status === 'ok'
                                      ? 'var(--word-soft)'
                                      : status === 'err'
                                      ? 'var(--rev-soft)'
                                      : undefined,
                                }}
                              >
                                {pr.a && (
                                  <div className="zh" style={{ fontSize: 15.5, fontWeight: 700 }}>
                                    A：{pr.a}
                                  </div>
                                )}
                                {pr.b && (
                                  <div className="zh" style={{ fontSize: 15.5, fontWeight: 700 }}>
                                    B：{pr.b}
                                  </div>
                                )}
                                <div className="row" style={{ gap: 6 }}>
                                  <input
                                    type="text"
                                    className="zh"
                                    style={{ flex: 1, fontSize: 15.5 }}
                                    placeholder={tr(
                                      uiLang,
                                      'Gõ phần cần điền hoặc bấm micro để nói...',
                                      'Type the missing part or click the mic to speak...'
                                    )}
                                    value={draft}
                                    onChange={(e) =>
                                      updateGpState({
                                        drafts: { ...gpState.drafts, [pk]: e.target.value },
                                        checked: gpState.checked,
                                      })
                                    }
                                  />
                                  <button
                                    type="button"
                                    className={`icon-only ${isMicOn ? 'pink' : ''}`}
                                    onClick={() => startPracticeMic(pk)}
                                    title={tr(uiLang, 'Nói tiếng Trung', 'Speak Chinese')}
                                    aria-label={tr(uiLang, 'Nói tiếng Trung', 'Speak Chinese')}
                                  >
                                    <Mic size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    className="primary sm"
                                    disabled={!draft.trim()}
                                    onClick={checkOne}
                                  >
                                    <Check size={14} /> {tr(uiLang, 'Kiểm tra', 'Check')}
                                  </button>
                                </div>
                                {status && pr.sample && (
                                  <div className="row-between" style={{ fontSize: 13 }}>
                                    <span style={{ fontWeight: 700 }}>
                                      {status === 'ok'
                                        ? tr(uiLang, 'Chuẩn rồi. ', 'Spot on. ')
                                        : tr(uiLang, 'Gợi ý: ', 'Model: ')}
                                      <strong className="zh" style={{ fontSize: 15 }}>
                                        {pr.sample}
                                      </strong>
                                    </span>
                                    <button
                                      type="button"
                                      className="ghost icon-only"
                                      onClick={() => speakChinese(pr.sample!)}
                                      aria-label={tr(uiLang, 'Nghe mẫu', 'Listen to model')}
                                    >
                                      <Volume2 size={14} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          }
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
