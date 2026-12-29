'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function flags() {
    return Array.prototype.slice.call($('re-flags').querySelectorAll('input:checked')).map(function (i) { return i.value; }).join('');
  }
  function run() {
    var pat = $('re-pattern').value, text = $('re-text').value, fl = flags();
    $('re-flags-view').textContent = '/' + fl;
    var res = $('re-result');
    if (!pat || !text) { res.hidden = true; return; }
    res.hidden = false;
    var re;
    try { re = new RegExp(pat, fl); }
    catch (e) {
      $('re-count').textContent = '✗ 正则语法错误：' + e.message;
      $('re-highlight').textContent = '';
      $('re-groups').innerHTML = '';
      return;
    }
    var spans = [], matches = [], last = 0, guard = 0;
    while (guard++ < 2000) {
      var m = re.exec(text);
      if (!m) break;
      matches.push({ index: m.index, text: m[0], groups: m.slice(1) });
      if (m.index >= last && m.index + m[0].length > last) {
        spans.push(esc(text.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>');
        last = m.index + m[0].length;
      }
      if (!fl.includes('g')) break;
      if (m[0].length === 0) re.lastIndex++;
    }
    spans.push(esc(text.slice(last)));
    $('re-count').textContent = '✓ 命中 ' + matches.length + ' 处 · /' + pat + '/' + fl;
    $('re-highlight').innerHTML = spans.join('');
    $('re-groups').innerHTML = matches.slice(0, 30).map(function (m, i) {
      var g = m.groups.length ? ' · 捕获组: ' + m.groups.map(function (x, j) { return '$' + (j + 1) + '=' + (x == null ? '(空)' : x); }).join(' | ') : '';
      return '<div><dt>#' + (i + 1) + ' @' + m.index + '</dt><dd>' + esc(m.text) + esc(g) + '</dd></div>';
    }).join('') + (matches.length > 30 ? '<div><dt>…</dt><dd>仅展示前 30 处</dd></div>' : '');
  }
  function boot() {
    ['re-pattern', 're-text'].forEach(function (id) { $(id).addEventListener('input', run); });
    $('re-flags').addEventListener('change', run);
    $('re-presets').addEventListener('click', function (e) {
      var b = e.target.closest('.chip[data-p]');
      if (!b) return;
      $('re-pattern').value = b.getAttribute('data-p');
      run();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
