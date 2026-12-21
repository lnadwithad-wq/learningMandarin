import React, { useMemo, useState } from 'react';
import { Check, RotateCcw, Volume2 } from 'lucide-react';
import { useLearner } from '../../context/LearnerContext';
import { speakChinese } from '../../utils/audioEngine';
import { playCorrect, playPop, playWrong } from '../../utils/soundEngine';
import { tr } from '../../utils/i18n';

export type RadicalPos = 'left' | 'right' | 'top' | 'bottom' | 'bottom-left' | 'top-left';

// Exact missing-radical layout for every HSK 2 & Mock Test assembly target character
const TARGET_LAYOUT: Record<string, { part: string; pos: RadicalPos }> = {
  懂: { part: '董', pos: 'left' },
  给: { part: '合', pos: 'left' },
  次: { part: '欠', pos: 'left' },
  远: { part: '元', pos: 'bottom-left' },
  教: { part: '孝', pos: 'right' },
  别: { part: '另', pos: 'right' },
  送: { part: '关', pos: 'bottom-left' },
  洗: { part: '先', pos: 'left' },
  完: { part: '元', pos: 'top' },
  进: { part: '井', pos: 'bottom-left' },
  裤: { part: '库', pos: 'left' },
  红: { part: '工', pos: 'left' },
  等: { part: '寺', pos: 'top' },
  奶: { part: '乃', pos: 'left' },
  准: { part: '隹', pos: 'left' },
  快: { part: '夬', pos: 'left' },
  过: { part: '寸', pos: 'bottom-left' },
  服: { part: '𠬝', pos: 'left' },
  往: { part: '主', pos: 'left' },
  跑: { part: '包', pos: 'left' },
  球: { part: '求', pos: 'left' },
  然: { part: '肰', pos: 'bottom' },
  花: { part: '化', pos: 'top' },
  饭: { part: '反', pos: 'left' },
  路: { part: '各', pos: 'left' },
  样: { part: '羊', pos: 'left' },
  旁: { part: '立冖', pos: 'bottom' },
  错: { part: '昔', pos: 'left' },
  题: { part: '页', pos: 'bottom-left' },
  笑: { part: '夭', pos: 'top' },
  疼: { part: '冬', pos: 'top-left' },
  经: { part: '巠', pos: 'left' },
  药: { part: '约', pos: 'top' },
  阴: { part: '月', pos: 'left' },
  楼: { part: '娄', pos: 'left' },
  时: { part: '寸', pos: 'left' },
  笔: { part: '毛', pos: 'top' },
  那: { part: '𠕁', pos: 'right' },
  诉: { part: '斥', pos: 'left' },
  位: { part: '立', pos: 'left' },
  睛: { part: '青', pos: 'left' },
  跳: { part: '兆', pos: 'left' },
  票: { part: '示', pos: 'top' },
  机: { part: '几', pos: 'left' },
  名: { part: '口', pos: 'top' },
  帮: { part: '邦', pos: 'bottom' },
  但: { part: '旦', pos: 'left' },
  点: { part: '占', pos: 'bottom' },
};

const RADICAL_INFO: Record<string, { hv: string; vi: string; en: string }> = {
  纟: { hv: 'Mịch', vi: 'sợi tơ, dây', en: 'silk, thread' },
  冫: { hv: 'Băng', vi: 'băng, lạnh', en: 'ice, cold' },
  忄: { hv: 'Tâm', vi: 'tim, cảm xúc', en: 'heart, emotion' },
  十: { hv: 'Thập', vi: 'số mười', en: 'ten' },
  攵: { hv: 'Phộc', vi: 'đánh khẽ, dạy', en: 'tap, teach' },
  辶: { hv: 'Sước', vi: 'bước đi, xa', en: 'walk, path' },
  刂: { hv: 'Đao', vi: 'con dao, cắt', en: 'knife, cut' },
  氵: { hv: 'Thủy', vi: 'nước', en: 'water' },
  宀: { hv: 'Miên', vi: 'mái nhà', en: 'roof, house' },
  衤: { hv: 'Y', vi: 'quần áo', en: 'clothes' },
  女: { hv: 'Nữ', vi: 'phụ nữ', en: 'woman' },
  '⺮': { hv: 'Trúc', vi: 'tre, trúc', en: 'bamboo' },
  月: { hv: 'Nguyệt', vi: 'trăng, thân thể', en: 'moon, body' },
  彳: { hv: 'Xích', vi: 'bước chân', en: 'step, stride' },
  '⻊': { hv: 'Túc', vi: 'chân, chạy', en: 'foot, run' },
  王: { hv: 'Ngọc', vi: 'ngọc, quý', en: 'jade, jewel' },
  灬: { hv: 'Hỏa', vi: 'lửa', en: 'fire' },
  艹: { hv: 'Thảo', vi: 'cỏ cây, hoa', en: 'grass, plant' },
  饣: { hv: 'Thực', vi: 'ăn uống', en: 'food, eat' },
  木: { hv: 'Mộc', vi: 'gỗ, cây', en: 'wood, tree' },
  方: { hv: 'Phương', vi: 'phương hướng', en: 'direction, square' },
  是: { hv: 'Thị', vi: 'đúng, chuẩn', en: 'correct, be' },
  钅: { hv: 'Kim', vi: 'kim loại', en: 'metal, gold' },
  疒: { hv: 'Nạch', vi: 'bệnh tật', en: 'illness' },
  阝: { hv: 'Phụ/Ấp', vi: 'đồi đất, nơi chốn', en: 'mound, place' },
  日: { hv: 'Nhật', vi: 'mặt trời, thời gian', en: 'sun, time' },
  讠: { hv: 'Ngôn', vi: 'lời nói', en: 'speech, words' },
  亻: { hv: 'Nhân', vi: 'con người', en: 'person' },
  目: { hv: 'Mục', vi: 'mắt, nhìn', en: 'eye, look' },
  夕: { hv: 'Tịch', vi: 'chiều tối', en: 'evening' },
  覀: { hv: 'Á/Tây', vi: 'che phủ', en: 'cover, west' },
  巾: { hv: 'Cân', vi: 'khăn, vải', en: 'cloth, towel' },
};

function inferPosition(rad: string): RadicalPos {
  if (['宀', '艹', '⺮', '覀', '夕'].includes(rad)) return 'top';
  if (['灬', '巾', '方'].includes(rad)) return 'bottom';
  if (['攵', '刂'].includes(rad)) return 'right';
  if (['辶', '是'].includes(rad)) return 'bottom-left';
  if (['疒'].includes(rad)) return 'top-left';
  return 'left';
}

export interface RadicalAssemblyItem {
  q_no: number;
  pinyin: string;
  given: string;
  target_char: string;
  answer: string;
}

interface PersistedRadState {
  placed: Record<number, string>;
  checked: boolean;
}

export function RadicalAssemblyExercise({
  storageKey,
  options,
  items,
  lessonId,
  onChecked,
}: {
  storageKey: string;
  options: Record<string, string>;
  items: RadicalAssemblyItem[];
  lessonId?: string;
  onChecked?: (allRight: boolean) => void;
}) {
  const { master, snapshot, setExerciseState, logAttempt, markMastery, uiLang } = useLearner();
  const persisted = (snapshot.exerciseState[storageKey] as PersistedRadState | undefined) ?? {
    placed: {},
    checked: false,
  };

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dragOverQ, setDragOverQ] = useState<number | null>(null);

  const placed = persisted.placed || {};
  const checked = Boolean(persisted.checked);

  const save = (nextPlaced: Record<number, string>, nextChecked: boolean) => {
    setExerciseState(storageKey, { placed: nextPlaced, checked: nextChecked });
  };

  // Lookup language-matched radical info for each tile in the top bank (NO Hán Việt in EN!)
  const optionEntries = useMemo(() => {
    const allComps = master ? Object.values(master.components) : [];
    return Object.entries(options).map(([key, glyph]) => {
      const staticInfo = RADICAL_INFO[glyph];
      const dbMatch = allComps.find(
        (c) => c.glyph === glyph || (c.variants && c.variants.includes(glyph))
      );
      const hv = uiLang === 'vi' ? staticInfo?.hv || dbMatch?.han_viet || '' : '';
      const gloss =
        uiLang === 'en'
          ? staticInfo?.en || dbMatch?.meaning_en || ''
          : staticInfo?.vi || dbMatch?.meaning_vi || '';
      return { key, glyph, hv, gloss };
    });
  }, [options, master, uiLang]);

  const usedKeys = useMemo(() => new Set(Object.values(placed).filter(Boolean)), [placed]);

  const placeRadical = (qNo: number, keyVal: string) => {
    if (keyVal && usedKeys.has(keyVal)) return;
    playPop();
    const next = { ...placed };
    if (keyVal) next[qNo] = keyVal;
    else delete next[qNo];
    save(next, false);
    if (keyVal && selectedKey === keyVal) setSelectedKey(null);
  };

  const handleGrade = () => {
    save(placed, true);
    let okCount = 0;
    for (const item of items) {
      const ok = placed[item.q_no] === item.answer;
      if (ok) okCount++;
      logAttempt({
        skill: 'radicals',
        exType: 'radical_assembly',
        lessonId,
        itemId: `${storageKey}_${item.q_no}`,
        correct: ok,
      });
      if (!ok) {
        const radGlyph = options[item.answer] || '';
        const info = RADICAL_INFO[radGlyph];
        markMastery({
          itemId: `rad_asm_${item.target_char}`,
          kind: 'character',
          glyph: item.target_char,
          pinyin: item.pinyin,
          meaning:
            uiLang === 'en'
              ? `Radical ${radGlyph}${info ? ` (${info.en})` : ''} → ${item.target_char}`
              : `Ghép bộ ${radGlyph}${info ? ` (${info.hv}: ${info.vi})` : ''} → ${item.target_char}`,
          lessonId,
          outcome: 'wrong',
          enrollInReview: true,
        });
      }
    }
    const allRight = okCount === items.length && items.length > 0;
    if (allRight) playCorrect();
    else playWrong();
    onChecked?.(allRight);
  };

  return (
    <section className="card stack-md">
      <div className="row-between">
        <div>
          <h3>{tr(uiLang, 'Ghép bộ thủ tạo chữ Hán', 'Build Characters with Radicals')}</h3>
          <div className="muted" style={{ fontSize: 13 }}>
            {tr(
              uiLang,
              'Kéo thả bộ thủ bên trên vào đúng ô vị trí còn thiếu của chữ Hán (bấm ô đã thả để tháo)',
              'Drag or click a radical above into the missing slot of each character (click a placed radical to remove)'
            )}
          </div>
        </div>
        <button
          type="button"
          className="ghost icon-only"
          onClick={() => {
            playPop();
            setSelectedKey(null);
            save({}, false);
          }}
          aria-label={tr(uiLang, 'Làm lại', 'Reset')}
          title={tr(uiLang, 'Làm lại', 'Reset')}
        >
          <RotateCcw size={15} />
        </button>
      </div>

      {/* Single Top Purple Radical Bank WITH Radical Info (Freeze on Drop) */}
      <div className="card-flat row-wrap" style={{ gap: 10 }}>
        {optionEntries.map((opt) => {
          const frozen = usedKeys.has(opt.key);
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
                setDragOverQ(null);
              }}
              className={`rad-bank-tile ${active ? 'active' : ''} ${frozen ? 'frozen' : ''}`}
              onClick={() => {
                if (frozen) return;
                playPop();
                setSelectedKey(active ? null : opt.key);
              }}
            >
              <div className="row" style={{ gap: 7 }}>
                <span className="rad-bank-key">{opt.key}</span>
                <span className="zh" style={{ fontSize: 22, fontWeight: 800, lineHeight: 1 }}>
                  {opt.glyph}
                </span>
              </div>
              {(opt.hv || opt.gloss) && (
                <div className="rad-bank-info">
                  {opt.hv ? `${opt.hv}: ` : ''}
                  {opt.gloss}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Visual Missing-Slot Assembly Cards (No repeated A B C D rows!) */}
      <div className="stack-sm">
        {items.map((item) => {
          const chosenKey = placed[item.q_no] || '';
          const chosenGlyph = chosenKey ? options[chosenKey] : '';
          const ok = checked && chosenKey === item.answer;

          const layout = TARGET_LAYOUT[item.target_char] || {
            part: item.given.split(/\s+/)[0] || '',
            pos: inferPosition(options[item.answer] || ''),
          };
          const tokens = item.given.trim().split(/\s+/);
          let targetTokenIdx = tokens.findIndex((t) => t === layout.part);
          if (targetTokenIdx < 0) targetTokenIdx = 0;

          const isDragOver = dragOverQ === item.q_no;

          const slotEl = (
            <button
              type="button"
              className={`rad-missing-slot ${chosenGlyph ? 'filled' : ''} ${
                isDragOver ? 'drag-over' : ''
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverQ !== item.q_no) setDragOverQ(item.q_no);
              }}
              onDragLeave={() => {
                if (dragOverQ === item.q_no) setDragOverQ(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.getData('text/plain') || draggingKey;
                setDragOverQ(null);
                setDraggingKey(null);
                if (dropped && !usedKeys.has(dropped)) {
                  placeRadical(item.q_no, dropped);
                }
              }}
              onClick={() => {
                if (chosenKey) placeRadical(item.q_no, '');
                else if (selectedKey && !usedKeys.has(selectedKey)) {
                  placeRadical(item.q_no, selectedKey);
                }
              }}
              title={
                chosenKey
                  ? tr(uiLang, 'Bấm để tháo bộ thủ', 'Click to remove radical')
                  : tr(uiLang, 'Thả bộ thủ vào vị trí này', 'Drop radical here')
              }
            >
              {chosenGlyph ? (
                <span className="zh" style={{ fontSize: 22, fontWeight: 800 }}>
                  {chosenGlyph}
                </span>
              ) : (
                <span style={{ fontSize: 13, fontWeight: 800, opacity: 0.6 }}>?</span>
              )}
            </button>
          );

          const partEl = (
            <span className="zh rad-given-part">{tokens[targetTokenIdx]}</span>
          );

          return (
            <div
              key={item.q_no}
              className="card-flat row-between"
              style={{
                background: !checked ? undefined : ok ? 'var(--word-soft)' : 'var(--rev-soft)',
                padding: '14px 18px',
              }}
            >
              <div className="row-wrap" style={{ gap: 14, alignItems: 'center' }}>
                <strong style={{ fontSize: 14, minWidth: 52 }}>
                  {tr(uiLang, 'Câu', 'Q')} {item.q_no}
                </strong>

                {/* Word tokens with the incomplete char rendered as a visual assembly frame */}
                <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                  {tokens.map((tok, tIdx) => {
                    if (tIdx !== targetTokenIdx) {
                      return (
                        <span key={tIdx} className="zh" style={{ fontSize: 28, fontWeight: 800 }}>
                          {tok}
                        </span>
                      );
                    }
                    return (
                      <div key={tIdx} className={`rad-assembly-box pos-${layout.pos}`}>
                        {(layout.pos === 'left' ||
                          layout.pos === 'top' ||
                          layout.pos === 'top-left' ||
                          layout.pos === 'bottom-left') &&
                          slotEl}
                        {partEl}
                        {(layout.pos === 'right' || layout.pos === 'bottom') && slotEl}
                      </div>
                    );
                  })}
                </div>

                <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--ice-dark)' }}>
                  ({item.pinyin})
                </span>
              </div>

              <div className="row" style={{ gap: 8 }}>
                {checked && (
                  <span className={`pill ${ok ? 'pill-word' : 'pill-rev'}`}>
                    {ok
                      ? `✓ ${item.target_char}`
                      : `${tr(uiLang, 'Đáp án', 'Answer')}: ${item.answer} (${options[item.answer]}) → ${item.target_char}`}
                  </span>
                )}
                <button
                  type="button"
                  className="ghost icon-only"
                  onClick={() => speakChinese(item.target_char)}
                  aria-label={tr(uiLang, 'Nghe chữ', 'Listen')}
                >
                  <Volume2 size={15} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div>
        <button type="button" className="primary" onClick={handleGrade}>
          <Check size={15} /> {tr(uiLang, 'Kiểm tra', 'Check')}
        </button>
      </div>
    </section>
  );
}
