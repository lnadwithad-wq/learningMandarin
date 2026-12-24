import type {
  CastMember,
  CharacterEntry,
  ComponentEntry,
  ConfusablePair,
  CourseManifest,
  LessonData,
  MasterData,
  MockTestData,
  VocabEntry,
} from '../types/hsk';
import { resolveAssetUrl } from '../utils/audioEngine';
import { formatPosEn, normalizePosTokenEn, type UiLang } from '../utils/i18n';

let cachedManifest: CourseManifest | null = null;
let cachedMaster: MasterData | null = null;
let cachedExtraPack: any | null = null;
let cachedOfficialMocks: any | null = null;
const lessonCache = new Map<string, LessonData>();
const mockTestCache = new Map<string, MockTestData>();

async function loadExtraPack(): Promise<any | null> {
  if (cachedExtraPack !== null) return cachedExtraPack;
  try {
    cachedExtraPack = await fetchJson<any>('data/extra/saymei_trimmed_hsk1_2_3.json');
  } catch {
    cachedExtraPack = false;
  }
  return cachedExtraPack || null;
}

async function loadOfficialMocksPack(): Promise<any | null> {
  if (cachedOfficialMocks !== null) return cachedOfficialMocks;
  try {
    cachedOfficialMocks = await fetchJson<any>('data/mock_tests/hsk1_2_3_official_clec_mocks_COMPLETE.json');
  } catch {
    cachedOfficialMocks = false;
  }
  return cachedOfficialMocks || null;
}

async function fetchJson<T>(relativePath: string): Promise<T> {
  const res = await fetch(resolveAssetUrl(relativePath));
  if (!res.ok) {
    throw new Error(`Failed to load ${relativePath} (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function loadManifest(): Promise<CourseManifest> {
  if (cachedManifest) return cachedManifest;
  const [man, officialPack] = await Promise.all([
    fetchJson<CourseManifest>('data/manifest.json'),
    loadOfficialMocksPack().catch(() => null),
  ]);
  if (officialPack?.mocks) {
    for (const c of man.courses) {
      const m = officialPack.mocks[c.course_id];
      if (m) {
        c.mock_tests = [
          {
            test_id: m.test_id,
            hsk_level: m.hsk_level || c.level,
            title: m.title,
            duration_minutes: m.meta?.duration_minutes || 40,
            file: `data/mock_tests/hsk1_2_3_official_clec_mocks_COMPLETE.json`,
            audio: `audio/mock_tests/hsk${m.hsk_level || c.level}_mock.mp3`,
            question_count: m.meta?.total_questions || 40,
          },
        ];
      }
    }
  }
  if (Array.isArray(man.grammar_points)) {
    man.grammar_points = man.grammar_points.map((gp: any) => {
      const rawTitle = String(gp.title || gp.title_zh || '');
      const parts = rawTitle.split('·').map((s: string) => s.trim()).filter(Boolean);
      const cleanZh = gp.title_zh ? String(gp.title_zh).replace(/\s*·\s*/g, ' ').trim() : parts[0] || '';
      const parsedEn = gp.title_en || (parts.length > 1 ? parts.slice(1).join(' ') : '');
      return {
        ...gp,
        title_zh: cleanZh,
        title_vi: gp.title_vi || '',
        title_en: parsedEn,
      };
    });
  }
  cachedManifest = man;
  return cachedManifest;
}

export async function loadMasterData(): Promise<MasterData> {
  if (cachedMaster) return cachedMaster;
  const [components, charactersVi, charactersEn, vocab, supplementalVocab, confusables, cast, hsk2Raw, hsk3Raw] =
    await Promise.all([
      fetchJson<MasterData['components']>('data/master/components.json'),
      fetchJson<MasterData['characters']>('data/master/characters.json'),
      fetchJson<Record<string, Partial<CharacterEntry>>>('data/master/characters_en.json').catch(() => null),
      fetchJson<MasterData['vocab']>('data/master/vocab.json'),
      fetchJson<MasterData['supplementalVocab']>('data/master/supplemental_vocab.json'),
      fetchJson<MasterData['confusables']>('data/master/confusables.json'),
      fetchJson<MasterData['cast']>('data/master/cast.json'),
      fetchJson<any>('data/master/hsk2_vocab_master.json').catch(() => null),
      fetchJson<any>('data/master/hsk3_vocab_master.json').catch(() => null),
    ]);

  const characters: MasterData['characters'] = {};
  for (const [id, viEntry] of Object.entries(charactersVi)) {
    const enEntry = charactersEn?.[id];
    characters[id] = {
      ...viEntry,
      meaning_en: enEntry?.meaning_en || viEntry.meaning_en,
      breakdown_en: enEntry?.breakdown_en || viEntry.breakdown_en,
      mnemonic_en: enEntry?.mnemonic_en || viEntry.mnemonic_en,
      examples_en: enEntry?.examples || viEntry.examples_en,
    };
  }

  const mergedVocab: MasterData['vocab'] = { ...vocab };

  const mergeExtraVocab = (raw: any, level: number) => {
    if (!raw) return;
    const list = [...(raw.vocab ?? []), ...(raw.proper_nouns ?? [])];
    for (const item of list) {
      if (!item?.id || mergedVocab[item.id]) continue;
      const posRaw = item.pos ? String(item.pos).replace(/\.$/, '').trim() : '';
      const posEn = normalizePosTokenEn(posRaw);
      const meaningVi = item.vi
        ? posRaw && !item.vi.includes('(')
          ? formatPosVi(`${item.vi} (${posRaw})`)
          : formatPosVi(item.vi)
        : item.en || '';
      const meaningEn = item.en
        ? posEn && !item.en.includes('(')
          ? `${item.en} (${posEn})`
          : formatPosEn(item.en)
        : formatPosEn(meaningVi);
      mergedVocab[item.id] = {
        word_group_id: item.id,
        item_type: 'word',
        word: item.zh || '',
        pinyin: item.pinyin || '',
        han_viet: '',
        hsk_level: level,
        primary_pos_en: posEn || undefined,
        combined_meaning_vi: meaningVi,
        combined_meaning_en: meaningEn,
        primary_sense: {
          vocab_id: item.id,
          pos_en: posEn || undefined,
          meaning_vi: meaningVi,
          meaning_en: meaningEn,
        },
        char_ids: [],
      };
    }
  };

  mergeExtraVocab(hsk2Raw, 2);
  mergeExtraVocab(hsk3Raw, 3);

  cachedMaster = { components, characters, vocab: mergedVocab, supplementalVocab, confusables, cast };
  return cachedMaster;
}

let cachedWordMap: Map<string, VocabEntry> | null = null;
function getWordLookupMap(master: MasterData): Map<string, VocabEntry> {
  if (cachedWordMap) return cachedWordMap;
  const map = new Map<string, VocabEntry>();
  for (const v of Object.values(master.vocab)) {
    if (v.word && !map.has(v.word)) map.set(v.word, v);
  }
  for (const v of Object.values(master.supplementalVocab)) {
    if (v.word && !map.has(v.word)) map.set(v.word, v);
  }
  cachedWordMap = map;
  return map;
}

function autoTokenizeZh(zh: string, master: MasterData | null) {
  const tokens: Array<{
    text: string;
    ref_id?: string | null;
    char_id?: string | null;
    type?: string;
    punct?: boolean;
  }> = [];
  const chars = [...(zh || '')];
  const wordMap = master ? getWordLookupMap(master) : null;

  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    const isHanzi = /[\u4e00-\u9fff]/.test(ch);
    if (!isHanzi) {
      tokens.push({ text: ch, punct: true });
      i++;
      continue;
    }

    // Longest-first vocab lookup (4 -> 3 -> 2 -> 1 chars)
    let matched: VocabEntry | undefined;
    let matchLen = 1;
    if (wordMap) {
      for (let len = Math.min(4, chars.length - i); len >= 1; len--) {
        const sub = chars.slice(i, i + len).join('');
        const hit = wordMap.get(sub);
        if (hit) {
          matched = hit;
          matchLen = len;
          break;
        }
      }
    }

    if (matched) {
      tokens.push({ text: matched.word, ref_id: matched.word_group_id, type: 'vocab' });
      i += matchLen;
    } else {
      const foundChar = master ? lookupCharByGlyph(master, ch) : null;
      tokens.push({ text: ch, char_id: foundChar?.char_id ?? null });
      i++;
    }
  }
  return tokens;
}

const WARMUP_EN_FALLBACK: Record<string, string> = {
  行李箱: 'suitcase',
  接人: 'pick someone up',
  鸡肉: 'chicken',
  骑马: 'ride a horse',
  会议室: 'meeting room',
  笔记本电脑: 'laptop',
  发邮件: 'send an email',
  雨伞: 'umbrella',
  蓝天: 'blue sky',
  包饺子: 'make dumplings',
  给红包: 'give red envelopes',
  '说“过年好”': 'say "Happy New Year"',
  吃年夜饭: 'eat New Year’s Eve dinner',
  打扫房子: 'clean the house',
  看春节联欢晚会: 'watch the Spring Festival Gala',
};

const WARMUP_VI_FALLBACK: Record<string, string> = {
  行李箱: 'vali hành lý',
  接人: 'đón người',
  鸡肉: 'thịt gà',
  骑马: 'cưỡi ngựa',
  会议室: 'phòng họp',
  笔记本电脑: 'máy tính xách tay',
  发邮件: 'gửi email',
  雨伞: 'ô, dù',
  蓝天: 'bầu trời xanh',
  包饺子: 'gói sủi cảo',
  给红包: 'tặng lì xì',
  '说“过年好”': 'chúc mừng năm mới',
  吃年夜饭: 'ăn bữa cơm tất niên',
  打扫房子: 'dọn dẹp nhà cửa',
  看春节联欢晚会: 'xem chương trình Gala Tết',
};

function normalizePreListeningList(rawPre: any, pageId: string) {
  if (!Array.isArray(rawPre) || rawPre.length === 0) return null;
  return rawPre.map((q: any, i: number) => {
    if (q.question_zh) return q;
    const opts = (q.options || []).map((o: any) =>
      typeof o === 'string' ? parseOptionStr(o) : o
    );
    return {
      id: q.id || `${pageId}_pre_${i}`,
      question_zh: q.q || q.question_zh || '',
      options: opts,
      answer: q.answer,
    };
  });
}

function normalizeGrammarPointList(rawGps: any, pageId: string) {
  if (!Array.isArray(rawGps) || rawGps.length === 0) return [];
  return rawGps.map((gp: any, gIdx: number) => {
    const rawTitle = String(gp.title_zh || gp.pattern || gp.title || '');
    const titleParts = rawTitle.split('·').map((s: string) => s.trim()).filter(Boolean);
    const cleanZhTitle = titleParts[0] || rawTitle.trim();
    const extractedEn =
      gp.title_en ||
      (titleParts.length > 1 ? titleParts.slice(1).join(' ') : '') ||
      (gp.title && String(gp.title).includes('·')
        ? String(gp.title).split('·').slice(1).join(' ').trim()
        : '');
    const readAloud = Array.isArray(gp.read_aloud)
      ? gp.read_aloud
      : Array.isArray(gp.examples)
      ? gp.examples.map((ex: any) =>
          typeof ex === 'string'
            ? { zh: ex }
            : { zh: ex.zh || '', pinyin: ex.pinyin, vi: ex.vi || '', en: ex.en || '' }
        )
      : [];
    return {
      ...gp,
      grammar_id: gp.grammar_id || gp.id || `${pageId}_gp_${gIdx}`,
      title_zh: cleanZhTitle,
      title_vi: gp.title_vi || '',
      title_en: extractedEn,
      explanation_vi: gp.explanation_vi || gp.explanation || '',
      explanation_en: gp.explanation_en || gp.explanation || '',
      read_aloud: readAloud,
      practice: Array.isArray(gp.practice) ? gp.practice : undefined,
    };
  });
}

function normalizeLessonData(raw: any, master: MasterData | null, extraPack?: any | null): LessonData {
  const vocabIds: string[] = Array.isArray(raw.vocab_ids)
    ? raw.vocab_ids
    : Array.isArray(raw.vocab_list)
    ? raw.vocab_list.map((v: any) => v.id).filter(Boolean)
    : [];

  const charIds: string[] = Array.isArray(raw.char_ids) ? raw.char_ids : [];

  const parts = (raw.parts || []).map((part: any) => ({
    ...part,
    pages: (part.pages || []).map((pg: any) => {
      if (pg.type === 'objectives_warmup') {
        const objectives = (pg.objectives || []).map((o: any) => ({
          vi: o.vi || o.zh || o.en || '',
          en: o.en,
        }));
        let warmUp = pg.warm_up || null;
        if (warmUp && !Array.isArray(warmUp.pairs) && Array.isArray(warmUp.word_match)) {
          const wordMap = master ? getWordLookupMap(master) : null;
          const resolvedPairs = warmUp.word_match
            .map((w: any) => {
              const vocabHit = wordMap?.get(String(w.zh || '').trim());
              const charHit =
                !vocabHit && master && [...String(w.zh || '')].length === 1
                  ? lookupCharByGlyph(master, String(w.zh || ''))
                  : null;
              const meaningVi =
                w.vi ||
                (vocabHit ? getVocabMeaning(vocabHit, 'vi') : '') ||
                (charHit ? getCharMeaning(charHit, 'vi') : '') ||
                WARMUP_VI_FALLBACK[String(w.zh || '').trim()] ||
                '';
              const meaningEn =
                w.en ||
                (vocabHit ? getVocabMeaning(vocabHit, 'en') : '') ||
                (charHit ? getCharMeaning(charHit, 'en') : '') ||
                WARMUP_EN_FALLBACK[String(w.zh || '').trim()] ||
                '';
              return {
                key: w.label,
                zh: w.zh,
                pinyin: w.pinyin || vocabHit?.pinyin || '',
                vi: meaningVi,
                en: meaningEn || meaningVi,
              };
            })
            .filter((p: { vi: string }) => Boolean(p.vi));
          warmUp =
            resolvedPairs.length >= 2
              ? {
                  exType: 'R05_WARMUP',
                  label_vi: 'Khởi động',
                  pairs: resolvedPairs,
                }
              : null;
        }
        return { ...pg, objectives, warm_up: warmUp };
      }

      if (pg.type === 'dialogue_lesson') {
        const pre = normalizePreListeningList(pg.pre_listening, pg.page_id);

        const lines = (pg.lines || []).map((l: any, i: number) => ({
          line_id: l.line_id || `${pg.page_id}_l_${i}`,
          speaker_id: l.speaker_id || l.speaker || 'A',
          zh: l.zh || '',
          pinyin: l.pinyin || '',
          vi: l.vi || l.en || '',
          en: l.en,
          tokens: Array.isArray(l.tokens) && l.tokens.length > 0 ? l.tokens : autoTokenizeZh(l.zh || '', master),
        }));

        const grammarPoints = normalizeGrammarPointList(pg.grammar_points, pg.page_id);

        return {
          ...pg,
          scene: {
            zh: pg.scene?.zh || '',
            vi: pg.scene?.vi || '',
            en: pg.scene?.en,
          },
          pre_listening: pre,
          new_vocab_ids: pg.new_vocab_ids || [],
          lines,
          tips: pg.tips || [],
          grammar_points: grammarPoints,
        };
      }

      if (pg.type === 'narrative_lesson') {
        const pre = normalizePreListeningList(pg.pre_listening, pg.page_id);
        const grammarPoints = normalizeGrammarPointList(pg.grammar_points, pg.page_id);
        const paraZh = pg.paragraph?.zh || '';
        return {
          ...pg,
          scene: pg.scene
            ? {
                zh: pg.scene.zh || '',
                vi: pg.scene.vi || '',
                en: pg.scene.en,
              }
            : undefined,
          pre_listening: pre,
          new_vocab_ids: pg.new_vocab_ids || [],
          paragraph: {
            ...pg.paragraph,
            zh: paraZh,
            tokens: autoTokenizeZh(paraZh, master),
          },
          grammar_points: grammarPoints,
        };
      }

      if (pg.type === 'comprehensive_exercises') {
        const toBank = (rawBank: any, title?: string) => {
          if (!rawBank) return null;
          const opts = normalizeBankObj(rawBank.options) || [];
          const items = (rawBank.items || []).map((it: any, idx: number) => ({
            id: String(it.id ?? it.no ?? idx + 1),
            prompt_zh: it.prompt_zh || it.sentence || '',
            answer: it.answer,
          }));
          return items.length > 0 ? { title, options: opts, items } : null;
        };

        const clozeBanks: Array<{
          title?: string;
          options: Array<{ key: string; zh: string }>;
          items: Array<{ id: string; prompt_zh: string; answer: string | string[] }>;
        }> = [];
        const single = toBank(pg.cloze_bank || pg.fill_in_blanks);
        if (single) clozeBanks.push(single);
        const b1 = toBank(pg.cloze_bank_1, 'Điền từ vào chỗ trống (Phần 1)');
        if (b1) clozeBanks.push(b1);
        const b2 = toBank(pg.cloze_bank_2, 'Điền từ vào chỗ trống (Phần 2)');
        if (b2) clozeBanks.push(b2);

        const descPics = Array.isArray(pg.describe_pictures)
          ? pg.describe_pictures.map((dp: any, idx: number) => ({
              id: dp.id || `pic_${idx}`,
              image_url: dp.image_url ?? null,
              fallback_en: dp.fallback_en,
              template_zh: dp.template_zh || dp.prompt || '',
              sample_answer_zh: dp.sample_answer_zh || dp.sample || '',
            }))
          : undefined;
        return {
          ...pg,
          cloze_bank: clozeBanks[0] ?? null,
          cloze_banks: clozeBanks,
          describe_pictures: descPics,
        };
      }

      if (pg.type === 'guide_bonus') {
        const bc = pg.bonus_content
          ? {
              ...pg.bonus_content,
              title_zh: pg.bonus_content.title_zh || '',
              title_vi: pg.bonus_content.title_vi || pg.bonus_content.title_zh || '',
              title_en: pg.bonus_content.title_en || pg.bonus_content.title_zh || '',
              note_vi: pg.bonus_content.note_vi || pg.bonus_content.title_en || '',
              note_en: pg.bonus_content.note_en || pg.bonus_content.title_en || '',
            }
          : null;
        const cag = pg.classroom_activity_guide
          ? {
              vi: pg.classroom_activity_guide.vi || pg.classroom_activity_guide.desc_en || '',
              en: pg.classroom_activity_guide.en || pg.classroom_activity_guide.desc_en || '',
              ai_roleplay_prompt:
                pg.classroom_activity_guide.ai_roleplay_prompt ||
                (Array.isArray(pg.classroom_activity_guide.example)
                  ? pg.classroom_activity_guide.example.join('\n')
                  : undefined),
            }
          : null;
        return { ...pg, bonus_content: bc, classroom_activity_guide: cag };
      }

      if (pg.type === 'workbook_char_lesson') {
        const radicals = Array.isArray(pg.radicals)
          ? pg.radicals.map((r: any) => ({
              name_zh: r.name_zh || '',
              glyph: r.glyph || r.radical || '',
              example: r.example || (Array.isArray(r.examples) ? r.examples[0] : undefined),
            }))
          : undefined;
        const copyWords =
          pg.copy_words ||
          (Array.isArray(pg.trace_items)
            ? pg.trace_items.map((t: any) => t.word || t.char).filter(Boolean)
            : undefined);
        return { ...pg, radicals, copy_words: copyWords };
      }

      if (pg.type === 'simulated_practice_reading' && !Array.isArray(pg.parts)) {
        const simParts: any[] = [];
        if (pg.part1_match?.items) {
          const bank = normalizeBankObj(pg.part1_match.options);
          simParts.push({
            part: 'Ghép câu',
            instruction_vi: 'Ghép câu hỏi với câu trả lời phù hợp.',
            bank,
            questions: pg.part1_match.items.map((it: any) => ({
              q: it.q_no,
              zh: it.prompt || it.sentence,
              options: bank ? bank.map((b) => ({ key: b.key, zh: b.zh })) : undefined,
              answer: it.answer,
            })),
          });
        }
        if (pg.part2_cloze?.items) {
          const bank = normalizeBankObj(pg.part2_cloze.options);
          simParts.push({
            part: 'Điền từ',
            instruction_vi: 'Chọn từ điền vào chỗ trống.',
            bank,
            questions: pg.part2_cloze.items.map((it: any) => ({
              q: it.q_no,
              zh: it.sentence,
              options: bank ? bank.map((b) => ({ key: b.key, zh: b.zh })) : undefined,
              answer: it.answer,
            })),
          });
        }
        if (pg.part3_match?.items) {
          const bank = normalizeBankObj(pg.part3_match.options);
          simParts.push({
            part: 'Ghép câu',
            instruction_vi: 'Ghép câu hỏi với câu trả lời phù hợp.',
            bank,
            questions: pg.part3_match.items.map((it: any) => ({
              q: it.q_no,
              zh: it.prompt || it.sentence,
              options: bank ? bank.map((b) => ({ key: b.key, zh: b.zh })) : undefined,
              answer: it.answer,
            })),
          });
        }
        const rawMcq = pg.part4_mcq || pg.part3_mcq;
        const mcqItems = Array.isArray(rawMcq) ? rawMcq : rawMcq?.items;
        if (Array.isArray(mcqItems) && mcqItems.length > 0) {
          simParts.push({
            part: 'Đọc hiểu',
            instruction_vi: 'Đọc đoạn ngắn và chọn đáp án đúng.',
            questions: mcqItems.map((it: any) => ({
              q: it.q_no,
              passage_zh: it.passage,
              question_zh: it.question,
              options: (it.options || []).map(parseOptionStr),
              answer: it.answer,
            })),
          });
        }
        return { ...pg, parts: simParts };
      }

      if (pg.type === 'simulated_practice_listening') {
        const filteredParts = (pg.parts || [])
          .map((pt: any) => ({
            ...pt,
            questions: (pt.questions || []).filter(
              (q: any) =>
                Boolean(String(q.answer ?? '').trim()) &&
                Boolean(String(q.transcript ?? '').trim())
            ),
          }))
          .filter((pt: any) => pt.questions.length > 0);
        if (filteredParts.length === 0) return null;
        return { ...pg, parts: filteredParts };
      }

      if (pg.type === 'pronunciation_rules') {
        return null;
      }

      return pg;
    }).filter(Boolean),
  }));

  // Cohesive HSK 2 & 3 enrichment: ensure every HSK 2 & 3 lesson gets the same
  // Speaking Deck, Radical Practice, Character Writing, Sentence/Word Writing, & Random Mix Review as HSK 1!
  let resolvedCharIds = [...charIds];
  if ((raw.hsk_level || 1) >= 2 && master) {
    // 1. Resolve / synthesize CharacterEntry objects for this lesson's target chars
    const charMeta = new Map<string, { pinyin: string; meaningVi: string; meaningEn: string; word: string }>();
    for (const v of raw.vocab_list || []) {
      const zh = String(v.zh || '');
      const py = String(v.pinyin || '');
      const vi = formatPosVi(v.vi || v.en || '');
      const en = formatPosEn(v.en || v.vi || '');
      for (const ch of [...zh]) {
        if (!/[\u4e00-\u9fff]/.test(ch) || charMeta.has(ch)) continue;
        charMeta.set(ch, {
          pinyin: [...zh].length === 1 ? py : py,
          meaningVi: [...zh].length === 1 ? vi : `trong "${zh}" (${vi})`,
          meaningEn: [...zh].length === 1 ? en : `in "${zh}" (${en})`,
          word: zh,
        });
      }
    }

    // Prioritize workbook trace_items chars, then single-char & new vocab chars
    const prioritizedGlyphs: string[] = [];
    const seenG = new Set<string>();
    const addGlyph = (g: string) => {
      if (!/[\u4e00-\u9fff]/.test(g) || seenG.has(g)) return;
      seenG.add(g);
      prioritizedGlyphs.push(g);
    };

    for (const pt of raw.parts || []) {
      for (const pg of pt.pages || []) {
        if (pg.type === 'workbook_char_lesson') {
          if (Array.isArray(pg.trace_items)) {
            for (const t of pg.trace_items) {
              if (t.char) addGlyph([...String(t.char)][0]);
            }
          }
          if (Array.isArray(pg.similar_chars?.pair)) {
            for (const ch of pg.similar_chars.pair) addGlyph([...String(ch)][0]);
          }
          if (pg.polyphonic_char?.char) {
            addGlyph([...String(pg.polyphonic_char.char)][0]);
          }
        }
        if (
          (pg.type === 'hsk2_writing_practice' || pg.type === 'hsk3_writing_practice') &&
          Array.isArray(pg.pinyin_to_hanzi)
        ) {
          for (const it of pg.pinyin_to_hanzi) {
            if (it.answer) addGlyph([...String(it.answer)][0]);
          }
        }
      }
    }
    for (const g of charMeta.keys()) addGlyph(g);

    const charIdList: string[] = [];
    for (const g of prioritizedGlyphs) {
      const existing = lookupCharByGlyph(master, g);
      if (!existing) {
        console.warn(`[hskLoader] Unlisted character skipped in ${raw.lesson_id}: ${g}`);
        continue;
      }
      charIdList.push(existing.char_id);
    }
    resolvedCharIds = charIdList;

    // 2. Collect dialogue lines for Speaking Deck, Sentence Prompts & Listen-to-Build
    const dialogueLines: Array<{ zh: string; pinyin?: string; vi: string; en?: string }> = [];
    for (const pt of parts) {
      for (const pg of pt.pages) {
        if (pg.type === 'dialogue_lesson' && Array.isArray(pg.lines)) {
          for (const l of pg.lines) {
            const clean = String(l.zh || '').replace(/[\s，。！？,.!?]/g, '');
            if (clean.length >= 4 && clean.length <= 18) {
              dialogueLines.push({
                zh: l.zh,
                pinyin: l.pinyin,
                vi: l.vi || l.en || l.zh,
                en: l.en || l.vi || l.zh,
              });
            }
          }
        }
      }
    }

    // 3. Part 2 -> Add 口语卡片 (speak_deck_page) if missing
    const part2 = parts.find((p: any) => p.part_no === 2);
    if (part2 && !part2.pages.some((pg: any) => pg.type === 'speak_deck_page')) {
      const deckItems = dialogueLines.slice(0, 8);
      if (deckItems.length > 0) {
        part2.pages.splice(1, 0, {
          page_id: `${raw.lesson_id}_p2_speak_auto`,
          type: 'speak_deck_page',
          label_vi: 'Luyện nói',
          exType: 'W_SPEAK_DECK',
          deck_items: deckItems,
        });
      }
    }

    // 4. Part 4 -> Add 部首 (radical_practice), 汉字书写 (character_writing), 造句 (sentence_writing)
    const part4 = parts.find((p: any) => p.part_no === 4);
    if (part4) {
      // Radicals from workbook_char_lesson + target chars
      if (!part4.pages.some((pg: any) => pg.type === 'radical_practice')) {
        const compIds: string[] = [];
        const seenComp = new Set<string>();
        const allComps = Object.values(master.components);
        const addComp = (cid: string) => {
          if (!cid || seenComp.has(cid) || !master.components[cid]) return;
          seenComp.add(cid);
          compIds.push(cid);
        };
        for (const pg of part4.pages) {
          if (pg.type === 'workbook_char_lesson' && Array.isArray(pg.radicals)) {
            for (const r of pg.radicals) {
              const g = r.glyph || '';
              const match = allComps.find(
                (c) => c.glyph === g || (c.variants && c.variants.includes(g))
              );
              if (match) addComp(match.component_id);
            }
          }
        }
        for (const cid of resolvedCharIds.slice(0, 12)) {
          const ch = master.characters[cid];
          if (ch?.primary_radical_id) addComp(ch.primary_radical_id);
          for (const cc of ch?.components ?? []) addComp(cc.component_id);
        }
        if (compIds.length >= 2) {
          part4.pages.push({
            page_id: `${raw.lesson_id}_p4_radicals_auto`,
            type: 'radical_practice',
            label_vi: 'Bộ thủ',
            target_component_ids: compIds.slice(0, 6),
            exercises: ['R01', 'R02', 'R05'],
            radical_to_char_links: compIds.slice(0, 6).map((compId) => ({
              component_id: compId,
              char_ids: resolvedCharIds.filter((cid) => {
                const ch = master.characters[cid];
                return (
                  ch?.primary_radical_id === compId ||
                  ch?.components?.some((c) => c.component_id === compId)
                );
              }),
            })),
          });
        }
      }

      // Character Writing (Duolingo Intro -> C06 -> Trace -> Blind, chunked in micro-sets of 5 in UI)
      if (!part4.pages.some((pg: any) => pg.type === 'character_writing') && resolvedCharIds.length > 0) {
        const targetChars = [...resolvedCharIds];
        part4.pages.push({
          page_id: `${raw.lesson_id}_p4_chars_auto`,
          type: 'character_writing',
          label_vi: 'Viết chữ Hán',
          target_char_ids: targetChars,
          exercises: ['C06', 'C_TRACE', 'C_WRITE_BLIND'],
          auto_confusable_check: true,
          char_to_word_links: targetChars.map((cid) => {
            const glyph = master.characters[cid]?.char || '';
            return {
              char_id: cid,
              vocab_ids: vocabIds.filter((vid) => lookupVocab(master, vid)?.word.includes(glyph)).slice(0, 3),
            };
          }),
        });
      }

      // Sentence & Word Blind Writing (Mixed Duolingo Deck!)
      if (!part4.pages.some((pg: any) => pg.type === 'sentence_writing')) {
        const multiCharWords = vocabIds
          .filter((vid) => {
            const w = lookupVocab(master, vid)?.word || '';
            const hanziCount = [...w].filter((ch) => /[\u4e00-\u9fff]/.test(ch)).length;
            return hanziCount >= 2 && hanziCount <= 3;
          })
          .slice(0, 7);

        const sentencePrompts = dialogueLines.slice(0, 5).map((l) => ({
          vi: l.vi,
          en: l.en,
          answer_zh: l.zh,
        }));

        if (multiCharWords.length > 0 || sentencePrompts.length > 0) {
          part4.pages.push({
            page_id: `${raw.lesson_id}_p4_sentence_auto`,
            type: 'sentence_writing',
            label_vi: 'Viết từ & câu',
            word_blind_write_ids: multiCharWords,
            sentence_prompts: sentencePrompts,
          });
        }
      }
    }

    // 5. Part 5 -> Add 综合复习 (randomized_review) if missing
    const part5 = parts.find((p: any) => p.part_no === 5);
    if (part5 && !part5.pages.some((pg: any) => pg.type === 'randomized_review')) {
      const buildItems = dialogueLines.slice(0, 4).map((l) => {
        const cleanChars = [...l.zh.replace(/[\s，。！？,.!?]/g, '')];
        const tokens: string[] = [];
        for (let i = 0; i < cleanChars.length; i += 2) {
          tokens.push(cleanChars.slice(i, i + 2).join(''));
        }
        return { zh: l.zh, tokens };
      });
      part5.pages.push({
        page_id: `${raw.lesson_id}_p5_review_auto`,
        type: 'randomized_review',
        label_vi: 'Ôn tập tổng hợp',
        listen_to_build_hanzi: buildItems,
      });
    }
  }

  // Inject SayMei Extra Pack (HSK 1–3) at exact routed positions!
  const lvlKey = `hsk${raw.hsk_level || 1}`;
  const extraLevel = extraPack?.levels?.[lvlKey];
  if (extraLevel) {
    // A. sounds_warmup -> HSK 1 L01 -> Phần 3 -> 听力辨音 (pronunciation_drills)
    if (
      extraLevel.sounds_warmup &&
      extraLevel.sounds_warmup.target_lesson_id === raw.lesson_id
    ) {
      const part3 = parts.find((p: any) => p.part_no === 3);
      if (part3) {
        const drillsPg = part3.pages.find((pg: any) => pg.type === 'pronunciation_drills');
        if (drillsPg) {
          drillsPg.sounds_warmup = extraLevel.sounds_warmup;
        } else {
          part3.pages.push({
            page_id: `${raw.lesson_id}_p3_sounds_warmup`,
            type: 'pronunciation_drills',
            label_vi: 'Nghe & Phân biệt',
            exercises: [],
            sounds_warmup: extraLevel.sounds_warmup,
          });
        }
      }
    }

    // Collect all extra SayMei chapters targeting this lesson_id (some lessons have 2!)
    const matchedExtras = (extraLevel.lessons || []).filter(
      (ex: any) => ex.target_lesson_id === raw.lesson_id
    );

    if (matchedExtras.length > 0) {
      // B. words_ex_b (HSK 1 only) -> Phần 2 -> 综合练习 (above 口语卡片)
      const wordsExBBlocks = matchedExtras
        .filter((ex: any) => ex.words_ex_b)
        .map((ex: any) => ({
          saymei_no: ex.saymei_no,
          title: ex.title,
          ...ex.words_ex_b,
        }));
      if (wordsExBBlocks.length > 0) {
        const part2 = parts.find((p: any) => p.part_no === 2);
        if (part2) {
          const compPg = part2.pages.find((pg: any) => pg.type === 'comprehensive_exercises');
          if (compPg) {
            compPg.extra_words_ex_b = wordsExBBlocks;
          } else {
            const speakIdx = part2.pages.findIndex((pg: any) => pg.type === 'speak_deck_page');
            const newComp = {
              page_id: `${raw.lesson_id}_p2_comp_extra`,
              type: 'comprehensive_exercises',
              label_vi: 'Luyện tập tổng hợp',
              extra_words_ex_b: wordsExBBlocks,
            };
            if (speakIdx >= 0) part2.pages.splice(speakIdx, 0, newComp);
            else part2.pages.unshift(newComp);
          }
        }
      }

      // C. error_correction (HSK 1–3) -> Phần 2 -> 语法改错
      // HSK 1: above 口语卡片; HSK 2–3: below 综合练习 (and above 口语卡片)
      const ecItems = matchedExtras.flatMap((ex: any) => ex.error_correction?.items || []);
      if (ecItems.length > 0) {
        const part2 = parts.find((p: any) => p.part_no === 2);
        if (part2) {
          const ecPage = {
            page_id: `${raw.lesson_id}_p2_error_correction`,
            type: 'extra_error_correction',
            label_vi: 'Sửa lỗi ngữ pháp',
            items: ecItems,
          };
          const compIdx = part2.pages.findIndex((pg: any) => pg.type === 'comprehensive_exercises');
          const speakIdx = part2.pages.findIndex((pg: any) => pg.type === 'speak_deck_page');
          if ((raw.hsk_level || 1) >= 2 && compIdx >= 0) {
            part2.pages.splice(compIdx + 1, 0, ecPage);
          } else if (speakIdx >= 0) {
            part2.pages.splice(speakIdx, 0, ecPage);
          } else {
            part2.pages.push(ecPage);
          }
        }
      }

      // D. sentence_unscramble (HSK 1–3) -> Phần 4 -> inside 造句 (Step 1)
      const unscrambleItems = matchedExtras.flatMap((ex: any) => ex.sentence_unscramble?.items || []);
      if (unscrambleItems.length > 0) {
        const part4 = parts.find((p: any) => p.part_no === 4);
        if (part4) {
          const sentPg = part4.pages.find((pg: any) => pg.type === 'sentence_writing');
          if (sentPg) {
            sentPg.unscramble_items = unscrambleItems;
          } else {
            part4.pages.push({
              page_id: `${raw.lesson_id}_p4_sentence_extra`,
              type: 'sentence_writing',
              label_vi: 'Viết từ & câu',
              word_blind_write_ids: [],
              sentence_prompts: [],
              unscramble_items: unscrambleItems,
            });
          }
        }
      }

      // E. listening_reading (HSK 1–3) -> Phần 5 -> 听力短文
      // HSK 1: above 综合复习; HSK 2–3: between 模拟阅读 & 综合复习
      const stories = matchedExtras
        .filter((ex: any) => ex.listening_reading)
        .map((ex: any) => ({
          saymei_no: ex.saymei_no,
          title: ex.listening_reading.title || ex.title,
          title_vi: ex.listening_reading.title_vi || ex.title_vi,
          audio: ex.listening_reading.audio || ex.audio,
          text: ex.listening_reading.text || '',
          questions_tf: ex.listening_reading.questions_tf,
          questions_mcq: ex.listening_reading.questions_mcq,
        }));
      if (stories.length > 0) {
        const part5 = parts.find((p: any) => p.part_no === 5);
        if (part5) {
          const lrPage = {
            page_id: `${raw.lesson_id}_p5_listening_reading`,
            type: 'extra_listening_reading',
            label_vi: 'Nghe đoạn văn ngắn',
            stories,
          };
          const revIdx = part5.pages.findIndex((pg: any) => pg.type === 'randomized_review');
          if (revIdx >= 0) part5.pages.splice(revIdx, 0, lrPage);
          else part5.pages.push(lrPage);
        }
      }
    }

    // F. reviews (Checkpoints) -> Phần 5 -> 阶段测试 (bottom of Part 5)
    const matchedReviews = (extraLevel.reviews || []).filter(
      (r: any) => r.insert_after_lesson_id === raw.lesson_id
    );
    if (matchedReviews.length > 0) {
      const part5 = parts.find((p: any) => p.part_no === 5);
      if (part5) {
        for (const rev of matchedReviews) {
          part5.pages.push({
            page_id: `${raw.lesson_id}_p5_${rev.review_id}`,
            type: 'extra_checkpoint_review',
            label_vi: 'Kiểm tra giai đoạn',
            review_id: rev.review_id,
            title: rev.title || rev.title_vi,
            title_vi: rev.title_vi,
            best_reply: rev.best_reply,
            cloze_box: rev.cloze_box,
            cloze: rev.cloze,
            reading_mcq: rev.reading_mcq,
            unscramble: rev.unscramble,
          });
        }
      }
    }
  }

  // Remove any bare pronunciation_drills pages that have neither interactive exercises nor sounds_warmup,
  // and drop any parts that ended up empty after filtering dead/unanswerable pages.
  const cleanedParts = parts
    .map((pt: any) => ({
      ...pt,
      pages: (pt.pages || []).filter((pg: any) => {
        if (pg.type === 'pronunciation_drills') {
          const hasInteractive =
            Boolean(pg.sounds_warmup) ||
            (Array.isArray(pg.exercises) && pg.exercises.length > 0);
          return hasInteractive;
        }
        return true;
      }),
    }))
    .filter((pt: any) => pt.pages.length > 0);

  return {
    ...raw,
    vocab_ids: vocabIds,
    char_ids: resolvedCharIds,
    parts: cleanedParts,
  };
}

export async function loadLesson(lessonId: string): Promise<LessonData> {
  const existing = lessonCache.get(lessonId);
  if (existing) return existing;
  const [raw, master, extraPack] = await Promise.all([
    fetchJson<any>(`data/lessons/${lessonId}.json`),
    loadMasterData().catch(() => null),
    loadExtraPack().catch(() => null),
  ]);
  const data = normalizeLessonData(raw, master, extraPack);
  lessonCache.set(lessonId, data);
  return data;
}

function parseOptionStr(s: string): { key: string; zh?: string } {
  const m = String(s).trim().match(/^([A-F])\s+(.+)$/i);
  if (m) return { key: m[1].toUpperCase(), zh: m[2].trim() };
  return { key: String(s).trim().toUpperCase() };
}

function normalizeBankObj(obj?: Record<string, string> | Array<{ key: string; zh: string }>) {
  if (!obj) return undefined;
  if (Array.isArray(obj)) return obj;
  return Object.entries(obj).map(([key, zh]) => ({ key, zh: String(zh) }));
}

function normalizeMockTest(raw: any): MockTestData {
  // HSK 1 format already has `sections` array
  if (Array.isArray(raw.sections) && raw.sections.length > 0) {
    return {
      test_id: raw.test_id,
      hsk_level: raw.hsk_level || 1,
      title: raw.title,
      duration_minutes: raw.duration_minutes || 40,
      audio: raw.audio || `audio/mock_tests/hsk${raw.hsk_level || 1}_mock.mp3`,
      sections: raw.sections.map((sec: any) => ({
        section: sec.section,
        label_vi: String(sec.label_vi || '').replace(/\s*·\s*/g, ' '),
        parts: (sec.parts || []).map((p: any) => {
          const instr = String(p.instruction_vi || '').toLowerCase();
          let imageMode: 'per_question' | 'bank_af' | 'none' = 'none';
          if (instr.includes('a–f') || instr.includes('a-f')) {
            if (instr.includes('hình') || instr.includes('ảnh')) imageMode = 'bank_af';
          } else if (instr.includes('chọn hình') || instr.includes('hình đúng')) {
            imageMode = 'per_question';
          }
          return {
            ...p,
            imageMode,
          };
        }),
      })),
    };
  }

  // HSK 2 & HSK 3 format has `listening`, `reading`, `writing` objects
  const sections: MockTestData['sections'] = [];

  if (raw.listening) {
    const l = raw.listening;
    const parts: MockTestData['sections'][number]['parts'] = [];
    let partNum = 0;
    const roman = ['I', 'II', 'III', 'IV', 'V'];

    if (l.part1_image_choice) {
      partNum++;
      parts.push({
        part: roman[partNum - 1],
        range: l.part1_image_choice.range,
        instruction_vi: 'Nghe câu và chọn hình đúng (A/B/C).',
        imageMode: 'per_question',
        questions: (l.part1_image_choice.items || []).map((it: any) => ({
          q: it.q_no,
          options: (it.options || ['A', 'B', 'C']).map((k: string) => ({ key: k })),
          answer: it.answer,
          transcript: it.transcript,
        })),
      });
    }

    const imgDialogue = l.part2_dialogue_image || l.part1_dialogue_image;
    if (imgDialogue) {
      const sets = Object.entries(imgDialogue).filter(([k]) => k.startsWith('set'));
      sets.forEach(([, list]: [string, any], idx) => {
        if (!Array.isArray(list) || list.length === 0) return;
        partNum++;
        const firstQ = list[0]?.q_no;
        const lastQ = list[list.length - 1]?.q_no;
        parts.push({
          part: `${roman[partNum - 1]}${sets.length > 1 ? ` (${idx + 1})` : ''}`,
          range: `${firstQ}-${lastQ}`,
          instruction_vi: 'Nghe hội thoại và chọn hình phù hợp (A–F).',
          imageMode: 'bank_af',
          questions: list.map((it: any) => ({
            q: it.q_no,
            options: (it.options || ['A', 'B', 'C', 'D', 'E', 'F']).map((k: string) => ({ key: k })),
            answer: it.answer,
            transcript: it.transcript,
          })),
        });
      });
    }

    for (const key of ['part2_dialogue_mcq', 'part3_dialogue_mcq', 'part3_passage_mcq']) {
      const block = l[key];
      if (!block?.items) continue;
      partNum++;
      parts.push({
        part: roman[partNum - 1] || String(partNum),
        range: block.range,
        instruction_vi:
          key === 'part3_passage_mcq'
            ? 'Nghe đoạn ngắn và câu hỏi, chọn đáp án đúng.'
            : 'Nghe hội thoại và chọn đáp án đúng.',
        imageMode: 'none',
        questions: block.items.map((it: any) => ({
          q: it.q_no,
          options: (it.options || ['A', 'B', 'C']).map(parseOptionStr),
          answer: it.answer,
          transcript: it.transcript,
        })),
      });
    }

    const qCount = parts.reduce((s, p) => s + p.questions.length, 0);
    const lMin = raw.meta?.sections?.find((s: any) => s.name === 'Listening')?.minutes;
    sections.push({
      section: 'listening',
      label_vi: `Phần I: Nghe hiểu (${qCount} câu${lMin ? ` ~${lMin} phút` : ''})`,
      parts,
    });
  }

  if (raw.reading) {
    const r = raw.reading;
    const parts: MockTestData['sections'][number]['parts'] = [];
    let partNum = 0;
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];

    if (r.part1_sentence_image?.items) {
      partNum++;
      parts.push({
        part: roman[partNum - 1],
        range: r.part1_sentence_image.range,
        instruction_vi: 'Chọn hình khớp với câu (A–F).',
        imageMode: 'bank_af',
        questions: r.part1_sentence_image.items.map((it: any) => ({
          q: it.q_no,
          zh: it.zh,
          pinyin: it.pinyin,
          options: ['A', 'B', 'C', 'D', 'E', 'F'].map((k) => ({ key: k })),
          answer: it.answer,
        })),
      });
    }

    const handleSetsOrBlock = (block: any, labelVi: string) => {
      if (!block) return;
      if (Array.isArray(block.items)) {
        partNum++;
        const bank = normalizeBankObj(block.options);
        parts.push({
          part: roman[partNum - 1] || String(partNum),
          range: block.range,
          instruction_vi: labelVi,
          imageMode: 'none',
          bank,
          questions: block.items.map((it: any) => ({
            q: it.q_no,
            zh: it.sentence || it.prompt || it.zh,
            passage_zh: it.passage,
            question_zh: it.question,
            options: Array.isArray(it.options)
              ? it.options.map(parseOptionStr)
              : bank
              ? bank.map((b) => ({ key: b.key, zh: b.zh }))
              : undefined,
            answer: it.answer,
          })),
        });
      } else {
        const sets = Object.entries(block).filter(([k]) => k.startsWith('set'));
        sets.forEach(([, sub]: [string, any]) => {
          if (!sub?.items) return;
          partNum++;
          const bank = normalizeBankObj(sub.options);
          const firstQ = sub.items[0]?.q_no;
          const lastQ = sub.items[sub.items.length - 1]?.q_no;
          parts.push({
            part: roman[partNum - 1] || String(partNum),
            range: `${firstQ}-${lastQ}`,
            instruction_vi: labelVi,
            imageMode: 'none',
            bank,
            questions: sub.items.map((it: any) => ({
              q: it.q_no,
              zh: it.sentence || it.prompt || it.zh,
              options: bank ? bank.map((b) => ({ key: b.key, zh: b.zh })) : undefined,
              answer: it.answer,
            })),
          });
        });
      }
    };

    handleSetsOrBlock(r.part1_match, 'Ghép hai vế câu phù hợp.');
    handleSetsOrBlock(r.part2_cloze, 'Chọn từ điền vào chỗ trống.');
    handleSetsOrBlock(r.part3_match, 'Ghép câu hỏi với câu trả lời phù hợp.');
    handleSetsOrBlock(r.part3_mcq || r.part4_mcq, 'Đọc đoạn ngắn và chọn đáp án đúng.');

    const qCount = parts.reduce((s, p) => s + p.questions.length, 0);
    const rMin = raw.meta?.sections?.find((s: any) => s.name === 'Reading')?.minutes;
    sections.push({
      section: 'reading',
      label_vi: `Phần II: Đọc hiểu (${qCount} câu${rMin ? ` ${rMin} phút` : ''})`,
      parts,
    });
  }

  if (raw.writing) {
    const w = raw.writing;
    const parts: MockTestData['sections'][number]['parts'] = [];
    let partNum = 0;
    const roman = ['I', 'II', 'III'];

    if (w.part1_radical_assembly?.items) {
      partNum++;
      const bank = normalizeBankObj(w.part1_radical_assembly.options);
      parts.push({
        part: roman[partNum - 1],
        range: w.part1_radical_assembly.range,
        instruction_vi: 'Chọn bộ thủ ghép thành chữ Hán đúng theo Pinyin.',
        imageMode: 'none',
        bank,
        questions: w.part1_radical_assembly.items.map((it: any) => ({
          q: it.q_no,
          zh: `${it.given}  (${it.pinyin})`,
          target_char: it.target_char,
          options: bank ? bank.map((b) => ({ key: b.key, zh: b.zh })) : undefined,
          answer: it.answer,
          inputType: 'choice',
        })),
      });
    }

    const p2h = w.part2_pinyin_to_hanzi || w.part1_pinyin_to_hanzi;
    if (p2h?.items) {
      partNum++;
      parts.push({
        part: roman[partNum - 1],
        range: p2h.range,
        instruction_vi: 'Gõ chữ Hán tương ứng với Pinyin trong ngoặc.',
        imageMode: 'none',
        questions: p2h.items.map((it: any) => ({
          q: it.q_no,
          zh: it.sentence,
          target_pinyin: it.target_pinyin,
          answer: it.answer,
          inputType: 'hanzi',
        })),
      });
    }

    if (w.part2_sentence_making?.items) {
      partNum++;
      parts.push({
        part: roman[partNum - 1],
        range: w.part2_sentence_making.range,
        instruction_vi: 'Đặt câu hoàn chỉnh với từ cho sẵn.',
        imageMode: 'none',
        questions: w.part2_sentence_making.items.map((it: any) => ({
          q: it.q_no,
          zh: it.prompt_word,
          prompt_word: it.prompt_word,
          sample: it.sample,
          inputType: 'sentence',
        })),
      });
    }

    const qCount = parts.reduce((s, p) => s + p.questions.length, 0);
    const wMin = raw.meta?.sections?.find((s: any) => s.name === 'Writing')?.minutes;
    sections.push({
      section: 'writing',
      label_vi: `Phần III: Viết (${qCount} câu${wMin ? ` ${wMin} phút` : ''})`,
      parts,
    });
  }

  return {
    test_id: raw.test_id,
    hsk_level: raw.hsk_level || 2,
    title: raw.title,
    duration_minutes: raw.meta?.duration_minutes || raw.duration_minutes || 60,
    audio: raw.meta?.audio || raw.listening?.audio,
    sections,
  };
}

function normalizeOfficialClecMock(raw: any): MockTestData {
  const lvl = raw.hsk_level || 1;
  const imgDir = `images/mock_tests/hsk${lvl}`;
  const sections: MockTestData['sections'] = [];
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];

  const buildImageBank = (rangeTag: string, keys: string[], exampleKey?: string) =>
    keys.map((k) => ({
      key: k,
      url: `${imgDir}/hsk${lvl}_${rangeTag}_${k}.png`,
      isExample: exampleKey ? k.toUpperCase() === exampleKey.toUpperCase() : false,
    }));

  const markBankExample = (
    bank: Array<{ key: string; zh: string }> | undefined,
    exampleKey?: string
  ) =>
    bank?.map((b) => ({
      ...b,
      isExample: exampleKey ? b.key.toUpperCase() === exampleKey.toUpperCase() : false,
    }));

  // Official CLEC PDF 例如 (Example) definitions & example option keys per level/section/range
  const OFFICIAL_EXAMPLES: Record<string, { exampleKey?: string; example?: any }> = {
    // HSK 1
    '1:L:1-5': {
      example: {
        option_images: ['A', 'B', 'C'].map((k) => ({
          key: k,
          url: `images/mock_tests/hsk1/hsk1_example_${k}.png`,
        })),
        answer: 'C',
      },
    },
    '1:L:6-10': {
      example: {
        zh: '今天天气怎么样？',
        pinyin: 'Jīntiān tiānqì zěnmeyàng?',
        options: [
          { key: 'A', zh: '八岁', pinyin: 'bā suì' },
          { key: 'B', zh: '四个人', pinyin: 'sì ge rén' },
          { key: 'C', zh: '非常热', pinyin: 'fēicháng rè' },
        ],
        answer: 'C',
      },
    },
    '1:L:11-15': {
      exampleKey: 'C',
      example: {
        zh: '男：你好！  女：你好！很高兴认识你。',
        pinyin: 'Nán: Nǐ hǎo!  Nǚ: Nǐ hǎo! Hěn gāoxìng rènshi nǐ.',
        answer: 'C',
      },
    },
    '1:L:16-20': {
      example: {
        zh: '下午我去超市，我想买一些水果。',
        pinyin: 'Xiàwǔ wǒ qù chāoshì, wǒ xiǎng mǎi yìxiē shuǐguǒ.',
        question_zh: '她下午去哪儿？',
        question_pinyin: 'Tā xiàwǔ qù nǎr?',
        options: [
          { key: 'A', zh: '超市', pinyin: 'chāoshì' },
          { key: 'B', zh: '医院', pinyin: 'yīyuàn' },
          { key: 'C', zh: '学校', pinyin: 'xuéxiào' },
        ],
        answer: 'A',
      },
    },
    '1:R:21-25': {
      exampleKey: 'E',
      example: {
        zh: '我很喜欢这本书。',
        pinyin: 'Wǒ hěn xǐhuan zhè běn shū.',
        answer: 'E',
      },
    },
    '1:R:26-30': {
      exampleKey: 'F',
      example: {
        zh: '你喝水吗？',
        pinyin: 'Nǐ hē shuǐ ma?',
        answer: 'F',
        answer_note: '好的，谢谢！',
      },
    },
    '1:R:31-35': {
      exampleKey: 'D',
      example: {
        zh: '你（ D ）什么名字？',
        pinyin: 'Nǐ (   ) shénme míngzi?',
        answer: 'D',
        answer_note: '叫',
      },
    },
    '1:R:36-40': {
      example: {
        zh: '请问现在几点了？',
        pinyin: 'Qǐngwèn xiànzài jǐ diǎn le?',
        question_zh: '说话人想知道：',
        question_pinyin: 'Shuōhuàrén xiǎng zhīdào:',
        options: [
          { key: 'A', zh: '时间', pinyin: 'shíjiān' },
          { key: 'B', zh: '名字', pinyin: 'míngzi' },
          { key: 'C', zh: '天气', pinyin: 'tiānqì' },
        ],
        answer: 'A',
      },
    },

    // HSK 2
    '2:L:1-5': {
      example: {
        option_images: ['A', 'B', 'C'].map((k) => ({
          key: k,
          url: `images/mock_tests/hsk2/hsk2_example_${k}.png`,
        })),
        answer: 'A',
      },
    },
    '2:L:6-10': {
      exampleKey: 'D',
      example: {
        zh: '男：你喜欢什么运动？  女：我最喜欢踢足球。',
        pinyin: 'Nán: Nǐ xǐhuan shénme yùndòng?  Nǚ: Wǒ zuì xǐhuan tī zúqiú.',
        answer: 'D',
      },
    },
    '2:L:16-25': {
      example: {
        zh: '女：给您笔，请您在这儿写一下您的姓名。  男：好的，谢谢！',
        question_zh: '男的要写什么？',
        question_pinyin: 'Nán de yào xiě shénme?',
        options: [
          { key: 'A', zh: '姓名', pinyin: 'xìngmíng' },
          { key: 'B', zh: '日期', pinyin: 'rìqī' },
          { key: 'C', zh: '电话号码', pinyin: 'diànhuà hàomǎ' },
        ],
        answer: 'A',
      },
    },
    '2:R:26-30': {
      exampleKey: 'D',
      example: {
        zh: '每个星期六，我都去打篮球。',
        pinyin: 'Měi ge xīngqīliù, wǒ dōu qù dǎ lánqiú.',
        answer: 'D',
      },
    },
    '2:R:31-35': {
      exampleKey: 'E',
      example: {
        zh: '我来这里已经三年（ E ）了。',
        pinyin: 'Wǒ lái zhèlǐ yǐjīng sān nián (   ) le.',
        answer: 'E',
        answer_note: '多',
      },
    },
    '2:R:36-40': {
      exampleKey: 'E',
      example: {
        zh: '他出去了，一会儿就回来。',
        pinyin: 'Tā chūqù le, yíhuìr jiù huílái.',
        answer: 'E',
        answer_note: '李老师在哪儿？你看见他了吗？',
      },
    },
    '2:R:46-50': {
      example: {
        zh: '我爱跳舞，但是我跳得不好。',
        pinyin: 'Wǒ ài tiàowǔ, dànshì wǒ tiào de bù hǎo.',
        question_zh: '根据这句话，可以知道“我”：',
        options: [
          { key: 'A', zh: '跳得很好' },
          { key: 'B', zh: '喜欢跳舞' },
          { key: 'C', zh: '是舞蹈老师' },
        ],
        answer: 'B',
      },
    },
    '2:W:51-55': {
      exampleKey: 'E',
      example: {
        zh: '亻 + ( E ) + 么 → 什么',
        pinyin: 'shénme',
        answer: 'E',
        answer_note: '十 → 什么',
      },
    },
    '2:W:56-60': {
      example: {
        zh: '你想喝茶还（ 是 ）喝咖啡？',
        pinyin: 'Nǐ xiǎng hē chá hái ( shì ) hē kāfēi?',
        answer: '是',
      },
    },

    // HSK 3 (ZERO Pinyin in PDF except target_pinyin above blanks in Writing I!)
    '3:L:1-5': {
      exampleKey: 'D',
      example: {
        zh: '女：请问张经理在吗？  男：他正在开会，您半个小时以后再打，好吗？',
        answer: 'D',
      },
    },
    '3:L:11-20': {
      example: {
        zh: '女：一会儿要开会，麻烦你帮我搬一些椅子到楼上办公室。  男：没问题，我这就去。',
        question_zh: '男的要把椅子搬到哪儿？',
        options: [
          { key: 'A', zh: '教室' },
          { key: 'B', zh: '办公室' },
          { key: 'C', zh: '图书馆' },
        ],
        answer: 'B',
      },
    },
    '3:L:21-30': {
      example: {
        zh: '那个年轻人刚来公司不久，但工作非常认真，而且特别聪明，很多难解决的问题，他很快就能找到办法。',
        question_zh: '根据这段话，那个年轻人：',
        options: [
          { key: 'A', zh: '很聪明' },
          { key: 'B', zh: '很安静' },
          { key: 'C', zh: '很热情' },
        ],
        answer: 'A',
      },
    },
    '3:R:31-35': {
      exampleKey: 'E',
      example: {
        zh: '你知道怎么去国家图书馆吗？',
        answer: 'E',
        answer_note: '当然。我们先坐公交车，然后换地铁。',
      },
    },
    '3:R:41-45': {
      exampleKey: 'E',
      example: {
        zh: '中间那双（ E ）是谁的？',
        answer: 'E',
        answer_note: '鞋',
      },
    },
    '3:R:46-50': {
      exampleKey: 'D',
      example: {
        zh: 'A：你下午去哪儿？  B：我要去办（ D ）。',
        answer: 'D',
        answer_note: '护照',
      },
    },
    '3:R:51-60': {
      example: {
        zh: '您来早了一点儿，现在才八点半，我们九点上班。',
        question_zh: '他们几点上班？',
        options: [
          { key: 'A', zh: '8:00' },
          { key: 'B', zh: '8:30' },
          { key: 'C', zh: '9:00' },
        ],
        answer: 'C',
      },
    },
    '3:W:61-65': {
      example: {
        zh: '咱们一会儿（ dǎ → 打 ）车回家吧。',
        answer: '打',
      },
    },
    '3:W:66-70': {
      example: {
        image_url: 'images/mock_tests/hsk3/hsk3_example_66-70.png',
        prompt_word: '开心',
        sample: '他开心得跳起来了。',
      },
    },
  };

  const getOfficialEx = (secCode: 'L' | 'R' | 'W', rangeTag?: string) =>
    rangeTag ? OFFICIAL_EXAMPLES[`${lvl}:${secCode}:${rangeTag}`] : undefined;

  // SECTION 1: LISTENING
  if (raw.listening) {
    const l = raw.listening;
    const parts: MockTestData['sections'][number]['parts'] = [];
    let pNo = 0;

    if (l.part1_image_choice?.items) {
      pNo++;
      const exMeta = getOfficialEx('L', l.part1_image_choice.range);
      parts.push({
        part: roman[pNo - 1],
        range: l.part1_image_choice.range,
        instruction_vi: 'Nghe câu và chọn hình ảnh đúng (A / B / C).',
        template: 'per_question_images',
        imageMode: 'per_question',
        example: exMeta?.example,
        questions: l.part1_image_choice.items.map((it: any) => ({
          q: it.q_no,
          option_images: ['A', 'B', 'C'].map((k) => ({
            key: k,
            url: `${imgDir}/hsk${lvl}_${it.q_no}_${k}.png`,
          })),
          options: ['A', 'B', 'C'].map((k) => ({ key: k })),
          answer: it.answer,
          transcript: it.transcript,
        })),
      });
    }

    if (l.part2_best_reply?.items) {
      pNo++;
      const exMeta = getOfficialEx('L', l.part2_best_reply.range);
      parts.push({
        part: roman[pNo - 1],
        range: l.part2_best_reply.range,
        instruction_vi: 'Nghe câu hỏi và chọn câu trả lời phù hợp.',
        template: 'mcq',
        imageMode: 'none',
        example: exMeta?.example,
        questions: l.part2_best_reply.items.map((it: any) => ({
          q: it.q_no,
          options: (it.options || []).map(parseOptionStr),
          answer: it.answer,
          transcript: it.transcript,
        })),
      });
    }

    const imgDial = l.part3_dialogue_image || l.part2_dialogue_image || l.part1_dialogue_image;
    if (imgDial) {
      if (Array.isArray(imgDial.items)) {
        pNo++;
        const firstQ = imgDial.items[0]?.q_no;
        const lastQ = imgDial.items[imgDial.items.length - 1]?.q_no;
        const rangeTag = `${firstQ}-${lastQ}`;
        const keys = imgDial.items[0]?.options || ['A', 'B', 'C', 'D', 'E', 'F'];
        const exMeta = getOfficialEx('L', rangeTag);
        parts.push({
          part: roman[pNo - 1],
          range: rangeTag,
          instruction_vi: 'Nghe hội thoại và chọn hình phù hợp.',
          template: 'image_bank_match',
          imageMode: 'bank_af',
          example: exMeta?.example,
          bankImages: buildImageBank(rangeTag, keys, exMeta?.exampleKey),
          questions: imgDial.items.map((it: any) => ({
            q: it.q_no,
            options: (it.options || keys).map((k: string) => ({ key: k })),
            answer: it.answer,
            transcript: it.transcript,
          })),
        });
      } else {
        const sets = Object.entries(imgDial).filter(([k]) => k.startsWith('set'));
        const sharedPartIdx = pNo;
        pNo++;
        sets.forEach(([, list]: [string, any], idx) => {
          if (!Array.isArray(list) || list.length === 0) return;
          const firstQ = list[0]?.q_no;
          const lastQ = list[list.length - 1]?.q_no;
          const rangeTag = `${firstQ}-${lastQ}`;
          const keys = list[0]?.options || ['A', 'B', 'C', 'D', 'E', 'F'];
          const exMeta = getOfficialEx('L', rangeTag);
          parts.push({
            part: `${roman[sharedPartIdx]}${sets.length > 1 ? ` (${idx + 1})` : ''}`,
            range: rangeTag,
            instruction_vi: 'Nghe hội thoại và chọn hình phù hợp.',
            template: 'image_bank_match',
            imageMode: 'bank_af',
            example: exMeta?.example,
            bankImages: buildImageBank(rangeTag, keys, exMeta?.exampleKey),
            questions: list.map((it: any) => ({
              q: it.q_no,
              options: (it.options || keys).map((k: string) => ({ key: k })),
              answer: it.answer,
              transcript: it.transcript,
            })),
          });
        });
      }
    }

    for (const key of ['part2_dialogue_mcq', 'part3_dialogue_mcq', 'part3_passage_mcq', 'part4_passage_mcq']) {
      const block = l[key];
      if (!block?.items) continue;
      pNo++;
      const exMeta = getOfficialEx('L', block.range);
      parts.push({
        part: roman[pNo - 1] || String(pNo),
        range: block.range,
        instruction_vi: key.includes('passage')
          ? 'Nghe đoạn ngắn và câu hỏi, chọn đáp án đúng.'
          : 'Nghe hội thoại và chọn đáp án đúng.',
        template: 'mcq',
        imageMode: 'none',
        example: exMeta?.example,
        questions: block.items.map((it: any) => ({
          q: it.q_no,
          options: (it.options || ['A', 'B', 'C']).map(parseOptionStr),
          answer: it.answer,
          transcript: it.transcript,
        })),
      });
    }

    const qCount = parts.reduce((s, p) => s + p.questions.length, 0);
    const lMin = raw.meta?.sections?.find((s: any) => s.name === 'Listening')?.minutes;
    sections.push({
      section: 'listening',
      label_vi: `Phần I: Nghe hiểu (${qCount} câu${lMin ? `, ${lMin} phút` : ''})`,
      parts,
    });
  }

  // SECTION 2: READING
  if (raw.reading) {
    const r = raw.reading;
    const parts: MockTestData['sections'][number]['parts'] = [];
    let pNo = 0;

    if (r.part1_sentence_image?.items) {
      pNo++;
      const firstQ = r.part1_sentence_image.items[0]?.q_no;
      const lastQ = r.part1_sentence_image.items[r.part1_sentence_image.items.length - 1]?.q_no;
      const rangeTag = `${firstQ}-${lastQ}`;
      const exMeta = getOfficialEx('R', rangeTag);
      const exOpt = r.part1_sentence_image.example_option || exMeta?.exampleKey;
      const keys = ['A', 'B', 'C', 'D', 'E', 'F'];
      parts.push({
        part: roman[pNo - 1],
        range: rangeTag,
        instruction_vi: 'Đọc câu và chọn hình ảnh tương ứng.',
        template: 'image_bank_match',
        imageMode: 'bank_af',
        example: exMeta?.example,
        bankImages: buildImageBank(rangeTag, keys, exOpt),
        questions: r.part1_sentence_image.items.map((it: any) => ({
          q: it.q_no,
          zh: it.sentence || it.zh,
          pinyin: lvl <= 2 ? it.pinyin : undefined,
          options: keys.filter((k) => k !== exOpt).map((k) => ({ key: k })),
          answer: it.answer,
        })),
      });
    }

    const addBankOrSets = (block: any, labelVi: string) => {
      if (!block) return;
      if (Array.isArray(block.items)) {
        pNo++;
        const firstQ = block.items[0]?.q_no;
        const lastQ = block.items[block.items.length - 1]?.q_no;
        const rangeTag = block.range || `${firstQ}-${lastQ}`;
        const exMeta = getOfficialEx('R', rangeTag);
        const bank = markBankExample(normalizeBankObj(block.options), exMeta?.exampleKey);
        parts.push({
          part: roman[pNo - 1] || String(pNo),
          range: rangeTag,
          instruction_vi: labelVi,
          template: bank ? 'bank_cloze' : 'mcq',
          imageMode: 'none',
          example: exMeta?.example,
          bank,
          questions: block.items.map((it: any) => ({
            q: it.q_no,
            zh: it.sentence || it.prompt || it.zh,
            pinyin: lvl <= 2 ? it.pinyin : undefined,
            passage_zh: it.passage,
            question_zh: it.question,
            options: Array.isArray(it.options)
              ? it.options.map(parseOptionStr)
              : bank
              ? bank.map((b) => ({ key: b.key, zh: b.zh }))
              : undefined,
            answer: it.answer,
          })),
        });
      } else {
        const sets = Object.entries(block).filter(([k]) => k.startsWith('set'));
        const sharedPartIdx = pNo;
        pNo++;
        sets.forEach(([, sub]: [string, any], idx) => {
          if (!sub?.items) return;
          const firstQ = sub.items[0]?.q_no;
          const lastQ = sub.items[sub.items.length - 1]?.q_no;
          const rangeTag = `${firstQ}-${lastQ}`;
          const exMeta = getOfficialEx('R', rangeTag);
          const bank = markBankExample(normalizeBankObj(sub.options), exMeta?.exampleKey);
          parts.push({
            part: `${roman[sharedPartIdx]}${sets.length > 1 ? ` (${idx + 1})` : ''}`,
            range: rangeTag,
            instruction_vi: labelVi,
            template: 'bank_cloze',
            imageMode: 'none',
            example: exMeta?.example,
            bank,
            questions: sub.items.map((it: any) => ({
              q: it.q_no,
              zh: it.sentence || it.prompt || it.zh,
              pinyin: lvl <= 2 ? it.pinyin : undefined,
              options: bank ? bank.map((b) => ({ key: b.key, zh: b.zh })) : undefined,
              answer: it.answer,
            })),
          });
        });
      }
    };

    addBankOrSets(r.part1_match, 'Ghép hai vế hội thoại phù hợp.');
    addBankOrSets(r.part2_match, 'Ghép câu hỏi với câu trả lời phù hợp.');
    addBankOrSets(r.part2_cloze, 'Chọn từ điền vào chỗ trống.');
    addBankOrSets(r.part3_cloze, 'Chọn từ điền vào chỗ trống.');
    addBankOrSets(r.part3_match, 'Ghép hai vế hội thoại phù hợp.');
    addBankOrSets(r.part3_mcq || r.part4_mcq, 'Đọc đoạn ngắn và chọn đáp án đúng.');

    const qCount = parts.reduce((s, p) => s + p.questions.length, 0);
    const rMin = raw.meta?.sections?.find((s: any) => s.name === 'Reading')?.minutes;
    sections.push({
      section: 'reading',
      label_vi: `Phần II: Đọc hiểu (${qCount} câu${rMin ? `, ${rMin} phút` : ''})`,
      parts,
    });
  }

  // SECTION 3: WRITING (HSK 2 & 3)
  if (raw.writing) {
    const w = raw.writing;
    const parts: MockTestData['sections'][number]['parts'] = [];
    let pNo = 0;

    if (w.part1_radical_assembly?.items) {
      pNo++;
      const rangeTag = w.part1_radical_assembly.range || '51-55';
      const exMeta = getOfficialEx('W', rangeTag);
      const bank = markBankExample(
        normalizeBankObj(w.part1_radical_assembly.options),
        exMeta?.exampleKey
      );
      parts.push({
        part: roman[pNo - 1],
        range: rangeTag,
        instruction_vi: 'Chọn bộ thủ ghép thành từ đúng theo Pinyin.',
        template: 'radical_cloze',
        imageMode: 'none',
        example: exMeta?.example,
        bank,
        questions: w.part1_radical_assembly.items.map((it: any) => ({
          q: it.q_no,
          zh: it.prompt,
          pinyin: it.word_pinyin,
          answer_word: it.answer_word,
          options: bank ? bank.map((b) => ({ key: b.key, zh: b.zh })) : undefined,
          answer: it.answer_option || it.answer,
          inputType: 'choice',
        })),
      });
    }

    const p2h = w.part2_pinyin_to_hanzi || w.part1_pinyin_to_hanzi;
    if (p2h?.items) {
      pNo++;
      const rangeTag = p2h.range;
      const exMeta = getOfficialEx('W', rangeTag);
      parts.push({
        part: roman[pNo - 1],
        range: rangeTag,
        instruction_vi: 'Viết chữ Hán tương ứng với Pinyin trong ngoặc.',
        template: 'pinyin_to_hanzi',
        imageMode: 'none',
        example: exMeta?.example,
        questions: p2h.items.map((it: any) => ({
          q: it.q_no,
          zh: it.sentence,
          target_pinyin: it.target_pinyin,
          answer: it.answer,
          inputType: 'hanzi',
        })),
      });
    }

    if (w.part2_sentence_making?.items) {
      pNo++;
      const rangeTag = w.part2_sentence_making.range || '66-70';
      const exMeta = getOfficialEx('W', rangeTag);
      parts.push({
        part: roman[pNo - 1],
        range: rangeTag,
        instruction_vi: 'Nhìn hình và dùng từ cho sẵn viết một câu hoàn chỉnh.',
        template: 'image_sentence',
        imageMode: 'none',
        example: exMeta?.example,
        questions: w.part2_sentence_making.items.map((it: any) => ({
          q: it.q_no,
          zh: it.prompt_word,
          prompt_word: it.prompt_word,
          image_url: `${imgDir}/hsk${lvl}_${it.q_no}.png`,
          sample: it.sample,
          inputType: 'sentence',
        })),
      });
    }

    const qCount = parts.reduce((s, p) => s + p.questions.length, 0);
    const wMin = raw.meta?.sections?.find((s: any) => s.name === 'Writing')?.minutes;
    sections.push({
      section: 'writing',
      label_vi: `Phần III: Viết (${qCount} câu${wMin ? `, ${wMin} phút` : ''})`,
      parts,
    });
  }

  return {
    test_id: raw.test_id,
    hsk_level: lvl,
    title: raw.title,
    duration_minutes: raw.meta?.duration_minutes || 40,
    audio: `audio/mock_tests/hsk${lvl}_mock.mp3`,
    sections,
  };
}

export async function loadMockTest(testId: string): Promise<MockTestData> {
  const existing = mockTestCache.get(testId);
  if (existing) return existing;

  const officialPack = await loadOfficialMocksPack();
  if (officialPack?.mocks) {
    const match = Object.values(officialPack.mocks).find((m: any) => m.test_id === testId);
    if (match) {
      const normalized = normalizeOfficialClecMock(match);
      mockTestCache.set(testId, normalized);
      return normalized;
    }
  }

  const raw = await fetchJson<any>(`data/lessons/${testId}.json`);
  const data = normalizeMockTest(raw);
  mockTestCache.set(testId, data);
  return data;
}

export function lookupVocab(master: MasterData, id: string | null | undefined): VocabEntry | null {
  if (!id) return null;
  return master.vocab[id] ?? master.supplementalVocab[id] ?? null;
}

export function lookupChar(master: MasterData, id: string | null | undefined): CharacterEntry | null {
  if (!id) return null;
  return master.characters[id] ?? null;
}

export function lookupCharByGlyph(master: MasterData, glyph: string): CharacterEntry | null {
  for (const entry of Object.values(master.characters)) {
    if (entry.char === glyph) return entry;
  }
  return null;
}

export function lookupComponent(master: MasterData, id: string | null | undefined): ComponentEntry | null {
  if (!id) return null;
  return master.components[id] ?? null;
}

export function lookupCast(master: MasterData, speakerId: string): CastMember {
  if (master.cast[speakerId]) return master.cast[speakerId];
  const byName = Object.values(master.cast).find(
    (c) => c.name_zh === speakerId || c.short_zh === speakerId
  );
  if (byName) return byName;
  return {
    id: speakerId,
    name_zh: speakerId,
    short_zh: speakerId,
    pinyin: '',
    role_vi: '',
    emoji: '💬',
    color: '#EBF7FF',
    avatar_url: null,
  };
}

export function lookupConfusables(master: MasterData, itemId: string): ConfusablePair[] {
  return master.confusables.by_item_id?.[itemId] ?? [];
}

export function getWordsContainingChar(master: MasterData, charId: string, charGlyph?: string): VocabEntry[] {
  const out: VocabEntry[] = [];
  const seen = new Set<string>();
  const scan = (dict: Record<string, VocabEntry>) => {
    for (const v of Object.values(dict)) {
      if (seen.has(v.word_group_id)) continue;
      if (
        (v.char_ids && v.char_ids.includes(charId)) ||
        (charGlyph && v.word.includes(charGlyph))
      ) {
        seen.add(v.word_group_id);
        out.push(v);
      }
    }
  };
  scan(master.vocab);
  scan(master.supplementalVocab);
  return out;
}

export function getCharsUsingComponent(master: MasterData, componentId: string): CharacterEntry[] {
  const out: CharacterEntry[] = [];
  for (const ch of Object.values(master.characters)) {
    const has =
      ch.primary_radical_id === componentId ||
      ch.components?.some((c) => c.component_id === componentId) ||
      ch.slots?.some((s) => s.component_id === componentId);
    if (has) out.push(ch);
  }
  return out;
}

const POS_TOKEN_MAP: Record<string, string> = {
  n: 'danh từ',
  noun: 'danh từ',
  v: 'động từ',
  verb: 'động từ',
  adj: 'tính từ',
  a: 'tính từ',
  adv: 'trạng từ',
  num: 'số từ',
  pron: 'đại từ',
  pronoun: 'đại từ',
  pr: 'đại từ',
  prep: 'giới từ',
  conj: 'liên từ',
  m: 'lượng từ',
  mw: 'lượng từ',
  clf: 'lượng từ',
  measure: 'lượng từ',
  part: 'trợ từ',
  pt: 'trợ từ',
  int: 'thán từ',
  interj: 'thán từ',
  pn: 'danh từ riêng',
  'prop-n': 'danh từ riêng',
  prop: 'danh từ riêng',
  aux: 'động từ năng nguyện',
  modal: 'động từ năng nguyện',
  suf: 'hậu tố',
  pref: 'tiền tố',
  prefix: 'tiền tố',
  'time-n': 'danh từ thời gian',
  time: 'danh từ thời gian',
  loc: 'phương vị từ',
  phr: 'cụm từ',
  'n-phr': 'cụm danh từ',
  'v-phr': 'cụm động từ',
  'v-sep': 'động từ ly hợp',
  vo: 'động từ ly hợp',
  'dir-comp': 'bổ ngữ xu hướng',
  attr: 'định ngữ',
  idiom: 'thành ngữ',
  onom: 'từ tượng thanh',
};

/** Converts ALL single & compound English POS tags like (v/n), (adj, n), (prop-n) to clean Vietnamese */
export function formatPosVi(raw: string | undefined | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(/\s*\|\s*/g, '; ')
    .replace(/\(([^()]+)\)/g, (full, inner: string) => {
      const trimmed = inner.trim();
      const lower = trimmed.toLowerCase();
      if (POS_TOKEN_MAP[lower]) return `(${POS_TOKEN_MAP[lower]})`;

      // Check if every slash/comma/dash-separated token is a known POS tag (or already Vietnamese POS)
      const parts = trimmed.split(/(\s*[/,]\s*|\s+-\s+)/);
      let translatedAny = false;
      const mapped = parts.map((seg) => {
        if (/^\s*[/,]\s*$/.test(seg) || /^\s+-\s+$/.test(seg)) return seg.trim() === '-' ? ' / ' : seg.includes('/') ? ' / ' : ', ';
        const key = seg.trim().toLowerCase();
        if (POS_TOKEN_MAP[key]) {
          translatedAny = true;
          return POS_TOKEN_MAP[key];
        }
        return seg.trim();
      });
      if (!translatedAny) return full;
      // Only accept replacement when all non-separator parts were valid POS or Vietnamese POS
      const allPos = parts
        .filter((s) => !/^\s*[/,]\s*$/.test(s) && !/^\s+-\s+$/.test(s))
        .every((s) => {
          const k = s.trim().toLowerCase();
          return Boolean(POS_TOKEN_MAP[k]) || /lượng từ|danh từ|động từ|tính từ|trạng từ|số từ|đại từ|giới từ|liên từ|trợ từ|thán từ|phó từ/.test(k);
        });
      return allPos ? `(${mapped.join('')})` : full;
    })
    .trim();
}

export function getVocabMeaning(v: VocabEntry, lang: UiLang = 'vi'): string {
  if (lang === 'en') {
    const rawEn = v.primary_sense?.meaning_en || v.combined_meaning_en;
    if (rawEn) return formatPosEn(rawEn);
    return formatPosEn(v.primary_sense?.meaning_vi || v.combined_meaning_vi);
  }
  return formatPosVi(v.primary_sense?.meaning_vi || v.combined_meaning_vi);
}

export function getCharMeaning(c: CharacterEntry, lang: UiLang = 'vi'): string {
  if (lang === 'en') {
    return formatPosEn(c.meaning_en || c.meaning_vi);
  }
  return formatPosVi(c.meaning_vi);
}

export function getComponentMeaning(r: ComponentEntry, lang: UiLang = 'vi'): string {
  if (lang === 'en') return (r.meaning_en || r.meaning_vi || '').trim();
  return (r.meaning_vi || r.meaning_en || '').trim();
}
