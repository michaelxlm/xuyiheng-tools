'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var source = null, objectUrl = null;
  function kb(n) { return (n / 1024).toFixed(1) + ' KB'; }
  function load(file) {
    if (!file || !/^image\//.test(file.type)) { $('img-status').textContent = '✗ 请选择图片文件'; return; }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      source = img; objectUrl = url;
      $('img-status').textContent = '✓ 已选择：' + file.name;
      $('img-detail').innerHTML = '<div><dt>原图尺寸</dt><dd>' + img.naturalWidth + ' × ' + img.naturalHeight + '</dd></div><div><dt>原图体积</dt><dd>' + kb(file.size) + '</dd></div>';
      $('img-result').hidden = true;
    };
    img.onerror = function () { URL.revokeObjectURL(url); $('img-status').textContent = '✗ 无法解码此图片'; };
    img.src = url;
  }
  function run(e) {
    e.preventDefault();
    if (!source) { $('img-status').textContent = '✗ 请先选择图片'; $('img-result').hidden = false; return; }
    var crop = $('img-crop').value, fmt = $('img-format').value, q = Number($('img-quality').value);
    var sw = source.naturalWidth, sh = source.naturalHeight;
    var sx = 0, sy = 0, cw = sw, ch = sh;
    if (crop !== 'original') {
      var p = crop.split(':').map(Number), ratio = p[0] / p[1];
      if (sw / sh > ratio) { cw = Math.round(sh * ratio); sx = Math.round((sw - cw) / 2); }
      else { ch = Math.round(sw / ratio); sy = Math.round((sh - ch) / 2); }
    }
    var maxW = Number($('img-width').value) || cw;
    var scale = Math.min(1, maxW / cw);
    var dw = Math.max(1, Math.round(cw * scale)), dh = Math.max(1, Math.round(ch * scale));
    var canvas = document.createElement('canvas');
    canvas.width = dw; canvas.height = dh;
    var ctx = canvas.getContext('2d');
    if (fmt === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, dw, dh); }
    ctx.drawImage(source, sx, sy, cw, ch, 0, 0, dw, dh);
    canvas.toBlob(function (blob) {
      if (!blob) { $('img-status').textContent = '✗ 导出失败，请更换格式重试'; $('img-result').hidden = false; return; }
      var outUrl = URL.createObjectURL(blob);
      var a = $('img-download');
      if (a.dataset.url) URL.revokeObjectURL(a.dataset.url);
      a.dataset.url = outUrl;
      a.href = outUrl;
      a.download = 'image-' + dw + 'x' + dh + (fmt === 'image/png' ? '.png' : fmt === 'image/jpeg' ? '.jpg' : '.webp');
      $('img-preview').src = outUrl;
      $('img-status').textContent = '✓ 本地处理完成';
      $('img-detail').innerHTML = '<div><dt>输出尺寸</dt><dd>' + dw + ' × ' + dh + '</dd></div>' +
        '<div><dt>输出体积</dt><dd>' + kb(blob.size) + '</dd></div>' +
        '<div><dt>体积变化</dt><dd>' + (source.size ? Math.round((1 - blob.size / source.size) * 100) : 0) + '%（负数表示增大）</dd></div>' +
        '<div><dt>输出格式</dt><dd>' + fmt.split('/')[1].toUpperCase() + '</dd></div>';
      $('img-result').hidden = false;
    }, fmt, q);
  }
  function boot() {
    $('img-file').addEventListener('change', function () { load(this.files[0]); });
    var drop = $('img-drop');
    drop.addEventListener('click', function () { $('img-file').click(); });
    drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('img-file').click(); } });
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('is-over'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('is-over'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('is-over'); load(e.dataTransfer.files[0]); });
    $('img-quality').addEventListener('input', function () { $('img-quality-view').textContent = this.value; });
    $('imgForm').addEventListener('submit', run);
    $('img-reset').addEventListener('click', function () {
      source = null; $('img-file').value = ''; $('img-result').hidden = true;
      $('img-status').textContent = ''; $('img-detail').innerHTML = '';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
