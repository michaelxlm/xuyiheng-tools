'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function v4() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    if (window.crypto && window.crypto.getRandomValues) {
      var b = new Uint8Array(16);
      window.crypto.getRandomValues(b);
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      var h = Array.prototype.map.call(b, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
      return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    }
    throw new Error('当前浏览器不支持加密安全随机数');
  }
  function run() {
    var n = Math.min(200, Math.max(1, Math.floor(Number($('uuid-count').value) || 1)));
    var fmt = $('uuid-format').value;
    var list = [];
    for (var i = 0; i < n; i++) {
      var u = v4();
      if (fmt === 'upper') u = u.toUpperCase();
      else if (fmt === 'nohyphen') u = u.replace(/-/g, '');
      list.push(u);
    }
    $('uuid-result').hidden = false;
    $('uuid-count-label').textContent = '✓ 已生成 ' + n + ' 个 UUID v4';
    $('uuid-output').value = list.join('\n');
  }
  function boot() {
    $('uuidForm').addEventListener('submit', function (e) { e.preventDefault(); run(); });
    $('uuid-copy').addEventListener('click', function () {
      var t = $('uuid-output').value; if (!t) return;
      var btn = $('uuid-copy');
      var done = function () { btn.textContent = '已复制 ✓'; setTimeout(function () { btn.textContent = '复制全部'; }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done).catch(function () {});
      else { $('uuid-output').select(); try { document.execCommand('copy'); done(); } catch (e) {} }
    });
    run();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
