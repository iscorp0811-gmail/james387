// 현장 이야기 — 원고 읽기·검사 (content/field/*.md, 그림은 images/field/001.jpg)
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontMatter, parseBool } from '../../assets/js/rules.js';

export const FIELD_INFO = {
  title: '현장 이야기',
  subtitle: '30년, 식품 현장에서 몸으로 배운 것들',
  en: 'Notes from the Field',
};

/* 분류 — 이름은 여기서만 바꾸면 됩니다. */
export const FIELD_CATS = ['고기 고르는 법', '일하는 법'];

const clean = (v) => String(v ?? '').normalize('NFC').trim();

export function loadField(root) {
  const dir = path.join(root, 'content/field');
  const errors = [];
  const list = [];
  if (!fs.existsSync(dir)) return { list, errors };
  const seen = new Map();
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.toLowerCase().endsWith('.md') || f.startsWith('_') || f.toLowerCase() === 'readme.md') continue;
    const where = `content/field/${f}`;
    const { data, body } = parseFrontMatter(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!parseBool(data['공개'], false)) continue; // '공개: 예'가 있어야만 올라갑니다
    const number = parseInt(clean(data['번호']).replace(/[^\d]/g, ''), 10);
    const title = clean(data['제목']);
    const cat = clean(data['분류']);
    const threads = clean(data['스레드주소']);
    if (!Number.isInteger(number) || number < 1) { errors.push(`[${where}] '번호'가 없거나 올바르지 않습니다.`); continue; }
    if (seen.has(number)) { errors.push(`[${where}] 번호 ${number}이(가) ${seen.get(number)} 과 겹칩니다.`); continue; }
    if (!title) { errors.push(`[${where}] '제목'이 비어 있습니다.`); continue; }
    if (!FIELD_CATS.includes(cat)) { errors.push(`[${where}] '분류'는 ${FIELD_CATS.join(' · ')} 중 하나여야 합니다.`); continue; }
    if (threads && !/^https:\/\/www\.threads\.com\//.test(threads)) { errors.push(`[${where}] '스레드주소'는 https://www.threads.com/ 으로 시작해야 합니다.`); continue; }
    if (!body.trim()) { errors.push(`[${where}] 본문이 비어 있습니다.`); continue; }
    const id = String(number).padStart(3, '0');
    const image = ['webp', 'jpg', 'png'].map((x) => `images/field/${id}.${x}`).find((p) => fs.existsSync(path.join(root, p))) || '';
    const imageAlt = clean(data['그림설명']);
    if (image && !imageAlt) { errors.push(`[${where}] 그림이 있으면 '그림설명'도 적어야 합니다.`); continue; }
    seen.set(number, where);
    list.push({ number, id, title, cat, threads, image, imageAlt, body: body.trim(), summary: clean(data['요약']) });
  }
  list.sort((a, b) => a.number - b.number);
  return { list, errors };
}
