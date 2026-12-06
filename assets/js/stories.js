/* JAMES 387 — 이야기 목록: 검색 · 주제 · 정렬 · 더 보기 */
(function () {
  'use strict';
  var form = document.querySelector('[data-finder]');
  var list = document.querySelector('.story-list');
  if (!form || !list) return;

  var PAGE = 30;
  var rows = Array.prototype.slice.call(list.querySelectorAll('.story-row'));
  var input = form.querySelector('input[name="q"]');
  var sortSel = form.querySelector('select[name="sort"]');
  var topicInput = form.querySelector('input[name="topic"]');
  var chips = form.querySelectorAll('[data-topic]');
  var countEl = document.querySelector('[data-result-count]');
  var noResult = document.querySelector('.no-result');
  var moreBtn = document.querySelector('[data-more]');
  var brand = document.querySelector('.brand');
  var base = brand ? brand.getAttribute('href') : '/'; // 예: /james387/
  var index = null; // 본문 검색용 { 번호: 텍스트 }
  var loading = null;
  var shown = PAGE;

  // 원래 요약문 보관 (검색 결과 하이라이트 후 되돌리기)
  rows.forEach(function (r) {
    var ex = r.querySelector('.story-excerpt');
    r._excerpt = ex ? ex.textContent : '';
    r._title = r.getAttribute('data-title') || '';
  });

  function loadIndex() {
    if (index || loading) return loading;
    loading = fetch(base + 'data/search.json').then(function (r) { return r.json(); }).then(function (arr) {
      index = {};
      arr.forEach(function (x) { index[x.n] = x.t; });
    }).catch(function () { index = {}; });
    return loading;
  }

  var norm = function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ' '); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function highlight(text, q) {
    if (!q) return esc(text);
    var i = norm(text).indexOf(q);
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
  }
  function snippet(text, q) {
    var i = norm(text).indexOf(q);
    if (i < 0) return null;
    var start = Math.max(0, i - 40);
    var s = (start > 0 ? '…' : '') + text.slice(start, i + q.length + 60).replace(/\n/g, ' ');
    return s + (i + q.length + 60 < text.length ? '…' : '');
  }

  function apply(pushState) {
    var q = norm(input.value.trim());
    var topic = topicInput.value;
    var sort = sortSel.value;

    var sorted = rows.slice().sort(function (a, b) {
      var na = +a.getAttribute('data-n'), nb = +b.getAttribute('data-n');
      if (sort === 'latest') return (b.getAttribute('data-date') || '').localeCompare(a.getAttribute('data-date') || '') || nb - na;
      if (sort === 'number-desc') return nb - na;
      return na - nb;
    });
    sorted.forEach(function (r) { list.appendChild(r); });

    var matched = [];
    sorted.forEach(function (r) {
      var ok = true;
      if (topic) ok = (' ' + r.getAttribute('data-topics') + ' ').indexOf(' ' + topic + ' ') >= 0;
      var titleEl = r.querySelector('.story-title');
      var exEl = r.querySelector('.story-excerpt');
      var sr = titleEl.querySelector('.sr-only');
      var srHtml = sr ? sr.outerHTML : '';
      if (ok && q) {
        var n = r.getAttribute('data-n');
        var inTitle = norm(r._title).indexOf(q) >= 0 || n === q.replace(/^0+/, '');
        var bodyText = index ? (index[n] || '') : '';
        var snip = snippet(bodyText, q);
        ok = inTitle || !!snip || norm(r._excerpt).indexOf(q) >= 0;
        titleEl.innerHTML = srHtml + highlight(r._title, q);
        if (exEl) exEl.innerHTML = snip && !inTitle ? highlight(snip, q) : highlight(r._excerpt, q);
      } else {
        titleEl.innerHTML = srHtml + esc(r._title);
        if (exEl) exEl.textContent = r._excerpt;
      }
      r._match = ok;
      if (ok) matched.push(r);
    });

    rows.forEach(function (r) { r.hidden = true; r.classList.add('in'); });
    matched.forEach(function (r, i) { r.hidden = i >= shown; });

    if (countEl) {
      var label = topic ? (document.querySelector('[data-topic="' + topic + '"]') || {}).textContent + ' · ' : '';
      countEl.textContent = (q ? '‘' + input.value.trim() + '’ 검색 결과 ' : label || '전체 ') + matched.length + '편';
    }
    if (noResult) noResult.hidden = matched.length > 0;
    if (moreBtn) {
      moreBtn.hidden = matched.length <= shown;
      moreBtn.textContent = '더 보기 (' + Math.min(PAGE, matched.length - shown) + '편 더)';
    }
    chips.forEach(function (c) { c.setAttribute('aria-pressed', c.getAttribute('data-topic') === topic ? 'true' : 'false'); });

    if (pushState !== false) {
      var params = new URLSearchParams();
      if (input.value.trim()) params.set('q', input.value.trim());
      if (topic) params.set('topic', topic);
      if (sort !== 'number') params.set('sort', sort);
      var qs = params.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
    }
  }

  // 주소창의 조건 불러오기 (?q=…&topic=…&sort=…)
  var params = new URLSearchParams(location.search);
  input.value = params.get('q') || '';
  topicInput.value = params.get('topic') || '';
  if (params.get('sort')) sortSel.value = params.get('sort');
  if (!sortSel.value) sortSel.value = 'number';

  var timer;
  input.addEventListener('focus', loadIndex);
  input.addEventListener('input', function () {
    clearTimeout(timer);
    shown = PAGE;
    timer = setTimeout(function () { (loadIndex() || Promise.resolve()).then(function () { apply(); }); }, 160);
  });
  sortSel.addEventListener('change', function () { shown = PAGE; apply(); });
  chips.forEach(function (c) {
    c.addEventListener('click', function () { topicInput.value = c.getAttribute('data-topic'); shown = PAGE; apply(); });
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); input.blur(); });
  if (moreBtn) moreBtn.addEventListener('click', function () { shown += PAGE; apply(false); });

  if (input.value) loadIndex().then(function () { apply(false); }); else apply(false);
})();
