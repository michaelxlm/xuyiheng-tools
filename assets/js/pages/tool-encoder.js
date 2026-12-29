'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function b64encode(s) {
    var bytes = new TextEncoder().encode(s), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64decode(s) {
    var bin = atob(s.trim()), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  function run() {
    var raw = $('enc-input').value, mode = $('enc-mode').value, act = $('enc-action').value;
    var res = $('enc-result'), status = $('enc-status'), out = $('enc-output');
    if (!raw) { res.hidden = true; return; }
    res.hidden = false;
    try {
      var v;
      if (mode === 'base64') v = act === 'encode' ? b64encode(raw) : b64decode(raw);
      else if (mode === 'uri') v = act === 'encode' ? encodeURI(raw) : decodeURI(raw);
      else v = act === 'encode' ? encodeURIComponent(raw) : decodeURIComponent(raw);
      status.textContent = '✓ ' + (act === 'encode' ? '编码' : '解码') + '完成 · ' + raw.length + ' → ' + v.length + ' 字符';
      out.value = v;
    } catch (e) {
      status.textContent = '✗ 转换失败：输入格式不符合所选模式';
      out.value = '';
    }
  }
  function boot() {
    $('encForm').addEventListener('submit', function (e) { e.preventDefault(); run(); });
    $('enc-mode').addEventListener('change', run);
    $('enc-action').addEventListener('change', run);
    $('enc-swap').addEventListener('click', function () {
      var a = $('enc-input').value, b = $('enc-output').value;
      if (!b) return;
      $('enc-input').value = b; $('enc-output').value = a;
      $('enc-action').value = $('enc-action').value === 'encode' ? 'decode' : 'encode';
      run();
    });
    $('enc-copy').addEventListener('click', function () {
      var t = $('enc-output').value, btn = $('enc-copy');
      var done = function () { btn.textContent = '已复制 ✓'; setTimeout(function () { btn.textContent = '复制结果'; }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done).catch(function () {});
      else { $('enc-output').select(); try { document.execCommand('copy'); done(); } catch (e) {} }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
