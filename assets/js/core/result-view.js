/* ==========================================================================
   result-view.js · 统一结果契约的浏览器渲染（仅 DOM，不理解工具业务）
   ========================================================================== */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.ToolCore = root.ToolCore || {};
    root.ToolCore.ResultView = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clear(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
    if (node.classList) {
      node.classList.remove('ui-state');
      node.removeAttribute('data-state');
    }
  }

  function textNode(value) {
    return String(value == null ? '' : value);
  }

  /* WO-375 数据区五态标记：与共享 ui-baseline.css 的 .ui-state[data-state] 契约对齐。
     幂等：仅增删 ui-state / data-state，不触碰调用方的文本、显隐与既有业务类。
     本站结果为同步计算，实际出现的态为 error（校验失败）/ empty（无明细），
     loading/offline 预留但不触发。 */
  var STATE_KINDS = { loading: 1, empty: 1, error: 1, offline: 1 };
  function markState(node, kind) {
    if (!node || !node.classList) return node;
    if (kind && STATE_KINDS[kind]) {
      node.classList.add('ui-state');
      node.setAttribute('data-state', kind);
    } else {
      node.classList.remove('ui-state');
      node.removeAttribute('data-state');
    }
    return node;
  }

  function renderDetails(list, details) {
    if (!list) return;
    clear(list);
    var rows = details || [];
    rows.forEach(function (item) {
      var row = document.createElement('div');
      row.className = 'result-detail-row';
      var dt = document.createElement('dt');
      var dd = document.createElement('dd');
      dt.textContent = textNode(item.label);
      dd.textContent = textNode(item.value) + (item.note ? ' ' + textNode(item.note) : '');
      row.appendChild(dt);
      row.appendChild(dd);
      list.appendChild(row);
    });
    markState(list, rows.length ? '' : 'empty');
  }

  function sourceText(source) {
    var s = source || {};
    var parts = [];
    if (s.name) parts.push(s.name);
    if (s.standard) parts.push(s.standard);
    if (s.version) parts.push('版本 ' + s.version);
    if (s.policyYear) parts.push(s.policyYear + ' 年');
    if (s.title) parts.push(s.title);
    if (s.jurisdiction) parts.push(s.jurisdiction);
    if (s.effectiveDate) parts.push('生效 ' + s.effectiveDate);
    var urls = Array.isArray(s.urls) ? s.urls : (Array.isArray(s.sources) ? s.sources.map(function (x) { return x.url; }) : []);
    urls.filter(Boolean).forEach(function (url) { parts.push(url); });
    return parts.join('；') || '本工具未声明外部政策来源';
  }

  function renderExplanation(host, result) {
    if (!host) return;
    clear(host);
    var r = result || {};
    var sections = [
      { title: '如何计算', text: r.formula || '本工具未提供公式说明' },
      { title: '数据依据', text: sourceText(r.source) },
      { title: '适用范围与误差', items: (r.assumptions || []).concat(r.limitations || []) },
    ];
    sections.forEach(function (section) {
      var details = document.createElement('details');
      details.className = 'result-explain';
      var summary = document.createElement('summary');
      summary.textContent = section.title;
      details.appendChild(summary);
      var body = document.createElement('div');
      if (section.items) {
        var list = document.createElement('ul');
        section.items.forEach(function (item) {
          var li = document.createElement('li');
          li.textContent = textNode(item);
          list.appendChild(li);
        });
        body.appendChild(list);
      } else {
        body.textContent = section.text;
      }
      details.appendChild(body);
      host.appendChild(details);
    });
  }

  function renderError(host, result) {
    if (!host) return;
    clear(host);
    var errors = result && Array.isArray(result.errors) ? result.errors : [];
    host.textContent = errors.join('；');
    var hasErr = errors.length > 0;
    host.hidden = !hasErr;
    markState(host, hasErr ? 'error' : '');
  }

  return {
    clear: clear,
    markState: markState,
    renderDetails: renderDetails,
    renderExplanation: renderExplanation,
    renderError: renderError,
    sourceText: sourceText,
  };
});
