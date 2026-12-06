/* JAMES 387 — 새 이야기 쓰기 도우미
 * 입력한 내용으로 원고 파일(.md)을 만들어 줍니다.
 * 모든 내용은 이 기기의 브라우저에만 임시 저장되며 서버로 전송되지 않습니다. */
import { renderMarkdown } from './markdown.js';

const root = document.querySelector('[data-writer]');
if (root) {
  const form = root.querySelector('form');
  const msg = root.querySelector('[data-writer-msg]');
  const gh = JSON.parse(root.dataset.github || '{}');
  const used = new Set((root.dataset.used || '').split(',').filter(Boolean).map(Number));
  const KEY = 'j387-writer-draft';
  const pv = (k) => root.querySelector(`[data-pv="${k}"]`);
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const pad3 = (n) => String(n).padStart(3, '0');
  const yn = (b) => (b ? '예' : '아니오');
  const clean = (s) => String(s || '').replace(/[\r\n]+/g, ' ').trim();

  function read() {
    const f = form.elements;
    return {
      번호: f['번호'].value.trim(),
      작성일: f['작성일'].value,
      제목: clean(f['제목'].value),
      주제: [...form.querySelectorAll('input[name="주제"]:checked')].map((x) => x.value),
      본문: f['본문'].value.replace(/\r\n?/g, '\n').trim(),
      요약: clean(f['요약'].value),
      스레드주소: clean(f['스레드주소'].value),
      대표이미지: clean(f['대표이미지'].value),
      공개: f['공개'].checked,
      추천: f['추천'].checked,
      딸에게: f['딸에게'].checked,
    };
  }

  function toFile(d) {
    return `---
번호: ${d.번호}
제목: ${d.제목}
주제: ${d.주제.join(', ')}
작성일: ${d.작성일}
대표이미지: ${d.대표이미지}
스레드주소: ${d.스레드주소}
공개: ${yn(d.공개)}
추천: ${yn(d.추천)}
딸에게: ${yn(d.딸에게)}
요약: ${d.요약}
---
${d.본문}
`;
  }

  function validate(d) {
    const n = Number(d.번호);
    if (!Number.isInteger(n) || n < 1 || n > 387) return '이야기 번호를 1부터 387 사이로 적어 주세요.';
    if (!d.제목) return '제목을 적어 주세요.';
    if (!d.작성일) return '작성일을 골라 주세요.';
    if (!d.주제.length) return '주제를 하나 이상 골라 주세요.';
    if (!d.본문) return '본문을 적어 주세요.';
    return '';
  }

  function say(text, ok) { msg.textContent = text; msg.classList.toggle('ok', !!ok); }

  function refresh() {
    const d = read();
    pv('no').textContent = d.번호 ? pad3(d.번호) : '000';
    pv('title').textContent = d.제목 || '제목';
    pv('body').innerHTML = renderMarkdown(d.본문 || '본문이 이곳에 보입니다.');
    pv('raw').textContent = toFile(d);
    const n = Number(d.번호);
    if (used.has(n)) say(`${pad3(n)}번은 이미 등록된 번호입니다. 기존 글을 고치려면 ‘운영자 도구’ 의 [GitHub에서 수정]을 이용하세요.`);
    else if (msg.textContent.startsWith(pad3(n))) say('');
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (_) {}
  }

  function restore() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    const f = form.elements;
    if (d && (d.제목 || d.본문)) {
      f['번호'].value = d.번호 || root.dataset.next;
      f['작성일'].value = d.작성일 || today();
      f['제목'].value = d.제목 || '';
      f['본문'].value = d.본문 || '';
      f['요약'].value = d.요약 || '';
      f['스레드주소'].value = d.스레드주소 || '';
      f['대표이미지'].value = d.대표이미지 || '';
      f['공개'].checked = d.공개 !== false;
      f['추천'].checked = !!d.추천;
      f['딸에게'].checked = !!d.딸에게;
      form.querySelectorAll('input[name="주제"]').forEach((c) => { c.checked = (d.주제 || []).includes(c.value); });
      say('이전에 쓰던 내용을 불러왔습니다.', true);
    } else {
      f['번호'].value = root.dataset.next;
      f['작성일'].value = today();
    }
  }

  function ready() {
    const d = read();
    const err = validate(d);
    if (err) { say(err); return null; }
    return { d, file: toFile(d), name: `${pad3(d.번호)}.md` };
  }

  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);

  root.querySelectorAll('[data-act]').forEach((btn) => btn.addEventListener('click', async () => {
    const act = btn.dataset.act;
    if (act === 'title-from-body') {
      const f = form.elements;
      const lines = f['본문'].value.replace(/\r\n?/g, '\n').split('\n');
      const i = lines.findIndex((l) => l.trim());
      if (i < 0) { say('본문을 먼저 붙여 넣어 주세요.'); return; }
      f['제목'].value = lines[i].replace(/^#+\s*/, '').trim().slice(0, 120);
      lines.splice(i, 1);
      f['본문'].value = lines.join('\n').replace(/^\n+/, '');
      refresh(); say('본문 첫 줄을 제목으로 옮겼습니다.', true);
      return;
    }
    if (act === 'reset') {
      if (!confirm('입력한 내용을 모두 지우고 새로 쓸까요?')) return;
      try { localStorage.removeItem(KEY); } catch (_) {}
      form.reset();
      restore(); refresh(); say('');
      return;
    }
    const r = ready();
    if (!r) return;
    if (act === 'copy' || act === 'github') {
      try { await window.J387.copyText(r.file); say(`파일 내용을 복사했습니다. 파일 이름은 ${r.name} 입니다.`, true); }
      catch (_) { say('자동 복사가 되지 않았습니다. 아래 ‘만들어질 파일 내용 보기’를 펼쳐 직접 복사해 주세요.'); root.querySelector('details.raw').open = true; }
    }
    if (act === 'github') {
      const base = `https://github.com/${gh.owner}/${gh.repo}/new/${gh.branch}/content/stories?filename=${encodeURIComponent(r.name)}`;
      const withValue = `${base}&value=${encodeURIComponent(r.file)}`;
      window.open(withValue.length < 7000 ? withValue : base, '_blank', 'noopener');
      say(withValue.length < 7000
        ? `GitHub 화면이 열렸습니다. 내용이 이미 들어가 있다면 바로 [Commit changes]를 누르세요.`
        : `GitHub 화면이 열렸습니다. 글이 길어 내용은 복사해 두었습니다. 큰 입력창에 붙여넣기 한 뒤 [Commit changes]를 누르세요.`, true);
    }
    if (act === 'download') {
      const blob = new Blob([r.file], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = r.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      say(`${r.name} 파일을 내려받았습니다. GitHub의 content/stories 폴더에 올려 주세요.`, true);
    }
  }));

  restore();
  refresh();
}
