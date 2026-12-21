import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(process.cwd());
const extraRoot = process.argv[2] || 'C:/Users/Mandy/Downloads/HSK1-3/extra hsk1-hsk3';

const jsonSrc = path.join(extraRoot, 'saymei_trimmed_hsk1_2_3.json');
const jsonDestDir = path.join(projectRoot, 'public', 'data', 'extra');
const jsonDest = path.join(jsonDestDir, 'saymei_trimmed_hsk1_2_3.json');

fs.mkdirSync(jsonDestDir, { recursive: true });
fs.copyFileSync(jsonSrc, jsonDest);

const pack = JSON.parse(fs.readFileSync(jsonDest, 'utf8'));

const folderByLevel = {
  hsk1: 'audio hsk 1',
  hsk2: 'audio hsk 2',
  hsk3: 'audio hsk 3',
};

let copiedCount = 0;
const missing = [];

for (const [lvlKey, srcSub] of Object.entries(folderByLevel)) {
  const lvlData = pack.levels?.[lvlKey];
  if (!lvlData) continue;
  const srcDir = path.join(extraRoot, srcSub);
  const destDir = path.join(projectRoot, 'public', 'audio', 'saymei', lvlKey);
  fs.mkdirSync(destDir, { recursive: true });

  for (const lesson of lvlData.lessons || []) {
    const rawName = lesson.raw_download_name;
    const targetRel = lesson.audio; // e.g. audio/saymei/hsk2/ch-01.mp3
    if (!rawName || !targetRel) continue;
    const srcFile = path.join(srcDir, rawName);
    const destFile = path.join(projectRoot, 'public', targetRel);
    if (!fs.existsSync(srcFile)) {
      missing.push(`${lvlKey}: ${srcFile}`);
      continue;
    }
    fs.mkdirSync(path.dirname(destFile), { recursive: true });
    fs.copyFileSync(srcFile, destFile);
    copiedCount++;
  }
}

console.log('Extra SayMei pack synced!', {
  jsonDest,
  copiedCount,
  missingCount: missing.length,
  missing,
});
