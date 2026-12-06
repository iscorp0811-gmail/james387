/*
 * JAMES 387 — 아주 작은 마크다운 변환기
 * 빌드 도구(Node)와 글쓰기 도우미(브라우저)가 함께 사용합니다.
 * 외부 라이브러리 없이 에세이에 필요한 문법만 지원합니다.
 *
 *   빈 줄            → 문단 나누기
 *   줄바꿈           → 그대로 줄바꿈 (스레드 글의 호흡을 살립니다)
 *   ## 소제목        → 소제목
 *   > 인용           → 인용문
 *   - 항목 / 1. 항목 → 목록
 *   ---              → 장식 구분선
 *   **굵게** *기울임* [링크](주소) ![설명](이미지주소)
 */

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url) {
  const u = String(url).trim();
  if (/^(javascript|data|vbscript):/i.test(u)) return '#';
  return u;
}

export function inline(text, opts = {}) {
  let s = escapeHtml(text);
  const resolve = opts.resolveUrl || ((u) => u);
  // 이미지
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) =>
    `<img src="${escapeHtml(resolve(safeUrl(src)))}" alt="${alt}" loading="lazy" decoding="async">`);
  // 링크
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const h = resolve(safeUrl(href));
    const ext = /^https?:\/\//i.test(h);
    return `<a href="${escapeHtml(h)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return s;
}

/** <!-- 메모 --> 형태의 운영자 메모는 화면에 나오지 않도록 지웁니다. */
export function stripComments(src) {
  return String(src ?? '').replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, '');
}

export function renderMarkdown(src, opts = {}) {
  const lines = stripComments(src).split('\n');
  const out = [];
  let para = [];
  let list = null; // { type: 'ul'|'ol', items: [] }
  let quote = [];

  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${para.map((l) => inline(l, opts)).join('<br>')}</p>`);
      para = [];
    }
  };
  const flushList = () => {
    if (list) {
      out.push(`<${list.type}>${list.items.map((i) => `<li>${inline(i, opts)}</li>`).join('')}</${list.type}>`);
      list = null;
    }
  };
  const flushQuote = () => {
    if (quote.length) {
      const inner = renderMarkdown(quote.join('\n'), opts);
      out.push(`<blockquote>${inner}</blockquote>`);
      quote = [];
    }
  };
  const flushAll = () => { flushPara(); flushList(); flushQuote(); };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    const t = line.trim();

    if (/^>\s?/.test(t)) { flushPara(); flushList(); quote.push(t.replace(/^>\s?/, '')); continue; }
    if (quote.length) flushQuote();

    if (t === '') { flushPara(); flushList(); continue; }

    if (/^(-{3,}|\*{3,}|·{3,})$/.test(t)) { flushAll(); out.push('<hr>'); continue; }

    const h = t.match(/^(#{1,4})\s+(.+)$/);
    if (h) {
      flushAll();
      const level = h[1].length <= 2 ? 2 : h[1].length; // # · ## → 소제목(h2), ### → 작은 소제목(h3)
      out.push(`<h${level}>${inline(h[2], opts)}</h${level}>`);
      continue;
    }

    const ul = t.match(/^[-*•]\s+(.+)$/);
    const ol = t.match(/^\d+[.)]\s+(.+)$/);
    if (ul || ol) {
      flushPara();
      const type = ul ? 'ul' : 'ol';
      if (list && list.type !== type) flushList();
      if (!list) list = { type, items: [] };
      list.items.push((ul || ol)[1]);
      continue;
    }
    if (list) flushList();

    para.push(t);
  }
  flushAll();
  return out.join('\n');
}

/** 마크다운을 검색·요약용 일반 텍스트로 바꿉니다. */
export function toPlainText(src) {
  return stripComments(src)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*•]\s+/gm, '')
    .replace(/^(-{3,}|\*{3,}|·{3,})$/gm, '')
    .replace(/\*\*|\*/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}
