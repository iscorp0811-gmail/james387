// 다국어 원고 읽기 · 검사 (빌드 전용)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseFrontMatter } from './content.mjs';
import { decodeText, csvToObjects } from './csv.mjs';
import { LANGS, FOREIGN, T_PAGES, parseTStatus, mapTKeys, normalizeForHash } from '../../assets/js/i18n-core.js';

export { LANGS, FOREIGN, T_PAGES };

export function hashSource(title, body, subtitle = '') {
  return crypto.createHash('sha256').update(normalizeForHash(title, body, subtitle), 'utf8').digest('hex').slice(0, 12);
}

/** site.config.json 의 languages 설정 → { en: { public: false }, ... } */
export function langSettings(config) {
  const set = {};
  for (const c of FOREIGN) set[c] = { public: !!(config.languages && config.languages[c] && config.languages[c].public === true) };
  return set;
}

/** i18n/<언어>.json — 메뉴·고정 문구 */
export function loadUi(root) {
  const ui = {};
  for (const c of FOREIGN) {
    const file = path.join(root, 'i18n', `${c}.json`);
    ui[c] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  }
  return ui;
}

/**
 * 번역 원고 읽기
 *   content/translations/<언어>/stories/001.md
 *   content/translations/<언어>/pages/about.md (daughter.md, books.md)
 *   content/translations/csv/*.csv  (언어 칸 포함, 여러 편 한꺼번에)
 * @param koStories 한국어 이야기 목록 (loadStories 결과)
 * @param koPages   { about: {title, subtitle, body}, ... }
 */
export function loadTranslations(root, config, koStories, koPages) {
  const settings = langSettings(config);
  const errors = [];
  const warnings = [];
  const base = path.join(root, 'content/translations');
  const raw = [];

  for (const lang of FOREIGN) {
    for (const kind of ['stories', 'pages']) {
      const dir = path.join(base, lang, kind);
      if (!fs.existsSync(dir)) continue;
      for (const f of fs.readdirSync(dir).sort()) {
        if (!f.endsWith('.md') || f.startsWith('_') || f.startsWith('.')) continue;
        const rel = path.relative(root, path.join(dir, f));
        const { data, body } = parseFrontMatter(fs.readFileSync(path.join(dir, f), 'utf8'));
        const m = mapTKeys(data);
        raw.push({ ...m, body, lang: m.lang || lang, folderLang: lang, kind, page: kind === 'pages' ? (m.page || f.replace(/\.md$/, '')) : '', src: rel });
      }
    }
  }
  const csvDir = path.join(base, 'csv');
  if (fs.existsSync(csvDir)) {
    for (const f of fs.readdirSync(csvDir).sort()) {
      if (!/\.csv$/i.test(f) || f.startsWith('_')) continue;
      const rel = path.relative(root, path.join(csvDir, f));
      csvToObjects(decodeText(fs.readFileSync(path.join(csvDir, f)))).forEach((row, i) => {
        const m = mapTKeys(row);
        if (!Object.values(m).some((v) => String(v ?? '').trim())) return;
        raw.push({ ...m, body: m.body || '', kind: m.page ? 'pages' : 'stories', page: m.page || '', src: `${rel} ${i + 2}번째 줄` });
      });
    }
  }

  const koByNum = new Map(koStories.map((s) => [s.number, s]));
  const out = {};
  for (const c of FOREIGN) out[c] = { public: settings[c].public, stories: new Map(), pages: {} };

  for (const r of raw) {
    const where = r.src;
    const lang = String(r.lang || '').trim().toLowerCase();
    if (!FOREIGN.includes(lang)) { errors.push(`[${where}] 언어 '${r.lang}'은(는) 지원하지 않습니다. (${FOREIGN.join(', ')})`); continue; }
    if (r.folderLang && r.folderLang !== lang) { errors.push(`[${where}] 폴더(${r.folderLang})와 '언어: ${lang}'이 다릅니다.`); continue; }
    const status = parseTStatus(r.status);
    if (!status) { errors.push(`[${where}] '상태'는 초안 / 검토완료 / 공개 중 하나로 적어 주세요. (지금: ${r.status})`); continue; }
    if (status === '미번역') continue;
    const title = String(r.title ?? '').trim();
    const body = String(r.body ?? '');
    const t = {
      lang, status, title, body, src: where,
      subtitle: String(r.subtitle ?? '').trim(),
      summary: String(r.summary ?? '').trim(),
      method: String(r.method ?? '').trim(),
      translator: String(r.translator ?? '').trim(),
      reviewer: String(r.reviewer ?? '').trim(),
      hash: String(r.hash ?? '').trim().toLowerCase(),
      paragraphs: /^(문단|paragraphs?)$/i.test(String(r.breaks ?? '').trim()),
    };
    if (status === '공개' && !title) { errors.push(`[${where}] 공개하려면 '제목'이 필요합니다.`); continue; }
    if (status === '공개' && !body.replace(/<!--[\s\S]*?-->/g, '').trim()) { errors.push(`[${where}] 공개하려면 본문이 필요합니다.`); continue; }
    if (status === '공개' && /^\s*\[예시\]/.test(title) && !koByNum.get(Number(r.number))?.sample) { errors.push(`[${where}] 제목이 [예시]로 시작하는 번역은 공개할 수 없습니다.`); continue; }

    if (r.kind === 'pages') {
      const key = String(r.page).trim().toLowerCase();
      if (!T_PAGES[key]) { errors.push(`[${where}] 페이지 이름은 about / daughter / books 중 하나입니다. (지금: ${r.page})`); continue; }
      if (out[lang].pages[key]) { errors.push(`[${where}] ${lang} ${key} 페이지 번역이 두 번 있습니다: ${out[lang].pages[key].src}`); continue; }
      const ko = koPages[key] || {};
      t.page = key;
      t.currentHash = hashSource(ko.title, ko.body, ko.subtitle);
      t.stale = t.hash !== t.currentHash;
      out[lang].pages[key] = t;
    } else {
      const num = parseInt(String(r.number ?? '').replace(/[^\d]/g, ''), 10);
      if (!Number.isInteger(num) || num < 1 || num > (config.maxNumber || config.goal)) { errors.push(`[${where}] '번호'가 없거나 1~${config.maxNumber || config.goal} 범위를 벗어났습니다.`); continue; }
      if (out[lang].stories.has(num)) { errors.push(`[${where}] ${lang} ${num}번 번역이 두 번 있습니다: ${out[lang].stories.get(num).src}`); continue; }
      const ko = koByNum.get(num);
      t.number = num;
      t.id = String(num).padStart(3, '0');
      t.ko = ko || null;
      t.currentHash = ko ? hashSource(ko.title, ko.body) : '';
      t.stale = !!ko && t.hash !== t.currentHash;
      if (!ko) warnings.push(`[${where}] 한국어 ${t.id}번 원문이 공개되어 있지 않아 이 번역은 화면에 나오지 않습니다.`);
      out[lang].stories.set(num, t);
    }
  }

  // 화면에 나오는 조건: 언어 공개 + 번역 상태 공개 (+ 이야기는 한국어 원문도 공개)
  for (const c of FOREIGN) {
    for (const t of out[c].stories.values()) t.visible = out[c].public && t.status === '공개' && !!t.ko;
    for (const t of Object.values(out[c].pages)) t.visible = out[c].public && t.status === '공개';
    for (const t of [...out[c].stories.values(), ...Object.values(out[c].pages)]) {
      if (t.status !== '초안' && t.stale) warnings.push(`[${t.src}] 한국어 원문이 번역 이후 바뀌었습니다(원문해시 불일치) — 재검토가 필요합니다.`);
    }
  }
  return { byLang: out, errors, warnings, settings };
}
