'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function sortKeys(v) {
    if (Array.isArray(v)) return v.map(sortKeys);
    if (v && typeof v === 'object') {
      var o = {};
      Object.keys(v).sort().forEach(function (k) { o[k] = sortKeys(v[k]); });
      return o;
    }
    return v;
  }
  function posOf(text, msg) {
    var m = /position\s+(\d+)/i.exec(msg);
    if (m) {
      var pos = Number(m[1]), before = text.slice(0, pos).split('\n');
      return '第 ' + before.length + ' 行，第 ' + (before[before.length - 1].length + 1) + ' 列';
    }
    m = /line\s+(\d+)\s+column\s+(\d+)/i.exec(msg);
    return m ? ('第 ' + m[1] + ' 行，第 ' + m[2] + ' 列') : '';
  }
  function run() {
    var raw = $('jf-input').value;
    var res = $('jf-result'), status = $('jf-status'), out = $('jf-output');
    if (!raw.trim()) { res.hidden = true; return; }
    res.hidden = false;
    try {
      var data = JSON.parse(raw);
      if ($('jf-sort').checked) data = sortKeys(data);
      var indent = $('jf-indent').value;
      var text = indent === 'min' ? JSON.stringify(data) : JSON.stringify(data, null, indent === 'tab' ? '\t' : Number(indent));
      status.textContent = '✓ 语法校验通过';
      status.className = 'result-label';
      $('jf-meta').textContent = '原始 ' + raw.length + ' 字符 · 输出 ' + text.length + ' 字符 · 类型 ' + (Array.isArray(data) ? 'Array' : (data === null ? 'null' : typeof data));
      out.value = text;
    } catch (e) {
      status.textContent = '✗ ' + e.message;
      status.className = 'result-label';
      $('jf-meta').textContent = posOf(raw, String(e.message || '')) || '请检查 JSON 语法';
      out.value = '';
    }
  }
  function boot() {
    $('jfForm').addEventListener('submit', function (e) { e.preventDefault(); run(); });
    $('jf-indent').addEventListener('change', run);
    $('jf-sort').addEventListener('change', run);
    $('jf-sample').addEventListener('click', function () {
      $('jf-input').value = JSON.stringify({ site: '一珩成长笔记', tools: ['JSON 格式化', '正则测试', '本地图片工作台'], config: { local: true, offline: true } }, null, 2);
      run();
    });
    $('jf-clear').addEventListener('click', function () { $('jf-input').value = ''; $('jf-result').hidden = true; $('jf-input').focus(); });
    $('jf-copy').addEventListener('click', function () {
      var text = $('jf-output').value;
      var btn = $('jf-copy');
      var done = function () { var old = btn.textContent; btn.textContent = '已复制 ✓'; setTimeout(function () { btn.textContent = old; }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { fallback(); });
      } else fallback();
      function fallback() {
        $('jf-output').select();
        try { document.execCommand('copy'); done(); } catch (e) {}
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
