import React, { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck, RotateCcw, Volume2, X } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import {
  getCharMeaning,
  getCharsUsingComponent,
  getComponentMeaning,
  getVocabMeaning,
  getWordsContainingChar,
  lookupChar,
  lookupCharByGlyph,
  lookupComponent,
  lookupConfusables,
  lookupVocab,
} from '../data/hskLoader';
import { speakChinese } from '../utils/audioEngine';
import { buildCharBreakdownEn, pickText, tr } from '../utils/i18n';
import { HanziWriterBox } from './exercises/HanziWriterBox';

export type InspectorTarget =
  | { type: 'vocab'; id: string; fallbackText?: string }
  | { type: 'char'; id: string }
  | { type: 'component'; id: string };

interface TokenInspectorDrawerProps {
  target: InspectorTarget | null;
  lessonId?: string;
  onClose: () => void;
  onSelectTarget: (next: InspectorTarget) => void;
}

export function TokenInspectorDrawer({
  target,
  lessonId,
  onClose,
  onSelectTarget,
}: TokenInspectorDrawerProps) {
  const { master, toggleSaved, isSaved, markMastery, showToast, uiLang } = useLearner();
  const [showWriter, setShowWriter] = useState(false);

  useEffect(() => {
    setShowWriter(false);
  }, [target]);

  if (!target || !master) return null;

  const vocab = target.type === 'vocab' ? lookupVocab(master, target.id) : null;
  const charEntry = target.type === 'char' ? lookupChar(master, target.id) : null;
  const compEntry = target.type === 'component' ? lookupComponent(master, target.id) : null;

  const handleAddToReview = async () => {
    if (vocab) {
      await markMastery({
        itemId: vocab.word_group_id,
        kind: 'vocab',
        glyph: vocab.word,
        pinyin: vocab.pinyin,
        meaning: getVocabMeaning(vocab, uiLang),
        lessonId,
        outcome: 'wrong',
        enrollInReview: true,
      });
      showToast(tr(uiLang, `Đã đưa "${vocab.word}" vào Ôn tập`, `Added "${vocab.word}" to Review`));
    } else if (charEntry) {
      await markMastery({
        itemId: charEntry.char_id,
        kind: 'character',
        glyph: charEntry.char,
        pinyin: charEntry.pinyin,
        meaning: getCharMeaning(charEntry, uiLang),
        lessonId,
        outcome: 'wrong',
        enrollInReview: true,
      });
      showToast(tr(uiLang, `Đã đưa "${charEntry.char}" vào Ôn tập`, `Added "${charEntry.char}" to Review`));
    } else if (compEntry) {
      await markMastery({
        itemId: compEntry.component_id,
        kind: 'radical',
        glyph: compEntry.glyph,
        pinyin: compEntry.pinyin ?? undefined,
        meaning: getComponentMeaning(compEntry, uiLang),
        lessonId,
        outcome: 'wrong',
        enrollInReview: true,
      });
      showToast(tr(uiLang, `Đã đưa "${compEntry.glyph}" vào Ôn tập`, `Added "${compEntry.glyph}" to Review`));
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer-panel"
        aria-label={tr(uiLang, 'Chi tiết từ', 'Word Inspector')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between">
          <span className="pill">
            {target.type === 'vocab'
              ? tr(uiLang, 'Từ vựng', 'Vocabulary')
              : target.type === 'char'
              ? tr(uiLang, 'Chữ Hán', 'Character')
              : tr(uiLang, 'Bộ thủ', 'Radical')}
          </span>
          <button
            type="button"
            className="ghost icon-only"
            onClick={onClose}
            aria-label={tr(uiLang, 'Đóng', 'Close')}
          >
            <X size={18} />
          </button>
        </div>

        {/* VOCAB VIEW */}
        {vocab && (
          <div className="stack-md">
            <div className="card-flat stack-xs" style={{ background: 'rgba(255,255,255,0.96)' }}>
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <div className="row" style={{ gap: 8 }}>
                    <span className="zh" style={{ fontSize: 38, fontWeight: 800, lineHeight: 1.15 }}>
                      {vocab.word}
                    </span>
                    <button
                      type="button"
                      className="ghost icon-only"
                      onClick={() => speakChinese(vocab.word)}
                      title={tr(uiLang, 'Nghe phát âm', 'Listen')}
                      aria-label={tr(uiLang, 'Nghe phát âm', 'Listen')}
                    >
                      <Volume2 size={18} />
                    </button>
                  </div>
                  <div style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--ice-dark)', marginTop: 4 }}>
                    {vocab.pinyin}
                    {vocab.pinyin_spoken && (
                      <span className="pill pill-rev" style={{ marginLeft: 8, fontSize: 11.5 }}>
                        {tr(uiLang, 'Biến điệu', 'Tone sandhi')}: {vocab.pinyin_spoken}
                      </span>
                    )}
                  </div>
                  {uiLang === 'vi' && vocab.han_viet && (
                    <div className="muted" style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>
                      Hán Việt: {vocab.han_viet}
                    </div>
                  )}
                </div>

                {/* Top-right compact Save + Add to Review buttons */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <button
                    type="button"
                    className={`icon-only ${isSaved('vocab', vocab.word_group_id) ? 'jade' : ''}`}
                    title={
                      isSaved('vocab', vocab.word_group_id)
                        ? tr(uiLang, 'Đã lưu trong Bộ sưu tập', 'Saved in Collection')
                        : tr(uiLang, 'Lưu vào Bộ sưu tập', 'Save to Collection')
                    }
                    aria-label={tr(uiLang, 'Lưu vào Bộ sưu tập', 'Save to Collection')}
                    onClick={() =>
                      toggleSaved({
                        kind: 'vocab',
                        id: vocab.word_group_id,
                        title: `${vocab.word} (${vocab.pinyin})`,
                        subtitle: getVocabMeaning(vocab, uiLang),
                        lessonId,
                      })
                    }
                  >
                    {isSaved('vocab', vocab.word_group_id) ? (
                      <BookmarkCheck size={15} />
                    ) : (
                      <Bookmark size={15} />
                    )}
                  </button>
                  <button
                    type="button"
                    className="icon-only"
                    title={tr(uiLang, 'Đưa vào Ôn tập', 'Add to Review')}
                    aria-label={tr(uiLang, 'Đưa vào Ôn tập', 'Add to Review')}
                    onClick={handleAddToReview}
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>
              </div>

              <div style={{ fontSize: 15.5, fontWeight: 800, marginTop: 6 }}>
                {getVocabMeaning(vocab, uiLang)}
              </div>

              {vocab.primary_sense?.example_zh && (
                <div
                  className="card-flat stack-xs"
                  style={{ marginTop: 8, padding: 11, background: 'var(--ice-mist)' }}
                >
                  <div className="row-between">
                    <span className="zh" style={{ fontSize: 16, fontWeight: 700 }}>
                      {vocab.primary_sense.example_zh}
                    </span>
                    <button
                      type="button"
                      className="ghost icon-only"
                      style={{ width: 28, height: 28 }}
                      onClick={() => speakChinese(vocab.primary_sense!.example_zh!)}
                      aria-label={tr(uiLang, 'Nghe ví dụ', 'Listen to example')}
                    >
                      <Volume2 size={14} />
                    </button>
                  </div>
                  {vocab.primary_sense.example_pinyin && (
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      {vocab.primary_sense.example_pinyin}
                    </div>
                  )}
                  {uiLang === 'vi'
                    ? vocab.primary_sense.example_vi && (
                        <div style={{ fontSize: 13 }}>{vocab.primary_sense.example_vi}</div>
                      )
                    : vocab.primary_sense.example_en && (
                        <div style={{ fontSize: 13 }}>{vocab.primary_sense.example_en}</div>
                      )}
                </div>
              )}
            </div>

            {/* Character breakdown */}
            <div className="stack-xs">
              <div className="eyebrow">{tr(uiLang, 'Cấu tạo từng chữ Hán', 'Character Breakdown')}</div>
              <div className="row-wrap" style={{ gap: 8 }}>
                {[...vocab.word]
                  .filter((c) => /[\u4e00-\u9fff]/.test(c))
                  .map((glyph, i) => {
                    const found =
                      (vocab.char_ids?.[i] && lookupChar(master, vocab.char_ids[i])) ||
                      lookupCharByGlyph(master, glyph);
                    if (!found) return null;
                    return (
                      <button
                        key={`${found.char_id}-${i}`}
                        type="button"
                        className="card-flat"
                        style={{
                          padding: '10px 14px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          minWidth: 92,
                        }}
                        onClick={() => onSelectTarget({ type: 'char', id: found.char_id })}
                      >
                        <span className="zh" style={{ fontSize: 28, fontWeight: 800 }}>
                          {found.char}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--ice-dark)', fontWeight: 700 }}>
                          {found.pinyin}
                        </span>
                        {uiLang === 'vi' && found.han_viet && (
                          <span className="muted" style={{ fontSize: 11.5 }}>
                            Hán Việt: {found.han_viet}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
              <div className="muted" style={{ fontSize: 12, fontStyle: 'italic' }}>
                {tr(uiLang, 'Bấm vào chữ để xem bộ thủ và nét viết', 'Click a character to inspect radicals and stroke order')}
              </div>
            </div>
          </div>
        )}

        {/* CHARACTER VIEW */}
        {charEntry && (
          <div className="stack-md">
            <div className="card-flat stack-xs" style={{ background: 'rgba(255,255,255,0.96)' }}>
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <div className="row" style={{ gap: 8 }}>
                    <span className="zh" style={{ fontSize: 48, fontWeight: 800, lineHeight: 1.1 }}>
                      {charEntry.char}
                    </span>
                    <button
                      type="button"
                      className="ghost icon-only"
                      onClick={() => speakChinese(charEntry.char)}
                      title={tr(uiLang, 'Nghe phát âm', 'Listen')}
                      aria-label={tr(uiLang, 'Nghe phát âm', 'Listen')}
                    >
                      <Volume2 size={18} />
                    </button>
                  </div>
                  <div style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--ice-dark)', marginTop: 4 }}>
                    {charEntry.pinyin}
                  </div>
                  {uiLang === 'vi' && charEntry.han_viet && (
                    <div className="muted" style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>
                      Hán Việt: {charEntry.han_viet}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <button
                    type="button"
                    className={`icon-only ${isSaved('character', charEntry.char_id) ? 'jade' : ''}`}
                    title={tr(uiLang, 'Lưu vào Bộ sưu tập', 'Save to Collection')}
                    aria-label={tr(uiLang, 'Lưu vào Bộ sưu tập', 'Save to Collection')}
                    onClick={() =>
                      toggleSaved({
                        kind: 'character',
                        id: charEntry.char_id,
                        title: `${charEntry.char} (${charEntry.pinyin})`,
                        subtitle:
                          uiLang === 'vi' && charEntry.han_viet
                            ? `${charEntry.han_viet} — ${getCharMeaning(charEntry, 'vi')}`
                            : getCharMeaning(charEntry, uiLang),
                        lessonId,
                      })
                    }
                  >
                    {isSaved('character', charEntry.char_id) ? (
                      <BookmarkCheck size={15} />
                    ) : (
                      <Bookmark size={15} />
                    )}
                  </button>
                  <button
                    type="button"
                    className="icon-only"
                    title={tr(uiLang, 'Đưa vào Ôn tập', 'Add to Review')}
                    aria-label={tr(uiLang, 'Đưa vào Ôn tập', 'Add to Review')}
                    onClick={handleAddToReview}
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>
              </div>

              <div style={{ fontSize: 15.5, fontWeight: 800, marginTop: 4 }}>
                {getCharMeaning(charEntry, uiLang)}
              </div>
              {uiLang === 'vi' ? (
                <>
                  {charEntry.breakdown_vi && (
                    <p style={{ fontSize: 13.5, lineHeight: 1.55 }}>{charEntry.breakdown_vi}</p>
                  )}
                  {charEntry.mnemonic_vi && (
                    <div className="mnemonic-yellow">💡 {charEntry.mnemonic_vi}</div>
                  )}
                </>
              ) : (
                <>
                  {buildCharBreakdownEn(charEntry, master) && (
                    <p style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                      {buildCharBreakdownEn(charEntry, master)}
                    </p>
                  )}
                  {charEntry.mnemonic_en && (
                    <div className="mnemonic-yellow">💡 {charEntry.mnemonic_en}</div>
                  )}
                </>
              )}

              <div style={{ paddingTop: 4 }}>
                <button
                  type="button"
                  className={`sm ${showWriter ? 'active' : ''}`}
                  onClick={() => setShowWriter((v) => !v)}
                >
                  {showWriter
                    ? tr(uiLang, 'Ẩn bút thuận', 'Hide stroke order')
                    : tr(uiLang, 'Xem nét viết', 'Show stroke order')}
                </button>
              </div>
            </div>

            {showWriter && (
              <div className="card-flat" style={{ display: 'grid', placeItems: 'center' }}>
                <HanziWriterBox character={charEntry.char} mode="preview" size={172} />
              </div>
            )}

            {charEntry.components && charEntry.components.length > 0 && (
              <div className="stack-xs">
                <div className="eyebrow">{tr(uiLang, 'Bộ thủ & Thành phần', 'Radicals & Components')}</div>
                <div className="row-wrap" style={{ gap: 7 }}>
                  {charEntry.components.map((c, idx) => {
                    const comp = lookupComponent(master, c.component_id);
                    const compMeaning = comp ? getComponentMeaning(comp, uiLang) : '';
                    return (
                      <button
                        key={`${c.component_id}-${idx}`}
                        type="button"
                        className="sm"
                        onClick={() => onSelectTarget({ type: 'component', id: c.component_id })}
                      >
                        <span className="zh" style={{ fontSize: 18 }}>{c.glyph}</span>
                        {uiLang === 'vi' && (comp?.han_viet || c.han_viet) && (
                          <span>{comp?.han_viet || c.han_viet}</span>
                        )}
                        {compMeaning && (
                          <span className="muted" style={{ fontSize: 11.5 }}>
                            {uiLang === 'vi' ? `(${compMeaning})` : compMeaning}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(() => {
              const confs = lookupConfusables(master, charEntry.char_id).slice(0, 4);
              if (confs.length === 0) return null;
              return (
                <div className="stack-xs">
                  <div className="eyebrow">{tr(uiLang, 'Chữ dễ nhầm', 'Confusable Characters')}</div>
                  <div className="stack-xs">
                    {confs.map((cf) => {
                      const otherId = cf.item_a_id === charEntry.char_id ? cf.item_b_id : cf.item_a_id;
                      const other = lookupChar(master, otherId);
                      return (
                        <div
                          key={cf.pair_id}
                          className="card-flat"
                          style={{ padding: 10, background: 'var(--rev-soft)', fontSize: 13 }}
                        >
                          <div className="row-between">
                            <strong className="zh" style={{ fontSize: 18 }}>
                              {cf.item_a} ↔ {cf.item_b}
                            </strong>
                            {other && (
                              <button
                                type="button"
                                className="sm"
                                onClick={() => onSelectTarget({ type: 'char', id: other.char_id })}
                              >
                                {tr(uiLang, 'Xem', 'Inspect')} {other.char}
                              </button>
                            )}
                          </div>
                          {uiLang === 'vi' ? (
                            <div className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
                              {cf.note_vi}
                            </div>
                          ) : other ? (
                            <div className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
                              {other.char} ({other.pinyin}): {getCharMeaning(other, 'en')}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {(() => {
              const words = getWordsContainingChar(master, charEntry.char_id, charEntry.char).slice(0, 8);
              if (words.length === 0) return null;
              return (
                <div className="stack-xs">
                  <div className="eyebrow">
                    {tr(uiLang, `Từ chứa chữ ${charEntry.char}`, `Words containing ${charEntry.char}`)}
                  </div>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {words.map((w) => (
                      <button
                        key={w.word_group_id}
                        type="button"
                        className="sm"
                        onClick={() => onSelectTarget({ type: 'vocab', id: w.word_group_id })}
                      >
                        <span className="zh" style={{ fontSize: 16 }}>{w.word}</span>
                        <span className="muted" style={{ fontSize: 11.5 }}>{w.pinyin}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* COMPONENT / RADICAL VIEW */}
        {compEntry && (
          <div className="stack-md">
            <div className="card-flat stack-xs" style={{ background: 'var(--comp-soft)' }}>
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <div className="zh" style={{ fontSize: 52, fontWeight: 800, lineHeight: 1.1 }}>
                    {compEntry.glyph}
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 800, marginTop: 6 }}>
                    {getComponentMeaning(compEntry, uiLang)}
                  </div>
                  {uiLang === 'vi' ? (
                    <div className="muted" style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>
                      Hán Việt: {compEntry.han_viet}
                      {compEntry.pinyin ? ` (${compEntry.pinyin})` : ''}
                    </div>
                  ) : compEntry.pinyin ? (
                    <div className="muted" style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>
                      Pinyin: {compEntry.pinyin}
                    </div>
                  ) : null}
                  {compEntry.variants && (
                    <div className="pill pill-comp" style={{ marginTop: 6 }}>
                      {tr(uiLang, 'Biến thể', 'Variants')}:{' '}
                      <span className="zh" style={{ fontSize: 15 }}>{compEntry.variants}</span>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                  {compEntry.stroke_count != null && (
                    <span className="pill pill-comp">
                      {compEntry.stroke_count} {tr(uiLang, 'nét', 'strokes')}
                    </span>
                  )}
                  <button
                    type="button"
                    className="icon-only"
                    title={tr(uiLang, 'Đưa vào Ôn tập', 'Add to Review')}
                    aria-label={tr(uiLang, 'Đưa vào Ôn tập', 'Add to Review')}
                    onClick={handleAddToReview}
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>
              </div>
            </div>

            {(() => {
              const linkedChars = getCharsUsingComponent(master, compEntry.component_id).slice(0, 12);
              if (linkedChars.length === 0) return null;
              return (
                <div className="stack-xs">
                  <div className="eyebrow">
                    {tr(uiLang, `Chữ Hán chứa bộ thủ ${compEntry.glyph}`, `Characters with radical ${compEntry.glyph}`)}
                  </div>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {linkedChars.map((ch) => (
                      <button
                        key={ch.char_id}
                        type="button"
                        className="sm"
                        onClick={() => onSelectTarget({ type: 'char', id: ch.char_id })}
                      >
                        <span className="zh" style={{ fontSize: 18 }}>{ch.char}</span>
                        <span className="muted" style={{ fontSize: 11.5 }}>
                          {uiLang === 'vi' ? ch.han_viet : ch.pinyin}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </aside>
    </div>
  );
}
