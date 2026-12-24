/**
 * Batched client-side Gemini AI Grader for Mandarin sentence writing & situational description.
 * - Reads `VITE_GEMINI_API_KEY` from `.env` (gitignored).
 * - Grades ALL written sentences in ONE batched call to save API quota.
 * - Returns concise Vietnamese feedback (NO em dashes) + a short Chinese tip.
 */

import type { UiLang } from './i18n';

export type SentenceGradeStatus = 'pass' | 'close' | 'incomplete' | 'error';

export interface SentenceGradeResult {
  item_id: string;
  status: SentenceGradeStatus;
  feedback_vi: string;
  tip_zh?: string;
  source: 'ai' | 'local';
}

export interface BatchSentenceInput {
  item_id: string;
  prompt: string;
  sampleAnswer?: string;
  userSentence: string;
  requiredWord?: string;
}

const MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
] as const;

const REQUEST_TIMEOUT_MS = 22_000;

export function getGeminiApiKey(): string {
  return ((import.meta.env.VITE_GEMINI_API_KEY as string | undefined) || '').trim();
}

function cleanNoEmDash(text: string): string {
  return String(text || '')
    .replace(/\s*[—–]\s*/g, '. ')
    .replace(/\.\s*\./g, '.')
    .trim();
}

const BATCH_SYSTEM_PROMPT_EN = `You are a Mandarin Chinese HSK 1-3 teacher grading a batch of sentences written by an English-speaking learner.

GRADING RULES:
1. The learner must write a COMPLETE Chinese sentence (with subject and predicate, not isolated fragments).
2. If the sentence is GRAMMATICALLY CORRECT and SEMANTICALLY APPROPRIATE for the prompt/keyword, grade it "pass". Accept creative valid sentences as well as textbook dialogue sentences.
3. Choose exactly 1 of the 4 statuses:
   - "incomplete": blank or only 1-2 isolated characters, not a full sentence.
   - "pass": complete, grammatical, and natural for the prompt.
   - "close": complete and understandable, with minor grammar, measure word, or word-order issues.
   - "error": major grammar mistake or wrong meaning.
4. \`feedback_vi\`: write at most 1 short, clear sentence in ENGLISH. NEVER use em dashes (— or –), use periods only.
5. \`tip_zh\`: 1 short tip or natural Chinese reference sentence in Mandarin (or "" if already "pass").

Return ONLY valid JSON matching the schema with exact order and \`item_id\`.`;

const BATCH_SYSTEM_PROMPT = `Bạn là giáo viên tiếng Trung HSK 1-3 chấm một loạt câu viết của học viên Việt Nam.

QUY TẮC CHẤM:
1. Học viên phải VIẾT TRỌN VẸN CÂU tiếng Trung (có đủ chủ ngữ và vị ngữ, không chỉ điền mảnh từ rời rạc).
2. Chỉ cần câu viết ĐÚNG NGỮ PHÁP và HỢP NGỮ NGHĨA với tình huống/từ gợi ý thì chấm "pass". Chấp nhận cả câu sáng tạo lẫn câu lấy từ bài hội thoại đã học.
3. Chọn đúng 1 trong 4 trạng thái \`status\`:
   - "incomplete": để trống hoặc chỉ gõ 1-2 chữ rời rạc, chưa thành câu hoàn chỉnh.
   - "pass": câu trọn vẹn, đúng ngữ pháp, hợp ngữ nghĩa.
   - "close": câu trọn vẹn, hiểu được ý, có lỗi nhỏ về ngữ pháp, lượng từ hoặc trật tự từ.
   - "error": sai ngữ pháp nặng hoặc lệch nghĩa.
4. \`feedback_vi\`: tối đa 1 câu tiếng Việt thật ngắn gọn, rõ ràng. TUYỆT ĐỐI KHÔNG dùng dấu gạch ngang dài (— hoặc –), chỉ dùng dấu chấm.
5. \`tip_zh\`: 1 mẹo ngắn hoặc 1 câu tiếng Trung tự nhiên để tham khảo (viết bằng tiếng Trung, ngắn gọn; nếu đã "pass" vẫn có thể gợi ý 1 mẹo ngắn gọn hoặc để "").

Trả về duy nhất JSON hợp lệ theo schema với đúng thứ tự và \`item_id\`.`;

const BATCH_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    results: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          item_id: { type: 'STRING' },
          status: { type: 'STRING', enum: ['pass', 'close', 'incomplete', 'error'] },
          feedback_vi: { type: 'STRING' },
          tip_zh: { type: 'STRING' },
        },
        required: ['item_id', 'status', 'feedback_vi', 'tip_zh'],
      },
    },
  },
  required: ['results'],
};

function normalizeZhText(s: string): string {
  return s.replace(/[\s，。！？,.!?;；：:、\-—"'“”‘’]/g, '').trim();
}

function localGradeSingle(
  item: BatchSentenceInput,
  missingKeyNote = false,
  lang: UiLang = 'vi'
): SentenceGradeResult {
  const cleanUser = item.userSentence.trim();
  const hanziOnly = cleanUser.replace(/[^\u4e00-\u9fff]/g, '');

  if (!cleanUser) {
    return {
      item_id: item.item_id,
      status: 'incomplete',
      feedback_vi: lang === 'en' ? 'No sentence written yet.' : 'Chưa viết câu nào.',
      tip_zh: item.sampleAnswer || '',
      source: 'local',
    };
  }

  if (hanziOnly.length < 3) {
    return {
      item_id: item.item_id,
      status: 'incomplete',
      feedback_vi:
        lang === 'en'
          ? 'Please write a complete Chinese sentence.'
          : 'Cần viết trọn vẹn cả câu tiếng Trung.',
      tip_zh: item.sampleAnswer || '',
      source: 'local',
    };
  }

  if (
    item.sampleAnswer &&
    normalizeZhText(cleanUser) === normalizeZhText(item.sampleAnswer) &&
    hanziOnly.length >= 4
  ) {
    return {
      item_id: item.item_id,
      status: 'pass',
      feedback_vi:
        lang === 'en' ? 'Grammatically correct and natural.' : 'Đúng ngữ pháp và tự nhiên.',
      tip_zh: '',
      source: 'local',
    };
  }

  if (item.requiredWord && !cleanUser.includes(item.requiredWord)) {
    return {
      item_id: item.item_id,
      status: 'close',
      feedback_vi:
        lang === 'en'
          ? `Include the word "${item.requiredWord}" in your sentence.`
          : `Cần dùng từ "${item.requiredWord}" trong câu.`,
      tip_zh: item.sampleAnswer || '',
      source: 'local',
    };
  }

  return {
    item_id: item.item_id,
    status: 'pass',
    feedback_vi: missingKeyNote
      ? lang === 'en'
        ? 'Complete sentence recorded. Add VITE_GEMINI_API_KEY in .env for detailed grammar grading.'
        : 'Đã ghi nhận câu trọn vẹn. Dán VITE_GEMINI_API_KEY vào file .env để chấm ngữ pháp chi tiết.'
      : lang === 'en'
      ? 'Complete sentence recorded. Compare with the model answer below.'
      : 'Đã ghi nhận câu trọn vẹn. Bạn đối chiếu thêm câu mẫu nhé.',
    tip_zh: item.sampleAnswer || '',
    source: 'local',
  };
}

export async function gradeChineseSentenceBatch(
  items: BatchSentenceInput[],
  lang: UiLang = 'vi'
): Promise<SentenceGradeResult[]> {
  const localMap = new Map<string, SentenceGradeResult>();
  const toSend: BatchSentenceInput[] = [];

  for (const item of items) {
    const cleanUser = item.userSentence.trim();
    const hanziOnly = cleanUser.replace(/[^\u4e00-\u9fff]/g, '');
    if (!cleanUser || hanziOnly.length < 3) {
      localMap.set(item.item_id, localGradeSingle(item, false, lang));
    } else if (
      item.sampleAnswer &&
      normalizeZhText(cleanUser) === normalizeZhText(item.sampleAnswer) &&
      hanziOnly.length >= 4
    ) {
      localMap.set(item.item_id, localGradeSingle(item, false, lang));
    } else {
      toSend.push(item);
    }
  }

  if (toSend.length === 0) {
    return items.map((it) => localMap.get(it.item_id)!);
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    for (const it of toSend) {
      localMap.set(it.item_id, localGradeSingle(it, true, lang));
    }
    return items.map((it) => localMap.get(it.item_id)!);
  }

  let lastErr = '';
  for (let i = 0; i < MODELS.length; i++) {
    const model = MODELS[i];
    if (i > 0) {
      await new Promise((r) => setTimeout(r, 900));
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: lang === 'en' ? BATCH_SYSTEM_PROMPT_EN : BATCH_SYSTEM_PROMPT }],
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: JSON.stringify({
                    items: toSend.map((it) => ({
                      item_id: it.item_id,
                      prompt: it.prompt,
                      required_word: it.requiredWord || '',
                      sample_reference: it.sampleAnswer || '',
                      student_sentence: it.userSentence.trim(),
                    })),
                  }),
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            responseSchema: BATCH_RESPONSE_SCHEMA,
          },
        }),
      });
      globalThis.clearTimeout(timer);
      if (!res.ok) {
        lastErr = `HTTP ${res.status}`;
        continue;
      }
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;
      const parsed = JSON.parse(rawText) as {
        results?: Array<{
          item_id: string;
          status: SentenceGradeStatus;
          feedback_vi: string;
          tip_zh?: string;
        }>;
      };
      for (const r of parsed.results || []) {
        localMap.set(r.item_id, {
          item_id: r.item_id,
          status: r.status || 'close',
          feedback_vi: cleanNoEmDash(r.feedback_vi || (lang === 'en' ? 'Graded.' : 'Đã chấm xong.')),
          tip_zh: cleanNoEmDash(r.tip_zh || ''),
          source: 'ai',
        });
      }
      return items.map((it) => localMap.get(it.item_id) ?? localGradeSingle(it, false, lang));
    } catch (e) {
      globalThis.clearTimeout(timer);
      const isAbort = e instanceof Error && e.name === 'AbortError';
      lastErr = isAbort
        ? `timeout (${REQUEST_TIMEOUT_MS / 1000}s)`
        : String(e instanceof Error ? e.message : e);
    }
  }

  for (const it of toSend) {
    localMap.set(it.item_id, {
      ...localGradeSingle(it, false, lang),
      feedback_vi:
        lang === 'en'
          ? `Could not reach the grading service (${lastErr || 'network error'}). Please compare with the model answer.`
          : `Không kết nối được dịch vụ chấm câu (${lastErr || 'lỗi mạng'}). Bạn đối chiếu thêm với câu mẫu nhé.`,
    });
  }
  return items.map((it) => localMap.get(it.item_id)!);
}

export interface GeneratedQaExercise {
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

export interface GeneratedQaResponse {
  title: string;
  note: string;
  exercises: GeneratedQaExercise[];
  source: 'ai' | 'local';
}

const QA_SYSTEM_PROMPT_VI = `Bạn là giáo viên tiếng Trung HSK 1-3 trả lời câu hỏi của học viên Việt Nam.

YÊU CẦU:
1. \`title\`: tiêu đề ngắn gọn (tối đa 10 từ).
2. \`note\`: ghi chú cực kỳ ngắn gọn, súc tích, dễ nhớ (3-5 dòng ngắn, có ví dụ tiếng Trung ngắn kèm nghĩa tiếng Việt). KHÔNG dùng dấu gạch ngang dài (— hoặc –), KHÔNG viết lời mở đầu rườm rà.
3. \`exercises\`: ĐÚNG 3 câu trắc nghiệm chọn đáp án (A, B, C, D) để kiểm tra khả năng phân biệt hoặc hiểu câu liên quan trực tiếp đến câu hỏi.
   - KHÔNG hiện Pinyin trong đề câu hỏi hoặc đáp án trắc nghiệm (chỉ dùng chữ Hán / tiếng Việt).
   - Mỗi câu gồm \`question\`, \`options\` (đúng 4 lựa chọn dạng "A. ...", "B. ...", "C. ...", "D. ..."), \`answer\` ("A" | "B" | "C" | "D"), và \`explanation\` (1 câu tiếng Việt ngắn gọn).

Trả về duy nhất JSON hợp lệ theo schema.`;

const QA_SYSTEM_PROMPT_EN = `You are a Mandarin Chinese HSK 1-3 teacher answering a learner's question in English.

REQUIREMENTS:
1. \`title\`: concise short title (max 10 words).
2. \`note\`: ultra-concise, clear study note (3-5 short lines, with brief Chinese examples and English glosses). NEVER use em dashes (— or –), NO filler intros.
3. \`exercises\`: EXACTLY 3 multiple-choice questions (A, B, C, D) testing differentiation, usage, or sentence comprehension directly related to the question.
   - Do NOT show Pinyin in the question prompt or answer choices.
   - Each item has \`question\`, \`options\` (exactly 4 choices formatted "A. ...", "B. ...", "C. ...", "D. ..."), \`answer\` ("A" | "B" | "C" | "D"), and \`explanation\` (1 short English sentence).

Return ONLY valid JSON matching the schema.`;

const QA_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    note: { type: 'STRING' },
    exercises: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          question: { type: 'STRING' },
          options: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
          answer: { type: 'STRING', enum: ['A', 'B', 'C', 'D'] },
          explanation: { type: 'STRING' },
        },
        required: ['question', 'options', 'answer', 'explanation'],
      },
    },
  },
  required: ['title', 'note', 'exercises'],
};

export async function askMandarinQuestion(
  question: string,
  lang: UiLang = 'vi',
  contextLabel?: string
): Promise<GeneratedQaResponse> {
  const cleanQ = question.trim();
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      lang === 'en'
        ? 'Missing VITE_GEMINI_API_KEY in .env.'
        : 'Chưa có VITE_GEMINI_API_KEY trong file .env.'
    );
  }

  let lastErr = '';
  for (let i = 0; i < MODELS.length; i++) {
    const model = MODELS[i];
    if (i > 0) await new Promise((r) => setTimeout(r, 800));
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: lang === 'en' ? QA_SYSTEM_PROMPT_EN : QA_SYSTEM_PROMPT_VI }],
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: contextLabel
                    ? `Context: ${contextLabel}\nQuestion: ${cleanQ}`
                    : cleanQ,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            responseMimeType: 'application/json',
            responseSchema: QA_RESPONSE_SCHEMA,
          },
        }),
      });
      globalThis.clearTimeout(timer);
      if (!res.ok) {
        lastErr = `HTTP ${res.status}`;
        continue;
      }
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;
      const parsed = JSON.parse(rawText) as {
        title?: string;
        note?: string;
        exercises?: GeneratedQaExercise[];
      };
      const exercises = (parsed.exercises || []).slice(0, 3).map((ex) => ({
        question: cleanNoEmDash(ex.question || ''),
        options: (ex.options || []).slice(0, 4).map((o) => cleanNoEmDash(o)),
        answer: String(ex.answer || 'A').trim().toUpperCase().slice(0, 1),
        explanation: cleanNoEmDash(ex.explanation || ''),
      }));
      return {
        title: cleanNoEmDash(parsed.title || cleanQ.slice(0, 48)),
        note: cleanNoEmDash(parsed.note || ''),
        exercises,
        source: 'ai',
      };
    } catch (e) {
      globalThis.clearTimeout(timer);
      const isAbort = e instanceof Error && e.name === 'AbortError';
      lastErr = isAbort
        ? `timeout (${REQUEST_TIMEOUT_MS / 1000}s)`
        : String(e instanceof Error ? e.message : e);
    }
  }

  throw new Error(
    lang === 'en'
      ? `Could not generate answer (${lastErr || 'network error'}).`
      : `Không thể tạo câu trả lời (${lastErr || 'lỗi mạng'}).`
  );
}
