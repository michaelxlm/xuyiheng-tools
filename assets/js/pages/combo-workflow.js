'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'xt_workflows';
  var TOOLS = window.__TOOLS__ || [];
  var byUrl = {}; TOOLS.forEach(function (t) { byUrl[t.url] = t; });
  var CATS = [['all', '全部'], ['calc', '计算器'], ['cal', '日历工具'], ['combo', '场景组合'], ['other', '其他工具'], ['fortune', '命理星盘'], ['text', '文本工具']];
  var activeCat = 'all', steps = [], saved = [];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function read() { try { var v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function write() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'application/json;charset=utf-8' });
    var u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
  }
  function copy(text, btn) {
    var old = btn.textContent;
    var done = function () { btn.textContent = '已复制 ✓'; setTimeout(function () { btn.textContent = old; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(function () {});
    else { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove(); }
  }
  function renderCandidates() {
    var q = $('wf-pick').value.trim().toLowerCase();
    var list = TOOLS.filter(function (t) {
      if (activeCat !== 'all' && t.key !== activeCat) return false;
      return !q || (t.label + ' ' + t.cat + ' ' + (t.desc || '')).toLowerCase().indexOf(q) >= 0;
    }).slice(0, 60);
    $('wf-candidates').innerHTML = list.map(function (t) {
      return '<button type="button" class="tool-card" style="text-align:left;cursor:pointer" data-add="' + esc(t.url) + '">' +
        '<span class="tool-card-title">' + esc(t.label) + '</span><span class="tool-card-desc">＋ 加入步骤</span></button>';
    }).join('') || '<p style="color:var(--color-muted)">没有匹配的工具</p>';
  }
  function renderSteps() {
    $('wf-steps').innerHTML = steps.length ? steps.map(function (u, i) {
      var t = byUrl[u] || { label: u };
      return '<div class="wf-step"><span>' + (i + 1) + '. ' + esc(t.label) + '</span><span>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-up="' + i + '"' + (i === 0 ? ' disabled' : '') + '>↑</button> ' +
        '<button type="button" class="btn btn-secondary btn-sm" data-down="' + i + '"' + (i === steps.length - 1 ? ' disabled' : '') + '>↓</button> ' +
        '<button type="button" class="btn btn-secondary btn-sm" data-del="' + i + '">移除</button></span></div>';
    }).join('') : '<p style="color:var(--color-muted);margin:0">从上方选择工具加入步骤</p>';
  }
  function renderSaved() {
    $('wf-saved-count').textContent = saved.length;
    $('wf-saved').innerHTML = saved.length ? saved.map(function (w, i) {
      return '<div class="card mt-2"><div class="result-row"><div><div class="result-label">' + esc(w.name) + '</div>' +
        '<div style="color:var(--color-muted);font-size:var(--text-sm)">' + w.steps.length + ' 步：' +
        w.steps.map(function (u) { return esc((byUrl[u] || { label: u }).label); }).join(' → ') + '</div></div></div>' +
        '<div class="btn-row mt-2">' +
        '<button type="button" class="btn btn-primary btn-sm" data-open="' + i + '">按顺序打开</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-copy="' + i + '">复制清单</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-load="' + i + '">载入编辑</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-remove="' + i + '">删除</button>' +
        '</div></div>';
    }).join('') : '<div class="info-box">还没有保存的工作流，先在上方编排并保存一个吧。</div>';
  }
  function boot() {
    saved = read();
    $('wf-cats').innerHTML = CATS.map(function (c) {
      return '<button type="button" class="chip" data-cat="' + c[0] + '" aria-pressed="false">' + c[1] + '</button>';
    }).join('');
    Array.prototype.slice.call($('wf-cats').querySelectorAll('.chip')).forEach(function (b) {
      if (b.getAttribute('data-cat') === 'all') { b.classList.add('active'); b.setAttribute('aria-pressed', 'true'); }
    });
    renderCandidates(); renderSteps(); renderSaved();
    $('wf-pick').addEventListener('input', renderCandidates);
    $('wf-cats').addEventListener('click', function (e) {
      var b = e.target.closest('.chip[data-cat]'); if (!b) return;
      activeCat = b.getAttribute('data-cat');
      Array.prototype.slice.call(this.querySelectorAll('.chip')).forEach(function (c) {
        var on = c === b; c.classList.toggle('active', on); c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      renderCandidates();
    });
    $('wf-candidates').addEventListener('click', function (e) {
      var b = e.target.closest('[data-add]'); if (!b) return;
      var u = b.getAttribute('data-add');
      if (steps.indexOf(u) < 0) { steps.push(u); renderSteps(); }
    });
    $('wf-steps').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var i = Number(b.getAttribute('data-del')); if (!isNaN(i) && b.hasAttribute('data-del')) { steps.splice(i, 1); }
      else if (b.hasAttribute('data-up') && i > 0) { var t = steps[i - 1]; steps[i - 1] = steps[i]; steps[i] = t; }
      else if (b.hasAttribute('data-down') && i < steps.length - 1) { var t2 = steps[i + 1]; steps[i + 1] = steps[i]; steps[i] = t2; }
      renderSteps();
    });
    $('wf-clear').addEventListener('click', function () { steps = []; renderSteps(); });
    $('wf-save').addEventListener('click', function () {
      var name = $('wf-name').value.trim();
      if (!name) { $('wf-name').focus(); return; }
      if (!steps.length) return;
      saved.unshift({ name: name, steps: steps.slice() });
      saved = saved.slice(0, 30); write(); renderSaved();
      $('wf-name').value = ''; steps = []; renderSteps();
    });
    $('wf-saved').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var i = Number(b.getAttribute('data-open'));
      if (!isNaN(i) && b.hasAttribute('data-open')) {
        saved[i].steps.forEach(function (u, k) { setTimeout(function () { window.open(u, '_blank', 'noopener'); }, k * 120); });
      } else if (b.hasAttribute('data-copy') && !isNaN(i)) {
        var text = saved[i].name + '\n' + saved[i].steps.map(function (u, k) { return (k + 1) + '. ' + (byUrl[u] ? byUrl[u].label : u) + ' ' + new URL(u, location.href).href; }).join('\n');
        copy(text, b);
      } else if (b.hasAttribute('data-load') && !isNaN(i)) {
        $('wf-name').value = saved[i].name; steps = saved[i].steps.slice(); renderSteps();
      } else if (b.hasAttribute('data-remove') && !isNaN(i)) {
        saved.splice(i, 1); write(); renderSaved();
      }
    });
    $('wf-export').addEventListener('click', function () { download('xuyiheng-workflows.json', JSON.stringify(saved, null, 2)); });
    $('wf-import').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return;
      f.text().then(function (t) {
        var v = JSON.parse(t);
        if (!Array.isArray(v)) throw new Error('格式错误');
        var clean = v.filter(function (w) { return w && typeof w.name === 'string' && Array.isArray(w.steps); })
          .map(function (w) { return { name: String(w.name).slice(0, 40), steps: w.steps.filter(function (u) { return !!byUrl[u]; }) }; });
        saved = clean.concat(saved).slice(0, 30); write(); renderSaved();
      }).catch(function () { alert('导入失败：请选择由本站导出的 JSON 文件'); });
      this.value = '';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
