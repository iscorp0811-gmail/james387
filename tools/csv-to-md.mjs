// 엑셀/구글 시트에서 내보낸 CSV 를 한 편씩 원고 파일(.md)로 바꿉니다.
// 사용법: node tools/csv-to-md.mjs 내파일.csv            → content/stories/ 에 001.md … 생성
//        node tools/csv-to-md.mjs 내파일.csv --overwrite  → 같은 번호 파일이 있어도 덮어쓰기
// 첫 줄(제목줄): 번호,제목,주제,작성일,대표이미지,스레드주소,공개,추천,딸에게,요약,본문
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeText, csvToObjects } from './lib/csv.mjs';
import { mapKeys, pad3 } from './lib/content.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2];
const overwrite = process.argv.includes('--overwrite');
if (!file) { console.error('사용법: node tools/csv-to-md.mjs 파일.csv'); process.exit(1); }
const rows = csvToObjects(decodeText(fs.readFileSync(file)));
const dir = path.join(ROOT, 'content/stories');
fs.mkdirSync(dir, { recursive: true });
let made = 0, skipped = 0;
for (const row of rows) {
  const r = mapKeys(row);
  const n = parseInt(String(r.number || '').replace(/[^\d]/g, ''), 10);
  if (!n || !r.title) { console.warn(`⚠️  ${row.__row}번째 줄: 번호 또는 제목이 없어 건너뜁니다.`); skipped++; continue; }
  const out = path.join(dir, `${pad3(n)}.md`);
  if (fs.existsSync(out) && !overwrite) { console.warn(`⚠️  ${pad3(n)}.md 가 이미 있어 건너뜁니다. (덮어쓰려면 --overwrite)`); skipped++; continue; }
  const one = (v) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim();
  fs.writeFileSync(out, `---
번호: ${n}
제목: ${one(r.title)}
주제: ${one(r.topic)}
작성일: ${one(r.date)}
대표이미지: ${one(r.image)}
스레드주소: ${one(r.threads)}
공개: ${one(r.published) || '예'}
추천: ${one(r.featured) || '아니오'}
딸에게: ${one(r.daughter) || '아니오'}
요약: ${one(r.summary)}
---
${String(r.body ?? '').replace(/\r\n?/g, '\n').trim()}
`);
  made++;
}
console.log(`✅ 원고 파일 ${made}개 생성, ${skipped}개 건너뜀 → content/stories/`);
