// _site 안의 모든 내부 링크·이미지·스크립트 주소가 실제 파일로 이어지는지 검사합니다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, '_site');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const BASE = cfg.basePath;
const ORIGIN = cfg.siteUrl.replace(/\/+$/, '');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]));
const htmls = walk(SITE).filter((f) => f.endsWith('.html'));
const bad = [];
let checked = 0;
for (const f of htmls) {
  const html = fs.readFileSync(f, 'utf8');
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    let url = m[1].replace(/&amp;/g, '&');
    if (url.startsWith(ORIGIN)) url = url.slice(ORIGIN.length);
    if (!url.startsWith('/') || url.startsWith('//')) continue;
    checked++;
    if (!url.startsWith(BASE)) { bad.push(`${path.relative(SITE, f)} → ${url} (기본 경로 ${BASE} 밖)`); continue; }
    let p = path.join(SITE, url.slice(BASE.length).split(/[?#]/)[0]);
    if (url.split(/[?#]/)[0].endsWith('/')) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) bad.push(`${path.relative(SITE, f)} → ${url}`);
  }
}
// 사이트맵 주소도 확인
const sm = fs.readFileSync(path.join(SITE, 'sitemap.xml'), 'utf8');
for (const m of sm.matchAll(/<loc>([^<]+)<\/loc>/g)) {
  checked++;
  const p = path.join(SITE, m[1].slice((ORIGIN + BASE).length), 'index.html');
  if (!fs.existsSync(p)) bad.push(`sitemap.xml → ${m[1]}`);
}
console.log(`페이지 ${htmls.length}개, 내부 주소 ${checked.toLocaleString('ko-KR')}개 검사`);
if (bad.length) { console.error('❌ 깨진 링크:\n' + bad.join('\n')); process.exit(1); }
console.log('✅ 깨진 내부 링크 없음');
