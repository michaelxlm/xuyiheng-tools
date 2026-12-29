'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var mode = 'merge', files = [], urls = [];
  function kb(n) { return (n / 1024).toFixed(1) + ' KB'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function renderList() {
    $('pdf-file-list').innerHTML = files.map(function (f, i) {
      return '<div class="pdf-file-row"><span>' + (i + 1) + '. ' + esc(f.name) + ' (' + kb(f.size) + ')</span>' +
        '<span><button type="button" class="btn btn-secondary btn-sm" data-act="up" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + '>↑</button> ' +
        '<button type="button" class="btn btn-secondary btn-sm" data-act="down" data-i="' + i + '"' + (i === files.length - 1 ? ' disabled' : '') + '>↓</button> ' +
        '<button type="button" class="btn btn-secondary btn-sm" data-act="del" data-i="' + i + '">删</button></span></div>';
    }).join('');
  }
  function urlsOf() { urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = []; }
  function addDownload(blob, name) {
    var u = URL.createObjectURL(blob); urls.push(u);
    var a = document.createElement('a');
    a.className = 'btn btn-primary'; a.href = u; a.download = name; a.textContent = '下载 ' + name;
    $('pdf-downloads').appendChild(a);
  }
  var pdfLibPromise = null;
  function loadPdfLib() {
    if (window.PDFLib) return Promise.resolve();
    if (!pdfLibPromise) {
      pdfLibPromise = new Promise(function (resolve, reject) {
        var url = window.__PDF_LIB_URL__;
        if (!url) { reject(new Error('缺少本地 PDF 引擎地址')); return; }
        var s = document.createElement('script');
        s.src = url;
        s.onload = function () { window.PDFLib ? resolve() : reject(new Error('本地 PDF 引擎未就绪')); };
        s.onerror = function () { pdfLibPromise = null; reject(new Error('本地 PDF 引擎加载失败，请重试')); };
        document.head.appendChild(s);
      });
    }
    return pdfLibPromise;
  }
  function parseRange(s, total) {
    var out = [], seen = {};
    String(s || '').split(',').forEach(function (part) {
      var m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
      if (!m) return;
      var a = Math.max(1, Number(m[1])), b = Math.min(total, Number(m[2] || m[1]));
      if (a > b) return;
      for (var i = a; i <= b; i++) if (!seen[i]) { seen[i] = 1; out.push(i); }
    });
    return out.sort(function (x, y) { return x - y; });
  }
  async function run(e) {
    e.preventDefault();
    urlsOf(); $('pdf-downloads').innerHTML = '';
    $('pdf-result').hidden = false;
    $('pdf-status').textContent = '正在加载本地 PDF 引擎…';
    try { await loadPdfLib(); }
    catch (err) { $('pdf-status').textContent = '✗ ' + (err && err.message ? err.message : '加载失败'); return; }
    $('pdf-status').textContent = '正在本地处理…';
    try {
      if (mode === 'merge') {
        if (files.length < 2) throw new Error('请至少选择 2 个 PDF 文件');
        var out = await PDFLib.PDFDocument.create();
        var totalPages = 0;
        for (var i = 0; i < files.length; i++) {
          var buf = await files[i].arrayBuffer();
          var src = await PDFLib.PDFDocument.load(buf);
          var pages = await out.copyPages(src, src.getPageIndices());
          pages.forEach(function (p) { out.addPage(p); });
          totalPages += src.getPageCount();
        }
        var bytes = await out.save();
        var blob = new Blob([bytes], { type: 'application/pdf' });
        $('pdf-status').textContent = '✓ 合并完成';
        $('pdf-detail').innerHTML = '<div><dt>输入文件</dt><dd>' + files.length + ' 个</dd></div><div><dt>总页数</dt><dd>' + totalPages + ' 页</dd></div><div><dt>输出体积</dt><dd>' + kb(blob.size) + '</dd></div>';
        addDownload(blob, 'merged.pdf');
      } else {
        if (files.length !== 1) throw new Error('拆分模式请选择 1 个 PDF 文件');
        var srcDoc = await PDFLib.PDFDocument.load(await files[0].arrayBuffer());
        var count = srcDoc.getPageCount();
        var spec = $('pdf-range').value.trim();
        var groups = spec ? [parseRange(spec, count)] : Array.from({ length: count }, function (_, i) { return [i + 1]; });
        if (!groups.length || !groups[0].length) throw new Error('页码范围无效，请输入如 1-3,5');
        var base = files[0].name.replace(/\.pdf$/i, '');
        for (var g = 0; g < groups.length; g++) {
          var idx = groups[g].map(function (p) { return p - 1; });
          var part = await PDFLib.PDFDocument.create();
          var cp = await part.copyPages(srcDoc, idx);
          cp.forEach(function (p) { part.addPage(p); });
          var b = new Blob([await part.save()], { type: 'application/pdf' });
          var label = spec ? (base + '-p' + groups[g].join('-') + '.pdf') : (base + '-p' + groups[g][0] + '.pdf');
          addDownload(b, label);
        }
        $('pdf-status').textContent = '✓ 拆分完成，共生成 ' + groups.length + ' 个文件';
        $('pdf-detail').innerHTML = '<div><dt>原文件页数</dt><dd>' + count + ' 页</dd></div><div><dt>输出文件</dt><dd>' + groups.length + ' 个</dd></div>';
      }
    } catch (err) {
      $('pdf-status').textContent = '✗ 处理失败：' + (err && err.message ? err.message : String(err));
      $('pdf-detail').innerHTML = '<div><dt>提示</dt><dd>请确认 PDF 未加密且未损坏；加密文件需先解除密码保护。</dd></div>';
    }
  }
  function boot() {
    $('pdf-tabs').addEventListener('click', function (e) {
      var b = e.target.closest('.chip[data-mode]'); if (!b) return;
      mode = b.getAttribute('data-mode');
      Array.prototype.slice.call(this.querySelectorAll('.chip')).forEach(function (c) { c.classList.toggle('active', c === b); });
      $('pdf-merge-files').multiple = mode === 'merge';
      $('pdf-range-wrap').hidden = mode !== 'split';
      $('pdf-run').textContent = mode === 'merge' ? '开始合并' : '开始拆分';
      files = []; $('pdf-file-list').innerHTML = ''; $('pdf-result').hidden = true;
    });
    $('pdf-merge-files').addEventListener('change', function () {
      files = Array.prototype.slice.call(this.files); renderList(); $('pdf-result').hidden = true;
    });
    $('pdf-file-list').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]'); if (!b) return;
      var i = Number(b.getAttribute('data-i')), act = b.getAttribute('data-act');
      if (act === 'del') files.splice(i, 1);
      else if (act === 'up' && i > 0) { var t = files[i - 1]; files[i - 1] = files[i]; files[i] = t; }
      else if (act === 'down' && i < files.length - 1) { var t2 = files[i + 1]; files[i + 1] = files[i]; files[i] = t2; }
      renderList();
    });
    $('pdfForm').addEventListener('submit', run);
    $('pdf-reset').addEventListener('click', function () {
      files = []; urlsOf(); $('pdf-merge-files').value = ''; $('pdf-range').value = '';
      $('pdf-file-list').innerHTML = ''; $('pdf-downloads').innerHTML = ''; $('pdf-result').hidden = true;
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
