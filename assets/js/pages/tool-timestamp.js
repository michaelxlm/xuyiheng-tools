'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function pad(n) { return String(n).padStart(2, '0'); }
  function fmt(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function msOf(raw, unit) {
    var n = Number(raw);
    if (!/^\d+$/.test(String(raw).trim()) || !isFinite(n)) return null;
    var m = unit === 's' ? n * 1000 : unit === 'ms' ? n : (String(raw).trim().length <= 10 ? n * 1000 : n);
    return isFinite(m) ? m : null;
  }
  function show(label, value, detail) {
    $('ts-result').hidden = false;
    $('ts-label').textContent = label;
    $('ts-value').textContent = value;
    $('ts-detail').innerHTML = detail.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('');
  }
  function tick() {
    var now = Date.now();
    $('ts-now').textContent = String(Math.floor(now / 1000)) + ' 秒 · ' + String(now) + ' 毫秒';
  }
  function boot() {
    tick();
    setInterval(tick, 1000);
    $('ts-now-copy').addEventListener('click', function () {
      var t = String(Math.floor(Date.now() / 1000));
      if (navigator.clipboard) navigator.clipboard.writeText(t).catch(function () {});
      var btn = $('ts-now-copy'); btn.textContent = '已复制 ✓'; setTimeout(function () { btn.textContent = '复制'; }, 1500);
    });
    $('ts-to-date').addEventListener('click', function () {
      var ms = msOf($('ts-input').value, $('ts-unit').value);
      if (ms === null) { show('✗ 请输入合法时间戳', '--', [['提示', '仅支持非负整数秒或毫秒']]); return; }
      var d = new Date(ms);
      if (isNaN(d.getTime()) || Math.abs(ms) > 8.64e15) { show('✗ 超出日期可表示范围', '--', [['提示', '请使用有效范围内的时间戳']]); return; }
      show('✓ 转换结果', fmt(d), [
        ['本地时间', fmt(d)], ['UTC 时间', d.toISOString().replace('T', ' ').replace('Z', '')],
        ['ISO 8601', d.toISOString()], ['毫秒时间戳', String(ms)], ['秒时间戳', String(Math.floor(ms / 1000))],
        ['本地时区', Intl.DateTimeFormat().resolvedOptions().timeZone || '设备默认']
      ]);
    });
    $('date-to-ts').addEventListener('click', function () {
      var v = $('ts-date').value;
      if (!v) { show('✗ 请选择日期时间', '--', [['提示', '支持到秒精度']]); return; }
      var d = new Date(v);
      if (isNaN(d.getTime())) { show('✗ 日期解析失败', '--', [['提示', '请重新选择']]); return; }
      show('✓ 转换结果', String(Math.floor(d.getTime() / 1000)) + ' 秒', [
        ['秒时间戳', String(Math.floor(d.getTime() / 1000))], ['毫秒时间戳', String(d.getTime())],
        ['UTC 时间', d.toISOString().replace('T', ' ').replace('Z', '')], ['ISO 8601', d.toISOString()]
      ]);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
