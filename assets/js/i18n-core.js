/*
 * JAMES 366 — 다국어 공용 규칙
 * 빌드 도구(Node)와 운영자 화면(브라우저)이 함께 씁니다.
 *
 * 원칙
 *  - 한국어가 원문이자 기준입니다. 외국어는 같은 "이야기 번호"로 원문과 이어집니다.
 *  - 번역은 실시간 기계 번역이 아니라, 저장소에 파일로 저장된 원고만 화면에 나옵니다.
 *  - 번역 상태: 미번역(파일 없음) → 초안 → 검토완료 → 공개. "공개"만 홈페이지에 실립니다.
 *  - 원문해시: 번역할 때의 한국어 원문 지문(12자리). 원문이 바뀌면 지문이 달라져 "재검토 필요"로 표시됩니다.
 */

export const LANGS = [
  { code: 'ko', name: '한국어', ko: '한국어', html: 'ko', og: 'ko_KR', short: 'KO' },
  { code: 'en', name: 'English', ko: '영어', html: 'en', og: 'en_US', short: 'EN' },
  { code: 'ja', name: '日本語', ko: '일본어', html: 'ja', og: 'ja_JP', short: 'JA' },
  { code: 'id', name: 'Bahasa Indonesia', ko: '인도네시아어', html: 'id', og: 'id_ID', short: 'ID' },
  { code: 'es', name: 'Español', ko: '스페인어', html: 'es', og: 'es_ES', short: 'ES' },
  { code: 'tl', name: 'Tagalog', ko: '타갈로그어', html: 'tl', og: 'tl_PH', short: 'TL' },
  { code: 'vi', name: 'Tiếng Việt', ko: '베트남어', html: 'vi', og: 'vi_VN', short: 'VI' },
];
export const FOREIGN = LANGS.filter((l) => l.code !== 'ko').map((l) => l.code);
export const langInfo = (code) => LANGS.find((l) => l.code === code);

/** 번역이 가능한 고정 페이지 (한국어 주소와 같은 이름을 씁니다) */
export const T_PAGES = { about: 'about/', daughter: 'for-my-daughter/', books: 'books/', intro: 'intro/' };

export const T_STATUS = ['미번역', '초안', '검토완료', '공개'];

/** 번역 상태 글자를 표준 이름으로 바꿉니다. 알 수 없으면 '' */
export function parseTStatus(v) {
  const s = String(v ?? '').replace(/\s+/g, '').toLowerCase();
  if (!s) return '초안';
  if (['초안', 'ai초안', '번역초안', 'draft'].includes(s)) return '초안';
  if (['검토완료', '검토', '검수완료', 'reviewed', 'review'].includes(s)) return '검토완료';
  if (['공개', '게시', 'published', 'public'].includes(s)) return '공개';
  if (['미번역', '없음', 'none'].includes(s)) return '미번역';
  return '';
}

const T_KEYS = {
  number: ['번호', '이야기번호', 'number', 'no'],
  lang: ['언어', 'language', 'lang'],
  title: ['제목', 'title'],
  subtitle: ['부제', 'subtitle'],
  status: ['상태', '번역상태', 'status'],
  hash: ['원문해시', '원문지문', 'hash', 'source_hash'],
  method: ['번역방식', 'method'],
  translator: ['번역자', 'translator'],
  reviewer: ['검토자', 'reviewer'],
  summary: ['요약', 'summary'],
  breaks: ['줄바꿈', 'breaks'],
  page: ['페이지', 'page'],
  body: ['본문', 'body'],
};
/** 번역 원고의 한글 항목 이름을 내부 이름으로 바꿉니다. */
export function mapTKeys(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    const key = String(k).trim().replace(/^﻿/, '').toLowerCase();
    const found = Object.entries(T_KEYS).find(([, al]) => al.some((a) => a.toLowerCase() === key));
    out[found ? found[0] : key] = v;
  }
  return out;
}

/** 원문 지문을 만들기 위한 정리: 메모·끝 공백·줄바꿈 형식 차이는 무시합니다. */
export function normalizeForHash(title, body, subtitle = '') {
  const clean = (t) => String(t ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n').map((l) => l.replace(/\s+$/, '')).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return [clean(title), clean(subtitle), clean(body)].join('\n␞\n');
}

/** 번역 원고(.md) 양식을 만듭니다. 한국어 원문은 화면에 나오지 않는 메모 상자 안에 참고용으로 넣습니다. */
export function translationTemplate({ number, lang, hash, koTitle = '', koBody = '', page = '' }) {
  const id = page || String(number).padStart(3, '0');
  return `---
${page ? `페이지: ${page}` : `번호: ${number}`}
언어: ${lang}
제목:
상태: 초안
원문해시: ${hash}
번역방식: AI 초안
번역자:
검토자:
요약:
---
<!--
  번역 원고 양식 — ${langInfo(lang)?.ko || lang} · ${page ? `페이지 ${page}` : `이야기 ${id}번`}
  · 상태: 초안 → 검토완료 → 공개 (공개로 바꿔야 홈페이지에 나옵니다. 언어 자체도 site.config.json 에서 공개되어야 합니다)
  · 원문해시는 지우거나 고치지 마세요. 한국어 원문이 바뀌면 "재검토 필요"를 알려 주는 표시입니다.
  · 번역방식: AI 초안 / AI 초안 + 사람 검토 / 사람 번역
  · 원문에 없는 의미를 더하거나, 실제 경험·가족 이야기를 바꾸지 않습니다.

  ── 참고용 한국어 원문 (이 상자 안은 화면에 보이지 않습니다) ──
  ${String(koTitle).replace(/--/g, '—')}

${String(koBody).replace(/--/g, '—').replace(/^/gm, '  ')}
-->

여기에 번역한 본문을 적습니다.
`;
}
