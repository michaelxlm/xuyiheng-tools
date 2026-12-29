/* ==========================================================================
 * compare.js · 计算方案对比（零依赖，纯本地，最多 3 组）
 *   在带 .result-box 的工具页注入「存为对比方案」，保存输入摘要与结果摘要，
 *   在同页底部横向对比；敏感页豁免，不记录任何输入或结果。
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
  var KEY = 'xt_compare:' + slug;
  var SKIP = { file: 1, password: 1, submit: 1, button: 1, reset: 1, image: 1, hidden: 1, checkbox: 1, radio: 1 };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function read() { try { var v = JSON.parse(global.localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function write(v) { try { global.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function snapshot() {
    var vals = [];
    var els = doc.querySelectorAll('#main form input, #main form select, #main form textarea');
    Array.prototype.forEach.call(els, function (el) {
      if (!el.id || SKIP[(el.type || '').toLowerCase()] || el.getAttribute('data-no-state')) return;
      var v = String(el.value == null ? '' : el.value).trim();
      if (!v || v.length > 80) return;
      var lab = doc.querySelector('label[for="' + el.id + '"]');
      vals.push((lab ? lab.textContent.trim().replace(/[:：]$/, '') : el.id) + '=' + v);
    });
    var resultEl = doc.querySelector('.result-box .result-value');
    var result = resultEl ? resultEl.textContent.trim().replace(/\s+/g, ' ').slice(0, 120) : '';
    if (!result) {
      var rb = doc.querySelector('.result-box');
      result = rb ? rb.textContent.trim().replace(/\s+/g, ' ').slice(0, 120) : '';
    }
    return { at: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }), input: vals.slice(0, 8).join(' · '), result: result };
  }
  function render(items, panel) {
    if (!items.length) { panel.hidden = true; return; }
    panel.hidden = false;
    panel.innerHTML = '<div class="result-row"><div><div class="result-label">方案对比（本机保存，最多 3 组）</div></div>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-cmp-clear>清空</button></div>' +
      '<div class="cmp-grid">' + items.map(function (s, i) {
        return '<div class="cmp-card"><div class="cmp-head">方案 ' + String.fromCharCode(65 + i) + ' <small>' + esc(s.at) + '</small>' +
          '<button type="button" class="cmp-del" data-cmp-del="' + i + '" aria-label="删除方案 ' + (i + 1) + '">×</button></div>' +
          '<div class="cmp-result">' + esc(s.result || '（无结果）') + '</div>' +
          '<div class="cmp-input">' + esc(s.input || '（无输入摘要）') + '</div></div>';
      }).join('') + '</div>';
  }
  function boot() {
    var box = doc.querySelector('.result-box');
    var main = doc.querySelector('.main-inner');
    if (!box || !main) return;
    var panel = doc.createElement('section');
    panel.className = 'card cmp-panel';
    panel.hidden = true;
    var ad = doc.querySelector('.ad-slot');
    if (ad && ad.parentNode === main) main.insertBefore(panel, ad); else main.appendChild(panel);
    var btn = doc.createElement('button');
    btn.type = 'button'; btn.className = 'btn btn-secondary btn-sm'; btn.textContent = '存为对比方案';
    var row = box.querySelector('.btn-row');
    if (row) row.appendChild(btn); else box.appendChild(btn);
    var items = read();
    render(items, panel);
    btn.addEventListener('click', function () {
      var s = snapshot();
      if (!s.result) return;
      items.push(s); items = items.slice(-3); write(items); render(items, panel);
      var old = btn.textContent; btn.textContent = '已存入 ✓';
      setTimeout(function () { btn.textContent = old; }, 1500);
    });
    panel.addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-cmp-clear')) { items = []; write(items); render(items, panel); return; }
      var b = e.target.closest('[data-cmp-del]');
      if (b) { items.splice(Number(b.getAttribute('data-cmp-del')), 1); write(items); render(items, panel); }
    });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
