/* ==========================================================================
   fortune-api.js · 命理测算中台适配层（浏览器端零计算逻辑）
   --------------------------------------------------------------------------
   六款命理工具的计算内核统一放在 main-api：app/lib/fortune-engine.js。
   本文件只做四件事：提供展示用静态字表、发请求、管理按钮 loading 态、排版白话导读。
   Web 默认不留痕；只有页面显式勾选同意并传 retain: true 时才写入 fortune_readings。

   依赖：http-api.min.js（window.API），由 prerender 先行注入。
   ========================================================================== */

(function (global) {
  'use strict';

  var GAN = [ '甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸' ];
  var ZHI = [ '子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥' ];
  var WUXING = [ '金', '木', '水', '火', '土' ];
  var SIGNS = [ '白羊', '金牛', '双子', '巨蟹', '狮子', '处女', '天秤', '天蝎', '射手', '摩羯', '水瓶', '双鱼' ];
  var ANIMALS = [ '鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪' ];

  /** 今日日期 YYYY-MM-DD（仅用于表单预填，不参与命理计算） */
  function today() {
    var t = new Date();
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  }

  /** 把日期输入框预填为今天 */
  function fillToday(input) { if (input) input.value = today(); }

  /**
   * 生肖快捷选择对应的最近年份（仅做公历年份映射，命理关系仍由中台计算）。
   * @param {String} animal - 十二生肖中文名
   * @return {Number} 不晚于今年的最近同名生肖年份
   */
  function recentYear(animal) {
    var idx = ANIMALS.indexOf(animal);
    if (idx < 0) return new Date().getFullYear();
    var y = new Date().getFullYear();
    while ((((y - 4) % 12) + 12) % 12 !== idx) y--;
    return Math.max(1900, y);
  }

  /**
   * 调用中台测算。
   * @param {String} tool - bazi / ziwei / natal / horoscope / zodiacMatch / tarot
   * @param {Object} input - 该工具参数
   * @return {Promise<Object>} 服务端信封的 data（含 id / tool / input / result / summary / generatedAt）
   */
  function calculate(tool, input) {
    var API = global.API;
    if (!API || typeof API.post !== 'function') {
      return Promise.reject(new Error('接口组件未加载，请稍后重试'));
    }
    return API.post(API.endpoints.fortuneCalculate, { tool: tool, input: input || {} }).then(function (res) {
      if (!res || String(res.code) !== '0') {
        throw new Error((res && (res.msg || res.message)) || '测算失败，请稍后重试');
      }
      return res.data || {};
    });
  }

  /**
   * 带按钮 loading 的测算（页面 submit 统一走这里）。
   * @param {HTMLElement} btn - 触发按钮，可为 null
   * @param {String} tool - 工具标识
   * @param {Object} input - 参数
   * @return {Promise<Object>} result 对象（服务端 result 字段）
   */
  function run(btn, tool, input) {
    var label = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '计算中…'; }
    function restore() {
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
    return calculate(tool, input).then(function (payload) {
      restore();
      return payload.result || payload;
    }, function (err) {
      restore();
      throw err;
    });
  }

  /**
   * 渲染中台返回的白话导读；只负责安全排版，不生成或改写命理结论。
   * @param {HTMLElement} el - 页面结果区中的导读容器
   * @param {Object} guide - result.plainGuide
   */
  function renderPlainGuide(el, guide) {
    if (!el) return;
    if (!guide || !guide.title || !guide.intro) {
      el.innerHTML = '';
      el.hidden = true;
      return;
    }
    function esc(value) {
      return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    var highlights = Array.isArray(guide.highlights) ? guide.highlights : [];
    var terms = Array.isArray(guide.terms) ? guide.terms : [];
    var readingOrder = Array.isArray(guide.readingOrder) ? guide.readingOrder : [];
    var reminders = Array.isArray(guide.reminders) ? guide.reminders : [];
    var html = '<section class="ft-plain-guide" aria-label="白话结果导读">' +
      '<div class="ft-plain-head"><span class="ft-tag">先看这里</span><h2>' + esc(guide.title) + '</h2><p>' + esc(guide.intro) + '</p></div>';
    if (highlights.length) {
      html += '<div class="ft-plain-highlights">' + highlights.map(function (item) {
        return '<article class="ft-plain-card"><h3>' + esc(item.label) + '</h3><p>' + esc(item.text) + '</p></article>';
      }).join('') + '</div>';
    }
    if (readingOrder.length) {
      html += '<div class="ft-plain-block"><h3>建议阅读顺序</h3><ol class="ft-plain-steps">' + readingOrder.map(function (item) {
        return '<li>' + esc(item) + '</li>';
      }).join('') + '</ol></div>';
    }
    if (terms.length) {
      html += '<div class="ft-plain-block"><h3>术语不用背，看懂就行</h3><dl class="ft-plain-terms">' + terms.map(function (item) {
        return '<div><dt>' + esc(item.term) + '</dt><dd>' + esc(item.text) + '</dd></div>';
      }).join('') + '</dl></div>';
    }
    if (reminders.length) {
      html += '<aside class="ft-plain-reminders"><strong>读之前记住</strong><ul>' + reminders.map(function (item) {
        return '<li>' + esc(item) + '</li>';
      }).join('') + '</ul></aside>';
    }
    html += '</section>';
    el.innerHTML = html;
    el.hidden = false;
  }

  var SHARE_ID_PATTERN = /^[A-Za-z0-9_-]{43}$/;
  var SHARE_TOOLS = [ 'bazi', 'ziwei', 'natal', 'horoscope', 'zodiacMatch', 'tarot' ];

  /** WO-383：分享落地页 URL；只接受服务端签发的 43 位分享 ID。 */
  function shareUrl(tool, shareId) {
    if (SHARE_TOOLS.indexOf(tool) < 0 || !SHARE_ID_PATTERN.test(String(shareId || ''))) return '';
    return '/fortune/share.html?tool=' + encodeURIComponent(tool) + '&id=' + encodeURIComponent(shareId);
  }

  /** WO-383：服务端 SVG OG 卡 URL（1200×630，按工具色板渲染，不含原始输入）。 */
  function shareCardUrl(tool, shareId) {
    if (SHARE_TOOLS.indexOf(tool) < 0 || !SHARE_ID_PATTERN.test(String(shareId || ''))) return '';
    return 'https://api.xuyiheng.com/api/v1/public/fortune/share/' + encodeURIComponent(shareId) + '.svg';
  }

  /** WO-383：读取已存分享快照；只读、不重算，过期返回失败。 */
  function loadShared(tool, shareId) {
    var url = shareUrl(tool, shareId);
    var API = global.API;
    if (!url || !API || typeof API.get !== 'function') return Promise.reject(new Error('分享链接无效或接口未加载'));
    return API.get(API.endpoints.fortuneSharedTarot + encodeURIComponent(shareId)).then(function (res) {
      if (!res || String(res.code) !== '0' || !res.data) throw new Error('分享已过期、已删除或不存在');
      if (res.data.tool && res.data.tool !== tool) throw new Error('分享工具与链接不匹配');
      return res.data;
    });
  }

  /**
   * WO-383：为五款命理工具挂接通用分享链接。
   * 不改动各工具页的业务控制器：包装一次 API.post，识别 calculate 响应里的 shareId，
   * 把只读分享链接写入页面中的 [data-fortune-share] 容器。只在留痕响应出现 shareId 时展示。
   */
  function attachFortuneShare(tool, hostId) {
    var API = global.API;
    var host = document.getElementById(hostId || 'fortune-share');
    if (!API || typeof API.post !== 'function' || !host || SHARE_TOOLS.indexOf(tool) < 0) return;
    if (API.__fortuneShareWrapped) return;
    var originalPost = API.post;
    API.post = function (endpoint) {
      var args = Array.prototype.slice.call(arguments);
      return originalPost.apply(API, args).then(function (response) {
        try {
          var path = String(endpoint || '');
          var data = response && response.data;
          var responseTool = data && data.tool;
          if (path.indexOf('/fortune/calculate') >= 0 && response && String(response.code) === '0'
            && SHARE_TOOLS.indexOf(responseTool) >= 0 && data.shareId) {
            var url = shareUrl(responseTool, data.shareId);
            if (url) {
              host.hidden = false;
              host.innerHTML = '';
              var label = document.createElement('span');
              label.className = 'text-sm';
              label.textContent = '分享链接（24 小时内有效，不含出生信息与问题）：';
              var link = document.createElement('a');
              link.href = url;
              link.textContent = url;
              link.setAttribute('data-track', 'next_step_click');
              link.setAttribute('data-track-props', JSON.stringify({ tool: responseTool, step: 'fortune_share' }));
              host.appendChild(label);
              host.appendChild(link);
            }
          }
        } catch (error) { /* 分享链接展示失败不影响结果渲染 */ }
        return response;
      });
    };
    API.__fortuneShareWrapped = true;
  }

  // 页面路径 → 工具标识；自动挂接通用分享卡容器，避免五套页面控制器各自重复接线。
  var PAGE_TOOLS = {
    'fortune/bazi.html': 'bazi',
    'fortune/ziwei.html': 'ziwei',
    'fortune/natal.html': 'natal',
    'fortune/horoscope.html': 'horoscope',
    'fortune/zodiac-match.html': 'zodiacMatch',
  };
  function autoAttachShare() {
    var path = global.location && global.location.pathname ? global.location.pathname.replace(/^\/+/, '') : '';
    var tool = PAGE_TOOLS[path];
    if (tool) attachFortuneShare(tool, 'fortune-share');
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoAttachShare);
    else autoAttachShare();
  }

  global.FortuneAPI = {
    calculate: calculate,
    attachFortuneShare: attachFortuneShare,
    shareUrl: shareUrl,
    shareCardUrl: shareCardUrl,
    loadShared: loadShared,
    SHARE_TOOLS: SHARE_TOOLS,
    renderPlainGuide: renderPlainGuide,
    run: run,
    GAN: GAN,
    ZHI: ZHI,
    WUXING: WUXING,
    SIGNS: SIGNS,
    ANIMALS: ANIMALS,
    today: today,
    fillToday: fillToday,
    recentYear: recentYear,
    bazi: function (input) { return calculate('bazi', input); },
    ziwei: function (input) { return calculate('ziwei', input); },
    natal: function (input) { return calculate('natal', input); },
    horoscope: function (input) { return calculate('horoscope', input); },
    zodiacMatch: function (input) { return calculate('zodiacMatch', input); },
    tarot: function (input) { return calculate('tarot', input); }
  };
})(window);
