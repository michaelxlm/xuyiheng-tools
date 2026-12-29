'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function safeUrl(u) {
    var s = String(u || '').trim();
    return /^(https?:\/\/|\/|#|\.\/|\.\.\/)/i.test(s) ? esc(s) : '#';
  }
  function inline(s) {
    var code = [];
    s = esc(s).replace(/`([^`]+)`/g, function (_, c) { code.push('<code>' + c + '</code>'); return '\u0000' + (code.length - 1) + '\u0000'; });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, u) { return '<img src="' + safeUrl(u) + '" alt="' + alt + '" style="max-width:100%">'; });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, t, u) { return '<a href="' + safeUrl(u) + '" rel="noopener noreferrer">' + t + '</a>'; });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return code[Number(i)]; });
  }
  function render(src) {
    var lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
    var out = [], i = 0;
    while (i < lines.length) {
      var l = lines[i];
      if (/^\s*```/.test(l)) {
        var lang = l.replace(/^\s*```\s*/, '').trim(), buf = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(esc(lines[i])); i++; }
        i++;
        out.push('<pre><code' + (lang ? ' class="lang-' + esc(lang.replace(/[^a-z0-9-]/gi, '')) + '"' : '') + '>' + buf.join('\n') + '</code></pre>');
        continue;
      }
      if (/^\s*$/.test(l)) { i++; continue; }
      var h = /^(#{1,6})\s+(.*)$/.exec(l);
      if (h) { out.push('<h' + h[1].length + '>' + inline(h[2]) + '</h' + h[1].length + '>'); i++; continue; }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^\s*>/.test(l)) {
        var q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        out.push('<blockquote>' + render(q.join('\n')) + '</blockquote>'); continue;
      }
      if (/^\s*\|/.test(l) && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
        var cells = function (s) { return s.trim().replace(/^\||\|$/g, '').split('|').map(function (x) { return x.trim(); }); };
        var head = cells(l); i += 2;
        var body = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) { body.push(cells(lines[i])); i++; }
        out.push('<table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          body.map(function (row) { return '<tr>' + row.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>');
        continue;
      }
      if (/^\s*(?:[-*+]|\d+\.)\s+/.test(l)) {
        var ordered = /^\s*\d+\.\s+/.test(l), items = [];
        while (i < lines.length && /^\s*(?:[-*+]|\d+\.)\s+/.test(lines[i])) {
          var item = lines[i].replace(/^\s*(?:[-*+]|\d+\.)\s+/, '');
          var task = /^\[([ xX])\]\s+(.*)$/.exec(item);
          items.push(task ? '<li><input type="checkbox" disabled' + (task[1].toLowerCase() === 'x' ? ' checked' : '') + '> ' + inline(task[2]) + '</li>' : '<li>' + inline(item) + '</li>');
          i++;
        }
        out.push('<' + (ordered ? 'ol' : 'ul') + '>' + items.join('') + '</' + (ordered ? 'ol' : 'ul') + '>');
        continue;
      }
      var para = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,6}\s|```|\s*>|\s*(?:[-*+]|\d+\.)\s+|\s*\||\s*(-{3,}|\*{3,}|_{3,})\s*$)/.test(lines[i])) {
        para.push(inline(lines[i])); i++;
      }
      if (para.length) out.push('<p>' + para.join('<br>') + '</p>'); else i++;
    }
    return out.join('\n');
  }
  function run() {
    var src = $('md-input').value;
    $('md-result').hidden = !src.trim();
    if (!src.trim()) return;
    var html = render(src);
    $('md-preview').innerHTML = html;
    $('md-status').textContent = '✓ 已渲染 ' + src.length + ' 字符 · ' + html.length + ' 字符 HTML';
  }
  function boot() {
    ['md-render'].forEach(function (id) { $(id).addEventListener('click', run); });
    $('md-input').addEventListener('input', run);
    $('md-sample').addEventListener('click', function () {
      $('md-input').value = '# 一珩成长笔记\n\n**纯本地**运行，输入不上传服务器。\n\n- [x] 标题与列表\n- [ ] 表格与代码块\n\n| 工具 | 模式 |\n|---|---|\n| JSON 格式化 | 本地计算 |\n| 正则测试 | 本地计算 |\n\n> 能力透明，打开即用。\n\n```js\nconsole.log("hello");\n```';
      run();
    });
    $('md-copy').addEventListener('click', function () {
      var t = $('md-preview').innerHTML; if (!t) return;
      var btn = $('md-copy');
      var done = function () { btn.textContent = '已复制 ✓'; setTimeout(function () { btn.textContent = '复制 HTML'; }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done).catch(function () {});
      else { var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove(); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
