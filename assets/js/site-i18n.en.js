/* ==========================================================================
 * site-i18n.en.js · 英文版运行期文案兜底（仅 /en/ 页面加载）
 *   1) 构建期已按 data/i18n/en-phrases/*.json 把静态文案与模板内 JS 字面量译成英文；
 *   2) 本脚本用同一词典翻译运行期动态生成的节点（结果、错误、偏好/历史面板等）；
 *   3) 只改文本节点与 placeholder/title/aria-label/alt，绝不改写用户输入值。
 * ========================================================================== */
(function (global) {
  'use strict';
  var doc = global.document;
  if (!doc || doc.documentElement.lang !== 'en') return;
  var dict = global.__EN_PHRASES__ || {};
  var exact = Object.assign({}, dict, global.__EN_EXACT__ || {});
  var reserved = global.__EN_RESERVED__ || Object.keys(exact);
  var keys = Object.keys(dict).filter(function (k) {
    return k.length > 1 && !reserved.some(function (r) { return r !== k && r.indexOf(k) !== -1; });
  }).sort(function (a, b) { return b.length - a.length; });
  if (!keys.length && !Object.keys(exact).length) return;
  var longExact = Object.keys(exact).filter(function (k) { return k.length >= 20; })
    .sort(function (a, b) { return b.length - a.length; });
  var CJK = /[\u4e00-\u9fff]/;
  var SKIP_TAG = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, TEXTAREA: 1 };
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  var done = new WeakSet();

  function translate(s) {
    if (!s || !CJK.test(s)) return s;
    var t = s.trim();
    if (Object.prototype.hasOwnProperty.call(exact, t)) return s.replace(t, exact[t]);
    var out = s;
    for (var l = 0; l < longExact.length; l++) {
      if (out.indexOf(longExact[l]) !== -1) out = out.split(longExact[l]).join(exact[longExact[l]]);
    }
    for (var i = 0; i < keys.length; i++) {
      if (out.indexOf(keys[i]) !== -1) out = out.split(keys[i]).join(dict[keys[i]]);
    }
    return out;
  }
  function walk(root) {
    if (!root || done.has(root)) return;
    done.add(root);
    var tree = doc.createTreeWalker(root, global.NodeFilter.SHOW_TEXT | global.NodeFilter.SHOW_ELEMENT);
    var cur;
    while ((cur = tree.nextNode())) {
      if (cur.nodeType === 3) {
        if (!CJK.test(cur.nodeValue)) continue;
        var p = cur.parentNode;
        if (p && (SKIP_TAG[p.nodeName] || p.closest('.en-banner, .lang-toggle, [data-en-skip]'))) continue;
        var next = translate(cur.nodeValue);
        if (next !== cur.nodeValue) cur.nodeValue = next;
      } else if (cur.nodeType === 1 && !SKIP_TAG[cur.nodeName]) {
        for (var a = 0; a < ATTRS.length; a++) {
          var name = ATTRS[a], val = cur.getAttribute(name);
          if (val && CJK.test(val)) {
            var nv = translate(val);
            if (nv !== val) cur.setAttribute(name, nv);
          }
        }
      }
    }
  }

  function boot() {
    walk(doc.body);
    if (!global.MutationObserver) return;
    var timer = null;
    var mo = new global.MutationObserver(function (records) {
      clearTimeout(timer);
      timer = setTimeout(function () {
        mo.disconnect();
        for (var i = 0; i < records.length; i++) {
          var r = records[i];
          if (r.addedNodes.length) {
            for (var j = 0; j < r.addedNodes.length; j++) {
              var n = r.addedNodes[j];
              if (n.nodeType === 1) walk(n);
              else if (n.nodeType === 3 && CJK.test(n.nodeValue)) {
                var np = n.parentNode;
                if (np && !SKIP_TAG[np.nodeName] && !np.closest('.en-banner, .lang-toggle, [data-en-skip]')) {
                  var nnv = translate(n.nodeValue);
                  if (nnv !== n.nodeValue) n.nodeValue = nnv;
                }
              }
            }
          }
          if (r.type === 'characterData' && r.target.nodeType === 3) {
            var p = r.target.parentNode;
            if (p && !SKIP_TAG[p.nodeName] && !p.closest('.en-banner, .lang-toggle, [data-en-skip]')) {
              var nv = translate(r.target.nodeValue);
              if (nv !== r.target.nodeValue) r.target.nodeValue = nv;
            }
          }
        }
        mo.observe(doc.body, { childList: true, subtree: true, characterData: true });
      }, 60);
    });
    mo.observe(doc.body, { childList: true, subtree: true, characterData: true });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
