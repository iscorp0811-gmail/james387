#!/usr/bin/env node
/*
 * 원문·번역 내보내기 — 전자책 원고 준비용
 *   node tools/export.mjs            → exports/ 폴더에 만듭니다 (검토완료·공개 번역만)
 *   node tools/export.mjs --all      → 초안 번역까지 포함
 * 만들어지는 파일
 *   한국어-원문.csv / 한국어-원문.md
 *   번역-<언어>.csv / 번역-<언어>.md   (en, ja, id, es, tl, vi)
 *   james387-data.json                 (모든 내용을 한 파일에)
 * CSV 는 엑셀에서 한글이 깨지지 않도록 UTF-8 BOM 으로 저장합니다.
 * exports/ 폴더는 저장소에 올라가지 않습니다(.gitignore).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStories, parseFrontMatter, mapKeys, TOPICS } from './lib/content.mjs';
import { loadTranslations, hashSource, FOREIGN, LANGS } from './lib/i18n.mjs';
import { toCsvField } from './lib/csv.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, process.argv.find((a) => a.startsWith('--out='))?.slice(6) || 'exports');
const ALL = process.argv.includes('--all');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
config.showSamples = false; // 내보내기에는 예시 원고를 넣지 않습니다

const { stories, errors } = loadStories(ROOT, config);
if (errors.length) { console.error('❌ 한국어 원고 오류:\n' + errors.join('\n')); process.exit(1); }
const koPages = {};
for (const k of ['about', 'daughter', 'books']) {
  const f = path.join(ROOT, 'content/pages', `${k}.md`);
  const { data, body } = parseFrontMatter(fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
  const m = mapKeys(data);
  koPages[k] = { title: m.title || '', subtitle: String(m.subtitle || '').replace(/\s+\/\s+/g, ' '), body }; // " / " = 화면 줄바꿈 표시
}
const TR = loadTranslations(ROOT, config, stories, koPages);
if (TR.errors.length) { console.error('❌ 번역 원고 오류:\n' + TR.errors.join('\n')); process.exit(1); }

fs.mkdirSync(OUT, { recursive: true });
const BOM = '﻿';
const csv = (rows) => BOM + rows.map((r) => r.map(toCsvField).join(',')).join('\r\n') + '\r\n';
const yn = (b) => (b ? '예' : '아니오');
const ko = [...stories].sort((a, b) => a.number - b.number);

fs.writeFileSync(path.join(OUT, '한국어-원문.csv'), csv([
  ['번호', '제목', '주제', '작성일', '대표이미지', '스레드주소', '공개', '추천', '딸에게', '요약', '본문', '원문해시'],
  ...ko.map((s) => [s.id, s.title, s.topics.map((t) => TOPICS.find((x) => x.slug === t)?.name || t).join(', '), s.date, s.image, s.threads, '예', yn(s.featured), yn(s.daughter), s.summary || '', s.body, hashSource(s.title, s.body)]),
]));
fs.writeFileSync(path.join(OUT, '한국어-원문.md'), `# ${config.title}\n\n` + ko.map((s) => `## ${s.id}. ${s.title}\n\n${s.body.trim()}\n`).join('\n'));

const summary = [];
const json = { generated: new Date().toISOString().slice(0, 10), goal: config.goal, korean: ko.map((s) => ({ number: s.number, title: s.title, date: s.date, topics: s.topics, threads: s.threads, body: s.body, hash: hashSource(s.title, s.body) })), translations: {} };
for (const c of FOREIGN) {
  const L = TR.byLang[c];
  const list = [...L.stories.values()].filter((t) => ALL || t.status !== '초안').sort((a, b) => a.number - b.number);
  const pages = Object.values(L.pages).filter((t) => ALL || t.status !== '초안');
  fs.writeFileSync(path.join(OUT, `번역-${c}.csv`), csv([
    ['번호', '페이지', '언어', '제목', '상태', '원문해시', '원문해시일치', '번역방식', '번역자', '검토자', '요약', '본문'],
    ...list.map((t) => [t.id, '', c, t.title, t.status, t.hash, yn(!t.stale), t.method, t.translator, t.reviewer, t.summary, t.body]),
    ...pages.map((t) => ['', t.page, c, t.title, t.status, t.hash, yn(!t.stale), t.method, t.translator, t.reviewer, t.summary, t.body]),
  ]));
  fs.writeFileSync(path.join(OUT, `번역-${c}.md`), `# ${config.title} — ${LANGS.find((l) => l.code === c).name}\n\n` + list.map((t) => `## ${t.id}. ${t.title}\n\n<!-- 상태: ${t.status}${t.stale ? ' · 원문 변경, 재검토 필요' : ''} -->\n\n${t.body.trim()}\n`).join('\n'));
  json.translations[c] = { public: L.public, stories: list.map((t) => ({ number: t.number, title: t.title, status: t.status, stale: t.stale, body: t.body })), pages: pages.map((t) => ({ page: t.page, title: t.title, status: t.status, stale: t.stale, body: t.body })) };
  summary.push(`${c} ${list.length}편`);
}
fs.writeFileSync(path.join(OUT, 'james387-data.json'), JSON.stringify(json, null, 2));
console.log(`📦 내보내기 완료 → ${path.relative(ROOT, OUT)}/ · 한국어 ${ko.length}편 · 번역 ${summary.join(' / ')}${ALL ? ' (초안 포함)' : ' (검토완료·공개만)'}`);
