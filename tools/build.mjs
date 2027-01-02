#!/usr/bin/env node
// JAMES 366 — 홈페이지 생성기
// 사용법: node tools/build.mjs            → _site 폴더에 홈페이지 전체를 만듭니다.
//        node tools/build.mjs --check    → 원고 검사만 합니다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderMarkdown, toPlainText, escapeHtml as e } from '../assets/js/markdown.js';
import { loadStories, parseFrontMatter, mapKeys, parseBool, TOPICS, pad3 } from './lib/content.mjs';
import { decodeText, csvToObjects } from './lib/csv.mjs';
import { loadTranslations, loadUi, hashSource, LANGS, FOREIGN, T_PAGES } from './lib/i18n.mjs';
import { loadSaja, SAJA_CATS, SAJA_INFO } from './lib/saja.mjs';
import { loadField, loadFieldTranslations, FIELD_INFO, FIELD_T } from './lib/field.mjs';
import { loadGojeon, loadGojeonTranslations, GOJEON_CATS, GOJEON_INFO, GOJEON_T } from './lib/gojeon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_site');
const CHECK_ONLY = process.argv.includes('--check');

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
// 줄바꿈 원칙(2026-12-20): 짧은 문구 안의 " / " 는 화면에서 줄바꿈, 검색·설명문에서는 띄어쓰기로 씁니다.
const flat = (s) => String(s ?? '').replace(/\s+\/\s+/g, ' ');
const brText = (s) => String(s ?? '').split(/\s+\/\s+/).map((x) => e(x)).join('<br>');
const CFG_BR = { brandMessage: config.brandMessage, mottoNote: config.mottoNote, mottoNote2: config.mottoNote2 };
for (const k of Object.keys(CFG_BR)) if (typeof config[k] === 'string') config[k] = flat(config[k]);
const BASE = ('/' + String(config.basePath || '/').replace(/^\/+|\/+$/g, '') + '/').replace('//', '/');
const ORIGIN = String(config.siteUrl).replace(/\/+$/, '');
const BUILD_DATE = new Date().toISOString().slice(0, 10);
const YEAR = BUILD_DATE.slice(0, 4);
const ASSET_V = Date.now().toString(36);

/* ---------------- 원고 읽기 ---------------- */
const { stories, errors, warnings } = loadStories(ROOT, config);
for (const w of warnings) console.warn('⚠️  ' + w);
if (errors.length) {
  console.error('\n❌ 원고에 고쳐야 할 부분이 있습니다:\n' + errors.map((x) => ' - ' + x).join('\n'));
  process.exit(1);
}
const real = stories.filter((s) => !s.sample);
const sampleCount = stories.length - real.length;
console.log(`✅ 원고 검사 완료: 실제 이야기 ${real.length}편, 테스트용 예시 ${sampleCount}편`);

/* ---------------- 도명도사의 사자풀이 원고 읽기 ---------------- */
const SAJA = loadSaja(ROOT);
if (SAJA.errors.length) {
  console.error('\n❌ 사자풀이 원고에 고쳐야 할 부분이 있습니다:\n' + SAJA.errors.map((x) => ' - ' + x).join('\n'));
  process.exit(1);
}
console.log(`📜 사자풀이 원고 검사 완료: ${SAJA.list.length}편`);
const FIELD = loadField(ROOT);
const FIELD_TR = loadFieldTranslations(ROOT, FIELD.list);
FIELD.errors.push(...FIELD_TR.errors);
if (FIELD.errors.length) {
  console.error('\n❌ 현장 이야기 원고에 고쳐야 할 부분이 있습니다:\n' + FIELD.errors.map((x) => ' - ' + x).join('\n'));
  process.exit(1);
}
console.log(`🏭 현장 이야기 원고 검사 완료: ${FIELD.list.length}편`);
const GOJEON = loadGojeon(ROOT);
if (GOJEON.errors.length) {
  console.error('\n❌ 고전이야기 원고에 고쳐야 할 부분이 있습니다:\n' + GOJEON.errors.map((x) => ' - ' + x).join('\n'));
  process.exit(1);
}
const GOJEON_TR = loadGojeonTranslations(ROOT, GOJEON.list);
if (GOJEON_TR.errors.length) {
  console.error('\n❌ 고전이야기 번역에 고쳐야 할 부분이 있습니다:\n' + GOJEON_TR.errors.map((x) => ' - ' + x).join('\n'));
  process.exit(1);
}
console.log(`📖 고전이야기 원고 검사 완료: ${GOJEON.list.length}편 · 번역 ${Object.entries(GOJEON_TR.byLang).map(([c, l]) => `${c} ${l.length}`).join(' / ')}`);

/* ---------------- 번역 원고 읽기 (한국어가 기준) ---------------- */
const KO_PAGES = {};
for (const [key, file] of Object.entries({ about: 'about', daughter: 'daughter', books: 'books', intro: 'intro' })) {
  const f = path.join(ROOT, 'content/pages', file + '.md');
  if (!fs.existsSync(f)) { KO_PAGES[key] = { title: '', subtitle: '', body: '' }; continue; }
  const { data, body } = parseFrontMatter(fs.readFileSync(f, 'utf8'));
  const m = mapKeys(data);
  KO_PAGES[key] = { title: m.title || '', subtitle: m.subtitle || '', body };
}
const UI = loadUi(ROOT);
const TR = loadTranslations(ROOT, config, stories.filter((s) => s.published !== false), KO_PAGES);
for (const c of FOREIGN) {
  if (TR.byLang[c].public && !UI[c]) TR.errors.push(`${c} 언어를 공개하려면 i18n/${c}.json 이 필요합니다.`);
  else if (TR.byLang[c].public && String(UI[c]['상태'] || '').replace(/\s+/g, '') !== '검토완료') TR.errors.push(`${c} 언어를 공개하려면 i18n/${c}.json 의 "상태"가 "검토완료"여야 합니다. (메뉴·고정 문구 검토 먼저)`);
}
for (const w of TR.warnings) console.warn('⚠️  ' + w);
if (TR.errors.length) {
  console.error('\n❌ 번역 원고에 고쳐야 할 부분이 있습니다:\n' + TR.errors.map((x) => ' - ' + x).join('\n'));
  process.exit(1);
}
const LIVE = FOREIGN.filter((c) => TR.byLang[c].public);
console.log(`🌏 다국어: 공개 언어 ${LIVE.length ? LIVE.join(', ') : '없음(모두 준비 중)'} · 번역 원고 ${FOREIGN.map((c) => `${c} ${TR.byLang[c].stories.size + Object.keys(TR.byLang[c].pages).length}`).join(' / ')}`);
if (CHECK_ONLY) process.exit(0);

/* ---------------- 공통 도구 ---------------- */
const u = (p = '') => BASE + String(p).replace(/^\/+/, '');
const abs = (p = '') => ORIGIN + u(p);
const resolveAsset = (p) => (!p ? '' : /^(https?:)?\/\//i.test(p) || p.startsWith('#') || p.startsWith('mailto:') ? p : u(p.replace(/^\.?\//, '')));
const md = (src, o = {}) => renderMarkdown(src, { resolveUrl: resolveAsset, ...o });
const mdPage = (p) => md(p.body, { paragraphs: !!p.paragraphs });
const topicOf = (slug) => TOPICS.find((t) => t.slug === slug);
const fmtDate = (d) => {
  if (!d) return '';
  const [y, m, dd] = d.split('-').map(Number);
  return `${y}년 ${m}월 ${dd}일`;
};
const fmtShort = (d) => { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number); return `${y}. ${m}. ${dd}.`; };
const fmtNum = (n) => Number(n).toLocaleString('ko-KR');
const storyUrl = (s) => u(`stories/${s.id}/`);
const byLatest = (a, b) => (b.date || '').localeCompare(a.date || '') || b.number - a.number;
const progress = { done: real.length, goal: config.goal, pct: Math.round((real.length / config.goal) * 1000) / 10 };
const realNumbers = new Set(real.map((s) => s.number));

function write(rel, content) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(src, { withFileTypes: true })) {
    if (f.name.startsWith('.')) continue;
    const s = path.join(src, f.name);
    const d = path.join(dst, f.name);
    if (f.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}
function readPage(name) {
  const file = path.join(ROOT, 'content/pages', name + '.md');
  if (!fs.existsSync(file)) return { title: '', subtitle: '', body: '' };
  const { data, body } = parseFrontMatter(fs.readFileSync(file, 'utf8'));
  const m = mapKeys(data);
  const brk = String(data['줄바꿈'] ?? data.breaks ?? '').trim();
  return { title: m.title || '', subtitle: flat(m.subtitle || ''), subtitleRaw: m.subtitle || '', body, paragraphs: /^(문단|paragraphs?)$/i.test(brk) };
}

/* ---------------- 다국어 주소 연결 ---------------- */
// 한국어 주소(pathName)에 대응하는 외국어 주소. 공개된 번역이 없으면 '' 를 돌려줍니다.
function foreignPath(lang, koPath) {
  const L = TR.byLang[lang];
  if (!L || !L.public) return '';
  if (koPath === '' || koPath === 'stories/') return `${lang}/${koPath}`;
  const m = koPath.match(/^stories\/(\d{3})\/$/);
  if (m) { const t = L.stories.get(Number(m[1])); return t && t.visible ? `${lang}/${koPath}` : ''; }
  const g = koPath.match(/^gojeon\/(?:([a-z]+|\d{3})\/)?$/);
  if (g) { const gl = GOJEON_TR.byLang[lang] || []; return (g[1] ? gl.some((x) => x.id === g[1] || x.cat === g[1]) : gl.length) ? `${lang}/${koPath}` : ''; }
  const fm = koPath.match(/^field\/(?:(\d{3})\/)?$/);
  if (fm) { const fl = FIELD_TR.byLang[lang] || []; return (fm[1] ? fl.some((x) => x.id === fm[1]) : fl.length) ? `${lang}/${koPath}` : ''; }
  const key = Object.entries(T_PAGES).find(([, v]) => v === koPath)?.[0];
  if (key) { const t = L.pages[key]; return t && t.visible ? `${lang}/${koPath}` : ''; }
  return '';
}
// 번역이 아직 없을 때 보낼 안내 페이지 (원래 보던 한국어 주소를 ?from= 으로 함께 넘깁니다)
const pendingHref = (lang, koPath) => `${u(TR.byLang[lang].public ? `${lang}/pending/` : `${lang}/`)}${koPath ? `?from=${encodeURIComponent(koPath)}` : ''}`;
const KO_UI = { skip: '본문 바로가기', menu: '메뉴', mainNav: '주 메뉴', brandSub: '인생 이야기', language: '언어 선택', soon: '준비 중' };

function langSwitch(cur, koPath, t) {
  const items = LANGS.map((L) => {
    let href; let ready = true;
    if (L.code === 'ko') href = u(koPath);
    else { const fp = foreignPath(L.code, koPath); ready = !!fp; href = fp ? u(fp) : pendingHref(L.code, koPath); }
    const isCur = L.code === cur;
    return `<li><a href="${href}" lang="${L.html}" hreflang="${L.html}"${isCur ? ' aria-current="true"' : ''}${ready ? '' : ' data-pending'}><span class="ls-name">${L.name}</span>${!ready ? `<span class="ls-soon">${e(cur === 'ko' ? KO_UI.soon : (t && t.soon) || 'Soon')}</span>` : ''}</a></li>`;
  }).join('');
  const label = cur === 'ko' ? KO_UI.language : (t && t.language) || 'Language';
  return `<details class="lang-switch"><summary aria-label="${e(label)} — Language">${ICON.globe}<span class="ls-cur">${langInfoOf(cur).short}</span></summary><ul class="ls-list" role="list">${items}</ul></details>`;
}
/* 본문 글꼴: site.config.json → "bodyFonts" 에서 언어별로 한 번에 바꿀 수 있음 (Google Fonts 무료 글꼴 이름, Pretendard 는 내장) */
function bodyFontTags(lang) {
  const fam = config.bodyFonts && config.bodyFonts[lang];
  if (!fam) return '';
  const link = /^pretendard$/i.test(fam) ? '' : `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(fam).replace(/%20/g, '+')}:wght@400;500;700&display=swap">`;
  const stack = /^pretendard$/i.test(fam) ? "'Pretendard Variable', Pretendard" : `'${fam.replace(/'/g, '')}', 'Pretendard Variable'`;
  return `${link}<style>html[lang="${lang}"]{--f-sans:${stack}, -apple-system, 'Segoe UI', Roboto, sans-serif;}</style>`;
}
const langInfoOf = (c) => LANGS.find((l) => l.code === c);
function hreflangTags(koPath) {
  const vers = [{ hl: 'ko', href: abs(koPath) }];
  for (const c of FOREIGN) { const fp = foreignPath(c, koPath); if (fp) vers.push({ hl: langInfoOf(c).html, href: abs(fp) }); }
  if (vers.length < 2) return '';
  return [...vers.map((v) => `<link rel="alternate" hreflang="${v.hl}" href="${e(v.href)}">`), `<link rel="alternate" hreflang="x-default" href="${e(abs(koPath))}">`].join('\n');
}

/* ---------------- 장식 그래픽 (직접 제작한 SVG) ---------------- */
const ICON = {
  globe: '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9M12 3C9.4 5.6 8.1 8.6 8.1 12s1.3 6.4 3.9 9"/></g></svg>',
  threads: '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18"><path fill="currentColor" d="M12.2 22h-.01c-3.1-.02-5.47-1.04-7.06-3.04C3.72 17.18 3 14.7 2.97 12c.03-2.7.75-5.18 2.16-6.96C6.72 3.04 9.1 2.02 12.19 2h.01c2.37.02 4.36.63 5.9 1.82 1.46 1.12 2.48 2.71 3.04 4.73l-1.76.49c-.95-3.42-3.37-5.17-7.18-5.2-2.52.02-4.43.81-5.67 2.36C5.36 7.65 4.77 9.68 4.75 12c.02 2.32.61 4.35 1.78 5.8 1.24 1.55 3.15 2.34 5.67 2.36 2.27-.02 3.77-.55 5.01-1.78 1.42-1.4 1.4-3.13.94-4.18-.26-.62-.75-1.13-1.41-1.52-.16 1.17-.53 2.12-1.1 2.84-.76.96-1.84 1.48-3.21 1.56-1.04.06-2.04-.19-2.81-.69-.92-.6-1.45-1.5-1.51-2.55-.11-2.08 1.53-3.57 4.1-3.72.91-.05 1.76-.01 2.55.12-.1-.64-.32-1.14-.64-1.5-.45-.51-1.15-.77-2.07-.78h-.03c-.74 0-1.74.2-2.38 1.16L6.1 8.6c.85-1.27 2.24-1.97 3.9-1.97h.04c2.79.02 4.45 1.73 4.62 4.71.1.04.19.08.28.12 1.31.62 2.27 1.55 2.77 2.7.7 1.6.77 4.22-1.36 6.31-1.63 1.6-3.6 2.32-6.4 2.34Zm.9-9.74c-.21 0-.42 0-.64.02-1.6.09-2.6.82-2.54 1.87.06 1.1 1.27 1.6 2.43 1.54 1.07-.06 2.46-.48 2.69-3.23a9.2 9.2 0 0 0-1.94-.2Z"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  arrowL: '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M15 5l-7 7 7 7"/></svg>',
  arrowR: '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>',
  ext: '<svg viewBox="0 0 24 24" aria-hidden="true" width="14" height="14"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  rss: '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/></g><circle cx="6" cy="18" r="1.6" fill="currentColor"/></svg>',
  card: '<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M8 8h8M8 12h8M8 16h5" stroke-linecap="round"/></g></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
};
const ORNAMENT = '<div class="ornament" aria-hidden="true"><span></span><svg viewBox="0 0 40 12" width="40" height="12"><path d="M0 6h14M26 6h14" stroke="currentColor" stroke-width="1"/><path d="M20 1l5 5-5 5-5-5z" fill="none" stroke="currentColor" stroke-width="1"/></svg><span></span></div>';

/* ---------------- 페이지 틀 ---------------- */
const NAV = [
  { key: 'home', href: '', ko: '홈', en: 'Home' },
  { key: 'stories', href: 'stories/', ko: '인생 이야기', en: 'Stories' },
  { key: 'topics', href: 'topics/', ko: '주제별 이야기', en: 'Topics' },
  { key: 'saja', href: 'saja/', ko: '사자풀이', en: 'Four-Word Wisdom' },
  ...(GOJEON.list.length ? [{ key: 'gojeon', href: 'gojeon/', ko: '고전이야기', en: 'Old Tales for Today' }] : []),
  ...(FIELD.list.length ? [{ key: 'field', href: 'field/', ko: '현장 이야기', en: FIELD_INFO.en }] : []),
  { key: 'daughter', href: 'for-my-daughter/', ko: '딸에게', en: 'For My Daughter' },
  { key: 'about', href: 'about/', ko: '작가 소개', en: 'About James' },
  { key: 'books', href: 'books/', ko: '전자책', en: 'Books' },
];

function analyticsTags() {
  const a = config.analytics || {};
  let s = '';
  if (a.goatcounter) s += `<script data-goatcounter="https://${e(a.goatcounter)}.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>`;
  if (a.ga4) s += `<script async src="https://www.googletagmanager.com/gtag/js?id=${e(a.ga4)}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${e(a.ga4)}');</script>`;
  return s;
}

function layout({ title, description, pathName, body, section = '', ogType = 'website', jsonLd = null, noindex = false, image = '', scripts = [], lang = 'ko', t = null, koPath = null, nav: navOverride = null, footer = null }) {
  const isKo = lang === 'ko';
  const LI = langInfoOf(lang);
  const T = isKo ? KO_UI : t;
  const siteName = isKo ? config.title : t.siteTitle;
  const kp = koPath ?? pathName;
  const fullTitle = title ? `${title} | ${siteName}` : (isKo ? `${config.title} — ${config.sloganKo}` : `${t.siteTitle} — ${t.tagline}`);
  const desc = description || (isKo ? config.description : t.description);
  const canonical = abs(pathName);
  const ogImage = image ? (/^https?:/i.test(image) ? image : ORIGIN + resolveAsset(image)) : abs('assets/img/og-image.png');
  const nav = navOverride !== null ? navOverride : NAV.map((n) => `<li><a href="${u(n.href)}"${n.key === section ? ' aria-current="page"' : ''}><span class="ko">${n.ko}</span><span class="en">${n.en}</span></a></li>`).join('');
  return `<!DOCTYPE html>
<html lang="${LI.html}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(fullTitle)}</title>
<meta name="description" content="${e(desc)}">
<link rel="canonical" href="${e(canonical)}">
${noindex ? '' : hreflangTags(kp)}
${noindex ? '<meta name="robots" content="noindex, nofollow">' : '<meta name="robots" content="index, follow, max-image-preview:large">'}
<meta name="author" content="${e(config.author)}">
<meta name="theme-color" content="#1d3a2f">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${e(siteName)}">
<meta property="og:locale" content="${LI.og}">
<meta property="og:title" content="${e(title || siteName)}">
<meta property="og:description" content="${e(desc)}">
<meta property="og:url" content="${e(canonical)}">
<meta property="og:image" content="${e(ogImage)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${e(title || siteName)}">
<meta name="twitter:description" content="${e(desc)}">
<meta name="twitter:image" content="${e(ogImage)}">
${config.searchConsoleVerification ? `<meta name="google-site-verification" content="${e(config.searchConsoleVerification)}">` : ''}
${config.naverSiteVerification ? `<meta name="naver-site-verification" content="${e(config.naverSiteVerification)}">` : ''}
<link rel="icon" href="${u('assets/img/favicon.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${u('assets/img/apple-touch-icon.png')}">
<link rel="manifest" href="${u('site.webmanifest')}">
<link rel="alternate" type="application/rss+xml" title="${e(config.title)} — 새 이야기" href="${u('feed.xml')}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${u('assets/fonts/pretendard/pretendardvariable-dynamic-subset.css')}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Noto+Serif+KR:wght@400;600;700&display=swap">
${lang === 'ja' ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&family=Noto+Serif+JP:wght@500;700&display=swap">' : ''}
${lang === 'vi' ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;700&family=Noto+Serif:ital,wght@0,400;0,600;0,700;1,500&display=swap">' : ''}
<link rel="stylesheet" href="${u('assets/css/style.css')}?v=${ASSET_V}">
${bodyFontTags(lang)}
<script>document.documentElement.className+=' js';try{var p=JSON.parse(localStorage.getItem('j387-reader')||'{}'),d=document.documentElement;if(p.size)d.setAttribute('data-size',p.size);}catch(_){}</script>
${(Array.isArray(jsonLd) ? jsonLd : jsonLd ? [jsonLd] : []).map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
${analyticsTags()}
</head>
<body data-section="${section}">
<a class="skip" href="#main">${e(T.skip)}</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="${u(isKo ? '' : `${lang}/`)}" aria-label="${e(siteName)}">
      <span class="brand-mark">J<span>366</span></span>
      <span class="brand-text"><strong>JAMES 366</strong><small>${e(T.brandSub)}</small></span>
    </a>
    <div class="header-tools">
    ${langSwitch(lang, kp, t)}
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav"><span class="bars" aria-hidden="true"></span><span class="label">${e(T.menu)}</span></button>
    </div>
    <nav id="site-nav" class="site-nav" aria-label="${e(T.mainNav)}">
      <ul>${nav}<li class="nav-threads"><a href="${e(config.threadsUrl)}" target="_blank" rel="noopener"><span class="ko">${isKo ? '스레드' : 'Threads'} ${ICON.ext}</span><span class="en">Threads</span></a></li></ul>
    </nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  ${footer || `<div class="wrap footer-inner">
    <div class="footer-brand">
      <p class="footer-title">JAMES의 인생 이야기 <em>366</em></p>
      <p class="footer-slogan"><span>${e(config.sloganEn)}</span><span>${e(config.sloganKo)}</span></p>
      ${config.brandMessage ? `<p class="footer-message">${brText(CFG_BR.brandMessage)}</p>` : ''}
    </div>
    <ul class="footer-links">
      ${NAV.slice(1).map((n) => `<li><a href="${u(n.href)}">${n.ko}</a></li>`).join('')}
      <li><a href="${u('privacy/')}">개인정보 안내</a></li>
      <li><a href="${e(config.threadsUrl)}" target="_blank" rel="noopener">스레드 @${e(config.threadsHandle)}</a></li>
      ${config.contactEmail ? `<li><a href="mailto:${e(config.contactEmail)}">문의 ${e(config.contactEmail)}</a></li>` : ''}
    </ul>
    <div class="footer-share" data-share data-url="${e(abs(''))}" data-title="${e(config.title)}">
      <button type="button" class="btn btn-ghost btn-sm" data-copy>${ICON.link} 홈페이지 주소 복사</button>
      <button type="button" class="btn btn-ghost btn-sm" data-native-share hidden>${ICON.share} 공유하기</button>
      <a class="btn btn-ghost btn-sm" href="${u('subscribe/')}">${ICON.rss} 새 글 소식 받기</a>
    </div>
    <p class="copyright">© ${YEAR} ${e(config.author)}. 이 홈페이지의 모든 글은 작가의 저작물이며, 무단 전재와 복제를 금합니다. 공유는 링크로 해 주세요.</p>
  </div>`}
</footer>
<div class="toast" role="status" aria-live="polite"></div>
<script src="${u('assets/js/main.js')}?v=${ASSET_V}" defer></script>
${scripts.map((s) => `<script src="${u(s)}?v=${ASSET_V}" defer></script>`).join('\n')}
</body>
</html>
`;
}

/* ---------------- 조각들 ---------------- */
const topicChips = (s, link = true) => s.topics.map((slug) => {
  const t = topicOf(slug);
  return link ? `<a class="chip" href="${u(`topics/${slug}/`)}">${t.name}</a>` : `<span class="chip">${t.name}</span>`;
}).join('');
const sampleBadge = (s) => (s.sample ? '<span class="badge-sample" title="실제 원고가 아닌 기능 확인용 예시입니다">테스트용 예시</span>' : '');

function storyRow(s, { headingTag = 'h3' } = {}) {
  return `<li class="story-row reveal" data-n="${s.number}" data-date="${e(s.date)}" data-topics="${s.topics.join(' ')}" data-title="${e(s.title)}">
  <a class="story-link" href="${storyUrl(s)}">
    <span class="story-no" aria-hidden="true">${s.id}</span>
    <span class="story-main">
      <${headingTag} class="story-title"><span class="sr-only">${s.number}번 이야기, </span>${e(s.title)}</${headingTag}>
      <span class="story-excerpt">${e(s.excerpt)}</span>
      <span class="story-meta">${s.topics.map((x) => `<span>${topicOf(x).name}</span>`).join('')}${sampleBadge(s)}</span>
    </span>
  </a>
</li>`;
}
const storyList = (list, opts) => `<ol class="story-list" role="list">${list.map((s) => storyRow(s, opts)).join('\n')}</ol>`;

const emptyNote = (msg) => `<div class="empty"><p>${msg}</p><p class="empty-sub">새 이야기는 스레드에서 먼저 연재됩니다.</p><a class="btn btn-line" href="${e(config.threadsUrl)}" target="_blank" rel="noopener">${ICON.threads} 스레드에서 읽기</a></div>`;

function manuscriptGrid() {
  const cells = [];
  for (let i = 1; i <= config.goal; i++) {
    if (realNumbers.has(i)) {
      const s = real.find((x) => x.number === i);
      cells.push(`<a class="cell on" href="${storyUrl(s)}" title="${pad3(i)}. ${e(s.title)}" aria-label="${i}번 이야기: ${e(s.title)}"></a>`);
    } else cells.push(`<span class="cell" title="${pad3(i)}"></span>`);
  }
  return `<div class="manuscript" role="img" aria-label="366칸 원고지 중 ${real.length}칸이 채워졌습니다">${cells.join('')}</div>`;
}

const PROGRESS_LABEL = '홈페이지 등록 진행률';
const PROGRESS_NOTE = `스레드에서 이어온 ${fmtNum(config.goal)}편의 인생 이야기. 이제 이곳에 한 편씩 정성스럽게 담아갑니다.`;
const progressBar = () => `<div class="progress-bar" role="progressbar" aria-label="${PROGRESS_LABEL}" aria-valuemin="0" aria-valuemax="${progress.goal}" aria-valuenow="${progress.done}" aria-valuetext="${fmtNum(progress.goal)}편 중 ${fmtNum(progress.done)}편 등록"><span style="width:${Math.min(100, progress.pct)}%"></span></div>`;

/** 원고지 영역용 (넓은 진행률) */
function progressBlock() {
  return `<div class="progress">
  <p class="progress-label">${PROGRESS_LABEL}</p>
  <div class="progress-figures">
    <p class="progress-count"><strong data-count="${progress.done}">${fmtNum(progress.done)}</strong><span>/ ${fmtNum(progress.goal)}편</span></p>
    <p class="progress-pct">${progress.pct}<small>%</small></p>
  </div>
  ${progressBar()}
  <p class="progress-note">${PROGRESS_NOTE}</p>
</div>`;
}

/** 첫 화면·목록용 (한 줄로 압축한 진행률) — 실제 등록된 원고 수만 표시 */
function progressStrip({ note = true, cls = '' } = {}) {
  return `<div class="progress-strip ${cls}">
  <div class="ps-row"><p class="ps-label">${PROGRESS_LABEL}</p><p class="ps-figure"><strong>${fmtNum(progress.done)}</strong><span>/ ${fmtNum(progress.goal)}편</span><em>${progress.pct}%</em></p></div>
  ${progressBar()}
  ${note ? `<p class="ps-note">${PROGRESS_NOTE}</p>` : ''}
</div>`;
}

const pageHead = ({ kicker, title, lead = '', cls = '' }) => `<header class="page-head ${cls}"><div class="wrap narrow">
  <p class="kicker">${kicker}</p>
  <h1>${title}</h1>
  ${lead ? `<p class="lead">${lead}</p>` : ''}
</div></header>`;

/* 작가 사진: authorPhoto 가 확장자 없는 기본 이름이면 480·800·1200 크기의 WebP/JPEG 반응형 이미지를 씁니다. */
function jpegSize(file) {
  try {
    const b = fs.readFileSync(file);
    if (b[0] !== 0xff || b[1] !== 0xd8) return null;
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  } catch { /* 없음 */ }
  return null;
}
const PHOTO = (() => {
  const p = String(config.authorPhoto || '').trim();
  if (!p) return null;
  if (/\.(jpe?g|png|webp|avif)$/i.test(p)) {
    if (!fs.existsSync(path.join(ROOT, p))) { console.warn(`⚠️  작가 사진 파일이 없습니다: ${p}`); return null; }
    return { single: p, dim: /\.jpe?g$/i.test(p) ? jpegSize(path.join(ROOT, p)) : null, og: p };
  }
  const widths = [480, 800, 1200].filter((w) => fs.existsSync(path.join(ROOT, `${p}-${w}.jpg`)));
  if (!widths.length) { console.warn(`⚠️  작가 사진 파일이 없습니다: ${p}-480.jpg 등`); return null; }
  const big = `${p}-${widths[widths.length - 1]}.jpg`;
  return { base: p, widths, dim: jpegSize(path.join(ROOT, big)), og: big };
})();
const photoAlt = e(config.authorPhotoAlt || `${config.author} 사진`);
function authorPicture({ sizes = '100vw', loading = 'lazy', cls = '' } = {}) {
  if (!PHOTO) return '';
  const wh = PHOTO.dim ? ` width="${PHOTO.dim.w}" height="${PHOTO.dim.h}"` : '';
  if (PHOTO.single) return `<img class="${cls}" src="${e(resolveAsset(PHOTO.single))}" alt="${photoAlt}"${wh} loading="${loading}" decoding="async">`;
  const set = (ext) => PHOTO.widths.map((w) => `${resolveAsset(`${PHOTO.base}-${w}.${ext}`)} ${w}w`).join(', ');
  const fallback = resolveAsset(`${PHOTO.base}-${PHOTO.widths[Math.min(1, PHOTO.widths.length - 1)]}.jpg`);
  return `<picture class="${cls}"><source type="image/webp" srcset="${set('webp')}" sizes="${sizes}"><img src="${fallback}" srcset="${set('jpg')}" sizes="${sizes}" alt="${photoAlt}"${wh} loading="${loading}" decoding="async"></picture>`;
}
const photoAbs = PHOTO ? ORIGIN + resolveAsset(PHOTO.og) : '';

/* 전자책 목록: content/books.csv 에서 "공개: 예" 인 책만 화면에 보입니다. */
function readBooks() {
  const file = path.join(ROOT, 'content/books.csv');
  if (!fs.existsSync(file)) return [];
  return csvToObjects(decodeText(fs.readFileSync(file)))
    .map((r) => ({ order: Number(r['순서']) || 0, title: r['제목'] || '', subtitle: r['부제'] || '', status: r['상태'] || '준비 중', link: r['판매링크'] || '', cover: r['표지이미지'] || '', show: parseBool(r['공개'], false) }))
    .filter((b) => b.show && b.title)
    .sort((a, b) => a.order - b.order);
}

const personLd = { '@type': 'Person', name: config.author, url: abs('about/'), sameAs: [config.threadsUrl], description: config.brandMessage, ...(photoAbs ? { image: photoAbs } : {}) };

/* ---------------- 페이지 만들기 ---------------- */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
copyDir(path.join(ROOT, 'assets'), path.join(OUT, 'assets'));
copyDir(path.join(ROOT, 'images'), path.join(OUT, 'images'));
if (fs.existsSync(path.join(ROOT, 'docs/양식'))) copyDir(path.join(ROOT, 'docs/양식'), path.join(OUT, 'admin/templates'));
write('.nojekyll', '');

const sitemap = [];
const addSitemap = (p, lastmod, priority = '0.6') => sitemap.push({ loc: abs(p), lastmod: lastmod || BUILD_DATE, priority });

/* --- 여는 글(홈페이지 소개말) --- 원고: content/pages/intro.md · 번역: content/translations/<언어>/pages/intro.md */
const INTRO = readPage('intro');
const INTRO_IMG = { ko: 'images/intro/366-ko.jpg', mark: 'images/intro/366-mark.jpg' };
const INTRO_ALT = '366개의 점이 둥글게 모인 그림. 내일은 기다리면 옵니다, 미래는 만들어야 옵니다. JAMES CHO';
function introBand({ title, lines, href, image, alt = '', more }) {
  if (!title) return '';
  return `<section class="section intro-band" aria-labelledby="intro-h">
  <div class="wrap intro-inner">
    <a class="intro-img reveal" href="${u(href)}"${alt ? '' : ' tabindex="-1" aria-hidden="true"'}><img src="${u(image)}" alt="${e(alt)}" width="1080" height="1080" decoding="async"></a>
    <div class="intro-copy reveal">
      <p class="kicker">Welcome</p>
      <h2 id="intro-h">${e(title)}</h2>
      <p class="intro-lines">${lines}</p>
      <a class="btn btn-green" href="${u(href)}">${e(more)} ${ICON.arrowR}</a>
    </div>
  </div>
</section>`;
}
if (INTRO.title) {
  const body = `${pageHead({ kicker: 'Welcome', title: e(INTRO.title), lead: brText(INTRO.subtitleRaw) })}
<section class="section tight"><div class="wrap narrow">
  <figure class="intro-fig"><img src="${u(INTRO_IMG.ko)}" alt="${e(INTRO_ALT)}" width="1080" height="1080" decoding="async"></figure>
  <div class="prose signed">${mdPage(INTRO)}</div>
  ${ORNAMENT}
  <div class="center-actions"><a class="btn btn-green" href="${u('stories/')}">인생 이야기 읽기 ${ICON.arrowR}</a><a class="btn btn-line" href="${u('about/')}">작가 소개</a></div>
</div></section>`;
  write('intro/index.html', layout({ title: INTRO.title, description: INTRO.subtitle, pathName: 'intro/', body, ogType: 'article', image: INTRO_IMG.ko, jsonLd: { '@context': 'https://schema.org', '@type': 'Article', headline: INTRO.title, inLanguage: 'ko-KR', author: personLd, mainEntityOfPage: abs('intro/'), image: abs(INTRO_IMG.ko) } }));
  addSitemap('intro/', BUILD_DATE, '0.8');
}

/* --- 홈 --- */
{
  const latest = [...stories].sort(byLatest).slice(0, 5);
  const featured = stories.filter((s) => s.featured).sort(byLatest).slice(0, 3);
  const topicCount = (slug) => stories.filter((s) => s.topics.includes(slug)).length;

  const body = `
<section class="hero">
  <div class="wrap hero-inner">
    <div class="hero-copy">
      <p class="hero-kicker reveal">${e(config.author)} · Essays on Life</p>
      <h1 class="hero-title reveal"><span class="hero-ko">JAMES의 <br>인생 이야기</span> <span class="hero-num">366</span></h1>
      <p class="hero-slogan reveal"><span lang="en">${e(config.sloganEn)}</span><span>${e(config.sloganKo)}</span></p>
      <div class="hero-actions reveal">
        <a class="btn btn-gold" href="${u('stories/')}">이야기 읽기</a>
        <a class="btn btn-ghost" href="${e(config.threadsUrl)}" target="_blank" rel="noopener">${ICON.threads} 스레드</a>
      </div>
    </div>
    <aside class="hero-card reveal" aria-label="홈페이지 등록 진행률">
      ${progressStrip({ cls: 'on-dark' })}
    </aside>
  </div>
</section>

${introBand({ title: INTRO.title, lines: '어제와 똑같은 하루를 열 번 살면,<br>열흘 뒤에 오는 것은 미래가 아니라<br>열 번째 어제입니다.', href: 'intro/', image: INTRO_IMG.ko, alt: INTRO_ALT, more: '소개말 읽기' })}

<section class="section quick-find-band">
  <div class="wrap narrow">
    <form class="quick-find" role="search" action="${u('stories/')}" method="get">
      <label class="search-box"><span class="sr-only">번호 또는 낱말로 이야기 찾기</span>${ICON.search}<input type="search" name="q" placeholder="번호(예: 12) 또는 낱말(예: 아버지)로 찾기" autocomplete="off" enterkeyhint="search"></label>
      <button type="submit" class="btn btn-green">찾기</button>
    </form>
  </div>
</section>

${SAJA.list.length ? `<section class="section saja-band">
  <div class="wrap">
    <div class="section-head"><p class="kicker">四字成語 · Four-Word Wisdom</p><h2>${e(SAJA_INFO.title)}</h2><a class="more" href="${u('saja/')}">연재 보기 ${ICON.arrowR}</a></div>
    <p class="saja-band-sub">${e(SAJA_INFO.subtitle)} — 아버지 도명도사의 풀이에 오늘의 장면을 붙였습니다.</p>
    <ul class="saja-grid" role="list">${[...SAJA.list].slice(-3).reverse().map((x) => `<li class="reveal"><a class="saja-card" href="${u(`saja/${x.id}/`)}"><span class="saja-card-no">No. ${x.id}</span><span class="saja-card-title"><span class="saja-card-hanja">${e(x.hanja)}</span><span class="saja-card-reading">${e(x.reading)}</span></span><span class="saja-card-hook">${e(x.hook)}</span></a></li>`).join('')}</ul>
  </div>
</section>` : ''}

<section class="section">
  <div class="wrap">
    <div class="section-head"><p class="kicker">Latest</p><h2>최신 인생 이야기</h2><a class="more" href="${u('stories/?sort=latest')}">전체 보기 ${ICON.arrowR}</a></div>
    ${latest.length ? storyList(latest) : emptyNote('아직 등록된 이야기가 없습니다.')}
  </div>
</section>

${featured.length ? `<section class="section featured-band">
  <div class="wrap">
    <div class="section-head on-dark"><p class="kicker">Editor’s Pick</p><h2>추천 이야기</h2></div>
    <div class="featured-grid">
      ${featured.map((s) => `<a class="featured-card reveal" href="${storyUrl(s)}">
        <span class="featured-no">No. ${s.id}</span>
        <span class="featured-title">${e(s.title)}</span>
        <span class="featured-excerpt">${e(s.excerpt)}</span>
        <span class="featured-meta">${s.topics.map((x) => topicOf(x).name).join(' · ')}${sampleBadge(s)}</span>
      </a>`).join('')}
    </div>
  </div>
</section>` : ''}

<section class="section section-paper">
  <div class="wrap">
    <div class="section-head"><p class="kicker">Topics</p><h2>주제별로 읽기</h2><a class="more" href="${u('topics/')}">주제 안내 ${ICON.arrowR}</a></div>
    <ul class="topic-grid" role="list">
      ${TOPICS.map((t, i) => `<li class="reveal"><a class="topic-card" href="${u(`topics/${t.slug}/`)}">
        <span class="topic-idx">${String(i + 1).padStart(2, '0')}</span>
        <span class="topic-name">${t.name}</span>
        <span class="topic-en">${t.en}</span>
        <span class="topic-count">${topicCount(t.slug)}편</span>
      </a></li>`).join('')}
    </ul>
  </div>
</section>

<section class="section philosophy" aria-labelledby="philo-h">
  <div class="wrap philo-inner">
    ${PHOTO ? `<a class="philo-photo reveal" href="${u('about/')}" aria-label="작가 소개 보기">${authorPicture({ sizes: '(min-width: 900px) 280px, 112px' })}</a>` : ''}
    <div class="philo-text reveal">
      <p class="kicker">Philosophy</p>
      <h2 id="philo-h" class="sr-only">작가의 인생 철학</h2>
      <blockquote class="motto"><p>${e(config.motto)}</p></blockquote>
      <p class="motto-note">${brText(CFG_BR.mottoNote)}</p>
      <p class="philo-by"><strong>${e(config.author)}</strong>가 삶의 철학으로 삼고 있는 문구입니다.</p>
      ${(config.coreValues || []).length ? `<p class="values" aria-label="핵심 가치">${config.coreValues.map((v) => `<span>${e(v)}</span>`).join('')}</p>` : ''}
      <div class="philo-links"><a class="btn btn-line" href="${u('about/')}">작가 소개 ${ICON.arrowR}</a><a class="text-link" href="${u('for-my-daughter/')}">딸에게 전하는 이야기 ${ICON.arrowR}</a></div>
    </div>
  </div>
</section>

<section class="section books-band">
  <div class="wrap books-inner reveal">
    <div class="mini-book" aria-hidden="true"><span>JAMES 366</span><b>JAMES의<br>인생 이야기</b></div>
    <div class="books-copy">
      <p class="kicker">Books</p>
      <h2>366개의 이야기, 마침내 한 권의 책으로</h2>
      <p>366편의 이야기가 차곡차곡 쌓이면 주제별로 정리하고 다시 다듬어 전자책으로 출간할 계획입니다. <span class="book-status"><span class="dot"></span> 현재 출간 준비 중</span></p>
    </div>
    <a class="btn btn-line" href="${u('books/')}">전자책 안내 ${ICON.arrowR}</a>
  </div>
</section>

<section class="section threads-band">
  <div class="wrap threads-inner reveal">
    <div>
      <p class="kicker">Threads</p>
      <h2>스레드에서 함께 이야기 나눠요</h2>
      <p>새 이야기는 스레드에서 독자분들과 먼저 나누고, 이곳 홈페이지에 번호를 달아 오래도록 보관합니다.</p>
    </div>
    <div class="threads-actions">
      <a class="btn btn-gold" href="${e(config.threadsUrl)}" target="_blank" rel="noopener">${ICON.threads} @${e(config.threadsHandle)} 팔로우</a>
      <a class="btn btn-line" href="${u('subscribe/')}">${ICON.rss} 새 글 소식 받기</a>
    </div>
  </div>
</section>`;

  write('index.html', layout({
    title: '', pathName: '', body, section: 'home',
    jsonLd: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebSite', name: config.title, alternateName: config.brand, url: abs(''), inLanguage: 'ko-KR', description: config.description, author: personLd },
      personLd,
    ] },
  }));
  addSitemap('', BUILD_DATE, '1.0');
}

/* --- 이야기 목록 --- */
{
  const body = `${pageHead({ kicker: 'Stories', title: '인생 이야기 366', lead: `001번부터 366번까지, 한 사람의 인생이 한 편씩 쌓여 갑니다. 지금까지 홈페이지에 등록된 이야기는 <strong>${fmtNum(real.length)}편</strong>입니다.` })}
<section class="section tight">
  <div class="wrap narrow">
    ${progressStrip()}
    <details class="manuscript-details"><summary>366칸 원고지로 진행 상황 보기</summary><div class="manuscript-wrap">${manuscriptGrid()}<p class="manuscript-caption">한 칸이 한 편의 이야기입니다. 채워진 칸을 누르면 그 이야기로 이동합니다.</p></div></details>
    ${stories.length ? `<form class="finder" role="search" action="${u('stories/')}" method="get" data-finder>
      <label class="search-box"><span class="sr-only">제목 또는 본문 검색</span>${ICON.search}<input type="search" name="q" placeholder="제목·본문 검색 (예: 아버지)" autocomplete="off" enterkeyhint="search"></label>
      <div class="filter-row">
        <div class="chips" role="group" aria-label="주제 선택">
          <button type="button" class="chip-btn" data-topic="" aria-pressed="true">전체</button>
          ${TOPICS.map((t) => `<button type="button" class="chip-btn" data-topic="${t.slug}" aria-pressed="false">${t.name}</button>`).join('')}
        </div>
        <label class="sort"><span class="sr-only">정렬</span><select name="sort">
          <option value="number">번호순 (001부터)</option>
          <option value="latest">최신순</option>
          <option value="number-desc">번호 역순</option>
        </select></label>
      </div>
      <input type="hidden" name="topic" value="">
    </form>
    <p class="jump" data-jump hidden></p>
    <p class="result-count" aria-live="polite" data-result-count>전체 ${fmtNum(stories.length)}편</p>` : ''}
    ${stories.length ? storyList(stories, { headingTag: 'h2' }) : emptyNote('아직 등록된 이야기가 없습니다.')}
    <p class="no-result" hidden>찾으시는 이야기가 없습니다. 다른 낱말로 검색해 보세요.</p>
    <div class="more-wrap"><button type="button" class="btn btn-line" data-more hidden>더 보기</button></div>
  </div>
</section>`;
  write('stories/index.html', layout({ title: '인생 이야기 366', description: `JAMES의 인생 이야기 전체 목록입니다. 현재 ${real.length}편이 등록되어 있으며 제목·본문 검색과 주제별 보기를 지원합니다.`, pathName: 'stories/', body, section: 'stories', scripts: ['assets/js/stories.js'] }));
  addSitemap('stories/', BUILD_DATE, '0.9');
}

/* --- 이야기 상세 --- */
stories.forEach((s, i) => {
  const prev = stories[i - 1];
  const next = stories[i + 1];
  const related = stories.filter((x) => x !== s && x.topics.some((t) => s.topics.includes(t))).slice(0, 3);
  const shareText = `${config.title} No.${s.id} — ${s.title}`;
  const img = resolveAsset(s.image);
  const body = `<article class="story" data-story="${s.id}">
  <div class="read-progress" aria-hidden="true"><span></span></div>
  <header class="story-head">
    <div class="wrap narrow">
      <p class="story-number"><span>No.</span>${s.id}</p>
      <h1 class="story-h1">${e(s.title)}</h1>
      <p class="story-info">${s.topics.map((t) => `<a href="${u(`topics/${t}/`)}">${topicOf(t).name}</a>`).join('')}${s.daughter ? `<a class="gold" href="${u('for-my-daughter/')}">딸에게</a>` : ''}${sampleBadge(s)}</p>
    </div>
  </header>
  ${img ? `<figure class="story-cover wrap"><img src="${e(img)}" alt="${e(s.title)} 대표 이미지" decoding="async"></figure>` : ''}
  <div class="wrap narrow">
    <div class="reader-tools" role="group" aria-label="읽기 설정">
      <span class="rt-label">글자</span>
      <button type="button" data-size-step="-1" aria-label="글자 작게">A<sup>−</sup></button>
      <button type="button" data-size-step="1" aria-label="글자 크게">A<sup>+</sup></button>
    </div>
    ${s.sample ? '<p class="sample-note"><strong>테스트용 예시</strong> — 작가의 실제 원고가 아닙니다.</p>' : ''}
    <div class="prose">${md(s.body)}</div>
    ${ORNAMENT}
    <div class="story-actions">
      ${s.threads ? `<a class="btn btn-green" href="${e(s.threads)}" target="_blank" rel="noopener">${ICON.threads} 스레드 원문 보기</a>` : ''}
      <div class="share" data-share data-title="${e(shareText)}" data-url="${e(abs(`stories/${s.id}/`))}">
        <button type="button" class="btn btn-line" data-copy>${ICON.link} 링크 복사</button>
        <button type="button" class="btn btn-line" data-native-share hidden>${ICON.share} 공유하기</button>
        <button type="button" class="btn btn-line" data-card-open>${ICON.card} 문장 카드 만들기</button>
        <a class="btn btn-line" href="https://www.threads.com/intent/post?text=${encodeURIComponent(shareText)}&amp;url=${encodeURIComponent(abs(`stories/${s.id}/`))}" target="_blank" rel="noopener">${ICON.threads} 스레드에 공유</a>
      </div>
    </div>
  </div>
  <dialog class="card-dialog" data-card data-no="${s.id}" data-title="${e(s.title)}" data-site="${e(abs('').replace(/^https?:\/\//, '').replace(/\/$/, ''))}" data-author="${e(config.author)}">
    <form method="dialog" class="card-form">
      <h2>문장 카드 만들기</h2>
      <p class="card-help">마음에 남은 문장을 고르거나 적어 주세요. 그림 파일로 저장해 스레드·카카오톡에 올릴 수 있습니다. (이 기기 안에서만 만들어지며 어디에도 전송되지 않습니다)</p>
      <label class="field"><span>카드에 넣을 문장 <small>(120자 이내 권장)</small></span><textarea rows="4" maxlength="200" data-card-text></textarea></label>
      <canvas width="1080" height="1350" data-card-canvas aria-label="문장 카드 미리보기"></canvas>
      <div class="writer-steps">
        <button type="button" class="btn btn-gold" data-card-save>그림으로 저장</button>
        <button type="button" class="btn btn-line" data-card-share hidden>${ICON.share} 바로 공유</button>
        <button value="close" class="btn btn-line">닫기</button>
      </div>
    </form>
  </dialog>
  <nav class="pager wrap narrow" aria-label="이전 글, 다음 글">
    ${prev ? `<a class="pager-link prev" href="${storyUrl(prev)}" rel="prev"><span class="pager-dir">${ICON.arrowL} 이전 이야기</span><span class="pager-title"><em>${prev.id}</em> ${e(prev.title)}</span></a>` : '<span class="pager-link empty"></span>'}
    ${next ? `<a class="pager-link next" href="${storyUrl(next)}" rel="next"><span class="pager-dir">다음 이야기 ${ICON.arrowR}</span><span class="pager-title"><em>${next.id}</em> ${e(next.title)}</span></a>` : '<span class="pager-link empty"></span>'}
  </nav>
  ${related.length ? `<section class="section tight related"><div class="wrap narrow"><h2 class="related-h">같은 주제의 이야기</h2>${storyList(related)}</div></section>` : ''}
  <div class="wrap narrow back-wrap"><a class="btn btn-line" href="${u('stories/')}">${ICON.arrowL} 전체 목록으로</a></div>
</article>`;
  write(`stories/${s.id}/index.html`, layout({
    title: `${s.id}. ${s.title}`,
    description: s.excerpt,
    pathName: `stories/${s.id}/`,
    body, section: 'stories', ogType: 'article', image: s.image, noindex: s.sample, scripts: ['assets/js/card.js'],
    jsonLd: [{
      '@context': 'https://schema.org', '@type': 'BlogPosting',
      headline: s.title, description: s.excerpt, inLanguage: 'ko-KR',
      datePublished: s.date || undefined, author: personLd,
      mainEntityOfPage: abs(`stories/${s.id}/`), position: s.number,
      isPartOf: { '@type': 'CreativeWorkSeries', name: config.title, url: abs('stories/') },
      image: s.image ? ORIGIN + resolveAsset(s.image) : abs('assets/img/og-image.png'),
    }, { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: '홈', item: abs('') },
      { '@type': 'ListItem', position: 2, name: '인생 이야기', item: abs('stories/') },
      { '@type': 'ListItem', position: 3, name: `${s.id}. ${s.title}`, item: abs(`stories/${s.id}/`) },
    ] }],
  }));
  if (!s.sample) addSitemap(`stories/${s.id}/`, s.date, '0.8');
});

/* --- 주제 --- */
{
  const body = `${pageHead({ kicker: 'Topics', title: '주제별 이야기', lead: '여덟 갈래의 길로 366편의 이야기를 나누었습니다. 마음이 가는 주제부터 천천히 읽어 보세요.' })}
<section class="section tight"><div class="wrap">
  <ul class="topic-index" role="list">
  ${TOPICS.map((t, i) => {
    const list = stories.filter((s) => s.topics.includes(t.slug));
    return `<li class="reveal"><a class="topic-row" href="${u(`topics/${t.slug}/`)}">
      <span class="topic-idx">${String(i + 1).padStart(2, '0')}</span>
      <span class="topic-body"><span class="topic-name">${t.name}</span><span class="topic-en">${t.en}</span><span class="topic-desc">${t.desc}</span></span>
      <span class="topic-count">${list.length}편</span>
    </a></li>`;
  }).join('')}
  </ul>
</div></section>`;
  write('topics/index.html', layout({ title: '주제별 이야기', description: '가족과 사랑, 인간관계, 삶의 지혜, 직장생활, 돈과 경제, 건강과 습관, 자기계발, 나눔과 감사 — 주제별로 JAMES의 인생 이야기를 읽어 보세요.', pathName: 'topics/', body, section: 'topics' }));
  addSitemap('topics/', BUILD_DATE, '0.7');

  TOPICS.forEach((t, i) => {
    const list = stories.filter((s) => s.topics.includes(t.slug));
    const others = TOPICS.filter((x) => x !== t);
    const body = `${pageHead({ kicker: `Topic ${String(i + 1).padStart(2, '0')} · ${t.en}`, title: t.name, lead: `${t.desc}. 지금까지 ${list.length}편이 실려 있습니다.` })}
<section class="section tight"><div class="wrap narrow">
  ${list.length ? storyList(list, { headingTag: 'h2' }) : emptyNote('이 주제의 이야기는 곧 채워집니다.')}
  <div class="other-topics"><p class="kicker">다른 주제</p><div class="chips wrap-chips">${others.map((o) => `<a class="chip" href="${u(`topics/${o.slug}/`)}">${o.name}</a>`).join('')}</div></div>
</div></section>`;
    write(`topics/${t.slug}/index.html`, layout({ title: `${t.name} — 주제별 이야기`, description: `${t.name}: ${t.desc}. JAMES의 인생 이야기 중 ${t.name}에 관한 글 모음입니다.`, pathName: `topics/${t.slug}/`, body, section: 'topics' }));
    addSitemap(`topics/${t.slug}/`, BUILD_DATE, '0.6');
  });
}

/* --- 도명도사의 사자풀이 (연재 방) --- */
const sajaUrl = (x) => u(`saja/${x.id}/`);
const sajaCat = (slug) => SAJA_CATS.find((c) => c.slug === slug);
const sajaChars = (x) => {
  const chars = [...x.hanja].filter((c) => !/[\s·・]/.test(c));
  const huns = x.hun.split(/\s*[,/]\s*/).filter(Boolean);
  const useHun = huns.length === chars.length;
  return `<div class="saja-chars" lang="ko">${chars.map((c, i) => `<span class="saja-char"><b>${e(c)}</b>${useHun ? `<small>${e(huns[i])}</small>` : ''}</span>`).join('')}</div>${useHun ? '' : `<p class="saja-hun-line">${e(x.hun)}</p>`}`;
};
const sajaCard = (x, headingTag = 'h3') => `<li class="reveal"><a class="saja-card" href="${sajaUrl(x)}">
  <span class="saja-card-no">No. ${x.id}</span>
  <${headingTag} class="saja-card-title"><span class="saja-card-hanja">${e(x.hanja)}</span><span class="saja-card-reading">${e(x.reading)}</span></${headingTag}>
  <span class="saja-card-hook">${e(x.hook)}</span>
  <span class="saja-card-cat">${sajaCat(x.cat).name}</span>
</a></li>`;
const sajaGrid = (list, headingTag) => `<ul class="saja-grid" role="list">${list.map((x) => sajaCard(x, headingTag)).join('\n')}</ul>`;
const sajaEmpty = '<div class="empty"><p>이 칸의 이야기는 곧 채워집니다.</p></div>';
const sajaCatChips = (cur = '') => `<nav class="saja-cats" aria-label="상황별로 보기"><div class="chips wrap-chips">
  <a class="chip${cur === '' ? ' chip-on' : ''}" href="${u('saja/')}"${cur === '' ? ' aria-current="page"' : ''}>전체 <em>${SAJA.list.length}</em></a>
  ${SAJA_CATS.map((c) => { const n = SAJA.list.filter((x) => x.cat === c.slug).length; return `<a class="chip${cur === c.slug ? ' chip-on' : ''}" href="${u(`saja/${c.slug}/`)}"${cur === c.slug ? ' aria-current="page"' : ''}>${c.name} <em>${n}</em></a>`; }).join('')}
</div></nav>`;
const sajaHead = (title, lead) => `<header class="page-head saja-head"><div class="wrap narrow">
  <p class="kicker">四字成語 · ${e(SAJA_INFO.en)}</p>
  <h1>${title}</h1>
  <p class="saja-sub">${e(SAJA_INFO.subtitle)}</p>
  ${lead ? `<p class="lead">${lead}</p>` : ''}
</div></header>`;
const SAJA_SERIES_LD = { '@type': 'CreativeWorkSeries', name: SAJA_INFO.title, alternateName: SAJA_INFO.en, url: abs('saja/') };
{
  const intro = `<section class="section tight"><div class="wrap narrow">
  <div class="saja-intro reveal">
    <p>아버지께서는 매주 카카오톡으로 사자성어를 몇 편씩 정리해 보내 주십니다. 이곳에서는 아버지의 풀이를 그대로 옮기고, 그 네 글자를 오늘 우리 곁의 장면으로 다시 읽습니다.</p>
    <p>카톡 원문이 잘려 아버지의 풀이가 남지 않은 몇 편은 널리 알려진 뜻으로 적고, 그 편에 따로 표시해 두었습니다.</p>
    <p>네 글자 한자 원문을 크게 실어, 한자를 함께 쓰는 이웃 나라 독자도 읽을 수 있게 했습니다.</p>
    <p class="saja-sign">— 도명도사(道明)의 풀이, JAMES CHO 씀</p>
  </div>
  ${sajaCatChips('')}
  ${SAJA.list.length ? sajaGrid(SAJA.list, 'h2') : sajaEmpty}
</div></section>`;
  write('saja/index.html', layout({
    title: SAJA_INFO.title,
    description: `${SAJA_INFO.title} — ${SAJA_INFO.subtitle}. 아버지 도명도사가 매주 보내 주신 사자성어 풀이에 요즘 이야기를 붙였습니다. 지금까지 ${SAJA.list.length}편.`,
    pathName: 'saja/', body: sajaHead(SAJA_INFO.title, '') + intro, section: 'saja',
    jsonLd: { '@context': 'https://schema.org', ...SAJA_SERIES_LD, inLanguage: 'ko-KR', author: personLd },
  }));
  addSitemap('saja/', BUILD_DATE, '0.8');

  SAJA_CATS.forEach((c) => {
    const list = SAJA.list.filter((x) => x.cat === c.slug);
    const body = `${sajaHead(`${c.name}`, `${e(c.desc)}. 지금까지 ${list.length}편입니다.`)}
<section class="section tight"><div class="wrap narrow">
  ${sajaCatChips(c.slug)}
  ${list.length ? sajaGrid(list, 'h2') : sajaEmpty}
</div></section>`;
    write(`saja/${c.slug}/index.html`, layout({ title: `${c.name} — ${SAJA_INFO.title}`, description: `${SAJA_INFO.title}: ${c.name}. ${c.desc}.`, pathName: `saja/${c.slug}/`, body, section: 'saja' }));
    addSitemap(`saja/${c.slug}/`, BUILD_DATE, '0.5');
  });

  SAJA.list.forEach((x, i) => {
    const prev = SAJA.list[i - 1];
    const next = SAJA.list[i + 1];
    const cat = sajaCat(x.cat);
    const pageUrl = abs(`saja/${x.id}/`);
    const shareText = `${SAJA_INFO.title} No.${x.id} — ${x.hanja} ${x.reading}`;
    const same = SAJA.list.filter((y) => y !== x && y.cat === x.cat).slice(0, 3);
    const body = `<article class="saja-ep">
  <header class="saja-ep-head"><div class="wrap narrow">
    <p class="saja-ep-series"><a href="${u('saja/')}">${e(SAJA_INFO.title)}</a> <span>No. ${x.id}</span></p>
    <h1 class="saja-ep-title"><span class="sr-only">${e(x.hanja)} ${e(x.reading)}</span></h1>
    ${sajaChars(x)}
    <p class="saja-ep-reading">${e(x.reading)}</p>
    <p class="saja-ep-cat"><a class="chip" href="${u(`saja/${cat.slug}/`)}">${cat.name}</a></p>
  </div></header>
  <div class="wrap narrow">
    <section class="saja-block" aria-labelledby="pul-${x.id}">
      <h2 id="pul-${x.id}" class="saja-label">${x.general ? '네 글자의 뜻' : '도명도사의 풀이'}</h2>
      <blockquote class="saja-pul"><p>${brText(x.pulRaw)}</p></blockquote>
      ${x.general ? '<p class="saja-note">아버지의 카톡 원문이 잘려 풀이가 남아 있지 않아, 이 편은 널리 알려진 뜻으로 적었습니다.</p>' : ''}${x.cut ? '<p class="saja-note">카톡 원문이 여기서 끊겨 있어 뒷부분은 싣지 못했습니다.</p>' : ''}
    </section>
    <section class="saja-block" aria-labelledby="now-${x.id}">
      <h2 id="now-${x.id}" class="saja-label">요즘 이야기</h2>
      <div class="prose">${md(x.body)}</div>
    </section>
    ${ORNAMENT}
    <div class="story-actions">
      <div class="share" data-share data-title="${e(shareText)}" data-url="${e(pageUrl)}">
        <button type="button" class="btn btn-line" data-copy>${ICON.link} 링크 복사</button>
        <button type="button" class="btn btn-line" data-native-share hidden>${ICON.share} 공유하기</button>
        <a class="btn btn-line" href="https://www.threads.com/intent/post?text=${encodeURIComponent(shareText)}&amp;url=${encodeURIComponent(pageUrl)}" target="_blank" rel="noopener">${ICON.threads} 스레드에 공유</a>
      </div>
    </div>
  </div>
  <nav class="pager wrap narrow" aria-label="이전 편, 다음 편">
    ${prev ? `<a class="pager-link prev" href="${sajaUrl(prev)}" rel="prev"><span class="pager-dir">${ICON.arrowL} 이전 편</span><span class="pager-title"><em>${prev.id}</em> ${e(prev.hanja)} ${e(prev.reading)}</span></a>` : '<span class="pager-link empty"></span>'}
    ${next ? `<a class="pager-link next" href="${sajaUrl(next)}" rel="next"><span class="pager-dir">다음 편 ${ICON.arrowR}</span><span class="pager-title"><em>${next.id}</em> ${e(next.hanja)} ${e(next.reading)}</span></a>` : '<span class="pager-link empty"></span>'}
  </nav>
  ${same.length ? `<section class="section tight related"><div class="wrap narrow"><h2 class="related-h">같은 칸의 사자풀이 · ${cat.name}</h2>${sajaGrid(same)}</div></section>` : ''}
  <div class="wrap narrow back-wrap"><a class="btn btn-line" href="${u('saja/')}">${ICON.arrowL} 사자풀이 목록으로</a></div>
</article>`;
    write(`saja/${x.id}/index.html`, layout({
      title: `${x.hanja} ${x.reading} — ${SAJA_INFO.title}`,
      description: `${x.hanja}(${x.reading}): ${x.pul} ${x.hook}`.slice(0, 160),
      pathName: `saja/${x.id}/`, body, section: 'saja', ogType: 'article',
      jsonLd: [{
        '@context': 'https://schema.org', '@type': 'Article', headline: `${x.hanja} ${x.reading}`, alternativeHeadline: x.hun,
        description: x.pul, inLanguage: 'ko-KR', author: personLd, mainEntityOfPage: pageUrl, position: x.number,
        isPartOf: SAJA_SERIES_LD, about: { '@type': 'DefinedTerm', name: x.hanja, alternateName: x.reading, description: x.pul },
      }, { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: '홈', item: abs('') },
        { '@type': 'ListItem', position: 2, name: SAJA_INFO.title, item: abs('saja/') },
        { '@type': 'ListItem', position: 3, name: `${x.hanja} ${x.reading}`, item: pageUrl },
      ] }],
    }));
    addSitemap(`saja/${x.id}/`, BUILD_DATE, '0.7');
  });
}

/* --- 조성오의 고전이야기 (연재 방) — 공개한 글이 한 편도 없으면 방과 메뉴를 만들지 않습니다 --- */
if (GOJEON.list.length) {
  const gUrl = (x) => u(`gojeon/${x.id}/`);
  const gCat = (slug) => GOJEON_CATS.find((c) => c.slug === slug);
  const gCard = (x, h = 'h3') => `<li class="reveal"><a class="saja-card gojeon-card" href="${gUrl(x)}">
  ${x.image ? `<img class="gojeon-card-img" src="${u(x.image)}" alt="" width="1080" height="1080" loading="lazy" decoding="async">` : ''}
  <span class="saja-card-no">No. ${x.id}</span>
  <${h} class="gojeon-card-title">${e(x.title)}</${h}>
  <span class="saja-card-cat">${gCat(x.cat).name}</span>
</a></li>`;
  const gGrid = (list, h) => `<ul class="saja-grid" role="list">${list.map((x) => gCard(x, h)).join('\n')}</ul>`;
  const gChips = (cur = '') => `<nav class="saja-cats" aria-label="분류별로 보기"><div class="chips wrap-chips">
  <a class="chip${cur === '' ? ' chip-on' : ''}" href="${u('gojeon/')}"${cur === '' ? ' aria-current="page"' : ''}>전체 <em>${GOJEON.list.length}</em></a>
  ${GOJEON_CATS.map((c) => `<a class="chip${cur === c.slug ? ' chip-on' : ''}" href="${u(`gojeon/${c.slug}/`)}"${cur === c.slug ? ' aria-current="page"' : ''}>${c.name} <em>${GOJEON.list.filter((x) => x.cat === c.slug).length}</em></a>`).join('')}
</div></nav>`;
  const gHead = (title) => `<header class="page-head saja-head"><div class="wrap narrow">
  <p class="kicker">古典 · ${e(GOJEON_INFO.en)}</p>
  <h1>${e(title)}</h1>
  <p class="saja-sub">${e(GOJEON_INFO.subtitle)}</p>
</div></header>`;
  const G_LD = { '@type': 'CreativeWorkSeries', name: GOJEON_INFO.title, alternateName: GOJEON_INFO.en, url: abs('gojeon/') };
  write('gojeon/index.html', layout({
    title: GOJEON_INFO.title,
    description: `${GOJEON_INFO.title} — ${GOJEON_INFO.subtitle}. 옛 고사를 직장과 가정, 하루의 생활에 맞게 다시 읽습니다.`,
    pathName: 'gojeon/', section: 'gojeon',
    body: `${gHead(GOJEON_INFO.title)}<section class="section tight"><div class="wrap narrow">${gChips()}${gGrid(GOJEON.list, 'h2')}</div></section>`,
    jsonLd: { '@context': 'https://schema.org', ...G_LD, inLanguage: 'ko-KR', author: personLd },
  }));
  addSitemap('gojeon/', BUILD_DATE, '0.8');
  GOJEON_CATS.forEach((c) => {
    const list = GOJEON.list.filter((x) => x.cat === c.slug);
    write(`gojeon/${c.slug}/index.html`, layout({
      title: `${c.name} — ${GOJEON_INFO.title}`, description: `${GOJEON_INFO.title}: ${c.desc}.`, pathName: `gojeon/${c.slug}/`, section: 'gojeon',
      body: `${gHead(c.name)}<section class="section tight"><div class="wrap narrow">${gChips(c.slug)}${list.length ? gGrid(list, 'h2') : '<div class="empty"><p>이 칸의 이야기는 곧 채워집니다.</p></div>'}</div></section>`,
    }));
    if (list.length) addSitemap(`gojeon/${c.slug}/`, BUILD_DATE, '0.5');
  });
  GOJEON.list.forEach((x, i) => {
    const prev = GOJEON.list[i - 1];
    const next = GOJEON.list[i + 1];
    const cat = gCat(x.cat);
    const pageUrl = abs(`gojeon/${x.id}/`);
    const shareText = `${GOJEON_INFO.title} No.${x.id} — ${x.title}`;
    const body = `<article class="saja-ep">
  <header class="saja-ep-head"><div class="wrap narrow">
    <p class="saja-ep-series"><a href="${u('gojeon/')}">${e(GOJEON_INFO.title)}</a> <span>No. ${x.id}</span></p>
    <h1 class="gojeon-title">${e(x.title)}</h1>
    <p class="saja-ep-cat"><a class="chip" href="${u(`gojeon/${cat.slug}/`)}">${cat.name}</a></p>
  </div></header>
  <div class="wrap narrow">
    ${x.image ? `<figure class="gojeon-fig"><img src="${u(x.image)}" alt="${e(x.imageAlt)}" width="1080" height="1080" decoding="async"></figure>` : ''}
    <div class="prose gojeon-prose">${md(x.body)}</div>
    ${ORNAMENT}
    <div class="story-actions">
      <div class="share" data-share data-title="${e(shareText)}" data-url="${e(pageUrl)}">
        <button type="button" class="btn btn-line" data-copy>${ICON.link} 링크 복사</button>
        <button type="button" class="btn btn-line" data-native-share hidden>${ICON.share} 공유하기</button>
        <a class="btn btn-line" href="https://www.threads.com/intent/post?text=${encodeURIComponent(shareText)}&amp;url=${encodeURIComponent(pageUrl)}" target="_blank" rel="noopener">${ICON.threads} 스레드에 공유</a>
      </div>
    </div>
  </div>
  <nav class="pager wrap narrow" aria-label="이전 편, 다음 편">
    ${prev ? `<a class="pager-link prev" href="${gUrl(prev)}" rel="prev"><span class="pager-dir">${ICON.arrowL} 이전 편</span><span class="pager-title"><em>${prev.id}</em> ${e(prev.title)}</span></a>` : '<span class="pager-link empty"></span>'}
    ${next ? `<a class="pager-link next" href="${gUrl(next)}" rel="next"><span class="pager-dir">다음 편 ${ICON.arrowR}</span><span class="pager-title"><em>${next.id}</em> ${e(next.title)}</span></a>` : '<span class="pager-link empty"></span>'}
  </nav>
  <div class="wrap narrow back-wrap"><a class="btn btn-line" href="${u('gojeon/')}">${ICON.arrowL} 고전이야기 목록으로</a></div>
</article>`;
    write(`gojeon/${x.id}/index.html`, layout({
      title: `${x.title} — ${GOJEON_INFO.title}`, description: x.hook.slice(0, 160),
      pathName: `gojeon/${x.id}/`, body, section: 'gojeon', ogType: 'article', ...(x.image ? { image: x.image } : {}),
      jsonLd: { '@context': 'https://schema.org', '@type': 'Article', headline: x.title, inLanguage: 'ko-KR', author: personLd, mainEntityOfPage: pageUrl, position: x.number, isPartOf: G_LD, ...(x.image ? { image: abs(x.image) } : {}) },
    }));
    addSitemap(`gojeon/${x.id}/`, BUILD_DATE, '0.7');
  });
}

/* 현장 이야기 영상 — 영상이 있으면 그림 대신 맨 위에 놓습니다 (자동 재생 없음) */
const fieldMedia = (x) => (x.video
  ? `<figure class="field-video"><video controls playsinline preload="metadata" width="720" height="1280"${x.video.poster ? ` poster="${u(x.video.poster)}"` : ''} aria-label="${e(x.videoAlt || x.title)}"><source src="${u(x.video.src)}" type="video/mp4"></video></figure>`
  : x.image ? `<figure class="gojeon-fig"><img src="${u(x.image)}" alt="${e(x.imageAlt)}" decoding="async"></figure>` : '');
const fieldVideoLd = (x, lang) => (x.video ? { video: { '@type': 'VideoObject', name: x.title, description: x.videoAlt || x.summary || x.title, contentUrl: abs(x.video.src), thumbnailUrl: abs(x.video.poster || x.image), uploadDate: x.date, inLanguage: lang } } : {});

/* --- 현장 이야기 (서재) — 공개한 글이 한 편도 없으면 서재와 메뉴를 만들지 않습니다 --- */
if (FIELD.list.length) {
  const fUrl = (x) => u(`field/${x.id}/`);
  const F_LD = { '@type': 'CreativeWorkSeries', name: FIELD_INFO.title, alternateName: FIELD_INFO.en, url: abs('field/') };
  const cards = FIELD.list.map((x) => `<li class="reveal"><a class="saja-card gojeon-card" href="${fUrl(x)}">
  ${x.image ? `<img class="gojeon-card-img" src="${u(x.image)}" alt="" loading="lazy" decoding="async">` : ''}
  <span class="saja-card-no">No. ${x.id}</span>
  <h2 class="gojeon-card-title">${e(x.title)}</h2>
  ${x.summary ? `<span class="field-card-sum">${e(x.summary)}</span>` : ''}
  <span class="saja-card-cat">${e(x.cat)}</span>
</a></li>`).join('\n');
  write('field/index.html', layout({
    title: FIELD_INFO.title, description: `${FIELD_INFO.title} — ${FIELD_INFO.subtitle}. 고기를 고르는 법과 일하는 법을 현장의 말로 적습니다.`,
    pathName: 'field/', section: 'field',
    body: `<header class="page-head saja-head"><div class="wrap narrow">
  <p class="kicker">${e(FIELD_INFO.en)}</p>
  <h1>${e(FIELD_INFO.title)}</h1>
  <p class="saja-sub">${e(FIELD_INFO.subtitle)}</p>
</div></header><section class="section tight"><div class="wrap narrow"><ul class="saja-grid" role="list">${cards}</ul></div></section>`,
    jsonLd: { '@context': 'https://schema.org', ...F_LD, inLanguage: 'ko-KR', author: personLd },
  }));
  addSitemap('field/', BUILD_DATE, '0.8');
  FIELD.list.forEach((x, i) => {
    const prev = FIELD.list[i - 1];
    const next = FIELD.list[i + 1];
    const pageUrl = abs(`field/${x.id}/`);
    const shareText = `${FIELD_INFO.title} No.${x.id} — ${x.title}`;
    const body = `<article class="saja-ep">
  <header class="saja-ep-head"><div class="wrap narrow">
    <p class="saja-ep-series"><a href="${u('field/')}">${e(FIELD_INFO.title)}</a> <span>No. ${x.id}</span></p>
    <h1 class="gojeon-title">${e(x.title)}</h1>
    <p class="saja-ep-cat"><span class="chip">${e(x.cat)}</span></p>
  </div></header>
  <div class="wrap narrow">
    ${fieldMedia(x)}
    <div class="prose gojeon-prose">${md(x.body)}</div>
    ${ORNAMENT}
    <div class="story-actions">
      ${x.threads ? `<a class="btn btn-green" href="${e(x.threads)}" target="_blank" rel="noopener">${ICON.threads} 스레드 원문 보기</a>` : ''}
      <div class="share" data-share data-title="${e(shareText)}" data-url="${e(pageUrl)}">
        <button type="button" class="btn btn-line" data-copy>${ICON.link} 링크 복사</button>
        <button type="button" class="btn btn-line" data-native-share hidden>${ICON.share} 공유하기</button>
        <a class="btn btn-line" href="https://www.threads.com/intent/post?text=${encodeURIComponent(shareText)}&amp;url=${encodeURIComponent(pageUrl)}" target="_blank" rel="noopener">${ICON.threads} 스레드에 공유</a>
      </div>
    </div>
  </div>
  <nav class="pager wrap narrow" aria-label="이전 편, 다음 편">
    ${prev ? `<a class="pager-link prev" href="${fUrl(prev)}" rel="prev"><span class="pager-dir">${ICON.arrowL} 이전 편</span><span class="pager-title"><em>${prev.id}</em> ${e(prev.title)}</span></a>` : '<span class="pager-link empty"></span>'}
    ${next ? `<a class="pager-link next" href="${fUrl(next)}" rel="next"><span class="pager-dir">다음 편 ${ICON.arrowR}</span><span class="pager-title"><em>${next.id}</em> ${e(next.title)}</span></a>` : '<span class="pager-link empty"></span>'}
  </nav>
  <div class="wrap narrow back-wrap"><a class="btn btn-line" href="${u('field/')}">${ICON.arrowL} 현장 이야기 목록으로</a></div>
</article>`;
    write(`field/${x.id}/index.html`, layout({
      title: `${x.title} — ${FIELD_INFO.title}`, description: (x.summary || x.body.replace(/\s+/g, ' ')).slice(0, 160),
      pathName: `field/${x.id}/`, body, section: 'field', ogType: 'article', ...(x.image ? { image: x.image } : {}),
      jsonLd: { '@context': 'https://schema.org', '@type': 'Article', headline: x.title, inLanguage: 'ko-KR', author: personLd, mainEntityOfPage: pageUrl, position: x.number, isPartOf: F_LD, ...(x.image ? { image: abs(x.image) } : {}), ...fieldVideoLd(x, 'ko-KR') },
    }));
    addSitemap(`field/${x.id}/`, BUILD_DATE, '0.7');
  });
}

/* --- 딸에게 --- */
{
  const p = readPage('daughter');
  const list = stories.filter((s) => s.daughter);
  const body = `${pageHead({ kicker: 'For My Daughter', title: e(p.title || '딸에게 전하는 이야기'), lead: brText(p.subtitleRaw), cls: 'head-letter' })}
<section class="section tight"><div class="wrap narrow">
  <article class="letter-paper reveal" aria-label="${e(p.title || '딸에게 전하는 이야기')}"><div class="prose letter-prose signed">${mdPage(p)}</div></article>
  <h2 class="list-h">딸에게 남기는 이야기 <small>${list.length}편</small></h2>
  ${list.length ? storyList(list) : '<div class="empty"><p>딸에게 전하는 첫 이야기를 정성껏 준비하고 있습니다.</p></div>'}
</div></section>`;
  write('for-my-daughter/index.html', layout({ title: p.title || '딸에게 전하는 이야기', description: p.subtitle || '아버지가 딸에게 전하고 싶은 인생의 지혜와 사랑을 담은 이야기 모음입니다.', pathName: 'for-my-daughter/', body, section: 'daughter' }));
  addSitemap('for-my-daughter/', BUILD_DATE, '0.7');
}

/* --- 작가 소개 --- */
{
  const p = readPage('about');
  const photo = PHOTO
    ? authorPicture({ loading: 'eager', sizes: '(min-width: 860px) 360px, calc(100vw - 40px)', cls: 'portrait-img' })
    : `<div class="portrait-placeholder" role="img" aria-label="작가 사진 준비 중"><span class="mono">J</span><span class="ph-name">JAMES CHO</span><span class="ph-note">사진 준비 중</span></div>`;
  const body = `${pageHead({ kicker: 'About James', title: e(p.title || '작가 소개'), lead: brText(p.subtitleRaw) })}
<section class="section tight"><div class="wrap about-layout">
  <figure class="portrait reveal">${photo}<figcaption>
    ${config.motto ? `<span class="epigraph">“${e(config.motto.replace(/[.。]$/, ''))}”</span><span class="epi-note">작가가 삶의 철학으로 삼고 있는 문구</span>` : ''}
    <span class="cap-name">${e(config.author)}</span>
    ${(config.coreValues || []).length ? `<span class="values">${config.coreValues.map((v) => `<span>${e(v)}</span>`).join('')}</span>` : ''}
    <a href="${e(config.threadsUrl)}" target="_blank" rel="noopener">스레드 @${e(config.threadsHandle)}</a>
  </figcaption></figure>
  <div class="prose about-prose signed">${mdPage(p)}</div>
</div>
<div class="wrap narrow about-contact">
  <h2 class="list-h">이야기는 스레드에서 이어집니다</h2>
  <p class="plan-note">글을 읽고 떠오른 생각이나 하고 싶은 말씀은 스레드 댓글이나 메시지로 남겨 주세요.${config.contactEmail ? ` 이메일은 <a href="mailto:${e(config.contactEmail)}">${e(config.contactEmail)}</a> 입니다.` : ''}</p>
  <div class="center-actions left"><a class="btn btn-green" href="${e(config.threadsUrl)}" target="_blank" rel="noopener">${ICON.threads} 스레드에서 이야기 나누기</a><a class="btn btn-line" href="${u('subscribe/')}">${ICON.rss} 새 글 소식 받기</a></div>
</div></section>`;
  write('about/index.html', layout({ title: p.title || '작가 소개', description: `${config.author} — ${p.subtitle || config.brandMessage} ${config.motto || ''}`.trim(), pathName: 'about/', body, section: 'about', image: PHOTO ? PHOTO.og : '', jsonLd: { '@context': 'https://schema.org', '@type': 'ProfilePage', mainEntity: personLd } }));
  addSitemap('about/', BUILD_DATE, '0.6');
}

/* --- 전자책 --- */
{
  const p = readPage('books');
  const books = readBooks();
  const cover = (title, sub) => `<div class="book-cover"><span class="bc-brand">JAMES 366</span><span class="bc-line"></span><span class="bc-title">${title}</span><span class="bc-slogan">${sub}</span></div>`;
  const shelf = books.length
    ? books.map((b) => `<div class="book reveal">
      ${b.cover ? `<img class="book-img" src="${e(resolveAsset(b.cover))}" alt="${e(b.title)} 표지" loading="lazy" decoding="async">` : cover(e(b.title), e(b.subtitle || config.sloganEn))}
      <p class="book-status"><span class="dot"></span> ${e(b.status)}</p>
      ${b.link ? `<a class="btn btn-green" href="${e(b.link)}" target="_blank" rel="noopener">판매처에서 보기 ${ICON.ext}</a>` : ''}
    </div>`).join('')
    : `<div class="book reveal" aria-label="전자책 출간 준비 중">${cover('JAMES의<br>인생 이야기', '366 Stories, One Life')}<p class="book-status"><span class="dot"></span> 출간 준비 중</p></div>`;
  const plans = [
    ['전자책 「JAMES의 인생 이야기」', '366편을 주제별로 다시 다듬어 엮는 첫 책'],
    ['주제별 에세이 모음집', '가족과 사랑, 삶의 지혜 등 주제 하나를 깊이 담은 작은 책'],
    ['다국어 전자책', '검토를 마친 번역으로 만드는 영어·일본어·베트남어 등 외국어판'],
    ['감성 문장 카드', '오래 남는 한 문장을 골라 엮는 카드 모음'],
  ];
  const body = `${pageHead({ kicker: 'Books', title: e(p.title || '전자책'), lead: brText(p.subtitleRaw) })}
<section class="section tight"><div class="wrap narrow">
  <div class="book-shelf">${shelf}</div>
  <div class="plan-box reveal">
    <h2 class="list-h">준비하고 있는 책 <small>모두 준비 중</small></h2>
    <ol class="plan-list" role="list">${plans.map(([t, d], i) => `<li><span class="plan-no">${String(i + 1).padStart(2, '0')}</span><span><strong>${t}</strong><span>${d}</span></span><em>준비 중</em></li>`).join('')}</ol>
    <p class="plan-note">출간 소식은 <a href="${u('subscribe/')}">새 글 소식 받기</a>와 스레드에서 가장 먼저 알려 드립니다.${config.contactEmail ? ` 출판·제휴 문의는 <a href="mailto:${e(config.contactEmail)}">${e(config.contactEmail)}</a> 으로 보내 주세요.` : ''}</p>
  </div>
  <div class="prose signed">${mdPage(p)}</div>
  <div class="center-actions"><a class="btn btn-green" href="${e(config.threadsUrl)}" target="_blank" rel="noopener">${ICON.threads} 출간 소식은 스레드에서</a></div>
</div></section>`;
  write('books/index.html', layout({ title: p.title || '전자책', description: `${p.subtitle || 'JAMES의 인생 이야기 366 전자책 출간 준비 공간입니다.'} 현재 출간 준비 중입니다.`, pathName: 'books/', body, section: 'books' }));
  addSitemap('books/', BUILD_DATE, '0.5');
}

/* --- 개인정보 안내 · 문의 (content/pages/privacy.md) --- */
{
  const src = fs.readFileSync(path.join(ROOT, 'content/pages/privacy.md'), 'utf8');
  const effective = String(parseFrontMatter(src).data['시행일'] || '').trim();
  const p = readPage('privacy');
  if (config.analytics?.ga4) throw new Error('GA4를 켜려면 content/pages/privacy.md 의 방문자 집계 안내를 먼저 고쳐 주세요.');
  const visit = config.analytics?.goatcounter
    ? `어떤 글이 읽히는지 알기 위해\n[GoatCounter](https://www.goatcounter.com/privacy) 라는 집계 도구를 씁니다.\n\n- 모으는 것: 본 페이지, 들어온 경로, 국가 등 대략적인 지역, 브라우저와 운영체제, 언어, 화면 크기\n- 쿠키를 쓰지 않으며, IP 주소는 저장하지 않습니다. (지역을 알아내고 같은 방문을 구분하는 데 잠시 쓰입니다)\n- 자료는 핀란드와 독일의 서버에 보관되며, 누구인지 알 수 없는 합계로 봅니다.`
    : '지금은 방문자를 세는 도구를\n쓰지 않습니다.\n쓰게 되면 이 안내에 먼저 적겠습니다.';
  const contact = config.contactEmail
    ? `홈페이지와 개인정보에 관한 문의,\n출판·제휴 문의는 아래 이메일로 보내 주세요.\n\n**[${config.contactEmail}](mailto:${config.contactEmail})**\n\n보내 주신 이메일 주소와 내용은\n답변하는 데에만 쓰며,\n지워 달라고 하시면 지웁니다.`
    : `문의는 스레드 [@${config.threadsHandle}](${config.threadsUrl}) 로 보내 주세요.`;
  const visitEn = config.analytics?.goatcounter
    ? 'We use [GoatCounter](https://www.goatcounter.com/privacy) to count page views. It sets no cookies and does not store IP addresses. It records pages viewed, referrer, approximate location, browser, operating system, language and screen width.'
    : 'We do not use any visitor-counting tool at the moment.';
  const contactEn = config.contactEmail
    ? `Contact: [${config.contactEmail}](mailto:${config.contactEmail})`
    : `Contact: [@${config.threadsHandle}](${config.threadsUrl}) on Threads`;
  p.body = p.body.replace('{{방문자집계}}', () => visit).replace('{{문의}}', () => contact).replace('{{visitors}}', () => visitEn).replace('{{contact}}', () => contactEn);
  const body = `${pageHead({ kicker: 'Privacy', title: e(p.title), lead: brText(p.subtitleRaw) })}
<section class="section tight"><div class="wrap narrow"><div class="prose">${mdPage(p)}<p>시행일: ${fmtDate(effective)}</p></div></div></section>`;
  write('privacy/index.html', layout({ title: p.title, description: p.subtitle, pathName: 'privacy/', body }));
  addSitemap('privacy/', effective, '0.3');
}

/* --- V4.1 새 글 소식 받기 (무료 · 개인정보 수집 없음) --- */
{
  const feedUrl = abs('feed.xml');
  const body = `${pageHead({ kicker: 'Subscribe', title: '새 글 소식 받기', lead: '새 이야기가 홈페이지에 실리면 바로 알 수 있는 방법들입니다. 모두 무료이며, 이 홈페이지는 이메일이나 연락처를 따로 모으지 않습니다.' })}
<section class="section tight"><div class="wrap narrow">
  <ol class="sub-ways" role="list">
    <li class="sub-way reveal"><h2>${ICON.threads} 스레드 팔로우 <small>가장 쉬운 방법</small></h2>
      <p>스레드 앱에서 <strong>@${e(config.threadsHandle)}</strong> 를 팔로우하시면 새 이야기 소식이 피드에 올라옵니다.</p>
      <div class="center-actions left"><a class="btn btn-gold" href="https://www.threads.com/intent/follow?username=${encodeURIComponent(config.threadsHandle)}" target="_blank" rel="noopener">${ICON.threads} 팔로우하기</a><a class="btn btn-line" href="${e(config.threadsUrl)}" target="_blank" rel="noopener">프로필 보기 ${ICON.ext}</a></div></li>
    ${config.newsletterUrl ? `<li class="sub-way reveal"><h2>✉️ 이메일로 받기</h2><p>새 이야기를 이메일로 받아 보실 수 있습니다.</p><div class="center-actions left"><a class="btn btn-green" href="${e(config.newsletterUrl)}" target="_blank" rel="noopener">이메일 구독 신청 ${ICON.ext}</a></div></li>` : ''}
    <li class="sub-way reveal"><h2>${ICON.rss} RSS 구독 <small>뉴스 앱·피드 리더 사용 시</small></h2>
      <p>Feedly, Inoreader 같은 피드 리더 앱에 아래 주소를 넣으면 새 이야기가 자동으로 모입니다.</p>
      <div class="copy-row" data-share data-url="${e(feedUrl)}" data-title="${e(config.title)} RSS"><code>${e(feedUrl)}</code><button type="button" class="btn btn-line btn-sm" data-copy>${ICON.link} 주소 복사</button></div></li>
    <li class="sub-way reveal"><h2>🔖 즐겨찾기 · 홈 화면에 추가</h2>
      <p>휴대폰 브라우저의 <strong>공유</strong> 또는 <strong>⋮ 메뉴</strong>에서 <em>홈 화면에 추가</em>를 누르면 앱처럼 바로 열 수 있습니다.</p>
      <div class="copy-row" data-share data-url="${e(abs(''))}" data-title="${e(config.title)}"><code>${e(abs(''))}</code><button type="button" class="btn btn-line btn-sm" data-copy>${ICON.link} 주소 복사</button><button type="button" class="btn btn-line btn-sm" data-native-share hidden>${ICON.share} 공유</button></div></li>
  </ol>
  ${config.contactEmail ? `<p class="plan-note">출판·제휴 문의: <a href="mailto:${e(config.contactEmail)}">${e(config.contactEmail)}</a></p>` : ''}
</div></section>`;
  write('subscribe/index.html', layout({ title: '새 글 소식 받기', description: `${config.title}의 새 이야기 소식을 스레드 팔로우, RSS 등 무료 방법으로 받아 보세요.`, pathName: 'subscribe/', body }));
  addSitemap('subscribe/', BUILD_DATE, '0.4');

  const items = [...real].sort(byLatest).slice(0, 50);
  const rfc = (d) => new Date(`${d || BUILD_DATE}T09:00:00+09:00`).toUTCString();
  write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${e(config.title)}</title>
  <link>${e(abs(''))}</link>
  <atom:link href="${e(feedUrl)}" rel="self" type="application/rss+xml"/>
  <description>${e(config.description)}</description>
  <language>ko-KR</language>
  <lastBuildDate>${rfc(BUILD_DATE)}</lastBuildDate>
${items.map((x) => `  <item>
    <title>${e(`${x.id}. ${x.title}`)}</title>
    <link>${e(abs(`stories/${x.id}/`))}</link>
    <guid isPermaLink="true">${e(abs(`stories/${x.id}/`))}</guid>
    <pubDate>${rfc(x.date)}</pubDate>
    <description>${e(x.excerpt)}</description>
  </item>`).join('\n')}
</channel>
</rss>
`);
}

/* --- 404 --- */
write('404.html', layout({
  title: '페이지를 찾을 수 없습니다', pathName: '404.html', noindex: true,
  body: `${pageHead({ kicker: '404', title: '길을 잠시 잃었습니다', lead: '찾으시는 페이지가 옮겨졌거나 아직 쓰이지 않았습니다. 인생에도 가끔 이런 골목이 있지요.' })}
<section class="section tight"><div class="wrap narrow center-actions"><a class="btn btn-gold" href="${u('')}">홈으로 가기</a><a class="btn btn-line" href="${u('stories/')}">이야기 목록</a></div></section>`,
}));

/* --- 운영자 도구 (검색엔진에는 노출하지 않음) --- */
{
  const gh = config.github;
  const ghBase = `https://github.com/${gh.owner}/${gh.repo}`;
  const nextNum = (() => { for (let i = 1; i <= config.goal; i++) if (!realNumbers.has(i)) return i; return config.goal; })();
  const body = `${pageHead({ kicker: 'Admin', title: '운영자 도구', lead: '이 페이지는 검색엔진에 노출되지 않습니다. 새 글 등록과 수정은 아래 도구를 이용하세요.' })}
<section class="section tight"><div class="wrap narrow">
  <div class="admin-cards">
    <a class="admin-card" href="${u('admin/write/')}"><strong>✍️ 새 이야기 쓰기</strong><span>양식에 입력하면 등록용 파일을 만들어 드립니다.</span></a>
    <a class="admin-card" href="${u('admin/import/')}"><strong>📚 여러 편 한꺼번에 등록</strong><span>엑셀(CSV)·원고 파일을 미리 검사하고 올리기</span></a>
    <a class="admin-card" href="${u('admin/translations/')}"><strong>🌏 번역 현황 · 도구</strong><span>언어별 번역 상태, 번역 양식, 원문·번역 비교</span></a>
    <a class="admin-card" href="${ghBase}/tree/${gh.branch}/content/stories" target="_blank" rel="noopener"><strong>📂 원고 폴더 열기</strong><span>GitHub의 content/stories 폴더</span></a>
    <a class="admin-card" href="${ghBase}/actions" target="_blank" rel="noopener"><strong>🚀 배포 상태 보기</strong><span>초록색 ✓ 이면 반영 완료</span></a>
    <a class="admin-card" href="${ghBase}/edit/${gh.branch}/site.config.json" target="_blank" rel="noopener"><strong>⚙️ 사이트 설정</strong><span>테스트 예시 숨기기, 방문자 통계 등</span></a>
  </div>
  <div class="admin-templates">
    <h2>📎 양식 내려받기</h2>
    <ul>
      <li><a href="${u('admin/templates/원고-일괄등록-양식.csv')}" download>여러 편 등록 — 빈 양식 (CSV)</a></li>
      <li><a href="${u('admin/templates/원고-일괄등록-예시.csv')}" download>여러 편 등록 — 채우는 법 예시 (CSV)</a></li>
      <li><a href="${u('admin/templates/한편-등록-양식.md')}" download>한 편 등록 양식 (.md)</a></li>
      <li><a href="${u('admin/templates/입력-항목-설명서.md')}" download>입력 항목·주제 설명서</a></li>
    </ul>
  </div>
  <p class="admin-safe">🔒 <strong>안전 안내</strong> — 이 화면들은 원고 파일을 <em>만들어 주기만</em> 합니다. 실제 게시와 수정은 GitHub 저장소에 쓰기 권한이 있는 계정(운영자)만 할 수 있으며, 다른 사람이 같은 버튼을 눌러도 운영자의 승인 없이는 홈페이지가 바뀌지 않습니다.</p>
  <div class="admin-status">
    <p>실제 이야기 <strong>${real.length}편</strong> · 테스트용 예시 <strong>${sampleCount}편</strong> ${config.showSamples ? '(현재 표시 중 — 공개 전 <code>showSamples</code>를 <code>false</code>로 바꾸세요)' : '(숨김)'} · 다음 추천 번호 <strong>${pad3(nextNum)}</strong> · 마지막 생성 ${BUILD_DATE}</p>
  </div>
  <h2 class="list-h">등록된 이야기 수정하기</h2>
  <div class="table-scroll"><table class="admin-table">
    <thead><tr><th>번호</th><th>제목</th><th>주제</th><th>작성일</th><th>수정</th></tr></thead>
    <tbody>${stories.map((s) => {
      const editable = s.src.endsWith('.md');
      const link = editable ? `${ghBase}/edit/${gh.branch}/${s.src.split(path.sep).join('/')}` : `${ghBase}/blob/${gh.branch}/${s.csv}`;
      return `<tr><td>${s.id}</td><td><a href="${storyUrl(s)}">${e(s.title)}</a>${sampleBadge(s)}</td><td>${s.topics.map((x) => topicOf(x).name).join(', ')}</td><td>${s.date}</td><td><a href="${link}" target="_blank" rel="noopener">GitHub에서 수정</a></td></tr>`;
    }).join('')}</tbody>
  </table></div>
</div></section>`;
  write('admin/index.html', layout({ title: '운영자 도구', pathName: 'admin/', body, noindex: true }));

  const writeBody = `${pageHead({ kicker: 'Admin · Write', title: '새 이야기 쓰기', lead: '칸을 채우고 아래 순서대로 버튼을 누르면 됩니다. 입력한 내용은 이 기기에만 임시 저장되며 어디에도 전송되지 않습니다.' })}
<section class="section tight"><div class="wrap writer" data-writer data-next="${nextNum}" data-github="${e(JSON.stringify(gh))}" data-used="${[...realNumbers].join(',')}">
  <form class="writer-form" onsubmit="return false">
    <div class="field-row">
      <label class="field"><span>이야기 번호 <em>필수</em></span><input type="number" name="번호" min="1" max="${config.goal}" required></label>
      <label class="field"><span>작성일 <em>필수</em></span><input type="date" name="작성일" required></label>
    </div>
    <label class="field"><span>제목 <em>필수</em></span><input type="text" name="제목" required maxlength="120" placeholder="예: 아버지의 낡은 구두"></label>
    <fieldset class="field"><legend>주제 분류 <em>하나 이상</em></legend><div class="check-grid">${TOPICS.map((t) => `<label><input type="checkbox" name="주제" value="${t.name}"> ${t.name}</label>`).join('')}</div></fieldset>
    <label class="field"><span>본문 <em>필수</em> <button type="button" class="mini-btn" data-act="title-from-body">첫 줄을 제목으로</button></span><textarea name="본문" rows="16" placeholder="스레드에 올린 글을 그대로 붙여 넣으세요.&#10;빈 줄을 넣으면 문단이 나뉩니다."></textarea></label>
    <label class="field"><span>한 줄 요약 <small>(선택 · 비우면 본문 앞부분 사용)</small></span><input type="text" name="요약" maxlength="160"></label>
    <label class="field"><span>스레드 원문 주소 <small>(선택)</small></span><input type="url" name="스레드주소" placeholder="https://www.threads.com/@${e(config.threadsHandle)}/post/..."></label>
    <label class="field"><span>대표 이미지 <small>(선택 · images/stories 폴더에 올린 파일 이름)</small></span><input type="text" name="대표이미지" placeholder="images/stories/001.jpg"></label>
    <div class="field toggles">
      <label><input type="checkbox" name="공개" checked> 공개하기</label>
      <label><input type="checkbox" name="추천"> 추천 이야기로 표시</label>
      <label><input type="checkbox" name="딸에게"> ‘딸에게’ 코너에도 싣기</label>
    </div>
    <p class="writer-msg" data-writer-msg role="alert"></p>
    <div class="writer-steps">
      <button type="button" class="btn btn-gold" data-act="copy">① 파일 내용 복사</button>
      <button type="button" class="btn btn-green" data-act="github">② GitHub에서 새 파일 만들기</button>
      <button type="button" class="btn btn-line" data-act="download">파일로 내려받기</button>
      <button type="button" class="btn btn-line" data-act="reset">새로 쓰기</button>
    </div>
    <p class="writer-help">② 버튼을 누르면 GitHub 새 파일 화면이 열리고 파일 이름이 자동으로 들어갑니다. 큰 입력창을 한 번 누르고 <kbd>붙여넣기</kbd> 한 뒤, 초록색 <strong>Commit changes</strong> 버튼을 누르면 약 1~2분 후 홈페이지에 반영됩니다.</p>
  </form>
  <aside class="writer-preview"><p class="kicker">미리보기</p><div class="preview-paper"><p class="story-number"><span>No.</span><b data-pv="no">000</b></p><h2 class="story-h1" data-pv="title">제목</h2><div class="prose" data-pv="body"></div></div>
  <details class="raw"><summary>만들어질 파일 내용 보기</summary><pre data-pv="raw"></pre></details></aside>
</div></section>`;
  const importBody = `${pageHead({ kicker: 'Admin · Import', title: '여러 편 한꺼번에 등록', lead: '엑셀·구글 시트로 정리한 원고(CSV)나 원고 파일(.md) 여러 개를 올리기 전에 먼저 검사합니다. 파일은 이 기기 안에서만 열리며 어디에도 전송되지 않습니다.' })}
<section class="section tight"><div class="wrap narrow" data-importer data-goal="${config.goal}" data-handle="${e(config.threadsHandle)}" data-github="${e(JSON.stringify(gh))}" data-used="${[...realNumbers].join(',')}">
  <ol class="steps">
    <li><strong>파일 고르기</strong> — CSV 파일 또는 원고 파일(.md)을 여러 개 한꺼번에 고르세요. <a href="${u('admin/templates/원고-일괄등록-양식.csv')}" download>빈 CSV 양식</a> · <a href="${u('admin/templates/원고-일괄등록-예시.csv')}" download>예시 CSV</a> · <a href="${u('admin/templates/입력-항목-설명서.md')}" download>항목 설명서</a></li>
    <li><strong>검사 결과 확인</strong> — ❌ 표시가 있으면 원본을 고친 뒤 다시 고르세요. ✅ 만 등록됩니다.</li>
    <li><strong>올리기</strong> — 아래 두 방법 중 하나를 고르세요.</li>
  </ol>
  <label class="field"><span>파일 고르기 <small>(.csv, .md 여러 개 가능)</small></span><input type="file" accept=".csv,.md,.txt,text/csv,text/markdown" multiple></label>
  <details class="paste-box"><summary>또는 CSV 내용을 직접 붙여넣기</summary><label class="field"><textarea rows="6" placeholder="번호,제목,주제,작성일,공개,본문&#10;12,아버지의 구두,가족과 사랑,2026-12-06,예,본문…"></textarea></label><button type="button" class="btn btn-line" data-check>검사하기</button></details>
  <p class="import-summary" data-summary aria-live="polite"></p>
  <details class="audit-box" data-audit-box hidden open><summary>묶음 전체 점검 — 빠진 번호 · 작성일 · 스레드 주소 · 개인정보</summary>
    <label class="audit-range">점검할 번호 범위: 001 ~ <input type="number" name="expected" value="130" min="1" max="${config.goal}" inputmode="numeric"> 번</label>
    <ul class="audit-list" data-audit></ul>
  </details>
  <div data-result></div>
  <div class="import-actions" data-actions hidden>
    <div class="import-way"><h2>방법 1 · CSV 파일 그대로 올리기 <small>(많은 양을 한 번에, 추천)</small></h2>
      <p>① 검사된 CSV를 내려받고 → ② GitHub 업로드 화면에서 그 파일을 끌어다 놓거나 <em>choose your files</em> 로 고른 뒤 → ③ <strong>Commit changes</strong>.</p>
      <div class="writer-steps"><button type="button" class="btn btn-gold" data-csv>① 검사된 CSV 내려받기</button><a class="btn btn-green" data-upload="content/csv" target="_blank" rel="noopener">② GitHub 업로드 화면 열기</a></div></div>
    <div class="import-way"><h2>방법 2 · 한 편씩 원고 파일로 나눠 올리기 <small>(나중에 한 편씩 고치기 편함)</small></h2>
      <p>① ZIP을 내려받아 압축을 풀고 → ② 나온 <code>001.md</code> 같은 파일들을 모두 골라 GitHub 업로드 화면에 끌어다 놓은 뒤 → ③ <strong>Commit changes</strong>.</p>
      <div class="writer-steps"><button type="button" class="btn btn-gold" data-zip>① 원고 파일 묶음(ZIP) 내려받기</button><a class="btn btn-green" data-upload="content/stories" target="_blank" rel="noopener">② GitHub 업로드 화면 열기</a></div></div>
  </div>
</div></section>`;
  write('admin/import/index.html', layout({ title: '여러 편 한꺼번에 등록', pathName: 'admin/import/', body: importBody, noindex: true }).replace('</body>', `<script type="module" src="${u('assets/js/importer.js')}?v=${ASSET_V}"></script>\n</body>`));

  write('admin/write/index.html', layout({ title: '새 이야기 쓰기', pathName: 'admin/write/', body: writeBody, noindex: true, scripts: [] }).replace('</body>', `<script type="module" src="${u('assets/js/writer.js')}?v=${ASSET_V}"></script>\n</body>`));
}

buildForeign();
buildTranslationAdmin();

/* --- 데이터 파일 (검색·향후 확장용) --- */
write('data/stories.json', JSON.stringify({
  generated: BUILD_DATE, goal: config.goal, published: real.length,
  stories: stories.map((s) => ({ number: s.number, id: s.id, title: s.title, topics: s.topics, date: s.date, excerpt: s.excerpt, url: abs(`stories/${s.id}/`), threads: s.threads, featured: s.featured, daughter: s.daughter, sample: s.sample, translations: FOREIGN.filter((c) => foreignPath(c, `stories/${s.id}/`)) })),
}));
write('data/search.json', JSON.stringify(stories.map((s) => ({ n: s.number, t: s.plain }))));

/* --- 검색엔진용 파일 --- */
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemap.map((x) => `  <url><loc>${e(x.loc)}</loc><lastmod>${x.lastmod}</lastmod><priority>${x.priority}</priority></url>`).join('\n')}
</urlset>
`);
write('robots.txt', `# ${config.title}
User-agent: *
Allow: ${BASE}
Disallow: ${BASE}admin/

Sitemap: ${abs('sitemap.xml')}
${LIVE.map((c) => `Sitemap: ${abs(`sitemap-${c}.xml`)}\n`).join('')}`);
write('site.webmanifest', JSON.stringify({
  name: config.title, short_name: config.brand, lang: 'ko', start_url: BASE, scope: BASE, display: 'standalone',
  background_color: '#f5efe3', theme_color: '#1d3a2f',
  icons: [{ src: u('assets/img/apple-touch-icon.png'), sizes: '180x180', type: 'image/png' }, { src: u('assets/img/icon-512.png'), sizes: '512x512', type: 'image/png' }],
}, null, 2));

// 번호가 바뀐 이야기: 예전 주소로 들어와도 새 주소로 바로 이어 줍니다. (site.config.json 의 movedStories)
for (const [from, to] of Object.entries(config.movedStories || {})) {
  const s = real.find((x) => x.number === Number(to));
  if (!s) throw new Error(`movedStories: 옮긴 이야기 ${to}번을 찾을 수 없습니다.`);
  if (realNumbers.has(Number(from))) throw new Error(`movedStories: 예전 번호 ${from}번을 다른 이야기가 쓰고 있습니다.`);
  const moved = (lang, title, desc, homeTitle) => {
    const pre = lang === 'ko' ? '' : `${lang}/`;
    const to2 = abs(`${pre}stories/${s.id}/`);
    const img = s.image ? (/^https?:/i.test(s.image) ? s.image : ORIGIN + resolveAsset(s.image)) : abs('assets/img/og-image.png');
    write(`${pre}stories/${pad3(Number(from))}/index.html`, `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${s.id}. ${e(title)} | ${e(homeTitle)}</title>
<link rel="canonical" href="${e(to2)}">
<meta http-equiv="refresh" content="0; url=${e(to2)}">
<meta name="description" content="${e(desc)}">
<meta property="og:type" content="article"><meta property="og:title" content="${s.id}. ${e(title)}"><meta property="og:description" content="${e(desc)}"><meta property="og:url" content="${e(to2)}"><meta property="og:image" content="${e(img)}">
</head><body><p><a href="${e(to2)}">${s.id}. ${e(title)} →</a></p></body></html>
`);
  };
  moved('ko', s.title, s.excerpt, config.title);
  for (const lang of LIVE) {
    const tr = TR.byLang[lang].stories.get(s.number);
    if (tr && tr.visible) moved(lang, tr.title, tr.summary || '', UI[lang].siteTitle);
  }
}
console.log(`🏠 홈페이지 생성 완료 → _site/ (이야기 페이지 ${stories.length}개, 사이트맵 주소 ${sitemap.length}개)`);

/* ================================================================
   V4 — 외국어 페이지 (en · ja · id · es · tl · vi)
   · 언어가 공개(site.config.json languages.<언어>.public = true)되기 전에는
     "준비 중" 안내 페이지만 만들고 검색엔진에서 제외(noindex)합니다.
   · 공개된 언어에서도 "상태: 공개"인 번역만 화면에 나옵니다.
   ================================================================ */
function foreignExcerpt(tr) {
  if (tr.summary) return tr.summary;
  const plain = toPlainText(tr.body).replace(/\s+/g, ' ').trim();
  return plain.length > 110 ? plain.slice(0, 108) + '…' : plain;
}
function fRow(lang, tr) {
  return `<li class="story-row reveal" data-n="${tr.number}"><a class="story-link" href="${u(`${lang}/stories/${tr.id}/`)}"><span class="story-no" aria-hidden="true">${tr.id}</span><span class="story-main"><h3 class="story-title">${e(tr.title)}</h3><span class="story-excerpt">${e(foreignExcerpt(tr))}</span></span></a></li>`;
}

function foreignChrome(lang, t, section) {
  const L = TR.byLang[lang];
  // 언어가 아직 공개되지 않았으면 그 언어의 목록·페이지가 없으므로 메뉴에 넣지 않습니다.
  const items = !L.public ? [{ key: 'home', href: `${lang}/`, label: t.nav.home }] : [
    { key: 'home', href: `${lang}/`, label: t.nav.home },
    { key: 'stories', href: `${lang}/stories/`, label: t.nav.stories },
    ...(GOJEON_TR.byLang[lang].length ? [{ key: 'gojeon', href: `${lang}/gojeon/`, label: GOJEON_T[lang].title }] : []),
    ...(FIELD_TR.byLang[lang].length ? [{ key: 'field', href: `${lang}/field/`, label: FIELD_T[lang].title }] : []),
    ...Object.entries(T_PAGES).filter(([k]) => k !== 'intro' && L.pages[k] && L.pages[k].visible).map(([k, v]) => ({ key: k, href: `${lang}/${v}`, label: t.nav[k] })),
  ];
  const nav = items.map((n) => `<li><a href="${u(n.href)}"${n.key === section ? ' aria-current="page"' : ''}><span class="ko">${e(n.label)}</span></a></li>`).join('');
  const footer = `<div class="wrap footer-inner">
    <div class="footer-brand">
      <p class="footer-title">${e(t.siteTitle)}</p>
      <p class="footer-slogan"><span>${e(config.sloganEn)}</span>${t.tagline !== config.sloganEn ? `<span>${e(t.tagline)}</span>` : ''}</p>
    </div>
    <ul class="footer-links">
      ${items.slice(1).map((n) => `<li><a href="${u(n.href)}">${e(n.label)}</a></li>`).join('')}
      <li><a href="${u('')}" lang="ko" hreflang="ko">한국어 · ${e(t.koreanHome)}</a></li>
      <li><a href="${u('privacy/')}">Privacy</a></li>
      <li><a href="${e(config.threadsUrl)}" target="_blank" rel="noopener">Threads @${e(config.threadsHandle)}</a></li>
      ${config.contactEmail ? `<li><a href="mailto:${e(config.contactEmail)}">${e(config.contactEmail)}</a></li>` : ''}
    </ul>
    <p class="copyright">${e(t.copyright.replace('{year}', YEAR))}</p>
  </div>`;
  return { nav, footer };
}

function pendingBody(lang, t) {
  const Li = langInfoOf(lang);
  return `${pageHead({ kicker: e(Li.name), title: e(t.pendingTitle), lead: e(t.pendingBody), cls: 'head-pending' })}
<section class="section tight"><div class="wrap narrow pending-box">
  <p class="pending-page" data-pending-page hidden>${e(t.pendingPage)}</p>
  <p class="pending-ko" lang="ko">${Li.ko}판은 준비 중입니다. 검토를 마친 번역만 이곳에 공개합니다.</p>
  <blockquote class="pending-motto" lang="ko"><p>${e(config.motto)}</p></blockquote>
  <div class="center-actions">
    <a class="btn btn-green" data-from-link data-base="${BASE}" href="${u('')}" hreflang="ko">${e(t.readOriginal)} ${ICON.arrowR}</a>
    <a class="btn btn-line" href="${u('')}" hreflang="ko">${e(t.koreanHome)}</a>
  </div>
</div></section>`;
}

function buildForeign() {
  for (const lang of FOREIGN) {
    const t = UI[lang] || UI.en;
    if (!t) continue;
    const L = TR.byLang[lang];
    const chrome = foreignChrome(lang, t, '');
    const common = { lang, t, nav: L.public ? chrome.nav : '', footer: chrome.footer };
    const pend = (pathName) => layout({ ...common, title: t.pendingTitle, description: t.pendingBody, pathName, koPath: '', body: pendingBody(lang, t), noindex: true });

    if (!L.public) {
      write(`${lang}/index.html`, pend(`${lang}/`));
      write(`${lang}/pending/index.html`, pend(`${lang}/pending/`));
      continue;
    }
    const sm = [];
    const visible = [...L.stories.values()].filter((x) => x.visible).sort((a, b) => a.number - b.number);
    const listOrEmpty = (arr) => (arr.length ? `<ol class="story-list" role="list">${arr.map((x) => fRow(lang, x)).join('\n')}</ol>` : `<div class="empty"><p>${e(t.empty)}</p><a class="btn btn-line" href="${u('')}" hreflang="ko">${e(t.koreanHome)}</a></div>`);
    const page = (opts) => { const c = foreignChrome(lang, t, opts.section || ''); return layout({ ...common, nav: c.nav, ...opts }); };

    write(`${lang}/pending/index.html`, pend(`${lang}/pending/`));

    // 홈
    {
      const about = L.pages.about && L.pages.about.visible;
      const body = `${pageHead({ kicker: e(t.heroKicker), title: e(t.siteTitle), lead: e(t.intro) })}
${L.pages.intro && L.pages.intro.visible ? introBand({ title: L.pages.intro.title, lines: e(L.pages.intro.subtitle), href: `${lang}/intro/`, image: INTRO_IMG.mark, more: t.readMore || '→' }) : ''}
<section class="section"><div class="wrap">
  <div class="section-head"><p class="kicker">Latest</p><h2>${e(t.latest)}</h2><a class="more" href="${u(`${lang}/stories/`)}">${e(t.allStories)} ${ICON.arrowR}</a></div>
  ${listOrEmpty([...visible].reverse().slice(0, 5))}
</div></section>
<section class="section philosophy"><div class="wrap philo-inner">
  ${PHOTO ? `<a class="philo-photo reveal" href="${u(about ? `${lang}/about/` : 'about/')}">${authorPicture({ sizes: '(min-width: 900px) 280px, 112px' })}</a>` : ''}
  <div class="philo-text reveal">
    <p class="kicker">Philosophy</p>
    <blockquote class="motto"><p>${e(t.motto)}</p></blockquote>
    <p class="motto-note">${e(t.mottoNote)}</p>
    <p class="philo-by" lang="ko">“${e(config.motto)}” — ${e(t.mottoLabel)}</p>
    <div class="philo-links">${about ? `<a class="btn btn-line" href="${u(`${lang}/about/`)}">${e(t.nav.about)} ${ICON.arrowR}</a>` : ''}<a class="text-link" href="${u('')}" hreflang="ko">${e(t.koreanHome)} ${ICON.arrowR}</a></div>
  </div>
</div></section>`;
      write(`${lang}/index.html`, page({ title: '', pathName: `${lang}/`, koPath: '', body, section: 'home', jsonLd: { '@context': 'https://schema.org', '@type': 'WebSite', name: t.siteTitle, url: abs(`${lang}/`), inLanguage: langInfoOf(lang).html, author: personLd } }));
      sm.push(`${lang}/`);
    }
    // 목록
    write(`${lang}/stories/index.html`, page({ title: t.allStories, pathName: `${lang}/stories/`, koPath: 'stories/', section: 'stories',
      body: `${pageHead({ kicker: 'Stories', title: e(t.allStories), lead: e(t.originalNote) })}<section class="section tight"><div class="wrap narrow">${listOrEmpty(visible)}</div></section>` }));
    sm.push(`${lang}/stories/`);

    // 이야기
    visible.forEach((tr, i) => {
      const ko = tr.ko;
      const prev = visible[i - 1];
      const next = visible[i + 1];
      const body = `<article class="story" data-story="${tr.id}">
  <div class="read-progress" aria-hidden="true"><span></span></div>
  <header class="story-head"><div class="wrap narrow">
    <p class="story-number"><span>No.</span>${tr.id}</p>
    <h1 class="story-h1">${e(tr.title)}</h1>
    <p class="story-info"><a href="${u(`stories/${tr.id}/`)}" hreflang="ko">${e(t.readOriginal)}</a>${ko.sample ? '<span class="badge-sample">TEST SAMPLE</span>' : ''}</p>
  </div></header>
  <div class="wrap narrow">
    <div class="reader-tools" role="group" aria-label="${e(t.textLabel)}">
      <span class="rt-label">${e(t.textLabel)}</span>
      <button type="button" data-size-step="-1" aria-label="${e(t.fontSmaller)}">A<sup>−</sup></button>
      <button type="button" data-size-step="1" aria-label="${e(t.fontLarger)}">A<sup>+</sup></button>
    </div>
    <div class="prose">${md(tr.body, { paragraphs: tr.paragraphs })}</div>
    <p class="translation-note">${e(t.originalNote)}${tr.reviewer ? ` ${e(t.reviewedBy.replace('{name}', tr.reviewer))}` : ''}</p>
    ${ORNAMENT}
    <div class="story-actions">
      <a class="btn btn-green" href="${u(`stories/${tr.id}/`)}" hreflang="ko">${e(t.readOriginal)}</a>
      ${ko.threads ? `<a class="btn btn-line" href="${e(ko.threads)}" target="_blank" rel="noopener">${ICON.threads} ${e(t.threadsOriginal)}</a>` : ''}
    </div>
  </div>
  <nav class="pager wrap narrow" aria-label="${e(t.prev)} / ${e(t.next)}">
    ${prev ? `<a class="pager-link prev" href="${u(`${lang}/stories/${prev.id}/`)}" rel="prev"><span class="pager-dir">${ICON.arrowL} ${e(t.prev)}</span><span class="pager-title"><em>${prev.id}</em> ${e(prev.title)}</span></a>` : '<span class="pager-link empty"></span>'}
    ${next ? `<a class="pager-link next" href="${u(`${lang}/stories/${next.id}/`)}" rel="next"><span class="pager-dir">${e(t.next)} ${ICON.arrowR}</span><span class="pager-title"><em>${next.id}</em> ${e(next.title)}</span></a>` : '<span class="pager-link empty"></span>'}
  </nav>
  <div class="wrap narrow back-wrap"><a class="btn btn-line" href="${u(`${lang}/stories/`)}">${ICON.arrowL} ${e(t.backToList)}</a></div>
</article>`;
      write(`${lang}/stories/${tr.id}/index.html`, page({
        title: `${tr.id}. ${tr.title}`, description: foreignExcerpt(tr), pathName: `${lang}/stories/${tr.id}/`, koPath: `stories/${tr.id}/`, body, section: 'stories', ogType: 'article', image: ko.image, noindex: ko.sample,
        jsonLd: { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: tr.title, inLanguage: langInfoOf(lang).html, author: personLd, mainEntityOfPage: abs(`${lang}/stories/${tr.id}/`), position: tr.number, translationOfWork: { '@type': 'BlogPosting', url: abs(`stories/${tr.id}/`), inLanguage: 'ko-KR' } },
      }));
      if (!ko.sample) sm.push(`${lang}/stories/${tr.id}/`);
    });

    // 고전이야기
    {
      const G = GOJEON_T[lang];
      const gl = GOJEON_TR.byLang[lang];
      const gu = (p = '') => u(`${lang}/gojeon/${p}`);
      const card = (x, h) => `<li class="reveal"><a class="saja-card gojeon-card" href="${gu(`${x.id}/`)}">
  ${x.image ? `<img class="gojeon-card-img" src="${u(x.image)}" alt="" width="1080" height="1080" loading="lazy" decoding="async">` : ''}
  <span class="saja-card-no">No. ${x.id}</span>
  <${h} class="gojeon-card-title">${e(x.title)}</${h}>
</a></li>`;
      const cats = GOJEON_CATS.filter((c) => gl.some((x) => x.cat === c.slug));
      const chips = (cur) => `<nav class="saja-cats" aria-label="${e(G.title)}"><div class="chips wrap-chips"><a class="chip${cur ? '' : ' chip-on'}" href="${gu()}"${cur ? '' : ' aria-current="page"'}>${e(G.all)} <em>${gl.length}</em></a>${cats.map((c) => `<a class="chip${cur === c.slug ? ' chip-on' : ''}" href="${gu(`${c.slug}/`)}"${cur === c.slug ? ' aria-current="page"' : ''}>${e(G.cats[c.slug])} <em>${gl.filter((x) => x.cat === c.slug).length}</em></a>`).join('')}</div></nav>`;
      const listPage = (cur, arr) => {
        const p = `gojeon/${cur ? `${cur}/` : ''}`;
        const name = cur ? G.cats[cur] : G.title;
        write(`${lang}/${p}index.html`, page({ title: cur ? `${name} — ${G.title}` : G.title, description: G.subtitle, pathName: `${lang}/${p}`, koPath: p, section: 'gojeon',
          body: `${pageHead({ kicker: '古典', title: e(name), lead: e(cur ? G.title : G.subtitle) })}<section class="section tight"><div class="wrap narrow">${chips(cur)}<ul class="saja-grid" role="list">${arr.map((x) => card(x, 'h2')).join('\n')}</ul></div></section>` }));
        sm.push(`${lang}/${p}`);
      };
      if (gl.length) { listPage('', gl); cats.forEach((c) => listPage(c.slug, gl.filter((x) => x.cat === c.slug))); }
      gl.forEach((x, i) => {
        const prev = gl[i - 1];
        const next = gl[i + 1];
        const p = `gojeon/${x.id}/`;
        const pageUrl = abs(`${lang}/${p}`);
        const body = `<article class="saja-ep">
  <header class="saja-ep-head"><div class="wrap narrow">
    <p class="saja-ep-series"><a href="${gu()}">${e(G.title)}</a> <span>No. ${x.id}</span></p>
    <h1 class="gojeon-title">${e(x.title)}</h1>
    <p class="saja-ep-cat"><a class="chip" href="${gu(`${x.cat}/`)}">${e(G.cats[x.cat])}</a></p>
  </div></header>
  <div class="wrap narrow">
    ${x.image ? `<figure class="gojeon-fig"><img src="${u(x.image)}" alt="${e(x.imageAlt)}" width="1080" height="1080" decoding="async"></figure>` : ''}
    <div class="prose gojeon-prose">${md(x.body)}</div>
    <p class="translation-note">${e(t.originalNote)}</p>
    ${ORNAMENT}
    <div class="story-actions"><a class="btn btn-line" href="${u(p)}" hreflang="ko">${e(t.readOriginal)}</a></div>
  </div>
  <nav class="pager wrap narrow" aria-label="${e(t.prev)} / ${e(t.next)}">
    ${prev ? `<a class="pager-link prev" href="${gu(`${prev.id}/`)}" rel="prev"><span class="pager-dir">${ICON.arrowL} ${e(t.prev)}</span><span class="pager-title"><em>${prev.id}</em> ${e(prev.title)}</span></a>` : '<span class="pager-link empty"></span>'}
    ${next ? `<a class="pager-link next" href="${gu(`${next.id}/`)}" rel="next"><span class="pager-dir">${e(t.next)} ${ICON.arrowR}</span><span class="pager-title"><em>${next.id}</em> ${e(next.title)}</span></a>` : '<span class="pager-link empty"></span>'}
  </nav>
  <div class="wrap narrow back-wrap"><a class="btn btn-line" href="${gu()}">${ICON.arrowL} ${e(G.title)}</a></div>
</article>`;
        write(`${lang}/${p}index.html`, page({ title: `${x.title} — ${G.title}`, description: x.hook.slice(0, 160), pathName: `${lang}/${p}`, koPath: p, body, section: 'gojeon', ogType: 'article', image: x.image,
          jsonLd: { '@context': 'https://schema.org', '@type': 'Article', headline: x.title, inLanguage: langInfoOf(lang).html, author: personLd, mainEntityOfPage: pageUrl, position: x.number, isPartOf: { '@type': 'CreativeWorkSeries', name: G.title, url: abs(`${lang}/gojeon/`) }, ...(x.image ? { image: abs(x.image) } : {}), translationOfWork: { '@type': 'Article', url: abs(p), inLanguage: 'ko-KR' } } }));
        sm.push(`${lang}/${p}`);
      });
    }

    // 현장 이야기
    {
      const F = FIELD_T[lang];
      const fl = FIELD_TR.byLang[lang];
      const fu = (p = '') => u(`${lang}/field/${p}`);
      if (fl.length) {
        write(`${lang}/field/index.html`, page({ title: F.title, description: F.subtitle, pathName: `${lang}/field/`, koPath: 'field/', section: 'field',
          body: `${pageHead({ kicker: FIELD_INFO.en, title: e(F.title), lead: e(F.subtitle) })}<section class="section tight"><div class="wrap narrow"><ul class="saja-grid" role="list">${fl.map((x) => `<li class="reveal"><a class="saja-card gojeon-card" href="${fu(`${x.id}/`)}">
  ${x.image ? `<img class="gojeon-card-img" src="${u(x.image)}" alt="" loading="lazy" decoding="async">` : ''}
  <span class="saja-card-no">No. ${x.id}</span>
  <h2 class="gojeon-card-title">${e(x.title)}</h2>
  ${x.summary ? `<span class="field-card-sum">${e(x.summary)}</span>` : ''}
</a></li>`).join('\n')}</ul></div></section>` }));
        sm.push(`${lang}/field/`);
      }
      fl.forEach((x) => {
        const p = `field/${x.id}/`;
        const pageUrl = abs(`${lang}/${p}`);
        const body = `<article class="saja-ep">
  <header class="saja-ep-head"><div class="wrap narrow">
    <p class="saja-ep-series"><a href="${fu()}">${e(F.title)}</a> <span>No. ${x.id}</span></p>
    <h1 class="gojeon-title">${e(x.title)}</h1>
  </div></header>
  <div class="wrap narrow">
    ${fieldMedia(x)}
    <div class="prose gojeon-prose">${md(x.body)}</div>
    <p class="translation-note">${e(t.originalNote)}</p>
    ${ORNAMENT}
    <div class="story-actions"><a class="btn btn-green" href="${u(`${lang}/stories/`)}">${e(t.nav.stories)} ${ICON.arrowR}</a><a class="btn btn-line" href="${u(p)}" hreflang="ko">${e(t.readOriginal)}</a></div>
  </div>
  <div class="wrap narrow back-wrap"><a class="btn btn-line" href="${fu()}">${ICON.arrowL} ${e(F.title)}</a></div>
</article>`;
        write(`${lang}/${p}index.html`, page({ title: `${x.title} — ${F.title}`, description: (x.summary || x.body.replace(/\s+/g, ' ')).slice(0, 160), pathName: `${lang}/${p}`, koPath: p, body, section: 'field', ogType: 'article', image: x.image,
          jsonLd: { '@context': 'https://schema.org', '@type': 'Article', headline: x.title, inLanguage: langInfoOf(lang).html, author: personLd, mainEntityOfPage: pageUrl, position: x.number, isPartOf: { '@type': 'CreativeWorkSeries', name: F.title, url: abs(`${lang}/field/`) }, ...(x.image ? { image: abs(x.image) } : {}), ...fieldVideoLd(x, langInfoOf(lang).html), translationOfWork: { '@type': 'Article', url: abs(p), inLanguage: 'ko-KR' } } }));
        sm.push(`${lang}/${p}`);
      });
    }

    // 작가 소개 · 딸에게 · 전자책
    for (const [key, koPath] of Object.entries(T_PAGES)) {
      const tr = L.pages[key];
      if (!tr || !tr.visible) continue;
      const prose = md(tr.body, { paragraphs: tr.paragraphs });
      const note = `<p class="translation-note">${e(t.originalNote)}${tr.reviewer ? ` ${e(t.reviewedBy.replace('{name}', tr.reviewer))}` : ''} <a href="${u(koPath)}" hreflang="ko">${e(t.readOriginal)}</a></p>`;
      let body;
      if (key === 'about') {
        body = `${pageHead({ kicker: 'About James', title: e(tr.title), lead: e(tr.subtitle) })}
<section class="section tight"><div class="wrap about-layout">
  <figure class="portrait reveal">${PHOTO ? authorPicture({ loading: 'eager', sizes: '(min-width: 860px) 320px, calc(100vw - 40px)', cls: 'portrait-img' }) : ''}<figcaption><span class="epigraph">“${e(t.motto.replace(/[.。]$/, ''))}”</span><span class="epi-note">${e(t.mottoLabel)}</span><span class="cap-name">${e(config.author)}</span><a href="${e(config.threadsUrl)}" target="_blank" rel="noopener">Threads @${e(config.threadsHandle)}</a>${config.contactEmail ? `<a href="mailto:${e(config.contactEmail)}">${e(config.contactEmail)}</a>` : ''}</figcaption></figure>
  <div class="prose about-prose signed">${prose}</div>
</div><div class="wrap narrow">${note}</div></section>`;
      } else if (key === 'daughter') {
        body = `${pageHead({ kicker: 'For My Daughter', title: e(tr.title), lead: e(tr.subtitle), cls: 'head-letter' })}
<section class="section tight"><div class="wrap narrow"><article class="letter-paper reveal"><div class="prose letter-prose signed">${prose}</div></article>${note}</div></section>`;
      } else if (key === 'intro') {
        body = `${pageHead({ kicker: 'Welcome', title: e(tr.title), lead: e(tr.subtitle) })}
<section class="section tight"><div class="wrap narrow">
  <figure class="intro-fig"><img src="${u(INTRO_IMG.mark)}" alt="" width="1080" height="1080" decoding="async"></figure>
  <div class="prose signed">${prose}</div>${note}
</div></section>`;
      } else {
        body = `${pageHead({ kicker: 'Books', title: e(tr.title), lead: e(tr.subtitle) })}
<section class="section tight"><div class="wrap narrow">
  <div class="book-shelf"><div class="book reveal"><div class="book-cover"><span class="bc-brand">JAMES 366</span><span class="bc-line"></span><span class="bc-title">${e(t.siteTitle)}</span><span class="bc-slogan">${e(config.sloganEn)}</span></div></div></div>
  <div class="prose signed">${prose}</div>${note}
</div></section>`;
      }
      write(`${lang}/${koPath}index.html`, page({ title: tr.title, description: tr.subtitle || t.description, pathName: `${lang}/${koPath}`, koPath, body, section: key, image: key === 'about' && PHOTO ? PHOTO.og : key === 'intro' ? INTRO_IMG.mark : '' }));
      sm.push(`${lang}/${koPath}`);
    }

    write(`sitemap-${lang}.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sm.map((p) => `  <url><loc>${e(abs(p))}</loc><lastmod>${BUILD_DATE}</lastmod></url>`).join('\n')}
</urlset>
`);
  }
}

/* ================================================================
   V4 — 운영자: 번역 현황 (화면에는 상태만, 번역 본문은 싣지 않습니다)
   ================================================================ */
function buildTranslationAdmin() {
  const ko = stories.filter((s) => s.published !== false);
  const st = (lang, num) => {
    const tr = TR.byLang[lang].stories.get(num);
    if (!tr) return '미번역';
    return tr.stale && tr.status !== '초안' ? `${tr.status}·재검토` : tr.status;
  };
  const CELL = { 미번역: '—', 초안: '초안', 검토완료: '검토', 공개: '공개' };
  const cell = (v) => {
    const [base, re] = v.split('·');
    return `<td class="tr-${base}${re ? ' tr-stale' : ''}" title="${v}">${CELL[base]}${re ? ' ⚠' : ''}</td>`;
  };
  const summary = FOREIGN.map((c) => {
    const L = TR.byLang[c];
    const list = [...L.stories.values()];
    const cnt = (s) => list.filter((x) => x.status === s && x.ko).length;
    const stale = [...list, ...Object.values(L.pages)].filter((x) => x.stale && x.status !== '초안').length;
    const untranslated = ko.filter((s) => !L.stories.has(s.number)).length;
    const pg = Object.keys(T_PAGES).map((k) => `${{ about: '소개', daughter: '딸에게', books: '전자책', intro: '여는 글' }[k]} ${L.pages[k] ? L.pages[k].status : '미번역'}`).join(' · ');
    return `<tr><th scope="row">${langInfoOf(c).ko} <small>${c}</small></th><td>${L.public ? '<strong>공개</strong>' : '준비 중'}</td><td>${UI[c] ? e(UI[c]['상태'] || '초안') : '없음'}</td><td>${cnt('공개')}</td><td>${cnt('검토완료')}</td><td>${cnt('초안')}</td><td>${untranslated}</td><td>${stale ? `<strong class="warn">${stale}</strong>` : 0}</td><td class="tr-pages">${pg}</td></tr>`;
  }).join('');
  const matrix = ko.length
    ? `<div class="tr-matrix-wrap"><table class="tr-matrix"><thead><tr><th scope="col">번호</th><th scope="col">한국어 제목</th>${FOREIGN.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>
${ko.map((s) => `<tr><td>${s.id}</td><td class="tr-title">${e(s.title)}${s.sample ? ' <small>(예시)</small>' : ''}</td>${FOREIGN.map((c) => cell(st(c, s.number))).join('')}</tr>`).join('\n')}
</tbody></table></div>`
    : '<p class="empty-sub">한국어 원고가 등록되면 번호별 번역 현황이 이곳에 표로 나옵니다.</p>';

  const statusCsv = '\uFEFF' + ['번호,한국어제목,' + FOREIGN.join(','), ...ko.map((s) => [s.id, toCsvCell(s.title), ...FOREIGN.map((c) => st(c, s.number))].join(','))].join('\r\n') + '\r\n';
  write('admin/translations/status.csv', statusCsv);

  const data = {
    gh: config.github,
    langs: FOREIGN.map((c) => ({ code: c, name: langInfoOf(c).ko, public: TR.byLang[c].public })),
    stories: ko.map((s) => ({ n: s.number, id: s.id, title: s.title, hash: hashSource(s.title, s.body), sample: !!s.sample, status: Object.fromEntries(FOREIGN.map((c) => [c, st(c, s.number)])) })),
    pages: Object.fromEntries(Object.entries(KO_PAGES).map(([k, p]) => [k, { title: p.title, hash: hashSource(p.title, p.body, p.subtitle), path: T_PAGES[k] }])),
  };
  const gh = config.github || {};
  const ghBase = `https://github.com/${gh.owner}/${gh.repo}`;
  const body = `${pageHead({ kicker: 'Admin · Languages', title: '번역 현황과 도구', lead: `한국어 원문을 기준으로 ${FOREIGN.length}개 외국어의 번역 상태를 확인합니다. 이 화면에는 번역 <strong>상태</strong>만 나오며, 공개 전 번역 본문은 홈페이지에 싣지 않습니다.` })}
<section class="section tight"><div class="wrap">
  <p class="admin-status">홈페이지 진행률은 <strong>한국어 공개 원고 ${fmtNum(real.length)}편 / ${fmtNum(config.goal)}편</strong> 기준입니다. 같은 이야기가 여러 언어로 번역되어도 한 편으로 셉니다.</p>
  <h2 class="tr-h">언어별 현황</h2>
  <div class="tr-matrix-wrap"><table class="tr-summary"><thead><tr><th scope="col">언어</th><th scope="col">언어 공개</th><th scope="col">메뉴·고정 문구</th><th scope="col">상태: 공개</th><th scope="col">검토완료</th><th scope="col">초안</th><th scope="col">미번역</th><th scope="col">재검토 필요</th><th scope="col">소개·딸에게·전자책</th></tr></thead><tbody>${summary}</tbody></table></div>
  <p class="empty-sub">언어 공개는 <code>site.config.json</code> 의 <code>languages</code> 에서, 메뉴·고정 문구 검토는 <code>i18n/언어.json</code> 의 "상태"에서 바꿉니다. 메뉴 문구가 "검토완료"가 아니면 그 언어는 공개할 수 없습니다. 언어가 <strong>준비 중</strong>이면 번역 상태가 "공개"여도 홈페이지에는 나오지 않습니다.</p>

  <h2 class="tr-h">이야기별 번역 상태</h2>
  <p class="empty-sub">— 미번역 · 초안 · 검토 · 공개 · ⚠ 원문이 바뀌어 재검토 필요 &nbsp; <a href="${u('admin/translations/status.csv')}" download>표 내려받기 (CSV)</a></p>
  ${matrix}

  <h2 class="tr-h">번역 도구</h2>
  <div class="tr-tool" data-tr-tool>
    <div class="tr-pick">
      <label>언어 <select name="lang">${FOREIGN.map((c) => `<option value="${c}">${langInfoOf(c).ko} (${c})</option>`).join('')}</select></label>
      <label>대상 <select name="target"><option value="">— 고르세요 —</option>${data.stories.map((s) => `<option value="s:${s.n}">${s.id}. ${e(s.title)}</option>`).join('')}<option value="p:about">페이지 · 작가 소개</option><option value="p:intro">페이지 · 여는 글(소개말)</option><option value="p:daughter">페이지 · 딸에게</option><option value="p:books">페이지 · 전자책</option></select></label>
    </div>
    <div class="tr-actions">
      <button type="button" class="btn btn-green" data-act="template">번역 양식 내려받기 (.md)</button>
      <button type="button" class="btn btn-line" data-act="compare">원문 · 번역 나란히 보기</button>
    </div>
    <p class="tr-msg" role="status" aria-live="polite"></p>
    <div class="tr-compare" hidden><section><h3>한국어 원문</h3><div class="prose" data-ko></div></section><section><h3 data-tr-h>번역</h3><div class="prose" data-tr></div></section></div>
  </div>
  <script type="application/json" id="tr-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>

  <h2 class="tr-h">내려받기 · 내보내기</h2>
  <ul class="admin-templates-list">
    <li><a href="${u('admin/templates/번역-한편-양식.md')}" download>번역 원고 한 편 양식 (.md)</a></li>
    <li><a href="${u('admin/templates/번역-일괄등록-양식.csv')}" download>번역 여러 편 양식 (CSV)</a></li>
    <li><a href="${ghBase}/actions/workflows/export.yml" target="_blank" rel="noopener">원문·번역 전체 내보내기 (GitHub Actions → Run workflow)</a> — CSV · Markdown · JSON 묶음을 만듭니다(전자책 원고용).</li>
  </ul>
  <p class="admin-safe">🔒 이 도구들은 파일을 <em>만들어 주기만</em> 합니다. 저장소에 올리는 일은 쓰기 권한이 있는 운영자 계정만 할 수 있습니다. 비교 보기는 공개 저장소의 파일을 읽기만 합니다.</p>
</div></section>`;
  write('admin/translations/index.html', layout({ title: '번역 현황', pathName: 'admin/translations/', body, noindex: true }).replace('</body>', `<script type="module" src="${u('assets/js/translate.js')}?v=${ASSET_V}"></script>\n</body>`));
}
function toCsvCell(v) { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
