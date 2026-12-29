/* ==========================================================================
 * a11y.js · 无障碍偏好与个人默认参数（零依赖，纯本地）
 *   1) 头部「A」面板：字号（小/标准/大/特大）、高对比度、减少动效、记住默认参数
 *   2) 个人默认参数：用户主动开启后，记住非敏感工具页的表单输入，下次打开自动回填
 *   3) 所有偏好只存 localStorage，不上传；分享链接 #s= 优先于默认参数
 * ========================================================================== */
(function (global) {
  'use strict';
  var doc = global.document;
  if (!doc || !doc.documentElement) return;
  var html = doc.documentElement;
  var KEY = 'xt_a11y';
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
  var cfg = {};
  try { cfg = JSON.parse(global.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { cfg = {}; }

  function save() { try { global.localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
  function apply() {
    if (cfg.scale) html.setAttribute('data-font-scale', cfg.scale); else html.removeAttribute('data-font-scale');
    if (cfg.contrast) html.setAttribute('data-contrast', 'high'); else html.removeAttribute('data-contrast');
    if (cfg.reduce) html.setAttribute('data-reduce-motion', '1'); else html.removeAttribute('data-reduce-motion');
    if (cfg.remember) html.setAttribute('data-remember-defaults', '1'); else html.removeAttribute('data-remember-defaults');
  }
  apply();

  function panelMarkup() {
    return '<div id="a11y-panel" class="a11y-panel" hidden role="dialog" aria-label="显示与个人偏好">' +
      '<div class="a11y-title">显示与个人偏好</div>' +
      '<div class="a11y-row"><span>字号</span><div class="chips">' +
      ['sm', 'md', 'lg', 'xl'].map(function (s) {
        var labels = { sm: '小', md: '标准', lg: '大', xl: '特大' };
        return '<button type="button" class="chip a11y-scale" data-scale="' + s + '">' + labels[s] + '</button>';
      }).join('') + '</div></div>' +
      '<label class="a11y-row"><span>高对比度</span><input type="checkbox" id="a11y-contrast"></label>' +
      '<label class="a11y-row"><span>减少动效</span><input type="checkbox" id="a11y-reduce"></label>' +
      '<label class="a11y-row"><span>记住个人默认参数</span><input type="checkbox" id="a11y-remember"></label>' +
      '<p class="a11y-hint">偏好仅存本机浏览器；敏感工具永不记住输入。</p>' +
      '</div>';
  }

  function defaultsKey() { return 'xt_defaults:' + (doc.body.getAttribute('data-page') || ''); }
  function collectDefaults() {
    if (!cfg.remember || SENSITIVE[doc.body.getAttribute('data-page') || '']) return;
    var o = {};
    var els = doc.querySelectorAll('#main input:not([type=file]):not([type=password]):not([type=submit]):not([type=button]), #main select, #main textarea');
    Array.prototype.forEach.call(els, function (el) {
      if (!el.id || el.getAttribute('data-no-state') || el.readOnly || el.disabled) return;
      if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked) o[el.id] = '1'; }
      else if (String(el.value).length < 500) o[el.id] = el.value;
    });
    try { global.localStorage.setItem(defaultsKey(), JSON.stringify(o)); } catch (e) {}
  }
  function restoreDefaults() {
    if (!cfg.remember || String(global.location.hash || '').indexOf('#s=') === 0) return;
    if (SENSITIVE[doc.body.getAttribute('data-page') || '']) return;
    var o;
    try { o = JSON.parse(global.localStorage.getItem(defaultsKey()) || '{}'); } catch (e) { return; }
    if (!o || typeof o !== 'object') return;
    Object.keys(o).forEach(function (id) {
      var el = doc.getElementById(id);
      if (!el) return;
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = o[id] === '1';
      else el.value = o[id];
      try { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    });
  }

  function boot() {
    var actions = doc.querySelector('.header-actions');
    if (actions) {
      var btn = doc.createElement('button');
      btn.type = 'button'; btn.className = 'a11y-toggle'; btn.id = 'a11yToggle';
      btn.setAttribute('aria-label', '显示与个人偏好'); btn.setAttribute('aria-expanded', 'false');
      btn.textContent = 'A';
      actions.appendChild(btn);
      var panel = doc.createElement('div');
      panel.innerHTML = panelMarkup();
      doc.body.appendChild(panel.firstChild);
      var box = doc.getElementById('a11y-panel');
      function syncUI() {
        Array.prototype.forEach.call(box.querySelectorAll('.a11y-scale'), function (b) {
          b.classList.toggle('active', b.getAttribute('data-scale') === (cfg.scale || 'md'));
          b.setAttribute('aria-pressed', b.getAttribute('data-scale') === (cfg.scale || 'md') ? 'true' : 'false');
        });
        box.querySelector('#a11y-contrast').checked = !!cfg.contrast;
        box.querySelector('#a11y-reduce').checked = !!cfg.reduce;
        box.querySelector('#a11y-remember').checked = !!cfg.remember;
      }
      syncUI();
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        box.hidden = !box.hidden;
        btn.setAttribute('aria-expanded', box.hidden ? 'false' : 'true');
      });
      doc.addEventListener('click', function (e) {
        if (!box.hidden && !box.contains(e.target) && e.target !== btn) { box.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
      });
      box.addEventListener('click', function (e) {
        var b = e.target.closest('.a11y-scale');
        if (b) { cfg.scale = b.getAttribute('data-scale'); save(); apply(); syncUI(); }
      });
      [['a11y-contrast', 'contrast'], ['a11y-reduce', 'reduce'], ['a11y-remember', 'remember']].forEach(function (pair) {
        box.querySelector('#' + pair[0]).addEventListener('change', function () { cfg[pair[1]] = this.checked; save(); apply(); });
      });
    }
    restoreDefaults();
    var timer = null;
    doc.addEventListener('change', function () {
      if (!cfg.remember) return;
      clearTimeout(timer);
      timer = setTimeout(collectDefaults, 250);
    });
    doc.addEventListener('input', function () {
      if (!cfg.remember) return;
      clearTimeout(timer);
      timer = setTimeout(collectDefaults, 400);
    });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
