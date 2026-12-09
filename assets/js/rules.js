/*
 * JAMES 387 — 원고 규칙 (주제 목록, 항목 이름, 날짜·예/아니오 해석)
 * 빌드 도구(Node)와 운영자 도구(브라우저)가 함께 사용합니다.
 */
export const TOPICS = [
  { slug: 'family', name: '가족과 사랑', en: 'Family & Love', desc: '가장 가까운 사람들에게서 배운 사랑의 모양' },
  { slug: 'relationships', name: '인간관계', en: 'Relationships', desc: '사람 사이의 거리와 온도에 관하여' },
  { slug: 'wisdom', name: '삶의 지혜', en: 'Wisdom of Life', desc: '세월이 조용히 건네준 깨달음' },
  { slug: 'work', name: '직장생활', en: 'Working Life', desc: '일터에서 보낸 시간이 가르쳐 준 것들' },
  { slug: 'money', name: '돈과 경제', en: 'Money & Economy', desc: '돈을 대하는 태도, 삶을 대하는 태도' },
  { slug: 'health', name: '건강과 습관', en: 'Health & Habits', desc: '몸과 마음을 지키는 작은 습관들' },
  { slug: 'growth', name: '자기계발', en: 'Self-Growth', desc: '어제보다 조금 나은 내가 되는 길' },
  { slug: 'gratitude', name: '나눔과 감사', en: 'Sharing & Gratitude', desc: '받은 것을 기억하고 나누는 마음' },
];

const KEY_ALIASES = {
  number: ['번호', '이야기번호', 'number', 'no'],
  title: ['제목', 'title'],
  topic: ['주제', '주제분류', '분류', 'topic', 'topics'],
  date: ['작성일', '날짜', '게시일', 'date'],
  image: ['대표이미지', '이미지', 'image'],
  threads: ['스레드주소', '스레드원문', '스레드', '스레드원문주소', 'threads'],
  published: ['공개', '공개여부', 'published'],
  featured: ['추천', 'featured'],
  daughter: ['딸에게', 'daughter'],
  summary: ['요약', '한줄요약', 'summary', 'excerpt'],
  body: ['본문', 'body'],
  subtitle: ['부제', 'subtitle'],
  stage: ['원고상태', '원고구분', 'stage'], // 선택 항목: 원문 / 수정본 / 최종 (기존 11칸 양식은 그대로)
};

const norm = (k) => String(k).replace(/[\s_\-]/g, '').toLowerCase();
const ALIAS_MAP = new Map();
for (const [key, list] of Object.entries(KEY_ALIASES)) for (const a of list) ALIAS_MAP.set(norm(a), key);

export function mapKeys(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = ALIAS_MAP.get(norm(k));
    if (key) out[key] = v;
  }
  return out;
}

export function parseFrontMatter(text) {
  const src = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: src.trim() };
  const data = {};
  for (const line of m[1].split('\n')) {
    const mm = line.match(/^\s*([^:#][^:]*?)\s*:\s*(.*)$/);
    if (!mm) continue;
    let v = mm[2].trim();
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    data[mm[1].trim()] = v;
  }
  return { data, body: m[2].trim() };
}

export function parseBool(v, fallback) {
  if (v === undefined || v === null || String(v).trim() === '') return fallback;
  const s = String(v).trim().toLowerCase();
  if (['예', '네', '응', 'o', 'y', 'yes', 'true', '1', '공개', 'on', 'v', '✓', '✔'].includes(s)) return true;
  if (['아니오', '아니요', '아니', 'x', 'n', 'no', 'false', '0', '비공개', 'off', '-'].includes(s)) return false;
  return fallback;
}

export function parseDate(v) {
  if (!v) return '';
  const s = String(v).trim();
  const m = s.match(/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function parseTopics(v) {
  const found = [];
  const unknown = [];
  for (const part of String(v || '').split(/[,，/·|]/).map((x) => x.trim()).filter(Boolean)) {
    const p = norm(part);
    const t = TOPICS.find((t) => norm(t.name) === p || t.slug === p || norm(t.en) === p);
    if (t) { if (!found.includes(t.slug)) found.push(t.slug); } else unknown.push(part);
  }
  return { found, unknown };
}

export const pad3 = (n) => String(n).padStart(3, '0');


const yn = (b) => (b ? '예' : '아니오');
const one = (v) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim();

/** 정리된 원고 정보를 원고 파일(.md) 내용으로 만듭니다. */
export function storyToMarkdown(d) {
  const topics = Array.isArray(d.topics) ? d.topics.join(', ') : one(d.topics);
  return `---
번호: ${d.number}
제목: ${one(d.title)}
주제: ${topics}
작성일: ${one(d.date)}
대표이미지: ${one(d.image)}
스레드주소: ${one(d.threads)}
공개: ${yn(d.published !== false)}
추천: ${yn(!!d.featured)}
딸에게: ${yn(!!d.daughter)}
요약: ${one(d.summary)}
---
${String(d.body ?? '').replace(/\r\n?/g, '\n').trim()}
`;
}

/** 원고 한 편을 검사합니다. 오류(errors)는 등록 불가, 주의(warnings)는 등록 가능. */
export function checkStory(r, goal = 387) {
  const errors = [];
  const warnings = [];
  const number = parseInt(String(r.number ?? '').replace(/[^\d]/g, ''), 10);
  if (!Number.isInteger(number) || number < 1) errors.push('번호가 없거나 올바르지 않습니다');
  else if (number > goal) errors.push(`번호가 ${goal}보다 큽니다`);
  const title = one(r.title);
  if (!title) errors.push('제목이 비어 있습니다');
  else if (/^\s*\[예시\]/.test(title)) errors.push('제목이 [예시]로 시작합니다 — 예시 줄은 지우고 실제 원고만 올려 주세요');
  const date = parseDate(r.date);
  if (date === null) errors.push('작성일 형식 오류 (예: 2026-12-06)');
  else if (!date) warnings.push('작성일 없음');
  const { found, unknown } = parseTopics(r.topic);
  if (unknown.length) warnings.push(`알 수 없는 주제: ${unknown.join(', ')}`);
  if (!found.length && !unknown.length) warnings.push('주제 없음');
  if (!String(r.body ?? '').trim()) warnings.push('본문이 비어 있습니다');
  const published = parseBool(r.published, true);
  return {
    ok: !errors.length, errors, warnings,
    story: {
      number, title, date: date || '', published,
      topics: found.map((s) => TOPICS.find((t) => t.slug === s).name),
      image: one(r.image), threads: one(r.threads), summary: one(r.summary),
      featured: parseBool(r.featured, false), daughter: parseBool(r.daughter, false),
      body: String(r.body ?? ''), stage: one(r.stage),
    },
  };
}

/**
 * 여러 편을 한꺼번에 등록하기 전 점검 (예: 기존 원고 001~130번)
 * @param results checkStory() 결과 목록 (story 에 원래 칸 값 stage 가 있으면 함께 봅니다)
 * @param opts { expected: 130, used: Set(이미 등록된 번호), handle: 'seongoh.cho' }
 * @returns [{ level: 'error'|'warn'|'info'|'ok', title, items: [] }]
 */
export function auditBatch(results, { expected = 0, used = new Set(), handle = '' } = {}) {
  const out = [];
  const add = (level, title, items = []) => out.push({ level, title, items });
  const good = results.filter((r) => Number.isInteger(r.story.number));
  const nums = new Map();
  for (const r of good) nums.set(r.story.number, (nums.get(r.story.number) || 0) + 1);
  const dup = [...nums].filter(([, c]) => c > 1).map(([n]) => pad3(n));
  if (dup.length) add('error', `중복 번호 ${dup.length}개`, dup);
  if (expected > 0) {
    const missing = [];
    for (let i = 1; i <= expected; i++) if (!nums.has(i) && !used.has(i)) missing.push(pad3(i));
    add(missing.length ? 'warn' : 'ok', missing.length ? `001~${pad3(expected)}번 중 빠진 번호 ${missing.length}개` : `001~${pad3(expected)}번 빠짐없음`, missing);
    const over = good.filter((r) => r.story.number > expected).map((r) => pad3(r.story.number));
    if (over.length) add('info', `${pad3(expected)}번보다 큰 번호 ${over.length}개 (확인)`, over);
  }
  const list = (f) => good.filter(f).map((r) => `${pad3(r.story.number)} ${r.story.title || ''}`.trim());
  const noDate = list((r) => !r.story.date);
  if (noDate.length) add('warn', `작성일 없음 ${noDate.length}편 — 실제 작성일을 확인해 주세요(임의로 채우지 않습니다)`, noDate);
  // 스레드 게시물 주소 형식 (어느 계정이든). 이전 계정의 게시물 주소는 원본 기록이므로 그대로 보존합니다.
  const reThreads = /^https:\/\/(www\.)?threads\.(com|net)\/@([\w.]+)\/post\/[\w-]+\/?(\?.*)?$/i;
  const noThreads = list((r) => !r.story.threads);
  const badThreads = list((r) => r.story.threads && !reThreads.test(r.story.threads));
  const oldAccount = handle ? list((r) => { const m = reThreads.exec(r.story.threads || ''); return !!m && m[3].toLowerCase() !== handle.toLowerCase(); }) : [];
  if (noThreads.length) add('warn', `스레드 원문 주소 없음 ${noThreads.length}편`, noThreads);
  if (badThreads.length) add('warn', `스레드 주소 형식 확인 필요 ${badThreads.length}편 (https://www.threads.com/@${handle || '아이디'}/post/… 형태)`, badThreads);
  if (oldAccount.length) add('info', `이전 스레드 계정의 게시물 주소 ${oldAccount.length}편 — 원본 기록이므로 그대로 보존합니다`, oldAccount);
  const noTopic = list((r) => !r.story.topics.length);
  if (noTopic.length) add('warn', `주제 없음 ${noTopic.length}편`, noTopic);
  const shortBody = list((r) => String(r.story.body || '').replace(/\s/g, '').length < 80);
  if (shortBody.length) add('warn', `본문이 비었거나 매우 짧음(80자 미만) ${shortBody.length}편 — 내용 누락 확인`, shortBody);
  const unpublished = list((r) => r.story.published === false);
  if (unpublished.length) add('info', `공개: 아니오 ${unpublished.length}편 — 작가 공개 승인 대기`, unpublished);
  const priv = list((r) => /(01[016789][-. ]?\d{3,4}[-. ]?\d{4})|([\w.+-]+@[\w-]+\.[\w.]+)|(\d{6}[- ]?[1-4]\d{6})/.test(`${r.story.title}\n${r.story.body}`));
  if (priv.length) add('warn', `개인정보로 보이는 글자(전화번호·이메일·주민번호 형태) ${priv.length}편 — 공개 전 확인`, priv);
  const staged = good.filter((r) => r.story.stage);
  if (!staged.length) add('info', '원문·최종본 구분: "원고상태" 칸(원문/수정본/최종)이 없어 운영자 확인이 필요합니다');
  else {
    const notFinal = list((r) => r.story.stage && !/최종/.test(r.story.stage));
    add(notFinal.length ? 'warn' : 'ok', notFinal.length ? `최종본이 아닌 원고 ${notFinal.length}편` : '모든 원고가 "최종"으로 표시됨', notFinal);
  }
  add('info', '저작권: 남의 글·사진·노래 가사 인용이 있는지 작가 확인이 필요합니다 (자동 검사 불가)');
  return out;
}
