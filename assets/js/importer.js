/* JAMES 387 — 일괄 등록 검사 도구
 * CSV(엑셀·구글 시트) 또는 원고 파일(.md) 여러 개를 골라 미리 검사하고,
 * GitHub 에 올릴 파일을 만들어 줍니다. 모든 처리는 이 기기 안에서만 이루어지며
 * 어디에도 전송·저장되지 않습니다. 이 도구는 GitHub 에 직접 쓰는 권한이 없습니다. */
import { decodeText, csvToObjects, toCsvField } from './csv.js';
import { mapKeys, parseFrontMatter, checkStory, storyToMarkdown, pad3, auditBatch } from './rules.js';

const root = document.querySelector('[data-importer]');
if (root) {
  const gh = JSON.parse(root.dataset.github || '{}');
  const goal = Number(root.dataset.goal) || 387;
  const used = new Set((root.dataset.used || '').split(',').filter(Boolean).map(Number));
  const fileInput = root.querySelector('input[type="file"]');
  const paste = root.querySelector('textarea');
  const out = root.querySelector('[data-result]');
  const summary = root.querySelector('[data-summary]');
  const actions = root.querySelector('[data-actions]');
  let items = [];

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const today = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');

  async function readFiles(files) {
    const rows = [];
    for (const f of files) {
      const text = decodeText(new Uint8Array(await f.arrayBuffer()));
      if (/\.md$|\.txt$/i.test(f.name) && /^﻿?---/.test(text)) {
        const { data, body } = parseFrontMatter(text);
        rows.push({ ...mapKeys(data), body, __from: f.name });
      } else {
        for (const r of csvToObjects(text)) rows.push({ ...mapKeys(r), __from: `${f.name} ${r.__row}번째 줄` });
      }
    }
    return rows;
  }

  function check(rows) {
    const seen = new Map();
    items = rows.map((r) => {
      const c = checkStory(r, goal);
      c.from = r.__from;
      const n = c.story.number;
      if (c.ok) {
        if (seen.has(n)) { c.ok = false; c.errors.push(`이번 묶음 안에서 번호 ${n} 중복 (${seen.get(n)})`); }
        else seen.set(n, c.from);
        if (used.has(n)) { c.ok = false; c.errors.push(`${pad3(n)}번은 이미 홈페이지에 등록되어 있습니다`); }
      }
      return c;
    });
    render();
  }

  function render() {
    const good = items.filter((x) => x.ok);
    const bad = items.length - good.length;
    summary.innerHTML = items.length
      ? `총 <strong>${items.length}</strong>편 · 등록 가능 <strong class="ok">${good.length}</strong>편 · 고칠 곳 있음 <strong class="bad">${bad}</strong>편`
      : '';
    out.innerHTML = items.length ? `<div class="table-scroll"><table class="admin-table"><thead><tr><th>번호</th><th>제목</th><th>주제</th><th>작성일</th><th>공개</th><th>검사 결과</th></tr></thead><tbody>${items.map((x) => `<tr class="${x.ok ? '' : 'row-bad'}">
      <td>${Number.isInteger(x.story.number) ? pad3(x.story.number) : '-'}</td><td>${esc(x.story.title) || '-'}</td><td>${esc(x.story.topics.join(', '))}</td><td>${esc(x.story.date)}</td><td>${x.story.published ? '예' : '아니오'}</td>
      <td>${x.ok ? '✅ 등록 가능' : '❌ ' + esc(x.errors.join(' / '))}${x.warnings.length ? `<br><small>⚠️ ${esc(x.warnings.join(' / '))}</small>` : ''}<br><small class="from">${esc(x.from)}</small></td></tr>`).join('')}</tbody></table></div>` : '';
    actions.hidden = !good.length;
    renderAudit();
  }

  /* --- 묶음 전체 점검 (예: 기존 001~130번) --- */
  const auditBox = root.querySelector('[data-audit-box]');
  const auditList = root.querySelector('[data-audit]');
  const expectedInput = root.querySelector('[name="expected"]');
  const ICONS = { error: '❌', warn: '⚠️', info: 'ℹ️', ok: '✅' };
  function renderAudit() {
    if (!auditBox) return;
    auditBox.hidden = !items.length;
    if (!items.length) return;
    const res = auditBatch(items, { expected: Number(expectedInput.value) || 0, used, handle: root.dataset.handle || '' });
    auditList.innerHTML = res.map((x) => `<li class="audit-${x.level}">${ICONS[x.level]} ${esc(x.title)}${x.items.length ? `<small>${esc(x.items.slice(0, 40).join(', '))}${x.items.length > 40 ? ` 외 ${x.items.length - 40}개` : ''}</small>` : ''}</li>`).join('');
  }
  if (expectedInput) expectedInput.addEventListener('input', renderAudit);

  /* --- 내려받기 --- */
  function download(name, data, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function toCsv(list) {
    const head = ['번호', '제목', '주제', '작성일', '대표이미지', '스레드주소', '공개', '추천', '딸에게', '요약', '본문'];
    const yn = (b) => (b ? '예' : '아니오');
    const lines = list.map(({ story: s }) => [s.number, s.title, s.topics.join(', '), s.date, s.image, s.threads, yn(s.published), yn(s.featured), yn(s.daughter), s.summary, s.body.replace(/\r\n?/g, '\n')].map(toCsvField).join(','));
    return '﻿' + [head.join(','), ...lines].join('\r\n') + '\r\n'; // 엑셀에서도 한글이 깨지지 않도록 BOM 포함
  }

  // 압축하지 않는(store) ZIP — 외부 라이브러리 없이 원고 파일 묶음을 만듭니다.
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder();
    const parts = []; const central = []; let offset = 0;
    const d = new Date();
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of files) {
      const name = enc.encode(f.name); const data = enc.encode(f.text); const crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(h, name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
      central.push(c, name);
      offset += 30 + name.length + data.length;
    }
    const cdSize = central.reduce((a, p) => a + p.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }

  async function load() {
    const rows = [];
    if (fileInput.files.length) rows.push(...await readFiles(fileInput.files));
    if (paste.value.trim()) rows.push(...csvToObjects(paste.value).map((r) => ({ ...mapKeys(r), __from: `붙여넣은 내용 ${r.__row}번째 줄` })));
    check(rows);
  }
  fileInput.addEventListener('change', load);
  root.querySelector('[data-check]').addEventListener('click', load);

  root.querySelector('[data-csv]').addEventListener('click', () => {
    const good = items.filter((x) => x.ok);
    download(`stories-${today()}.csv`, toCsv(good), 'text/csv;charset=utf-8');
  });
  root.querySelector('[data-zip]').addEventListener('click', () => {
    const good = items.filter((x) => x.ok);
    download(`원고-${today()}.zip`, zip(good.map(({ story }) => ({ name: `${pad3(story.number)}.md`, text: storyToMarkdown(story) }))));
  });
  root.querySelectorAll('[data-upload]').forEach((a) => {
    a.href = `https://github.com/${gh.owner}/${gh.repo}/upload/${gh.branch}/${a.dataset.upload}`;
  });
}
