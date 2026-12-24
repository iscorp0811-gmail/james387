// 조성오의 고전이야기 — 원고 읽기·검사 (content/gojeon/*.md, 그림은 images/gojeon/001.jpg)
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontMatter, parseBool } from '../../assets/js/rules.js';

export const GOJEON_INFO = {
  title: '조성오의 고전이야기',
  subtitle: '옛 고사에 오늘의 하루를 비추다',
  en: 'Old Tales for Today',
};

/* 분류 — 이름·순서는 여기서만 바꾸면 됩니다. */
export const GOJEON_CATS = [
  { slug: 'work', name: '직장생활', desc: '일터에서 다시 읽는 옛 고사' },
  { slug: 'family', name: '가정생활', desc: '집 안에서 다시 읽는 옛 고사' },
  { slug: 'life', name: '일반생활', desc: '하루를 살아가며 다시 읽는 옛 고사' },
];

const clean = (v) => String(v ?? '').normalize('NFC').trim();

export function loadGojeon(root) {
  const dir = path.join(root, 'content/gojeon');
  const errors = [];
  const list = [];
  if (!fs.existsSync(dir)) return { list, errors };
  const seen = new Map();
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.toLowerCase().endsWith('.md') || f.startsWith('_') || f.toLowerCase() === 'readme.md') continue;
    const where = `content/gojeon/${f}`;
    const { data, body } = parseFrontMatter(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!parseBool(data['공개'], false)) continue; // '공개: 예'가 있어야만 올라갑니다
    const number = parseInt(clean(data['번호']).replace(/[^\d]/g, ''), 10);
    const title = clean(data['제목']);
    const cat = GOJEON_CATS.find((c) => c.name === clean(data['분류']));
    if (!Number.isInteger(number) || number < 1) { errors.push(`[${where}] '번호'가 없거나 올바르지 않습니다.`); continue; }
    if (seen.has(number)) { errors.push(`[${where}] 번호 ${number}이(가) ${seen.get(number)} 과 겹칩니다.`); continue; }
    if (!title) { errors.push(`[${where}] '제목'이 비어 있습니다.`); continue; }
    if (!cat) { errors.push(`[${where}] '분류'는 ${GOJEON_CATS.map((c) => c.name).join(' · ')} 중 하나여야 합니다.`); continue; }
    if (!body.trim()) { errors.push(`[${where}] 본문이 비어 있습니다.`); continue; }
    const id = String(number).padStart(3, '0');
    const image = ['webp', 'jpg', 'png'].map((x) => `images/gojeon/${id}.${x}`).find((p) => fs.existsSync(path.join(root, p))) || '';
    const imageAlt = clean(data['그림설명']);
    if (image && !imageAlt) { errors.push(`[${where}] 그림이 있으면 '그림설명'도 적어야 합니다.`); continue; }
    seen.set(number, where);
    const hook = body.trim().split(/\n\s*\n/)[0].split('\n').map((l) => l.trim()).join(' ');
    list.push({ number, id, title, cat: cat.slug, image, imageAlt, body: body.trim(), hook });
  }
  list.sort((a, b) => a.number - b.number);
  return { list, errors };
}
