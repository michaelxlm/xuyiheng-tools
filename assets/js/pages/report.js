/* report.js · 工具热度月报（上一自然月访问榜，只读公开聚合端点，不含访客明细） */
(function () {
  'use strict';

  var API = 'https://api.xuyiheng.com/api/v1/public/report/site-rank/xuyiheng-tools';

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function showState(name) {
    ['loading', 'error', 'empty', 'table'].forEach(function (key) {
      var el = document.getElementById('state-' + key);
      if (el) el.hidden = key !== name;
    });
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function deltaCell(item) {
    if (item.deltaPct === null || item.deltaPct === undefined) {
      return '<span class="rp-sr-only">新增</span>新增';
    }
    var v = Number(item.deltaPct);
    var cls = v >= 0 ? 'delta-up' : 'delta-down';
    var sign = v >= 0 ? '+' : '';
    return '<span class="' + cls + '">' + sign + v.toFixed(1) + '%</span>';
  }

  function render(data) {
    setText('rp-window', (data.month || '') + ' vs ' + (data.prevMonth || ''));
    setText('rp-pv', (data.totalPv || 0).toLocaleString('zh-CN'));
    setText('rp-count', String(data.pageCount || 0));
    if (data.note) setText('rp-note', data.note);

    var items = Array.isArray(data.items) ? data.items : [];
    if (!items.length) {
      showState('empty');
      return;
    }

    var body = document.getElementById('rp-body');
    if (!body) { showState('error'); return; }
    var rows = items.map(function (it, i) {
      return '<tr>' +
        '<td class="num">' + (i + 1) + '</td>' +
        '<td class="rp-path">' + escapeHtml(it.page) + '</td>' +
        '<td class="num">' + Number(it.pv || 0).toLocaleString('zh-CN') + '</td>' +
        '<td class="num">' + Number(it.uv || 0).toLocaleString('zh-CN') + '</td>' +
        '<td class="num">' + deltaCell(it) + '</td>' +
        '</tr>';
    }).join('');
    body.innerHTML = rows;
    showState('table');
  }

  function boot() {
    showState('loading');
    var xhr = new XMLHttpRequest();
    xhr.open('GET', API, true);
    xhr.timeout = 15000;
    xhr.onload = function () {
      var resp = null;
      try { resp = JSON.parse(xhr.responseText); } catch (e) { resp = null; }
      if (xhr.status >= 200 && xhr.status < 300 && resp && resp.code === 0 && resp.data) {
        render(resp.data);
      } else {
        showState('error');
      }
    };
    xhr.onerror = function () { showState('error'); };
    xhr.ontimeout = function () { showState('error'); };
    xhr.send();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
