/*
 * JAMES 387 — 번역 도구 (운영자 화면 /admin/translations/)
 *  · 번역 양식 만들기: 한국어 원문 지문(원문해시)이 미리 채워진 .md 파일을 내려받습니다.
 *  · 원문·번역 나란히 보기: 한국어는 이 홈페이지에서, 번역은 공개 저장소의 파일에서 읽어 옵니다(읽기만 함).
 *  · 저장소에 쓰는 기능은 없습니다. 토큰·비밀번호를 쓰지 않습니다.
 */
import { translationTemplate, langInfo, parseTStatus, mapTKeys } from './i18n-core.js';
import { parseFrontMatter } from './rules.js';
import { renderMarkdown } from './markdown.js';

const root = document.querySelector('[data-tr-tool]');
const data = JSON.parse(document.getElementById('tr-data').textContent);
const msg = root.querySelector('.tr-msg');
const say = (t) => { msg.textContent = t; };
const base = document.querySelector('link[rel="manifest"]').getAttribute('href').replace(/site\.webmanifest$/, '');

function pick() {
  const lang = root.querySelector('[name="lang"]').value;
  const target = root.querySelector('[name="target"]').value;
  if (!target) { say('번역할 이야기나 페이지를 먼저 고르세요.'); return null; }
  const [kind, key] = target.split(':');
  if (kind === 's') {
    const s = data.stories.find((x) => String(x.n) === key);
    return { lang, kind, s, id: s.id, path: `stories/${s.id}/`, file: `content/translations/${lang}/stories/${s.id}.md`, hash: s.hash, title: s.title };
  }
  const p = data.pages[key];
  return { lang, kind, page: key, id: key, path: p.path, file: `content/translations/${lang}/pages/${key}.md`, hash: p.hash, title: p.title };
}

async function koreanProse(path) {
  const res = await fetch(base + path, { cache: 'no-store' });
  if (!res.ok) throw new Error('한국어 페이지를 읽지 못했습니다.');
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  const el = doc.querySelector('.story .prose, .about-prose, .letter-prose, .prose.signed');
  return el ? el.innerHTML : '';
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

root.addEventListener('click', async (ev) => {
  const btn = ev.target.closest('[data-act]');
  if (!btn) return;
  const t = pick();
  if (!t) return;
  if (btn.dataset.act === 'template') {
    let koText = '';
    try {
      const html = await koreanProse(t.path);
      const div = document.createElement('div'); div.innerHTML = html.replace(/<br>/g, '\n').replace(/<\/p>/g, '\n\n');
      koText = div.textContent.trim();
    } catch { koText = '(원문을 불러오지 못했습니다. 한국어 페이지에서 직접 확인하세요.)'; }
    download(`${t.id}.md`, translationTemplate({ number: t.kind === 's' ? t.s.n : '', page: t.page || '', lang: t.lang, hash: t.hash, koTitle: t.title, koBody: koText }));
    say(`${langInfo(t.lang).ko} 번역 양식(${t.id}.md)을 내려받았습니다. 번역 후 GitHub 의 ${t.file.replace(/[^/]+$/, '')} 폴더에 올리세요.`);
  }
  if (btn.dataset.act === 'compare') {
    const box = root.querySelector('.tr-compare');
    say('불러오는 중…');
    try {
      root.querySelector('[data-ko]').innerHTML = await koreanProse(t.path);
      const gh = data.gh || {};
      const url = `https://raw.githubusercontent.com/${gh.owner}/${gh.repo}/${gh.branch || 'main'}/${encodeURI(t.file)}`;
      const res = await fetch(url, { cache: 'no-store' });
      const trBox = root.querySelector('[data-tr]');
      root.querySelector('[data-tr-h]').textContent = `${langInfo(t.lang).name} 번역`;
      if (res.status === 404) {
        trBox.innerHTML = '<p>아직 번역 원고 파일이 없습니다(미번역). CSV 로 올린 번역은 이 보기에서 열리지 않습니다.</p>';
        say('한국어 원문만 표시했습니다.');
      } else if (!res.ok) {
        throw new Error('번역 파일을 읽지 못했습니다.');
      } else {
        const { data: fm, body } = parseFrontMatter(await res.text());
        const m = mapTKeys(fm);
        trBox.setAttribute('lang', t.lang);
        trBox.innerHTML = `<p><strong>${(m.title || '(제목 없음)').replace(/</g, '&lt;')}</strong></p>${renderMarkdown(body, { paragraphs: /문단/.test(m.breaks || '') })}`;
        const same = String(m.hash || '').trim().toLowerCase() === t.hash;
        say(`상태: ${parseTStatus(m.status) || m.status} · 원문해시 ${same ? '일치 ✓' : '불일치 — 한국어 원문이 바뀌었으니 재검토가 필요합니다'} (main 브랜치 기준)`);
      }
      box.hidden = false;
    } catch (err) {
      say(err.message || '불러오지 못했습니다.');
    }
  }
});
