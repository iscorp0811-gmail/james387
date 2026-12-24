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

/* ---------------- 외국어 (content/gojeon-translations/001.txt — 지티 회신 양식 그대로) ----------------
   파일 하나에 [en] [ja] [id] [es] [tl] [vi] 가 차례로 들어 있고, 한국어가 공개된 편만 올라갑니다. */
export const GOJEON_T = {
  en: { title: 'Old Tales for Today', subtitle: 'Seeing our everyday lives in stories from the past', cats: { work: 'Workplace Life', family: 'Family Life', life: 'Everyday Life' }, all: 'All' },
  ja: { title: 'JAMES CHOの古典物語', subtitle: '昔の故事に、今日の一日を映す', cats: { work: '職場生活', family: '家庭生活', life: '日常生活' }, all: 'すべて' },
  id: { title: 'Kisah Klasik JAMES CHO', subtitle: 'Bercermin pada kisah masa lalu untuk memahami hari ini', cats: { work: 'Kehidupan di Tempat Kerja', family: 'Kehidupan Keluarga', life: 'Kehidupan Sehari-hari' }, all: 'Semua' },
  es: { title: 'Relatos clásicos de JAMES CHO', subtitle: 'Mirar nuestro día a día a través de relatos del pasado', cats: { work: 'Vida laboral', family: 'Vida familiar', life: 'Vida cotidiana' }, all: 'Todos' },
  tl: { title: 'Mga Klasikong Kuwento ni JAMES CHO', subtitle: 'Pag-unawa sa araw nating ito sa pamamagitan ng mga kuwento noon', cats: { work: 'Buhay sa Trabaho', family: 'Buhay Pamilya', life: 'Araw-araw na Buhay' }, all: 'Lahat' },
  vi: { title: 'Chuyện xưa của JAMES CHO', subtitle: 'Soi chiếu ngày hôm nay qua những điển tích xưa', cats: { work: 'Cuộc sống nơi công sở', family: 'Cuộc sống gia đình', life: 'Cuộc sống thường ngày' }, all: 'Tất cả' },
};

export function loadGojeonTranslations(root, koList) {
  const dir = path.join(root, 'content/gojeon-translations');
  const errors = [];
  const byLang = Object.fromEntries(Object.keys(GOJEON_T).map((c) => [c, []]));
  if (!fs.existsSync(dir)) return { byLang, errors };
  for (const f of fs.readdirSync(dir).sort()) {
    const m = f.match(/^(\d{3})\.txt$/);
    if (!m) continue;
    const where = `content/gojeon-translations/${f}`;
    const ko = koList.find((x) => x.id === m[1]);
    if (!ko) { errors.push(`[${where}] 공개된 한국어 글이 없습니다.`); continue; }
    const text = fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').normalize('NFC');
    const parts = text.split(/^\s*\[(en|ja|id|es|tl|vi)\]\s*$/m);
    const got = {};
    for (let i = 1; i < parts.length; i += 2) {
      if (got[parts[i]]) errors.push(`[${where}] [${parts[i]}] 가 두 번 있습니다.`);
      got[parts[i]] = parts[i + 1];
    }
    const paras = (s) => s.trim().split(/\n\s*\n/).length;
    for (const lang of Object.keys(GOJEON_T)) {
      const b = got[lang];
      if (!b) { errors.push(`[${where}] [${lang}] 번역이 없습니다.`); continue; }
      const one = (k) => clean((b.match(new RegExp(`^${k}[ \\t]*:[ \\t]*(.*)$`, 'm')) || [])[1]);
      const at = b.search(/^본문[ \t]*:/m);
      const body = at < 0 ? '' : b.slice(at).replace(/^본문[ \t]*:/, '').split('\n').map((l) => l.trim()).join('\n').trim();
      const title = one('제목');
      const imageAlt = one('그림설명');
      const bad = [];
      if (!title) bad.push('제목 없음');
      if (!imageAlt) bad.push('그림설명 없음');
      if (!body) bad.push('본문 없음');
      else if (paras(body) !== paras(ko.body)) bad.push(`문단 수가 한국어와 다름 (${paras(body)} / ${paras(ko.body)})`);
      if (/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(title + imageAlt + body)) bad.push('한글이 남아 있음');
      if (bad.length) { errors.push(`[${where}] [${lang}] ${bad.join(', ')}`); continue; }
      const hook = body.split(/\n\s*\n/)[0].replace(/\n/g, lang === 'ja' ? '' : ' ');
      byLang[lang].push({ number: ko.number, id: ko.id, cat: ko.cat, image: ko.image, title, imageAlt, body, hook });
    }
  }
  return { byLang, errors };
}
