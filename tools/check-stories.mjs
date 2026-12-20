#!/usr/bin/env node
/*
 * 저장소에 들어 있는 한국어 원고 전체 점검 (예: 기존 원고 001~130번 등록 후)
 *   node tools/check-stories.mjs          → 001~130번 기준
 *   node tools/check-stories.mjs 200      → 001~200번 기준
 * 홈페이지의 "여러 편 한꺼번에 등록" 화면과 같은 규칙으로 점검하고, 번역 연결 상태도 함께 보여 줍니다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStories, parseFrontMatter, mapKeys, TOPICS } from './lib/content.mjs';
import { auditBatch } from '../assets/js/rules.js';
import { loadTranslations, FOREIGN } from './lib/i18n.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const expected = Number(process.argv[2]) || 130;
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
config.showSamples = false;
const { stories, errors } = loadStories(ROOT, config);
if (errors.length) { console.error('❌ 등록을 막는 오류:\n' + errors.map((x) => ' - ' + x).join('\n')); }
const results = stories.map((s) => ({ ok: true, story: { ...s, topics: s.topics.map((t) => TOPICS.find((x) => x.slug === t)?.name || t) } }));
console.log(`📋 한국어 원고 ${stories.length}편 점검 (기준 001~${String(expected).padStart(3, '0')}번)\n`);
for (const x of auditBatch(results, { expected, handle: config.threadsHandle })) {
  console.log(`${{ error: '❌', warn: '⚠️ ', info: 'ℹ️ ', ok: '✅' }[x.level]} ${x.title}`);
  if (x.items.length) console.log('    ' + x.items.slice(0, 60).join(', ') + (x.items.length > 60 ? ` 외 ${x.items.length - 60}개` : ''));
}
const koPages = {};
for (const k of ['about', 'daughter', 'books']) {
  const f = path.join(ROOT, 'content/pages', `${k}.md`);
  const { data, body } = parseFrontMatter(fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
  const m = mapKeys(data);
  koPages[k] = { title: m.title || '', subtitle: String(m.subtitle || '').replace(/\s+\/\s+/g, ' '), body }; // " / " = 화면 줄바꿈 표시
}
const TR = loadTranslations(ROOT, config, stories, koPages);
console.log('\n🌏 번역 연결 상태');
for (const c of FOREIGN) {
  const L = TR.byLang[c];
  const list = [...L.stories.values()];
  const n = (st) => list.filter((t) => t.status === st).length;
  const orphan = list.filter((t) => !t.ko).map((t) => t.id);
  const stale = list.filter((t) => t.stale && t.status !== '초안').map((t) => t.id);
  console.log(` ${c}: 공개 ${n('공개')} · 검토완료 ${n('검토완료')} · 초안 ${n('초안')} · 미번역 ${stories.filter((s) => !L.stories.has(s.number)).length}${stale.length ? ` · 재검토 필요 ${stale.join(',')}` : ''}${orphan.length ? ` · 한국어 원문 없음 ${orphan.join(',')}` : ''}`);
}
for (const x of TR.errors) console.log(' ❌ ' + x);
process.exit(errors.length || TR.errors.length ? 1 : 0);
