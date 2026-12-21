import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(process.cwd());
const rootDownloads = process.argv[2] || 'C:/Users/Mandy/Downloads/HSK1-3';

const bundles = [
  {
    level: 1,
    dir: path.join(rootDownloads, 'hsk1_COMPLETE_MASTER_BUNDLE_FINAL'),
    tbAudio: path.join(rootDownloads, 'hsk1_COMPLETE_MASTER_BUNDLE_FINAL', 'HSK 1 Textbook Audios'),
    wbAudio: path.join(rootDownloads, 'hsk1_COMPLETE_MASTER_BUNDLE_FINAL', 'hsk-1-workbook-audio'),
  },
  {
    level: 2,
    dir: path.join(rootDownloads, 'hsk2_COMPLETE_MASTER_BUNDLE_v2'),
    tbAudio: path.join(rootDownloads, 'HSK-2-textbook-audio-files'),
    wbAudio: path.join(rootDownloads, 'HSK-2-workbook-audio-files'),
  },
  {
    level: 3,
    dir: path.join(rootDownloads, 'hsk3_COMPLETE_MASTER_BUNDLE_v2'),
    tbAudio: path.join(rootDownloads, 'HSK-3-textbook-audio-files'),
    wbAudio: path.join(rootDownloads, 'HSK-3-workbook-audio-files'),
  },
];

const publicDataDir = path.join(projectRoot, 'public', 'data');
const publicMasterDir = path.join(publicDataDir, 'master');
const publicLessonsDir = path.join(publicDataDir, 'lessons');

fs.mkdirSync(publicMasterDir, { recursive: true });
fs.mkdirSync(publicLessonsDir, { recursive: true });

// 1. Copy master JSONs from all bundles
let masterCount = 0;
for (const b of bundles) {
  const srcMaster = path.join(b.dir, 'data', 'master');
  if (!fs.existsSync(srcMaster)) continue;
  for (const file of fs.readdirSync(srcMaster)) {
    if (!file.endsWith('.json')) continue;
    fs.copyFileSync(path.join(srcMaster, file), path.join(publicMasterDir, file));
    masterCount++;
  }
}

// 2. Copy lessons & mock tests + build manifest
const courses = {
  hsk1: {
    course_id: 'hsk1',
    level: 1,
    title_zh: 'HSK 1 标准教程',
    title_vi: 'HSK 1',
    subtitle_vi: '15 bài học nền tảng',
    available: false,
    lessons: [],
    mock_tests: [],
  },
  hsk2: {
    course_id: 'hsk2',
    level: 2,
    title_zh: 'HSK 2 标准教程',
    title_vi: 'HSK 2',
    subtitle_vi: '15 bài học sơ trung cấp',
    available: false,
    lessons: [],
    mock_tests: [],
  },
  hsk3: {
    course_id: 'hsk3',
    level: 3,
    title_zh: 'HSK 3 标准教程',
    title_vi: 'HSK 3',
    subtitle_vi: '18 bài học trung cấp',
    available: false,
    lessons: [],
    mock_tests: [],
  },
};

const grammarIndex = [];
const referencedAudios = new Set();

function extractVocabIds(data) {
  if (Array.isArray(data.vocab_ids) && data.vocab_ids.length > 0) return data.vocab_ids;
  if (Array.isArray(data.vocab_list) && data.vocab_list.length > 0) {
    return data.vocab_list.map((v) => v.id).filter(Boolean);
  }
  const set = new Set();
  for (const p of data.parts || []) {
    for (const pg of p.pages || []) {
      for (const id of pg.new_vocab_ids || []) set.add(id);
    }
  }
  return [...set];
}

function extractUniqueChars(data) {
  if (Array.isArray(data.char_ids) && data.char_ids.length > 0) return data.char_ids;
  const set = new Set();
  for (const v of data.vocab_list || []) {
    for (const ch of [...(v.zh || '')]) {
      if (/[\u4e00-\u9fff]/.test(ch)) set.add(ch);
    }
  }
  return [...set];
}

function countMockQuestions(data) {
  if (data.meta?.total_questions) return data.meta.total_questions;
  if (Array.isArray(data.sections)) {
    return data.sections.reduce(
      (sum, sec) => sum + (sec.parts || []).reduce((ps, p) => ps + (p.questions?.length || 0), 0),
      0
    );
  }
  return 40;
}

for (const b of bundles) {
  const srcLessons = path.join(b.dir, 'data', 'lessons');
  if (!fs.existsSync(srcLessons)) continue;

  for (const file of fs.readdirSync(srcLessons).sort()) {
    if (!file.endsWith('.json')) continue;
    const fullSrc = path.join(srcLessons, file);
    fs.copyFileSync(fullSrc, path.join(publicLessonsDir, file));
    const rawText = fs.readFileSync(fullSrc, 'utf8');
    const data = JSON.parse(rawText);

    // Collect audio refs for verification
    const audioMatches = rawText.match(/audio\/hsk[123]\/(?:tb|wb)\/[^"'\s]+\.mp3/g) || [];
    for (const m of audioMatches) referencedAudios.add(m);

    if (data.test_id) {
      const level = data.hsk_level || b.level;
      const cKey = `hsk${level}`;
      if (courses[cKey]) {
        const audioPath =
          data.meta?.audio ||
          data.listening?.audio ||
          `audio/hsk${level}/wb/mock-test-hsk${level}.mp3`;
        referencedAudios.add(audioPath);
        courses[cKey].mock_tests.push({
          test_id: data.test_id,
          hsk_level: level,
          title: data.title,
          duration_minutes: data.duration_minutes || data.meta?.duration_minutes || 40,
          file: `data/lessons/${file}`,
          audio: audioPath,
          question_count: countMockQuestions(data),
        });
      }
      continue;
    }

    if (data.lesson_id) {
      const level = data.hsk_level || b.level;
      const cKey = `hsk${level}`;
      const totalPages = (data.parts || []).reduce((sum, p) => sum + (p.pages?.length || 0), 0);
      const grammarCount = (data.parts || []).reduce(
        (sum, part) =>
          sum +
          (part.pages || []).reduce((ps, page) => {
            if (Array.isArray(page.grammar_points)) {
              for (let gIdx = 0; gIdx < page.grammar_points.length; gIdx++) {
                const gp = page.grammar_points[gIdx];
                const rawTitle = String(gp.title_zh || gp.title || '');
                const titleZh = rawTitle.includes('·') ? rawTitle.split('·')[0].trim() : rawTitle.trim();
                const readAloud = Array.isArray(gp.read_aloud)
                  ? gp.read_aloud
                  : Array.isArray(gp.examples)
                  ? gp.examples.map((ex) =>
                      typeof ex === 'string'
                        ? { zh: ex }
                        : { zh: ex.zh || '', pinyin: ex.pinyin, vi: ex.vi || '' }
                    )
                  : [];
                grammarIndex.push({
                  ...gp,
                  grammar_id: gp.grammar_id || gp.id || `${page.page_id}_gp_${gIdx}`,
                  title_zh: titleZh,
                  title_vi: gp.title_vi || '',
                  explanation_vi: gp.explanation_vi || gp.explanation || '',
                  read_aloud: readAloud,
                  lesson_id: data.lesson_id,
                  lesson_no: data.lesson_no,
                  hsk_level: level,
                  part_id: part.part_id,
                  page_id: page.page_id,
                });
              }
              return ps + page.grammar_points.length;
            }
            return ps;
          }, 0),
        0
      );

      const vIds = extractVocabIds(data);
      const cIds = extractUniqueChars(data);

      if (courses[cKey]) {
        courses[cKey].available = true;
        courses[cKey].lessons.push({
          lesson_id: data.lesson_id,
          hsk_level: level,
          lesson_no: data.lesson_no,
          title: data.title,
          file: `data/lessons/${file}`,
          vocab_count: vIds.length,
          char_count: cIds.length,
          grammar_count: grammarCount,
          page_count: totalPages,
          vocab_ids: vIds,
          char_ids: cIds,
        });
      }
    }
  }
}

for (const c of Object.values(courses)) {
  c.lessons.sort((a, b) => a.lesson_no - b.lesson_no);
}

const manifest = {
  generated_at: new Date().toISOString(),
  courses: [courses.hsk1, courses.hsk2, courses.hsk3],
  grammar_points: grammarIndex,
};

fs.writeFileSync(path.join(publicDataDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

// 3. Copy & normalize MP3s for HSK 1, 2, 3
function copyMp3Tree(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;
  function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.toLowerCase().endsWith('.mp3')) {
        const normName = entry.name.replace(/^0+/, '');
        fs.copyFileSync(full, path.join(destDir, normName));
        count++;
      }
    }
  }
  if (fs.existsSync(srcDir)) walk(srcDir);
  return count;
}

const audioCounts = {};
for (const b of bundles) {
  const tbDest = path.join(projectRoot, 'public', 'audio', `hsk${b.level}`, 'tb');
  const wbDest = path.join(projectRoot, 'public', 'audio', `hsk${b.level}`, 'wb');
  const tb = copyMp3Tree(b.tbAudio, tbDest);
  const wb = copyMp3Tree(b.wbAudio, wbDest);

  // Alias mock-test-hskN.mp3 -> mock_listening.mp3 so both naming conventions resolve
  const mockSrc = path.join(wbDest, `mock-test-hsk${b.level}.mp3`);
  const mockAlias = path.join(wbDest, 'mock_listening.mp3');
  if (fs.existsSync(mockSrc) && !fs.existsSync(mockAlias)) {
    fs.copyFileSync(mockSrc, mockAlias);
  }
  audioCounts[`hsk${b.level}`] = { tb, wb };
}

// 4. Verify 100% audio reference match!
const missingAudio = [];
for (const ref of referencedAudios) {
  const target = path.join(projectRoot, 'public', ref);
  if (!fs.existsSync(target)) missingAudio.push(ref);
}

console.log('Sync complete!', {
  masterCount,
  hsk1Lessons: courses.hsk1.lessons.length,
  hsk2Lessons: courses.hsk2.lessons.length,
  hsk3Lessons: courses.hsk3.lessons.length,
  mockTests:
    courses.hsk1.mock_tests.length +
    courses.hsk2.mock_tests.length +
    courses.hsk3.mock_tests.length,
  grammarPoints: grammarIndex.length,
  audioCounts,
  totalReferencedAudios: referencedAudios.size,
  missingAudioCount: missingAudio.length,
  missingAudioSample: missingAudio.slice(0, 10),
});
