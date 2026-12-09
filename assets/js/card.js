/* JAMES 387 — 문장 카드 만들기 (V4.1)
 * 이야기 속 한 문장을 1080×1350 그림(PNG)으로 만들어 저장·공유합니다.
 * 모든 작업은 방문자 기기 안에서만 이루어지며 어디에도 전송되지 않습니다. */
(function () {
  'use strict';
  var dlg = document.querySelector('[data-card]');
  var openBtn = document.querySelector('[data-card-open]');
  if (!dlg || !openBtn || typeof dlg.showModal !== 'function') { if (openBtn) openBtn.hidden = true; return; }

  var ta = dlg.querySelector('[data-card-text]');
  var cv = dlg.querySelector('[data-card-canvas]');
  var ctx = cv.getContext('2d');
  var saveBtn = dlg.querySelector('[data-card-save]');
  var shareBtn = dlg.querySelector('[data-card-share]');
  var no = dlg.getAttribute('data-no');
  var title = dlg.getAttribute('data-title');
  var site = dlg.getAttribute('data-site');
  var author = dlg.getAttribute('data-author');
  var W = cv.width, H = cv.height;
  var C = { ivory: '#f5efe3', paper: '#fbf8f1', green: '#1d3a2f', gold: '#a8844e', goldSoft: '#c8ab78', ink: '#23231f', muted: '#6d6a5f' };
  var SERIF = "'Noto Serif KR', 'Nanum Myeongjo', 'AppleMyungjo', serif";
  var LATIN = "'Cormorant Garamond', Georgia, serif";
  var SANS = "'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

  function firstSentence() {
    var sel = '';
    try { sel = String(window.getSelection() || '').trim(); } catch (_) {}
    if (sel && sel.length <= 200) return sel;
    var p = document.querySelector('.prose p');
    var t = p ? (p.innerText || p.textContent).replace(/\s+/g, ' ').trim() : '';
    if (t.length > 120) {
      var cut = t.slice(0, 120);
      var end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('다.'), cut.lastIndexOf('요.'));
      t = end > 30 ? cut.slice(0, end + (cut.charAt(end) === '.' ? 1 : 2)) : cut + '…';
    }
    return t;
  }

  // 한글은 낱말(띄어쓰기) 단위로, 너무 긴 낱말은 글자 단위로 줄을 나눕니다.
  function wrap(text, maxW) {
    var lines = [];
    String(text).split(/\n/).forEach(function (para) {
      var line = '';
      para.split(/(\s+)/).forEach(function (tok) {
        if (!tok) return;
        var test = line + tok;
        if (ctx.measureText(test).width <= maxW || !line.trim()) {
          if (ctx.measureText(test).width > maxW) {
            for (var i = 0; i < tok.length; i++) {
              if (ctx.measureText(line + tok[i]).width > maxW && line) { lines.push(line); line = ''; }
              line += tok[i];
            }
          } else line = test;
        } else { lines.push(line.trim()); line = tok.trim(); }
      });
      if (line.trim()) lines.push(line.trim());
    });
    return lines;
  }

  function draw() {
    var text = ta.value.trim() || '마음에 남은 문장을 적어 주세요.';
    ctx.fillStyle = C.ivory; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.paper; ctx.fillRect(60, 60, W - 120, H - 120);
    ctx.strokeStyle = C.goldSoft; ctx.lineWidth = 2; ctx.strokeRect(80, 80, W - 160, H - 160);
    // 위: 브랜드
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.gold; ctx.font = '600 38px ' + LATIN;
    ctx.fillText('JAMES 387  ·  No.' + no, W / 2, 190);
    ctx.fillStyle = C.goldSoft; ctx.fillRect(W / 2 - 40, 220, 80, 2);
    // 가운데: 문장 (길이에 따라 글자 크기 조절)
    var size = text.length > 90 ? 50 : text.length > 50 ? 58 : 66;
    var lines;
    for (;;) {
      ctx.font = '600 ' + size + 'px ' + SERIF;
      lines = wrap(text, W - 300);
      if (lines.length * size * 1.65 <= 680 || size <= 36) break;
      size -= 4;
    }
    var lh = size * 1.65;
    var top = 300 + (720 - lines.length * lh) / 2 + size;
    ctx.fillStyle = C.green; ctx.font = '500 120px ' + LATIN;
    ctx.fillText('“', W / 2, top - size - 10);
    ctx.fillStyle = C.ink; ctx.font = '600 ' + size + 'px ' + SERIF;
    lines.forEach(function (l, i) { ctx.fillText(l, W / 2, top + i * lh); });
    // 아래: 제목·작가·주소
    ctx.fillStyle = C.goldSoft; ctx.fillRect(W / 2 - 40, H - 330, 80, 2);
    ctx.fillStyle = C.green; ctx.font = '700 36px ' + SERIF;
    var tl = wrap('「' + title + '」', W - 320); ctx.fillText(tl[0] + (tl.length > 1 ? '…' : ''), W / 2, H - 260);
    ctx.fillStyle = C.muted; ctx.font = '500 30px ' + SANS;
    ctx.fillText(author + '  ·  JAMES의 인생 이야기', W / 2, H - 205);
    ctx.fillStyle = C.gold; ctx.font = '500 28px ' + SANS;
    ctx.fillText(site, W / 2, H - 150);
  }

  function fileName() { return 'JAMES387-' + no + '-문장카드.png'; }
  function toBlob() { return new Promise(function (res) { cv.toBlob(res, 'image/png'); }); }

  var fontsReady = (document.fonts && document.fonts.load)
    ? Promise.all([document.fonts.load('600 60px "Noto Serif KR"', '가나다'), document.fonts.load('600 38px "Cormorant Garamond"', 'J')]).catch(function () {})
    : Promise.resolve();

  openBtn.addEventListener('click', function () {
    ta.value = firstSentence();
    dlg.showModal();
    fontsReady.then(draw);
  });
  ta.addEventListener('input', draw);
  saveBtn.addEventListener('click', function () {
    toBlob().then(function (b) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = fileName();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      if (window.J387) window.J387.toast('문장 카드를 저장했습니다');
    });
  });
  if (navigator.canShare && navigator.share) {
    toBlob().then(function (b) {
      try { if (navigator.canShare({ files: [new File([b], fileName(), { type: 'image/png' })] })) shareBtn.hidden = false; } catch (_) {}
    });
    shareBtn.addEventListener('click', function () {
      toBlob().then(function (b) {
        navigator.share({ files: [new File([b], fileName(), { type: 'image/png' })], title: title, text: location.href }).catch(function () {});
      });
    });
  }
  dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });
})();
