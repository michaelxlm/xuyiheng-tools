/* report.js · 工具热度月报（上一自然月访问榜，只读公开聚合端点，不含访客明细） */
(function () {
  'use strict';

  var API = 'https://api.xuyiheng.com/api/v1/public/report/site-rank/xuyiheng-tools';
  // page 为 data-page 逻辑标识而非 URL：仅对一一对应静态页的标识生成真实链接，
  // 错误页展示纯文本，避免拼出 404 链接。
  var PAGE_URLS = {
    'about': '/about.html', 'calculator-baby-name': '/calculator/baby-name.html', 'calculator-body-fat': '/calculator/body-fat.html',
    'calculator-date-calc': '/calculator/date-calc.html', 'calculator-decoration': '/calculator/decoration.html', 'calculator-discount': '/calculator/discount.html',
    'calculator-due-date': '/calculator/due-date.html', 'calculator-fuel-cost': '/calculator/fuel-cost.html', 'calculator-height-predict': '/calculator/height-predict.html',
    'calculator-ip-query': '/calculator/ip-query.html', 'calculator-overtime': '/calculator/overtime.html', 'calculator-pace': '/calculator/pace.html',
    'calculator-pension': '/calculator/pension.html', 'calculator-percentage': '/calculator/percentage.html', 'calculator-pet-age': '/calculator/pet-age.html',
    'calculator-prepay': '/calculator/prepay.html', 'calculator-scientific': '/calculator/scientific.html', 'calculator-secret-message': '/calculator/secret-message.html',
    'calculator-size': '/calculator/size.html', 'calculator-social-insurance': '/calculator/social-insurance.html', 'calculator-tax': '/calculator/tax.html',
    'calculator-timezone': '/calculator/timezone.html', 'calculator-unit': '/calculator/unit.html', 'calculator-word-count': '/calculator/word-count.html',
    'calendar': '/calendar.html', 'calendar-countdown': '/calendar/countdown.html', 'calendar-daily-guide': '/calendar/daily-guide.html',
    'calendar-solar-term': '/calendar/solar-term.html', 'combo-buy-car': '/combo/buy-car.html', 'combo-buy-house': '/combo/buy-house.html',
    'combo-color-lab': '/combo/color-lab.html', 'combo-finance-toolkit': '/combo/finance-toolkit.html', 'combo-fun-test': '/combo/fun-test.html',
    'combo-health-check': '/combo/health-check.html', 'combo-index': '/combo/index.html', 'combo-life-plan': '/combo/life-plan.html',
    'discover': '/discover.html', 'embed': '/embed.html', 'fortune-bazi': '/fortune/bazi.html',
    'fortune-horoscope': '/fortune/horoscope.html', 'fortune-natal': '/fortune/natal.html', 'fortune-share': '/fortune/share.html',
    'fortune-tarot': '/fortune/tarot.html', 'fortune-ziwei': '/fortune/ziwei.html', 'fortune-zodiac-match': '/fortune/zodiac-match.html',
    'home': '/', 'lotto': '/lotto.html', 'mcp-guide': '/mcp-guide.html',
    'privacy': '/privacy.html', 'probability': '/probability.html', 'random': '/random.html',
    'report': '/report.html', 'search': '/search.html', 'tool-air-quality': '/tool/air-quality.html',
    'tool-idiom': '/tool/idiom.html', 'tool-polyphone': '/tool/polyphone.html', 'tools': '/tools.html',
    'vision': '/vision.html'
  };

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
      var key = String(it.page || '');
      var href = Object.prototype.hasOwnProperty.call(PAGE_URLS, key) ? PAGE_URLS[key] : null;
      return '<tr>' +
        '<td class="num">' + (i + 1) + '</td>' +
        '<td class="rp-path">' + (href
          ? '<a href="' + escapeHtml(href) + '">' + escapeHtml(href) + '</a>'
          : escapeHtml(key || '—')) + '</td>' +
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
