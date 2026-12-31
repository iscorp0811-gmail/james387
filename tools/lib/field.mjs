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

/* 영상(선택): images/field/005-ko.mp4 처럼 언어별로 올립니다. 그 언어 영상이 없으면 영어 → 한국어 순으로 씁니다. */
function findVideo(root, id, lang) {
  for (const l of [lang, 'en', 'ko']) {
    const src = `images/field/${id}-${l}.mp4`;
    if (!fs.existsSync(path.join(root, src))) continue;
    const poster = `images/field/${id}-${l}-poster.jpg`;
    return { src, poster: fs.existsSync(path.join(root, poster)) ? poster : '' };
  }
  return null;
}

/* 외국어 제목 — 이름은 여기서만 바꾸면 됩니다. */
export const FIELD_T = {
  en: { title: 'Notes from the Field', subtitle: 'What thirty years in food taught my hands' },
  ja: { title: '現場の話', subtitle: '食品の現場で三十年、体で覚えたこと' },
  es: { title: 'Notas del oficio', subtitle: 'Lo que treinta años en la alimentación enseñaron a mis manos' },
  id: { title: 'Catatan dari Lapangan', subtitle: 'Yang saya pelajari selama tiga puluh tahun di dunia pangan' },
  tl: { title: 'Mga Tala mula sa Trabaho', subtitle: 'Ang natutuhan ko sa tatlumpung taon sa larangan ng pagkain' },
  vi: { title: 'Chuyện nghề', subtitle: 'Những điều tôi học được sau ba mươi năm trong ngành thực phẩm' },
};

/* 외국어 원고: content/field-translations/005.en.md — 한국어 원고가 공개된 편만 올라갑니다. */
export function loadFieldTranslations(root, list) {
  const byLang = Object.fromEntries(Object.keys(FIELD_T).map((c) => [c, []]));
  const errors = [];
  const dir = path.join(root, 'content/field-translations');
  if (!fs.existsSync(dir)) return { byLang, errors };
  for (const f of fs.readdirSync(dir).sort()) {
    const m = f.match(/^(\d{3})\.([a-z]{2})\.md$/);
    if (!m) continue;
    const where = `content/field-translations/${f}`;
    const ko = list.find((x) => x.id === m[1]);
    if (!byLang[m[2]]) { errors.push(`[${where}] 지원하지 않는 언어입니다.`); continue; }
    if (!ko) continue;
    const { data, body } = parseFrontMatter(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!parseBool(data['공개'], false)) continue;
    const title = clean(data['제목']);
    if (!title || !body.trim()) { errors.push(`[${where}] 제목이나 본문이 비어 있습니다.`); continue; }
    byLang[m[2]].push({ ...ko, title, summary: clean(data['요약']), imageAlt: clean(data['그림설명']), videoAlt: clean(data['영상설명']), body: body.trim(), video: ko.video ? findVideo(root, ko.id, m[2]) : null });
  }
  return { byLang, errors };
}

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
    list.push({ number, id, title, cat, threads, image, imageAlt, body: body.trim(), summary: clean(data['요약']), date: clean(data['작성일']), video: findVideo(root, id, 'ko'), videoAlt: clean(data['영상설명']) });
  }
  list.sort((a, b) => a.number - b.number);
  return { list, errors };
}
