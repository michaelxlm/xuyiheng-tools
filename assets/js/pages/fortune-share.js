/* fortune-share.js · WO-383 命理分享落地页（只读已存快照，不回显任何输入） */
(function () {
  'use strict';

  var TOOL_LABELS = {
    bazi: '八字排盘', ziwei: '紫微斗数', natal: '本命星盘',
    horoscope: '今日星座', zodiacMatch: '生肖配对', tarot: '塔罗',
  };

  function boot() {
    var params = new URLSearchParams(window.location.search || '');
    var tool = String(params.get('tool') || '');
    var id = String(params.get('id') || '');
    var loading = document.getElementById('fs-loading');
    var error = document.getElementById('fs-error');
    var result = document.getElementById('fs-result');
    if (!Object.prototype.hasOwnProperty.call(TOOL_LABELS, tool) || !/^[A-Za-z0-9_-]{43}$/.test(id)) {
      showError('分享链接无效。');
      return;
    }
    try {
      var card = document.createElement('link');
      card.rel = 'og:image';
      card.href = 'https://api.xuyiheng.com/api/v1/public/fortune/share/' + encodeURIComponent(id) + '.svg';
      document.head.appendChild(card);
    } catch (e) { /* OG 卡设置失败不影响正文 */ }
    window.FortuneAPI.loadShared(tool, id).then(function (data) {
      loading.hidden = true;
      var snapshot = data.result || {};
      document.getElementById('fs-title').textContent = TOOL_LABELS[tool] + ' · 分享结果';
      document.getElementById('fs-summary').textContent = data.summary || '';
      window.FortuneAPI.renderPlainGuide(document.getElementById('fs-guide'), snapshot.plainGuide);
      renderDetails(document.getElementById('fs-detail'), snapshot);
      result.hidden = false;
    }).catch(function (err) {
      showError(err && err.message ? err.message : '分享暂时无法读取，请稍后重试。');
    });

    function showError(message) {
      if (loading) loading.hidden = true;
      if (result) result.hidden = true;
      if (error) { error.textContent = message; error.hidden = false; }
    }
  }

  function renderDetails(host, snapshot) {
    if (!host) return;
    host.innerHTML = '';
    var text = snapshot.reading;
    if (typeof text === 'string' && text.trim()) {
      var p = document.createElement('p');
      p.textContent = text;
      host.appendChild(p);
    } else if (Array.isArray(text)) {
      var ul = document.createElement('ul');
      text.forEach(function (line) {
        var li = document.createElement('li');
        li.textContent = String(line);
        ul.appendChild(li);
      });
      host.appendChild(ul);
    }
    var tips = snapshot.tips || snapshot.doList || snapshot.actionSteps;
    if (Array.isArray(tips) && tips.length) {
      var h = document.createElement('h3');
      h.textContent = '行动建议';
      var list = document.createElement('ul');
      tips.forEach(function (tip) {
        var li = document.createElement('li');
        li.textContent = String(tip);
        list.appendChild(li);
      });
      host.appendChild(h);
      host.appendChild(list);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
