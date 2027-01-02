// 원고(마크다운·CSV) 를 읽고 검사하는 도구
import fs from 'node:fs';
import path from 'node:path';
import { decodeText, csvToObjects } from './csv.mjs';
import { toPlainText } from '../../assets/js/markdown.js';
import { TOPICS, mapKeys, parseFrontMatter, parseBool, parseDate, parseTopics, pad3 } from '../../assets/js/rules.js';
export { TOPICS, mapKeys, parseFrontMatter, parseBool, parseDate, parseTopics, pad3 };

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

  // CSV: content/stories.csv (예전 방식) + content/csv 폴더의 모든 .csv (일괄 등록)
  const csvFiles = [];
  if (fs.existsSync(path.join(root, 'content/stories.csv'))) csvFiles.push('content/stories.csv');
  const csvDir = path.join(root, 'content/csv');
  if (fs.existsSync(csvDir)) {
    for (const f of fs.readdirSync(csvDir).sort()) if (f.toLowerCase().endsWith('.csv') && !f.startsWith('_')) csvFiles.push(`content/csv/${f}`);
  }
  for (const rel of csvFiles) {
    for (const row of csvToObjects(decodeText(fs.readFileSync(path.join(root, rel))))) {
      const m = mapKeys(row);
      raw.push({ ...m, body: m.body || '', __src: `${rel} ${row.__row}번째 줄`, __csv: rel, __sample: false });
    }
  }

  if (config.showSamples) readDir(path.join(root, 'content/samples'), true);

  const byNumber = new Map();
  for (const r of raw) {
    const where = r.__src;
    const num = parseInt(String(r.number ?? '').replace(/[^\d]/g, ''), 10);
    if (!Number.isInteger(num) || num < 1) { errors.push(`[${where}] '번호'가 없거나 올바르지 않습니다. (예: 번호: 1)`); continue; }
    // maxNumber: 이름을 387에서 366으로 바꾸기 전에 공개한 번호(386번)의 주소를 지키기 위한 상한입니다.
    const maxNumber = config.maxNumber || config.goal;
    if (num > maxNumber) { errors.push(`[${where}] 번호 ${num}은(는) 쓸 수 있는 가장 큰 번호 ${maxNumber}보다 큽니다.`); continue; }
    const title = String(r.title ?? '').trim();
    if (!title) { errors.push(`[${where}] '제목'이 비어 있습니다.`); continue; }
    if (!r.__sample && /^\s*\[예시\]/.test(title)) { errors.push(`[${where}] 제목이 "[예시]"로 시작합니다. 예시 원고는 실제 홈페이지에 올릴 수 없습니다. 실제 원고로 바꿔 주세요.`); continue; }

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
      csv: r.__csv || '',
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
