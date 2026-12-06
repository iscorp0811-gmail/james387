/* JAMES 387 — 공통 동작 (메뉴, 읽기 설정, 공유, 등장 효과) */
(function () {
  'use strict';
  var doc = document.documentElement;
  var body = document.body;

  /* 알림 */
  var toastEl = document.querySelector('.toast');
  var toastTimer;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2400);
  }
  window.J387 = { toast: toast };

  /* 모바일 메뉴 */
  var menuBtn = document.querySelector('.menu-btn');
  if (menuBtn) {
    var setMenu = function (open) {
      body.classList.toggle('nav-open', open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      menuBtn.querySelector('.label').textContent = open ? '닫기' : '메뉴';
    };
    menuBtn.addEventListener('click', function () { setMenu(!body.classList.contains('nav-open')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
    document.querySelectorAll('.site-nav a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  }

  /* 절제된 등장 효과 */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  /* 읽기 설정: 글자 크기·서체 (이 기기에만 저장) */
  function loadPrefs() { try { return JSON.parse(localStorage.getItem('j387-reader') || '{}'); } catch (_) { return {}; } }
  function savePrefs(p) { try { localStorage.setItem('j387-reader', JSON.stringify(p)); } catch (_) {} }
  document.querySelectorAll('[data-size-step]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var p = loadPrefs();
      var size = Math.max(-1, Math.min(3, (parseInt(p.size, 10) || 0) + parseInt(btn.getAttribute('data-size-step'), 10)));
      p.size = size;
      if (size === 0) doc.removeAttribute('data-size'); else doc.setAttribute('data-size', size);
      savePrefs(p);
      toast('글자 크기 ' + ['작게', '보통', '조금 크게', '크게', '아주 크게'][size + 1]);
    });
  });
  document.querySelectorAll('[data-font-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var p = loadPrefs();
      p.font = p.font === 'serif' ? '' : 'serif';
      if (p.font) doc.setAttribute('data-font', p.font); else doc.removeAttribute('data-font');
      savePrefs(p);
      toast(p.font ? '본문을 명조체로 보여 드립니다' : '본문을 고딕체로 보여 드립니다');
    });
  });

  /* 읽은 만큼 금빛 막대 */
  var bar = document.querySelector('.read-progress span');
  var article = document.querySelector('.prose');
  if (bar && article) {
    var ticking = false;
    var update = function () {
      var r = article.getBoundingClientRect();
      var total = r.height - window.innerHeight * 0.6;
      var pct = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 1;
      bar.style.transform = 'scaleX(' + pct + ')';
      ticking = false;
    };
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  /* 링크 복사·공유 */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }
  window.J387.copyText = copyText;
  document.querySelectorAll('[data-share]').forEach(function (box) {
    var url = box.getAttribute('data-url') || location.href;
    var title = box.getAttribute('data-title') || document.title;
    var copyBtn = box.querySelector('[data-copy]');
    var nativeBtn = box.querySelector('[data-native-share]');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      copyText(url).then(function () { toast('링크를 복사했습니다'); }, function () { window.prompt('아래 주소를 길게 눌러 복사하세요', url); });
    });
    if (nativeBtn && navigator.share) {
      nativeBtn.hidden = false;
      nativeBtn.addEventListener('click', function () { navigator.share({ title: title, url: url }).catch(function () {}); });
    }
  });

  /* ---------- 언어 선택(지구본) : 바깥을 누르거나 Esc 로 닫기, 메뉴와 동시에 열리지 않게 ---------- */
  var ls = document.querySelector('.lang-switch');
  if (ls) {
    document.addEventListener('click', function (ev) { if (ls.open && !ls.contains(ev.target)) ls.open = false; });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && ls.open) { ls.open = false; ls.querySelector('summary').focus(); } });
    ls.addEventListener('toggle', function () { if (ls.open && body.classList.contains('nav-open') && menuBtn) menuBtn.click(); });
  }

  /* ---------- 번역 준비 중 안내: 보던 한국어 페이지로 돌아가는 링크 ---------- */
  var fromLink = document.querySelector('[data-from-link]');
  if (fromLink) {
    var from = null;
    try { from = new URLSearchParams(location.search).get('from'); } catch (_) {}
    // 홈페이지 안의 정해진 주소만 허용합니다(다른 사이트로 보내는 주소는 무시).
    if (from && /^(stories\/(\d{3}\/)?|topics\/([a-z]+\/)?|about\/|for-my-daughter\/|books\/)$/.test(from)) {
      fromLink.href = fromLink.getAttribute('data-base') + from;
      var pp = document.querySelector('[data-pending-page]');
      if (pp) pp.hidden = false;
    }
  }
})();
