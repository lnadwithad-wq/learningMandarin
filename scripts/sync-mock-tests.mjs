import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(process.cwd());
const mockRoot = process.argv[2] || 'C:/Users/Mandy/Downloads/HSK1-3/mock test';

const jsonDestDir = path.join(projectRoot, 'public', 'data', 'mock_tests');
const imgDestRoot = path.join(projectRoot, 'public', 'images', 'mock_tests');
const audioDestDir = path.join(projectRoot, 'public', 'audio', 'mock_tests');

fs.mkdirSync(jsonDestDir, { recursive: true });
fs.mkdirSync(imgDestRoot, { recursive: true });
fs.mkdirSync(audioDestDir, { recursive: true });

const jsonSrc = path.join(mockRoot, 'hsk1_2_3_official_clec_mocks_COMPLETE.json');
const jsonDest = path.join(jsonDestDir, 'hsk1_2_3_official_clec_mocks_COMPLETE.json');
fs.copyFileSync(jsonSrc, jsonDest);

const imgCounts = {};
for (const lvl of [1, 2, 3]) {
  const srcDir = path.join(mockRoot, `hsk${lvl}_images`);
  const destDir = path.join(imgDestRoot, `hsk${lvl}`);
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;
  if (fs.existsSync(srcDir)) {
    for (const f of fs.readdirSync(srcDir)) {
      if (/\.(png|jpg|jpeg|webp)$/i.test(f)) {
        fs.copyFileSync(path.join(srcDir, f), path.join(destDir, f));
        count++;
      }
    }
  }
  imgCounts[`hsk${lvl}`] = count;

  const mp3Src = path.join(mockRoot, `HSK ${lvl} (3.0) - File nghe đề mẫu.mp3`);
  const mp3Dest = path.join(audioDestDir, `hsk${lvl}_mock.mp3`);
  if (fs.existsSync(mp3Src)) {
    fs.copyFileSync(mp3Src, mp3Dest);
  }
}

console.log('Mock tests synced permanently!', {
  jsonDest,
  imgCounts,
  audiosCopied: [1, 2, 3].filter((l) => fs.existsSync(path.join(audioDestDir, `hsk${l}_mock.mp3`))),
});
