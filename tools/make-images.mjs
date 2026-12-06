// 대표 이미지(og-image.png)와 앱 아이콘을 직접 그려 PNG로 저장합니다. (개발용, 한 번만 실행)
// 실행: node tools/make-images.mjs   — Playwright(Chromium)가 필요합니다.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (f) => path.join(ROOT, 'assets/img', f);
const FONTS = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;1,500&family=Noto+Serif+KR:wght@400;700&display=block">`;
const og = `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#1d3a2f;color:#f5efe3;font-family:'Noto Serif KR',serif;position:relative;overflow:hidden}
.frame{position:absolute;inset:28px;border:1.5px solid rgba(200,171,120,.55)}
.in{position:absolute;left:96px;top:92px;right:96px;bottom:84px;display:flex;justify-content:space-between;align-items:flex-end}
.k{font-family:'Cormorant Garamond';font-style:italic;font-size:30px;color:#c8ab78;letter-spacing:2px}
h1{font-size:76px;line-height:1.22;font-weight:700;margin-top:28px;letter-spacing:-2px}
.s{margin-top:34px;padding-left:20px;border-left:3px solid #a8844e}.s .en{font-family:'Cormorant Garamond';font-style:italic;font-size:36px;color:#e7d8b8}.s .ko{font-size:26px;color:rgba(245,239,227,.85)}
.n{font-family:'Cormorant Garamond';font-weight:500;font-size:300px;line-height:.75;color:#c8ab78;margin-bottom:46px}
.bar{position:absolute;left:0;right:0;bottom:0;height:10px;background:#a8844e}
</style></head><body><div class="frame"></div><div class="in"><div><p class="k">JAMES CHO · Essays on Life</p><h1>JAMES의<br>인생 이야기</h1><div class="s"><p class="en">387 Stories, One Life</p><p class="ko">387개의 이야기, 하나의 인생</p></div></div><div class="n">387</div></div><div class="bar"></div></body></html>`;
const icon = (size) => `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>*{margin:0}body{width:${size}px;height:${size}px;background:#1d3a2f;display:grid;place-items:center;position:relative;font-family:'Cormorant Garamond'}
.f{position:absolute;inset:${size * 0.07}px;border:${Math.max(1, size / 120)}px solid #c8ab78}.j{font-size:${size * 0.56}px;color:#e7d8b8;line-height:1;margin-top:-${size * 0.1}px}.n{position:absolute;bottom:${size * 0.12}px;width:100%;text-align:center;font-size:${size * 0.16}px;letter-spacing:${size * 0.02}px;color:#c8ab78}</style></head><body><div class="f"></div><div class="j">J</div><div class="n">387</div></body></html>`;
const browser = await chromium.launch();
const shot = async (html, w, h, file) => {
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: out(file) });
  await p.close();
  console.log('saved', file);
};
await shot(og, 1200, 630, 'og-image.png');
await shot(icon(180), 180, 180, 'apple-touch-icon.png');
await shot(icon(512), 512, 512, 'icon-512.png');
await browser.close();
