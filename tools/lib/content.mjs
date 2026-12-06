// 원고(마크다운·CSV) 를 읽고 검사하는 도구
import fs from 'node:fs';
import path from 'node:path';
import { decodeText, csvToObjects } from './csv.mjs';
import { toPlainText } from '../../assets/js/markdown.js';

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

/**
 * 모든 원고를 읽어 정리합니다.
 * @returns {{ stories: object[], errors: string[], warnings: string[] }}
 */
export function loadStories(root, config) {
  const errors = [];
  const warnings = [];
  const raw = [];

  const readDir = (dir, sample) => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir).sort()) {
      if (!f.toLowerCase().endsWith('.md') || f.startsWith('_') || f.toLowerCase() === 'readme.md') continue;
      const file = path.join(dir, f);
      const { data, body } = parseFrontMatter(fs.readFileSync(file, 'utf8'));
      raw.push({ ...mapKeys(data), body, __src: path.relative(root, file), __sample: sample });
    }
  };

  readDir(path.join(root, 'content/stories'), false);

  const csvFile = path.join(root, 'content/stories.csv');
  if (fs.existsSync(csvFile)) {
    for (const row of csvToObjects(decodeText(fs.readFileSync(csvFile)))) {
      const m = mapKeys(row);
      raw.push({ ...m, body: m.body || '', __src: `content/stories.csv ${row.__row}번째 줄`, __sample: false });
    }
  }

  if (config.showSamples) readDir(path.join(root, 'content/samples'), true);

  const byNumber = new Map();
  for (const r of raw) {
    const where = r.__src;
    const num = parseInt(String(r.number ?? '').replace(/[^\d]/g, ''), 10);
    if (!Number.isInteger(num) || num < 1) { errors.push(`[${where}] '번호'가 없거나 올바르지 않습니다. (예: 번호: 1)`); continue; }
    if (num > config.goal) { errors.push(`[${where}] 번호 ${num}은(는) 목표 편수 ${config.goal}보다 큽니다.`); continue; }
    const title = String(r.title ?? '').trim();
    if (!title) { errors.push(`[${where}] '제목'이 비어 있습니다.`); continue; }

    const published = parseBool(r.published, true);
    if (!published) continue; // 비공개 원고는 홈페이지에 싣지 않습니다.

    const date = parseDate(r.date);
    if (date === null) { errors.push(`[${where}] '작성일' 형식이 올바르지 않습니다. (예: 2026-12-06)`); continue; }
    if (!date) warnings.push(`[${where}] '작성일'이 비어 있습니다. 최신순 정렬에서 뒤로 갑니다.`);

    const { found, unknown } = parseTopics(r.topic);
    if (unknown.length) warnings.push(`[${where}] 알 수 없는 주제: ${unknown.join(', ')} → 사용 가능한 주제: ${TOPICS.map((t) => t.name).join(', ')}`);
    if (!r.body || !String(r.body).trim()) warnings.push(`[${where}] '본문'이 비어 있습니다.`);

    const threads = String(r.threads ?? '').trim();
    if (threads && !/^https:\/\/(www\.)?threads\.(net|com)\//i.test(threads)) warnings.push(`[${where}] 스레드 주소가 threads.com 주소가 아닌 것 같습니다: ${threads}`);

    const story = {
      number: num,
      id: pad3(num),
      title,
      topics: found,
      date: date || '',
      image: String(r.image ?? '').trim(),
      threads,
      featured: parseBool(r.featured, false),
      daughter: parseBool(r.daughter, false),
      summary: String(r.summary ?? '').trim(),
      body: String(r.body ?? '').trim(),
      sample: r.__sample,
      src: where,
    };
    story.plain = toPlainText(story.body);
    story.excerpt = story.summary || (story.plain.replace(/\n/g, ' ').slice(0, 110) + (story.plain.length > 110 ? '…' : ''));
    story.readMin = Math.max(1, Math.round(story.plain.replace(/\s/g, '').length / 500));

    const prev = byNumber.get(num);
    if (prev) {
      if (prev.sample && !story.sample) { byNumber.set(num, story); warnings.push(`번호 ${num}: 실제 원고가 등록되어 테스트용 예시를 숨겼습니다.`); }
      else if (!prev.sample && story.sample) { /* 실제 원고 우선 */ }
      else errors.push(`번호 ${num}이(가) 두 번 사용되었습니다: [${prev.src}] 와 [${where}]`);
      continue;
    }
    byNumber.set(num, story);
  }

  const stories = [...byNumber.values()].sort((a, b) => a.number - b.number);
  return { stories, errors, warnings };
}
