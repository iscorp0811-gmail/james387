// CSV 읽기 도구 — 엑셀(CSV UTF-8 / 한글 CSV) 과 구글 시트 내보내기 파일을 모두 읽습니다.
// 빌드 도구(Node)와 운영자 일괄 등록 도구(브라우저)가 함께 사용합니다.

/** 파일 바이트를 글자로 바꿉니다. UTF-8 이 아니면 엑셀의 한글(EUC-KR/CP949) 로 읽습니다. */
export function decodeText(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('euc-kr').decode(buf);
  }
}

/** 따옴표·줄바꿈이 들어간 칸까지 처리하는 CSV 해석기 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let q = false;
  const s = String(text).replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

/** 첫 줄을 제목줄로 사용해 객체 목록으로 바꿉니다. */
export function csvToObjects(text) {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r, idx) => {
    const o = { __row: idx + 2 };
    head.forEach((h, i) => { if (h) o[h] = (r[i] ?? '').trim(); });
    return o;
  });
}

export function toCsvField(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
