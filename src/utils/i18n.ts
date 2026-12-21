import type { CharacterEntry, ComponentEntry, MasterData } from '../types/hsk';

export type UiLang = 'vi' | 'en';

export function tr(lang: UiLang, vi: string, en: string): string {
  return lang === 'en' ? en : vi;
}

export function pickText(
  lang: UiLang,
  vi?: string | null,
  en?: string | null,
  fallback = ''
): string {
  if (lang === 'en') {
    const e = (en ?? '').trim();
    if (e) return e;
    const v = (vi ?? '').trim();
    return v || fallback;
  }
  const v = (vi ?? '').trim();
  if (v) return v;
  const e = (en ?? '').trim();
  return e || fallback;
}

const EN_POS_MAP: Record<string, string> = {
  // Vietnamese POS -> standard English abbreviations
  'danh từ': 'n.',
  'dt': 'n.',
  'dt.': 'n.',
  'động từ': 'v.',
  'đt': 'v.',
  'đt.': 'v.',
  'tính từ': 'adj.',
  'tt': 'adj.',
  'tt.': 'adj.',
  'trạng từ': 'adv.',
  'phó từ': 'adv.',
  'pt': 'adv.',
  'pt.': 'adv.',
  'số từ': 'num.',
  'đại từ': 'pron.',
  'giới từ': 'prep.',
  'liên từ': 'conj.',
  'lượng từ': 'mw.',
  'trợ từ': 'part.',
  'thán từ': 'intj.',
  'danh từ riêng': 'prop. n.',
  'động từ năng nguyện': 'aux.',
  'động từ ly hợp': 'v-sep.',
  'hậu tố': 'suf.',
  'tiền tố': 'pref.',
  'danh từ thời gian': 'time n.',
  'phương vị từ': 'loc.',
  'cụm từ': 'phr.',
  'cụm danh từ': 'n. phr.',
  'cụm động từ': 'v. phr.',
  'bổ ngữ xu hướng': 'dir. comp.',
  'định ngữ': 'attr.',
  'thành ngữ': 'idiom',
  'từ tượng thanh': 'onom.',
  // English POS variants -> clean English abbreviations
  'n': 'n.',
  'n.': 'n.',
  'noun': 'n.',
  'v': 'v.',
  'v.': 'v.',
  'verb': 'v.',
  'adj': 'adj.',
  'adj.': 'adj.',
  'a': 'adj.',
  'a.': 'adj.',
  'adv': 'adv.',
  'adv.': 'adv.',
  'num': 'num.',
  'num.': 'num.',
  'pron': 'pron.',
  'pron.': 'pron.',
  'pronoun': 'pron.',
  'pr': 'pron.',
  'prep': 'prep.',
  'prep.': 'prep.',
  'conj': 'conj.',
  'conj.': 'conj.',
  'm': 'mw.',
  'm.': 'mw.',
  'mw': 'mw.',
  'mw.': 'mw.',
  'clf': 'mw.',
  'measure': 'mw.',
  'measure word': 'mw.',
  'part': 'part.',
  'part.': 'part.',
  'pt_en': 'part.',
  'int': 'intj.',
  'intj': 'intj.',
  'intj.': 'intj.',
  'interj': 'intj.',
  'pn': 'prop. n.',
  'prop-n': 'prop. n.',
  'prop': 'prop. n.',
  'prop. n.': 'prop. n.',
  'proper noun': 'prop. n.',
  'aux': 'aux.',
  'aux.': 'aux.',
  'modal': 'aux.',
  'suf': 'suf.',
  'suf.': 'suf.',
  'pref': 'pref.',
  'pref.': 'pref.',
  'prefix': 'pref.',
  'time-n': 'time n.',
  'time': 'time n.',
  'time n.': 'time n.',
  'loc': 'loc.',
  'loc.': 'loc.',
  'phr': 'phr.',
  'phr.': 'phr.',
  'n-phr': 'n. phr.',
  'v-phr': 'v. phr.',
  'v-sep': 'v-sep.',
  'vo': 'v-sep.',
  'dir-comp': 'dir. comp.',
  'attr': 'attr.',
  'idiom': 'idiom',
  'onom': 'onom.',
};

/** Normalizes any single or compound POS tag inside parentheses to clean English POS (e.g. (v.), (n.), (adj.), (mw.)) */
export function formatPosEn(raw: string | undefined | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(/\s*\|\s*/g, '; ')
    .replace(/\(([^()]+)\)/g, (full, inner: string) => {
      const trimmed = inner.trim();
      const lower = trimmed.toLowerCase();
      if (EN_POS_MAP[lower]) return `(${EN_POS_MAP[lower]})`;

      const parts = trimmed.split(/(\s*[/,]\s*|\s+-\s+)/);
      let matchedAny = false;
      const mapped = parts.map((seg) => {
        if (/^\s*[/,]\s*$/.test(seg) || /^\s+-\s+$/.test(seg)) {
          return seg.includes('/') || seg.trim() === '-' ? ' / ' : ', ';
        }
        const key = seg.trim().toLowerCase();
        if (EN_POS_MAP[key]) {
          matchedAny = true;
          return EN_POS_MAP[key];
        }
        return seg.trim();
      });
      if (!matchedAny) return full;
      const allPos = parts
        .filter((s) => !/^\s*[/,]\s*$/.test(s) && !/^\s+-\s+$/.test(s))
        .every((s) => Boolean(EN_POS_MAP[s.trim().toLowerCase()]));
      return allPos ? `(${mapped.join('')})` : full;
    })
    .trim();
}

export function normalizePosTokenEn(pos: string | undefined | null): string {
  if (!pos) return '';
  const cleaned = String(pos).trim();
  const lower = cleaned.toLowerCase();
  if (EN_POS_MAP[lower]) return EN_POS_MAP[lower];
  const parts = cleaned.split(/(\s*[/,]\s*)/);
  const mapped = parts.map((seg) => {
    if (/^\s*[/,]\s*$/.test(seg)) return seg.includes('/') ? ' / ' : ', ';
    const key = seg.trim().toLowerCase();
    return EN_POS_MAP[key] || seg.trim();
  });
  return mapped.join('');
}

export function getComponentMeaningText(comp: ComponentEntry | null | undefined, lang: UiLang): string {
  if (!comp) return '';
  if (lang === 'en') {
    return (comp.meaning_en || comp.meaning_vi || '').trim();
  }
  return (comp.meaning_vi || comp.meaning_en || '').trim();
}

/** Builds an English structural breakdown hint for a character without any Hán Việt or Vietnamese text. */
export function buildCharBreakdownEn(char: CharacterEntry, master: MasterData | null): string {
  if (char.breakdown_en) return char.breakdown_en;
  const parts: string[] = [];
  if (char.slots && char.slots.length > 0) {
    for (const sl of char.slots) {
      const comp = master?.components[sl.component_id];
      const meaning = comp?.meaning_en ? ` (${comp.meaning_en})` : '';
      parts.push(`${sl.glyph}${meaning}`);
    }
  } else if (char.components && char.components.length > 0) {
    for (const c of char.components) {
      const comp = master?.components[c.component_id];
      const meaning = comp?.meaning_en ? ` (${comp.meaning_en})` : '';
      parts.push(`${c.glyph}${meaning}`);
    }
  }
  if (parts.length > 0) return `Components: ${parts.join(' + ')}`;
  return char.meaning_en ? `Meaning: ${formatPosEn(char.meaning_en)}` : '';
}

export function getErrorCategoryLabel(cat: string, lang: UiLang): string {
  if (lang === 'vi') return cat;
  const MAP: Record<string, string> = {
    'Thanh điệu': 'Tones',
    'Phân biệt âm': 'Sound Distinction',
    'Từ vựng nghe': 'Listening Vocab',
    'Ngữ cảnh': 'Context',
    'Phát âm': 'Pronunciation',
    'Biến điệu': 'Tone Sandhi',
    'Trôi chảy': 'Fluency',
    'Diễn đạt tự nhiên': 'Natural Phrasing',
    'Nhận diện chữ': 'Character Recognition',
    'Chữ dễ nhầm': 'Confusable Characters',
    'Ngữ pháp': 'Grammar',
    'Đọc hiểu': 'Reading Comprehension',
    'Bút thuận': 'Stroke Order',
    'Bộ thủ': 'Radicals',
    'Sai nét chữ': 'Stroke Errors',
    'Trật tự câu': 'Word Order',
  };
  return MAP[cat] || cat;
}

export function getErrorSkillText(skill: 'listening' | 'speaking' | 'reading' | 'writing', lang: UiLang): string {
  if (lang === 'vi') {
    return {
      listening: 'Nghe',
      speaking: 'Nói',
      reading: 'Đọc',
      writing: 'Chữ Hán & Viết',
    }[skill];
  }
  return {
    listening: 'Listening',
    speaking: 'Speaking',
    reading: 'Reading',
    writing: 'Characters & Writing',
  }[skill];
}

export function getMasteryStageInfo(
  stage: 1 | 2 | 3 | 4 | 5,
  lang: UiLang
): { code: string; title: string; desc: string } {
  if (lang === 'vi') {
    return {
      1: { code: '01', title: 'Mới gặp', desc: 'Đã gặp mục này trong bài học.' },
      2: { code: '02', title: 'Nhận diện', desc: 'Nhận ra mặt chữ, bộ thủ hoặc nghĩa.' },
      3: { code: '03', title: 'Nhớ có gợi ý', desc: 'Nhớ được khi có ngữ cảnh hoặc gợi ý.' },
      4: { code: '04', title: 'Tự nhớ độc lập', desc: 'Nghe, đọc hoặc viết đúng không cần gợi ý.' },
      5: { code: '05', title: 'Thành thạo', desc: 'Hoàn thành chu kỳ ôn tập ngắt quãng.' },
    }[stage];
  }
  return {
    1: { code: '01', title: 'New', desc: 'Encountered in a lesson.' },
    2: { code: '02', title: 'Recognized', desc: 'Recognizes character, radical, or meaning.' },
    3: { code: '03', title: 'Cued Recall', desc: 'Recalls with context or a hint.' },
    4: { code: '04', title: 'Independent', desc: 'Reads, hears, or writes accurately without hints.' },
    5: { code: '05', title: 'Mastered', desc: 'Completed the spaced repetition cycle.' },
  }[stage];
}

export function getMockPartInstructionEn(viInstr: string): string {
  const MAP: Record<string, string> = {
    'Nghe câu và chọn hình ảnh đúng (A / B / C).': 'Listen to the sentence and choose the matching picture (A / B / C).',
    'Nghe câu và chọn hình đúng (A/B/C).': 'Listen to the sentence and choose the matching picture (A / B / C).',
    'Nghe câu hỏi và chọn câu trả lời phù hợp.': 'Listen to the question and choose the best reply.',
    'Nghe hội thoại và chọn hình phù hợp.': 'Listen to the dialogue and choose the matching picture.',
    'Nghe hội thoại và chọn hình phù hợp (A–F).': 'Listen to the dialogue and choose the matching picture (A–F).',
    'Nghe đoạn ngắn và câu hỏi, chọn đáp án đúng.': 'Listen to the short passage and question, then choose the right answer.',
    'Nghe hội thoại và chọn đáp án đúng.': 'Listen to the dialogue and choose the right answer.',
    'Đọc câu và chọn hình ảnh tương ứng.': 'Read the sentence and choose the matching picture.',
    'Chọn hình khớp với câu (A–F).': 'Choose the picture that matches each sentence (A–F).',
    'Ghép hai vế hội thoại phù hợp.': 'Match the two halves of each dialogue.',
    'Ghép hai vế câu phù hợp.': 'Match the two halves of each sentence.',
    'Ghép câu hỏi với câu trả lời phù hợp.': 'Match each question with the appropriate answer.',
    'Chọn từ điền vào chỗ trống.': 'Choose the right word to fill in each blank.',
    'Đọc đoạn ngắn và chọn đáp án đúng.': 'Read the short passage and choose the correct answer.',
    'Chọn bộ thủ ghép thành từ đúng theo Pinyin.': 'Choose the radical that completes each character according to Pinyin.',
    'Chọn bộ thủ ghép thành chữ Hán đúng theo Pinyin.': 'Choose the radical that completes each character according to Pinyin.',
    'Viết chữ Hán tương ứng với Pinyin trong ngoặc.': 'Write the Chinese character for the Pinyin in parentheses.',
    'Gõ chữ Hán tương ứng với Pinyin trong ngoặc.': 'Type the Chinese character for the Pinyin in parentheses.',
    'Nhìn hình và dùng từ cho sẵn viết một câu hoàn chỉnh.': 'Look at the picture and write a complete sentence using the given word.',
    'Đặt câu hoàn chỉnh với từ cho sẵn.': 'Write a complete sentence using the given word.',
  };
  return MAP[viInstr] || viInstr;
}

export function getMockSectionLabel(
  section: 'listening' | 'reading' | 'writing',
  labelVi: string,
  lang: UiLang
): string {
  if (lang === 'vi') return labelVi;
  // Extract count & minutes from e.g. "Phần I: Nghe hiểu (20 câu, 15 phút)"
  const m = labelVi.match(/\(([^)]+)\)/);
  const parenEn = m
    ? ` (${m[1].replace(/câu/g, 'Qs').replace(/phút/g, 'min')})`
    : '';
  if (section === 'listening') return `Section I: Listening${parenEn}`;
  if (section === 'reading') return `Section II: Reading${parenEn}`;
  return `Section III: Writing${parenEn}`;
}
