/* ==========================================================================
 * history.js · 全站本地计算历史（零依赖，纯本地，最多 60 条）
 *   自动记录非敏感工具页的结果摘要与输入摘要；头部「历史」按钮打开跨页历史面板，
 *   支持关键词筛选、按工具跳转、单条删除、清空、JSON 导入导出。
 *   敏感页豁免：不记录、不注入入口；与 tool-state / a11y / compare 共用豁免名单。
 * ========================================================================== */
(function (global) {
  'use strict';
  var doc = global.document;
  if (!doc || !doc.documentElement) return;
  var SENSITIVE = {
    'calculator-secret-message': 1, 'calculator-ip-query': 1, 'calculator-baby-name': 1,
    'calculator-tax': 1, 'calculator-social-insurance': 1, 'calculator-prepay': 1,
    'calculator-timezone': 1, 'combo-health-check': 1, 'combo-buy-house': 1,
    'combo-buy-car': 1, 'combo-life-plan': 1, 'combo-finance-toolkit': 1,
    'fortune-bazi': 1, 'fortune-horoscope': 1, 'fortune-natal': 1, 'fortune-tarot': 1,
    'vision': 1, 'tool-encoder': 1, 'tool-regex-tester': 1, 'tool-json-formatter': 1,
    'tool-markdown': 1, 'tool-image-studio': 1, 'tool-pdf-tools': 1,
    'tool-timestamp': 1, 'tool-uuid': 1, 'combo-workflow': 1
  };
  var slug = doc.body.getAttribute('data-page') || '';
  if (SENSITIVE[slug]) return;
  var KEY = 'xt_history';
  var LIMIT = 60;
  var SKIP = { file: 1, password: 1, submit: 1, button: 1, reset: 1, image: 1, hidden: 1, checkbox: 1, radio: 1 };
  var tools = (global.__TOOLS__ || []).reduce(function (m, t) {
    m[t.url] = t.title || t.name || t.url; return m;
  }, {});
  var en = doc.documentElement.lang === 'en';
  function T(zh, text) { return en ? text : zh; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function read() {
    try { var v = JSON.parse(global.localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function write(v) { try { global.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function titleOf(url) {
    return tools[url] || (doc.querySelector('.page-heading h1') && doc.querySelector('.page-heading h1').textContent.trim()) || url;
  }
  function visible(el) { return !!el && !el.hidden && el.offsetParent !== null; }
  function snapshot() {
    var box = doc.querySelector('.result-box');
    if (!visible(box)) return null;
    var resultEl = box.querySelector('.result-value');
    var result = resultEl ? resultEl.textContent.trim().replace(/\s+/g, ' ') : '';
    if (!result) result = box.textContent.trim().replace(/\s+/g, ' ');
    result = result.replace(/存为对比方案|已存入 ✓|Save as comparison|Saved ✓/g, '').trim().slice(0, 160);
    if (result.length < 2) return null;
    var vals = [];
    var els = doc.querySelectorAll('#main form input, #main form select, #main form textarea');
    Array.prototype.forEach.call(els, function (el) {
      if (!el.id || SKIP[(el.type || '').toLowerCase()] || el.getAttribute('data-no-state')) return;
      var v = String(el.value == null ? '' : el.value).trim();
      if (!v || v.length > 80) return;
      var lab = doc.querySelector('label[for="' + el.id + '"]');
      vals.push((lab ? lab.textContent.trim().replace(/[:：]$/, '') : el.id) + '=' + v);
    });
    var url = global.location.pathname;
    return { url: url, title: titleOf(url), at: Date.now(), input: vals.slice(0, 8).join(' · '), result: result };
  }
  function record() {
    var s = snapshot();
    if (!s) return;
    var items = read();
    var last = items[0];
    if (last && last.url === s.url && last.result === s.result && last.input === s.input && s.at - last.at < 30000) return;
    items.unshift(s);
    write(items.slice(0, LIMIT));
  }
  function formatTime(ms) {
    var d = new Date(ms);
    return d.toLocaleString(en ? 'en-US' : 'zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function render(items, panel, query) {
    var q = String(query || '').trim().toLowerCase();
    var list = q ? items.filter(function (it) {
      return (it.title + ' ' + (it.input || '') + ' ' + (it.result || '')).toLowerCase().indexOf(q) !== -1;
    }) : items;
    var body = panel.querySelector('.hist-list');
    panel.querySelector('.hist-meta').textContent = T(
      '本机保存 ' + items.length + '/' + LIMIT + ' 条 · 仅存于当前浏览器',
      'Saved on this device · ' + items.length + '/' + LIMIT + ' entries'
    );
    if (!list.length) {
      body.innerHTML = '<div class="hist-empty">' + T('暂无计算历史。使用工具后会自动记录结果摘要。', 'No history yet. Results are saved automatically as you use tools.') + '</div>';
      return;
    }
    body.innerHTML = list.map(function (it) {
      var idx = items.indexOf(it);
      return '<div class="hist-item"><div class="hist-head">' +
        '<a class="hist-link" href="' + esc(it.url) + '">' + esc(it.title) + '</a>' +
        '<span class="hist-time">' + esc(formatTime(it.at)) + '</span>' +
        '<button type="button" class="hist-del" data-hist-del="' + idx + '" aria-label="' + T('删除记录', 'Delete entry') + '">×</button></div>' +
        '<div class="hist-result">' + esc(it.result || '') + '</div>' +
        (it.input ? '<div class="hist-input">' + esc(it.input) + '</div>' : '') + '</div>';
    }).join('');
  }
  function boot() {
    var actions = doc.querySelector('.header-actions');
    if (!actions) return;
    var btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'hist-toggle';
    btn.id = 'histToggle';
    btn.setAttribute('aria-label', T('计算历史', 'Calculation history'));
    btn.setAttribute('aria-expanded', 'false');
    btn.textContent = T('历史', 'History');
    actions.appendChild(btn);

    var panel = doc.createElement('section');
    panel.className = 'hist-panel';
    panel.id = 'histPanel';
    panel.hidden = true;
    panel.setAttribute('aria-label', T('计算历史', 'Calculation history'));
    panel.innerHTML = '<div class="hist-title-row"><strong>' + T('计算历史', 'Calculation history') + '</strong>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-hist-close aria-label="' + T('关闭', 'Close') + '">×</button></div>' +
      '<div class="hist-meta"></div>' +
      '<input class="form-input hist-search" type="search" data-no-state="1" placeholder="' + T('筛选工具或结果…', 'Filter by tool or result…') + '">' +
      '<div class="hist-list"></div>' +
      '<div class="hist-actions">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-hist-export>' + T('导出 JSON', 'Export JSON') + '</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-hist-import>' + T('导入 JSON', 'Import JSON') + '</button>' +
      '<input type="file" accept="application/json,.json" data-hist-file hidden>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-hist-clear>' + T('清空', 'Clear') + '</button></div>';
    doc.body.appendChild(panel);

    var search = panel.querySelector('.hist-search');
    function refresh() { render(read(), panel, search.value); }
    refresh();
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      panel.hidden = !panel.hidden;
      btn.setAttribute('aria-expanded', panel.hidden ? 'false' : 'true');
      if (!panel.hidden) refresh();
    });
    doc.addEventListener('click', function (e) {
      if (!panel.hidden && !panel.contains(e.target) && e.target !== btn) {
        panel.hidden = true; btn.setAttribute('aria-expanded', 'false');
      }
    });
    search.addEventListener('input', refresh);
    panel.addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-hist-close')) { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); return; }
      if (e.target.hasAttribute('data-hist-clear')) { write([]); refresh(); return; }
      if (e.target.hasAttribute('data-hist-export')) {
        var blob = new Blob([JSON.stringify(read(), null, 2)], { type: 'application/json' });
        var a = doc.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'xuyiheng-history.json';
        a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        return;
      }
      if (e.target.hasAttribute('data-hist-import')) { panel.querySelector('[data-hist-file]').click(); return; }
      var del = e.target.closest('[data-hist-del]');
      if (del) { var items = read(); items.splice(Number(del.getAttribute('data-hist-del')), 1); write(items); refresh(); }
    });
    panel.querySelector('[data-hist-file]').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      var self = this;
      f.text().then(function (text) {
        var arr = JSON.parse(text);
        if (!Array.isArray(arr)) throw new Error('bad format');
        var merged = arr.concat(read()).filter(function (it) {
          return it && typeof it.url === 'string' && typeof it.result === 'string' && it.url.indexOf('/') === 0;
        }).slice(0, LIMIT);
        write(merged); refresh();
      }).catch(function () {
        search.placeholder = T('导入失败：请选择本工具导出的 JSON', 'Import failed: choose an exported JSON');
      }).then(function () { self.value = ''; });
    });

    // 结果区发生变化时自动记录（节流 700ms，避免连续输入产生大量条目）
    var timer = null;
    function schedule() { clearTimeout(timer); timer = setTimeout(record, 700); }
    var box = doc.querySelector('.result-box');
    if (box) {
      var mo = new global.MutationObserver(schedule);
      mo.observe(box, { childList: true, subtree: true, characterData: true, attributes: true });
    }
    doc.addEventListener('click', function (e) {
      if (e.target.closest('button[type="submit"], .btn-primary')) schedule();
    });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
