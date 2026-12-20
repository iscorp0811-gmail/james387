// 도명도사의 사자풀이 — 원고 읽기·검사 (content/saja/*.md)
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontMatter, parseBool } from '../../assets/js/rules.js';

export const SAJA_INFO = {
  title: '도명도사의 사자풀이',
  subtitle: '네 글자로 읽는 요즘 이야기',
  en: "Master Domyeong's Four-Word Wisdom",
};

/* 상황별 칸 — 이름·순서는 여기서만 바꾸면 됩니다. */
export const SAJA_CATS = [
  { slug: 'work', name: '일과 직장', en: 'Work', desc: '일터에서 매일 마주치는 장면' },
  { slug: 'family', name: '가족', en: 'Family', desc: '가장 가까운 사람들과의 하루' },
  { slug: 'people', name: '사람 사이', en: 'People', desc: '친구·동료·이웃과 주고받는 마음' },
  { slug: 'money', name: '돈과 살림', en: 'Money', desc: '벌고, 쓰고, 지키는 일' },
  { slug: 'mind', name: '마음가짐', en: 'Mindset', desc: '나를 다잡는 네 글자' },
  { slug: 'world', name: '세상 보는 눈', en: 'Seeing the World', desc: '소문과 뉴스 사이에서 중심 잡기' },
];

const clean = (v) => String(v ?? '').normalize('NFKC').trim();

export function loadSaja(root) {
  const dir = path.join(root, 'content/saja');
  const errors = [];
  const list = [];
  if (!fs.existsSync(dir)) return { list, errors };
  const seen = new Map();
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.toLowerCase().endsWith('.md') || f.startsWith('_') || f.toLowerCase() === 'readme.md') continue;
    const where = `content/saja/${f}`;
    const { data, body } = parseFrontMatter(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!parseBool(data['공개'], true)) continue;
    const number = parseInt(clean(data['번호']).replace(/[^\d]/g, ''), 10);
    const hanja = clean(data['한자']);
    const reading = clean(data['독음']);
    const hun = clean(data['훈음']);
    const pulRaw = clean(data['풀이']);
    const pul = pulRaw.replace(/\s+\/\s+/g, ' '); // " / " 는 화면 줄바꿈 표시
    const catName = clean(data['분류']);
    const cat = SAJA_CATS.find((c) => c.name === catName || c.slug === catName);
    if (!Number.isInteger(number) || number < 1) { errors.push(`[${where}] '번호'가 없거나 올바르지 않습니다.`); continue; }
    if (seen.has(number)) { errors.push(`[${where}] 번호 ${number}이(가) ${seen.get(number)} 과 겹칩니다.`); continue; }
    if (!hanja) { errors.push(`[${where}] '한자'가 비어 있습니다.`); continue; }
    if (!reading) { errors.push(`[${where}] '독음'(한글 읽기)이 비어 있습니다.`); continue; }
    if (!pul) { errors.push(`[${where}] '풀이'가 비어 있습니다.`); continue; }
    if (!cat) { errors.push(`[${where}] '분류'는 ${SAJA_CATS.map((c) => c.name).join(' · ')} 중 하나여야 합니다.`); continue; }
    seen.set(number, where);
    // 풀이구분: 일반 → 아버지 원문이 남지 않아 널리 알려진 뜻으로 적은 편 / 원문잘림: 예 → 카톡 원문이 중간에 끊긴 편
    const general = clean(data['풀이구분']) === '일반';
    const cut = parseBool(data['원문잘림'], false);
    // 카드 한 줄 소개: 본문 첫 문장 (줄바꿈으로 나뉜 줄을 문장 끝까지 이어 붙입니다)
    const firstLine = (() => {
      const parts = [];
      for (const l of body.split('\n').map((x) => x.trim())) {
        if (!l) { if (parts.length) break; continue; }
        parts.push(l);
        if (/[.?!…~]["'”’」』)]*$/.test(l)) break;
      }
      return parts.join(' ');
    })();
    list.push({ number, id: String(number).padStart(3, '0'), hanja, reading, hun, pul, pulRaw, cat: cat.slug, general, cut, body: body.trim(), hook: firstLine, src: where });
  }
  list.sort((a, b) => a.number - b.number);
  return { list, errors };
}
