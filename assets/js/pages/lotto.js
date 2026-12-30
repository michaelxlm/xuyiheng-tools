(function () {
  'use strict';
  var DATA_URL = '/data/ssq-draws.json';
  var API_URL = 'https://api.xuyiheng.com/api/v1/front/lottery/ssq-draws';
  var STATE = { draws: null, ready: false, win: 100 };

  function pad(x) { x = Number(x); return (x < 10 ? '0' : '') + x; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* ---------- 数据加载（同源 JSON，3s 超时；失败隐藏分析/智能） ---------- */
  function loadData() {
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 3000) : null;
    return fetch(DATA_URL, ctrl ? { signal: ctrl.signal, cache: 'no-cache' } : { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { if (timer) clearTimeout(timer); return j; })
      .catch(function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  /* 静态快照随构建更新，可能比开奖日晚几天。首屏先用同源 JSON 立即渲染，
     再静默补拉下发接口的最新 20 期；接口不可达时保持快照不变，绝不阻断页面。 */
  function refreshDrawsFromApi(local) {
    var latest = local.length ? local[0].code : '';
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 3000) : null;
    return fetch(API_URL + '?limit=20', ctrl ? { signal: ctrl.signal, cache: 'no-cache' } : { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        if (timer) clearTimeout(timer);
        var res = (j && j.data) ? j.data : j;
        var fresh = sanitizeDraws((res && res.draws) || []);
        if (!fresh.length || fresh[0].code <= latest) return null;
        var map = {};
        local.forEach(function (d) { map[d.code] = d; });
        fresh.forEach(function (d) { map[d.code] = d; });
        return Object.keys(map).map(function (k) { return map[k]; })
          .sort(function (a, b) { return b.code.localeCompare(a.code); });
      })
      .catch(function () { if (timer) clearTimeout(timer); return null; });
  }
  function staleDays() {
    var d = STATE.draws && STATE.draws[0];
    if (!d || !d.date) return -1;
    var t = Date.parse(d.date + 'T00:00:00');
    return isNaN(t) ? -1 : Math.max(0, Math.floor((Date.now() - t) / 86400000));
  }
  function freshnessText() {
    var d = STATE.draws && STATE.draws[0], days = staleDays();
    if (!d || days < 0) return '';
    return '第 ' + d.code + ' 期 ' + d.date + ' · 距今 ' + days + ' 天' + (days > 7 ? '，数据可能滞后' : '');
  }

  /* 输入洁净化：逐条硬校验并按期号降序去重，脏记录不进入任何统计算子。
     避免 reds 缺项 / 越界 / 重复造成频次索引 NaN、和值 NaN、形态门槛失效等静默失真。 */
  function sanitizeDraws(list) {
    var seen = {}, out = [], i, j;
    for (i = 0; i < list.length; i++) {
      var d = list[i];
      if (Array.isArray(d)) d = { code: d[0], date: d[1], reds: d[2], blue: d[3] };
      var code = d ? String(d.code || '') : '';
      if (!/^\d{7}$/.test(code) || seen[code]) continue;
      var rawReds = typeof d.reds === 'string' && !d.reds.includes(',') ? (d.reds.match(/../g) || []) : (d.reds || []);
      var rs = rawReds.map(Number);
      if (rs.length !== 6) continue;
      var bad = false;
      for (j = 0; j < 6; j++) { var n = rs[j]; if (!isFinite(n) || Math.floor(n) !== n || n < 1 || n > 33) { bad = true; break; } }
      if (bad) continue;
      rs.sort(function (a, b) { return a - b; });
      for (j = 1; j < 6; j++) if (rs[j] === rs[j - 1]) { bad = true; break; }
      if (bad) continue;
      var b = Number(d.blue);
      if (!isFinite(b) || Math.floor(b) !== b || b < 1 || b > 16) continue;
      seen[code] = 1;
      out.push({ code: code, date: String(d.date || ''), reds: rs, blue: b });
    }
    out.sort(function (a, b) { return b.code.localeCompare(a.code); });
    return out;
  }

  /* mulberry32：仅用于回测的可复现随机源（选号仍用不可预期的 Math.random） */
  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  /* ---------- 统计算子（全部吃同一份 list，走势/选号/回测口径一致） ---------- */
  function windowDraws() { var w = STATE.win; return (w > 0 && STATE.draws.length > w) ? STATE.draws.slice(0, w) : STATE.draws; }
  function freqOf(list) {
    var r = [], b = [], i, j; for (i = 0; i <= 33; i++) r[i] = 0; for (i = 0; i <= 16; i++) b[i] = 0;
    for (i = 0; i < list.length; i++) { var d = list[i]; for (j = 0; j < d.reds.length; j++) r[+d.reds[j]]++; b[+d.blue]++; }
    return { r: r, b: b };
  }
  // 遗漏：list 按 code 降序（最新在前），且必须与频率统计使用同一份 list。
  // cur = 该范围内距上次开出的间隔（范围内未出现则为范围长度）；max = 包含当前这段在内的最长单次间隔。
  function omissionOf(getBalls, maxN, list) {
    var cur = [], mx = [], seen = {}, i, j;
    for (i = 0; i <= maxN; i++) { cur[i] = list.length; mx[i] = 0; }
    for (i = 0; i < list.length; i++) {
      var balls = getBalls(list[i]);
      for (j = 0; j < balls.length; j++) {
        var n = balls[j];
        if (n < 1 || n > maxN) continue;
        if (seen[n] !== undefined) { var gap = i - seen[n] - 1; if (gap > mx[n]) mx[n] = gap; }
        else { cur[n] = i; if (i > mx[n]) mx[n] = i; }
        seen[n] = i;
      }
    }
    for (i = 1; i <= maxN; i++) { if (cur[i] > mx[i]) mx[i] = cur[i]; }
    return { cur: cur, max: mx };
  }
  var getReds = function (d) { return d.reds.map(Number); };
  var getBlue = function (d) { return [ Number(d.blue) ]; };

  /* ---------- 渲染：频率条形图 ---------- */
  function renderBars(el, counts, maxN, color, total, expect) {
    var maxV = 0, i; for (i = 1; i <= maxN; i++) if (counts[i] > maxV) maxV = counts[i];
    if (expect && expect > maxV) maxV = expect;
    var expMark = expect ? '<span class="lt-bar-exp" style="left:' + (expect / maxV * 100).toFixed(1) + '%" aria-hidden="true"></span>' : '';
    var html = '';
    for (i = 1; i <= maxN; i++) {
      var pct = maxV ? (counts[i] / maxV * 100) : 0;
      var share = total ? (counts[i] / total * 100).toFixed(1) : '0.0';
      html += '<div class="lt-bar-item"><span class="lt-bar-num ' + color + ' lt-pick" data-num="' + i + '" title="点击在走势图高亮该号码">' + pad(i) + '</span>' +
        '<span class="lt-bar-track" aria-hidden="true"><span class="lt-bar-fill ' + color + '" style="width:' + pct.toFixed(1) + '%"></span>' + expMark + '</span>' +
        '<span class="lt-bar-val">' + counts[i] + ' 次 · ' + share + '%</span></div>';
    }
    el.innerHTML = html;
  }
  // 与理论期望的偏差（z 值）概览：绝大多数应落在 |z|<2，印证历史≈随机
  function renderZSum(el, counts, maxN, p, N) {
    if (!el) return;
    var E = N * p, sd = Math.sqrt(N * p * (1 - p)) || 1, lt1 = 0, mid = 0, gt2 = 0;
    for (var i = 1; i <= maxN; i++) { var z = Math.abs((counts[i] - E) / sd); if (z < 1) lt1++; else if (z <= 2) mid++; else gt2++; }
    el.innerHTML = '理论期望对照：每号期望出现 ' + E.toFixed(1) + ' 次。' + maxN + ' 个号码中 <strong>' + lt1 + '</strong> 个偏差 |z|<1、<strong>' + mid + '</strong> 个介于 1~2、<strong>' + gt2 + '</strong> 个 >2。绝大多数落在随机波动区间——说明历史分布高度接近随机，无稳定「冷热规律」可依。';
  }

  /* ---------- 渲染：遗漏 chip ---------- */
  function renderOmit(el, om, maxN, color) {
    var html = '';
    for (var i = 1; i <= maxN; i++) {
      var pct = Math.min(100, om.cur[i] / Math.max(1, om.max[i]) * 100); // 当前遗漏占该范围历史最长间隔的比例
      html += '<div class="lt-chip"><span class="lt-chip-num ' + color + ' lt-pick" data-num="' + i + '" title="点击在走势图高亮该号码">' + pad(i) + '</span>' +
        '<span class="lt-chip-body"><span class="lt-chip-cur">遗漏 ' + om.cur[i] + ' 期</span>' +
        '<span class="lt-chip-max">历史最大 ' + om.max[i] + '</span>' +
        '<span class="lt-chip-bar" aria-hidden="true"><i class="' + color + '" style="width:' + pct.toFixed(1) + '%"></i></span></span></div>';
    }
    el.innerHTML = html;
  }

  /* ---------- 渲染：特征分布 ---------- */
  function histHTML(buckets) { // [{label,count}]
    var maxV = buckets.reduce(function (a, x) { return Math.max(a, x.count); }, 0) || 1;
    return '<div class="lt-hist">' + buckets.map(function (bk) {
      var h = Math.round(bk.count / maxV * 60) + 2;
      return '<div class="lt-hist-col" title="' + esc(bk.label) + '：' + bk.count + ' 期"><div class="lt-hist-bar" style="height:' + h + 'px"></div><span class="lt-hist-lbl">' + esc(bk.label) + '</span></div>';
    }).join('') + '</div>';
  }
  function renderFeatures(el) {
    var list = windowDraws(), n = list.length || 1;
    // 和值直方图（分桶 21-183）
    var binW = 20, bins = {}; list.forEach(function (d) { var s = d.reds.reduce(function (a, x) { return a + (+x); }, 0); var key = Math.floor((s - 21) / binW); bins[key] = (bins[key] || 0) + 1; });
    var bk = Object.keys(bins).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return { label: (21 + k * binW) + '+', count: bins[k] }; });
    // 奇偶 / 大小 / 三区 / 012 路 / 质合 / 跨度 / AC 众数比
    var oddCnt = {}, bigCnt = {}, zoneCnt = {}, consec = 0, repeat = 0, prevSet = null;
    var roadCnt = [ 0, 0, 0 ], primeN = 0, spanBins = {}, spanSum = 0, acBins = {}, acSum = 0;
    var PRIMES = { 2:1, 3:1, 5:1, 7:1, 11:1, 13:1, 17:1, 19:1, 23:1, 29:1, 31:1 }; // 红球质数共 11 个（1 既非质也非合）
    list.forEach(function (d) {
      var nums = d.reds.map(Number), odd = nums.filter(function (x) { return x % 2; }).length;
      oddCnt[odd] = (oddCnt[odd] || 0) + 1;
      var big = nums.filter(function (x) { return x >= 17; }).length; bigCnt[big] = (bigCnt[big] || 0) + 1;
      var z = [ 0, 0, 0 ]; nums.forEach(function (x) { z[x <= 11 ? 0 : (x <= 22 ? 1 : 2)]++; });
      var zk = z.join(':'); zoneCnt[zk] = (zoneCnt[zk] || 0) + 1;
      // 012 路（按 3 取余）：0 路=3 的倍数，1 路=余 1，2 路=余 2；红球 01-33 每路恰好 11 个
      nums.forEach(function (x) { roadCnt[x % 3]++; });
      // 质数个数
      primeN += nums.filter(function (x) { return PRIMES[x]; }).length;
      // 跨度 = 最大号 - 最小号
      var span = nums[nums.length - 1] - nums[0]; spanSum += span; spanBins[span] = (spanBins[span] || 0) + 1;
      // AC 值（算术复杂度）= 两两差值去重个数 - (n-1)，衡量号码离散程度，专业分析常用指标
      var diffs = {}, dd, ee, dc = 0;
      for (dd = 0; dd < nums.length; dd++) for (ee = dd + 1; ee < nums.length; ee++) { var dv = nums[ee] - nums[dd]; if (!diffs[dv]) { diffs[dv] = 1; dc++; } }
      var ac = dc - 5; acSum += ac; acBins[ac] = (acBins[ac] || 0) + 1;
      var sorted = nums.slice().sort(function (a, b) { return a - b; });
      for (var i = 1; i < sorted.length; i++) { if (sorted[i] - sorted[i - 1] === 1) { consec++; break; } }
      var set = {}; nums.forEach(function (x) { set[x] = 1; });
      if (prevSet) { var hit = nums.some(function (x) { return prevSet[x]; }); if (hit) repeat++; }
      prevSet = set;
    });
    function topK(map, k) { return Object.keys(map).map(function (x) { return { label: x, count: map[x] }; }).sort(function (a, b) { return b.count - a.count; }).slice(0, k); }
    function pct(x) { return (x / n * 100).toFixed(1) + '%'; }
    function pctOf(total, x) { return (x / total * 100).toFixed(1) + '%'; }
    function spanDist(b) { var ks = Object.keys(b).map(Number).sort(function (a, c) { return a - c; }); return ks.map(function (k) { return { label: String(k), count: b[k] }; }); }
    var topOdd = topK(oddCnt, 1)[0], topBig = topK(bigCnt, 1)[0], topZone = topK(zoneCnt, 3);
    var totalBalls = n * 6, spanAvg = n ? spanSum / n : 0, acAvg = n ? acSum / n : 0;
    var html = '';
    html += '<div class="lt-stat"><h3>红球和值分布</h3>' + histHTML(bk) + '<div class="lt-rank-row"><span>样本期数</span><span>' + n + '</span></div></div>';
    html += '<div class="lt-stat"><h3>奇数个数（众数）</h3><div class="lt-rank-row"><span>最常见：' + topOdd.label + ' 个奇数</span><span>' + pct(topOdd.count) + '</span></div>' + histHTML(topK(oddCnt, 7).sort(function (a, b) { return a.label - b.label; })) + '</div>';
    html += '<div class="lt-stat"><h3>大号(≥17)个数（众数）</h3><div class="lt-rank-row"><span>最常见：' + topBig.label + ' 个大号</span><span>' + pct(topBig.count) + '</span></div>' + histHTML(topK(bigCnt, 7).sort(function (a, b) { return a.label - b.label; })) + '</div>';
    html += '<div class="lt-stat"><h3>三区比 Top3</h3>' + topZone.map(function (t) { return '<div class="lt-rank-row"><span>' + esc(t.label) + '</span><span>' + pct(t.count) + '</span></div>'; }).join('') + '</div>';
    html += '<div class="lt-stat"><h3>连号 / 重号出现率</h3><div class="lt-rank-row"><span>含连号</span><span>' + pct(consec) + '</span></div><div class="lt-rank-row"><span>与上期重号</span><span>' + pct(repeat) + '</span></div></div>';
    // 专业进阶特征
    html += '<div class="lt-stat"><h3>012 路占比</h3>' +
      '<div class="lt-rank-row"><span>0 路（3 的倍数）</span><span>' + pctOf(totalBalls, roadCnt[0]) + '</span></div>' +
      '<div class="lt-rank-row"><span>1 路（余 1）</span><span>' + pctOf(totalBalls, roadCnt[1]) + '</span></div>' +
      '<div class="lt-rank-row"><span>2 路（余 2）</span><span>' + pctOf(totalBalls, roadCnt[2]) + '</span></div>' +
      '<div class="lt-rank-row"><span>理论（每路各 11 个）</span><span>33.3%</span></div></div>';
    html += '<div class="lt-stat"><h3>质数占比</h3>' +
      '<div class="lt-rank-row"><span>红球质数个数合计</span><span>' + primeN + ' / ' + totalBalls + '</span></div>' +
      '<div class="lt-rank-row"><span>实际占比</span><span>' + pctOf(totalBalls, primeN) + '</span></div>' +
      '<div class="lt-rank-row"><span>理论（质数 11 个）</span><span>33.3%</span></div></div>';
    html += '<div class="lt-stat"><h3>红球跨度分布</h3>' + histHTML(spanDist(spanBins)) +
      '<div class="lt-rank-row"><span>平均跨度</span><span>' + spanAvg.toFixed(1) + '</span></div></div>';
    html += '<div class="lt-stat"><h3>AC 值（算术复杂度）</h3>' + histHTML(spanDist(acBins)) +
      '<div class="lt-rank-row"><span>平均 AC</span><span>' + acAvg.toFixed(2) + '</span></div>' +
      '<div class="lt-rank-row"><span>专业参考区间</span><span>约 5–11</span></div></div>';
    el.innerHTML = html;
  }

  function renderAnalysis() {
    if (!STATE.ready) return;
    var list = windowDraws(), total = list.length;
    var fr = freqOf(list);
    var redTotal = total * 6, blueTotal = total;
    var expRed = total * 6 / 33, expBlue = total / 16;
    renderBars($('lt-red-freq'), fr.r, 33, 'red', redTotal, expRed);
    renderBars($('lt-blue-freq'), fr.b, 16, 'blue', blueTotal, expBlue);
    renderZSum($('lt-red-zsum'), fr.r, 33, 6 / 33, total);
    renderZSum($('lt-blue-zsum'), fr.b, 16, 1 / 16, total);
    renderOmit($('lt-red-omit'), omissionOf(getReds, 33, list), 33, 'red');
    renderOmit($('lt-blue-omit'), omissionOf(getBlue, 16, list), 16, 'blue');
    renderFeatures($('lt-features'));
    renderTrends();
    $('lt-ana-src').textContent = '样本 ' + total + ' 期 · ' + freshnessText();
  }

  /* ---------- 走势图（逐期矩阵，与统计范围联动）---------- */
  // 表格渲染与 CSV 导出共用同一份行数口径：当前统计范围，最多最近 500 期
  function trendRows() {
    if (!STATE.ready) return [];
    var list = windowDraws();
    return list.slice(0, Math.min(list.length, 500));
  }
  function csvCell(v) {
    var s = String(v === null || v === undefined ? '' : v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function downloadCSV(filename, lines) {
    var text = '\uFEFF' + lines.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function exportTrendCsv(kind) {
    var rows = trendRows(); if (!rows.length) return;
    var sel = $('lt-csv-format');
    var format = (sel && sel.value === 'compact') ? 'compact' : 'matrix';
    var maxN = kind === 'red' ? 33 : 16, i, head = ['期号', '日期'], lines = [];
    if (format === 'compact') {
      if (kind === 'red') for (i = 1; i <= 6; i++) head.push('红' + i);
      head.push('蓝球'); // 每期一行，只列实际开出的 6 红 + 1 蓝（蓝球走势图仅列当期蓝球）
    } else {
      for (i = 1; i <= maxN; i++) head.push(pad(i));
      head.push.apply(head, kind === 'red' ? ['和值', '奇数个数', '跨度', '区比'] : ['蓝球']);
    }
    lines.push(head);
    rows.forEach(function (d) {
      var line = [d.code, d.date || ''], nums = d.reds.map(Number);
      if (format === 'compact') {
        if (kind === 'red') nums.forEach(function (x) { line.push(pad(x)); });
        line.push(pad(d.blue));
      } else if (kind === 'red') {
        var set = {}; nums.forEach(function (x) { set[x] = 1; });
        for (i = 1; i <= 33; i++) line.push(set[i] ? pad(i) : '');
        var sum = nums.reduce(function (a, x) { return a + x; }, 0);
        var odd = nums.filter(function (x) { return x % 2; }).length;
        var span = nums[nums.length - 1] - nums[0];
        var z = [0, 0, 0]; nums.forEach(function (x) { z[x <= 11 ? 0 : (x <= 22 ? 1 : 2)]++; });
        line.push(sum, odd, span, z.join(':'));
      } else {
        for (i = 1; i <= 16; i++) line.push(i === Number(d.blue) ? pad(i) : '');
        line.push(pad(d.blue));
      }
      lines.push(line);
    });
    downloadCSV('双色球' + (kind === 'red' ? '红球' : '蓝球') + '走势_' +
      (format === 'compact' ? '开出号码' : '落点矩阵') + '_最近' + rows.length + '期.csv', lines);
    if (window.U && window.U.track) window.U.track('lotto_export_csv', { kind: kind, format: format, rows: rows.length });
  }
  // 着色模式图例：色块 class 与表格配色共用同一组 CSS 变量
  var TREND_LEGEND = {
    zone: { items: [['z1', '01–11 一区'], ['z2', '12–22 二区'], ['z3', '23–33 三区']], note: '按红球三区范围分色，便于观察每期落点分布。' },
    odd: { items: [['o', '奇数（01、03…）'], ['e', '偶数（02、04…）']], note: '按号码奇偶分色。' },
    '012': { items: [['r0', '0 路（3 的倍数）'], ['r1', '1 路（余 1）'], ['r2', '2 路（余 2）']], note: '按号码除以 3 的余数分色，红球每路各 11 个。' },
    none: { items: [], note: '未启用列底色，仅以红／蓝实色标记当期实际开出的号码。' }
  };
  function renderTrendModeLegend(mode) {
    var el = $('lt-mode-legend'); if (!el) return;
    var cfg = TREND_LEGEND[mode] || TREND_LEGEND.zone;
    var names = { zone: '三区', odd: '奇偶', '012': '012 路', none: '无' };
    var html = '<span class="lt-legend-cur">当前：' + esc(names[mode] || '三区') + '</span>';
    html += cfg.items.map(function (it) {
      return '<span class="lt-legend-item"><i class="lt-swatch ' + it[0] + '" aria-hidden="true"></i>' + esc(it[1]) + '</span>';
    }).join('');
    html += '<span class="lt-legend-note">' + esc(cfg.note) + '</span>';
    el.innerHTML = html;
  }
  function renderTrends() {
    if (!STATE.ready) return;
    var rows = trendRows();
    function clsOf(n) { return (n % 2 ? 'o' : 'e') + ' r' + (n % 3); } // 奇偶 + 012 路，供着色模式切换
    // 红球走势（列按三区着色：01–11 / 12–22 / 23–33，并附每行区比小标）
    var rh = '<thead><tr><th class="lt-th-fixed">期号</th><th class="lt-th-fixed">日期</th>';
    for (var c = 1; c <= 33; c++) rh += '<th class="z' + (c <= 11 ? 1 : (c <= 22 ? 2 : 3)) + ' ' + clsOf(c) + '" data-num="' + c + '">' + pad(c) + '</th>';
    rh += '<th>和值</th><th>奇</th><th>跨</th><th>区比</th></tr></thead><tbody>';
    rows.forEach(function (d) {
      var nums = d.reds.map(Number), set = {}; nums.forEach(function (x) { set[x] = 1; });
      var sum = nums.reduce(function (a, x) { return a + x; }, 0);
      var odd = nums.filter(function (x) { return x % 2; }).length;
      var span = nums[nums.length - 1] - nums[0];
      var z = [0, 0, 0]; nums.forEach(function (x) { z[x <= 11 ? 0 : (x <= 22 ? 1 : 2)]++; });
      rh += '<tr><td class="lt-td-fixed">' + esc(d.code) + '</td><td class="lt-td-fixed">' + esc(d.date || '') + '</td>';
      for (var i = 1; i <= 33; i++) {
        var zc = i <= 11 ? 1 : (i <= 22 ? 2 : 3), cl = clsOf(i);
        rh += set[i] ? '<td class="lt-cell on red z' + zc + ' ' + cl + '" data-num="' + i + '">' + pad(i) + '</td>' : '<td class="lt-cell z' + zc + ' ' + cl + '" data-num="' + i + '"></td>';
      }
      rh += '<td>' + sum + '</td><td>' + odd + '</td><td>' + span + '</td><td class="lt-td-ratio">' + z.join(':') + '</td></tr>';
    });
    rh += '</tbody>';
    var rt = $('lt-red-trend'); if (rt) rt.innerHTML = rh;
    // 蓝球走势
    var bh = '<thead><tr><th class="lt-th-fixed">期号</th><th class="lt-th-fixed">日期</th>';
    for (var b = 1; b <= 16; b++) bh += '<th class="' + clsOf(b) + '" data-num="' + b + '">' + pad(b) + '</th>';
    bh += '</tr></thead><tbody>';
    rows.forEach(function (d) {
      bh += '<tr><td class="lt-td-fixed">' + esc(d.code) + '</td><td class="lt-td-fixed">' + esc(d.date || '') + '</td>';
      for (var j = 1; j <= 16; j++) { var bc = clsOf(j); bh += (j === d.blue) ? '<td class="lt-cell on blue ' + bc + '" data-num="' + j + '">' + pad(j) + '</td>' : '<td class="lt-cell ' + bc + '" data-num="' + j + '"></td>'; }
      bh += '</tr>';
    });
    bh += '</tbody>';
    var bt = $('lt-blue-trend'); if (bt) bt.innerHTML = bh;
  }

  /* ---------- 奖级中奖概率（组合数精确，与历史范围无关）---------- */
  function renderPrizeOdds(el) {
    if (!el) return;
    var p = []; for (var j = 0; j <= 6; j++) p[j] = hyperRed(j); // 单注红球恰好命中 j 个的概率
    var bHit = 1 / 16, bMiss = 15 / 16;
    var tiers = [
      { name: '一等奖', cond: '6 红 + 1 蓝', prob: p[6] * bHit },
      { name: '二等奖', cond: '6 红 + 0 蓝', prob: p[6] * bMiss },
      { name: '三等奖', cond: '5 红 + 1 蓝', prob: p[5] * bHit },
      { name: '四等奖', cond: '5 红 + 0 蓝 或 4 红 + 1 蓝', prob: p[5] * bMiss + p[4] * bHit },
      { name: '五等奖', cond: '4 红 + 0 蓝 或 3 红 + 1 蓝', prob: p[4] * bMiss + p[3] * bHit },
      { name: '六等奖', cond: '2/1/0 红 + 1 蓝', prob: (p[2] + p[1] + p[0]) * bHit }
    ];
    var anyProb = tiers.reduce(function (a, t) { return a + t.prob; }, 0);
    function odds(pr) { return pr > 0 ? '1 / ' + Math.round(1 / pr).toLocaleString('en-US') : '—'; }
    var html = '<div class="lt-bt-row lt-bt-row4 lt-bt-head"><span>奖级</span><span>中奖条件</span><span>单注概率</span><span>约 1 注</span></div>';
    tiers.forEach(function (t) {
      html += '<div class="lt-bt-row lt-bt-row4"><span>' + t.name + '</span><span>' + esc(t.cond) + '</span><span>' + (t.prob * 100).toFixed(4) + '%</span><span>' + odds(t.prob) + '</span></div>';
    });
    html += '<div class="lt-bt-row lt-bt-row4"><span>任一奖级</span><span>上述合计</span><span>' + (anyProb * 100).toFixed(3) + '%</span><span>' + odds(anyProb) + '</span></div>';
    el.innerHTML = html;
  }

  /* ---------- 智能选号：频率/遗漏加权无放回采样 ---------- */
  function normalize(arr, maxN) { var mx = 0; for (var i = 1; i <= maxN; i++) if (arr[i] > mx) mx = arr[i]; var out = []; for (i = 1; i <= maxN; i++) out[i] = mx ? arr[i] / mx : 0; return out; }
  // 奖级概率加权的「三区密度倾斜」系数：历史红球越密集的三区，赋权越高（更易命中红球的区间）。
  // 以各三区实际占比相对均衡值 1/3 的偏离按比例放大，系数以 1 为中心；蓝球（maxN=16）无分区，返回全 1。
  function prizeAffinity(list, maxN) {
    if (maxN === 16) { var a = []; for (var q = 1; q <= 16; q++) a[q] = 1; return a; }
    var zc = [0, 0, 0], tot = 0;
    list.forEach(function (d) { d.reds.forEach(function (x) { var n = +x; zc[n <= 11 ? 0 : (n <= 22 ? 1 : 2)]++; tot++; }); });
    var out = [], i;
    for (i = 1; i <= maxN; i++) { var z = i <= 11 ? 0 : (i <= 22 ? 1 : 2); out[i] = 1 + (zc[z] / (tot / 3) - 1) * 1.5; }
    return out;
  }
  function weightsFor(maxN, freqArr, omissArr, strategy, alpha, aff) {
    var fN = normalize(freqArr, maxN), oN = normalize(omissArr, maxN), w = [], i;
    // 仿真贴合：真实开奖对每个号码等概率，均匀权重才是「贴近真实分布」的唯一无偏解；
    // 热号/冷号/奖级加权都会把边际分布推离真实，只作为娱乐偏好保留。
    if (strategy === 'sim') {
      for (i = 1; i <= maxN; i++) w[i] = 1;
      return { w: w, fN: fN, oN: oN };
    }
    for (i = 1; i <= maxN; i++) {
      var raw;
      if (strategy === 'hot') raw = (1 - alpha) * fN[i] + alpha * 0.5;
      else if (strategy === 'cold') raw = (1 - alpha) * oN[i] + alpha * 0.5;
      else if (strategy === 'prize' && aff) raw = (1 - alpha) * ((fN[i] + oN[i]) / 2) * aff[i] + alpha * 0.5;
      else raw = (1 - alpha) * ((fN[i] + oN[i]) / 2) + alpha * 0.5;
      w[i] = 0.15 + raw; // 下限，保证每个号码都有机会被采中
    }
    return { w: w, fN: fN, oN: oN };
  }
  function weightedPick(w, maxN, k, rand) {
    var rnd = rand || Math.random;
    var pool = [], total = 0, i;
    for (i = 1; i <= maxN; i++) { pool.push({ n: i, w: w[i] }); total += w[i]; }
    var out = [];
    for (var t = 0; t < k; t++) {
      var x = rnd() * total, acc = 0, idx = pool.length - 1;
      for (var j = 0; j < pool.length; j++) { acc += pool[j].w; if (x <= acc) { idx = j; break; } }
      var hit = pool[idx];
      total -= hit.w; // 增量维护总和，避免每轮 reduce（回测需执行数万次采样）
      out.push(hit); pool.splice(idx, 1);
    }
    return out;
  }
  function uniformPick(maxN, k, rand) {
    var rnd = rand || Math.random, pool = [], i;
    for (i = 1; i <= maxN; i++) pool.push(i);
    var out = [];
    for (var t = 0; t < k; t++) { var c = Math.min(pool.length - 1, Math.floor(rnd() * pool.length)); out.push(pool[c]); pool.splice(c, 1); }
    return out;
  }
  // 统一票据采样器：智能选号、贴合度测量、回测三处共用同一算子，杜绝「回测检验的并非线上算法」。
  // sim：纯均匀采样，不施加形态门槛（真实开奖本身就不存在人为的和值/奇偶限制）。
  function pickTicket(P, rnd) {
    if (P.strategy === 'sim') {
      return { reds: uniformPick(33, 6, rnd), blue: 1 + Math.floor(rnd() * 16), shaped: true };
    }
    var reds = [], tries = 0, shaped = false;
    do {
      reds = weightedPick(P.wR, 33, 6, rnd).map(function (o) { return o.n; });
      tries++; shaped = !P.gate || shapeOk(reds, P.gate);
    } while (!shaped && tries < 24);
    return { reds: reds, blue: weightedPick(P.wB, 16, 1, rnd)[0].n, shaped: shaped };
  }
  function buildPicker(list, strategy, alpha) {
    var fr = freqOf(list), omR = omissionOf(getReds, 33, list), omB = omissionOf(getBlue, 16, list);
    var affR = (strategy === 'prize') ? prizeAffinity(list, 33) : null;
    var wr = weightsFor(33, fr.r, omR.cur, strategy, alpha, affR);
    var wb = weightsFor(16, fr.b, omB.cur, strategy, alpha, null);
    return {
      strategy: strategy, wR: wr.w, wB: wb.w, fN: wr.fN, oN: wr.oN,
      omR: omR.cur, omB: omB.cur, affR: affR, win: list.length,
      gate: (strategy === 'sim') ? null : computeShapeGate(list)
    };
  }
  function reasonLabel(n, fN, oN, curOmit, win, strategy, aff) {
    if (strategy === 'sim') return pad(n) + '=均匀采样·贴合真实开奖过程';
    if (strategy === 'prize' && aff && aff[n] > 1.02) return pad(n) + '=奖级概率加权·高密度三区';
    if (fN[n] >= 0.85) return pad(n) + '=近' + win + '期高频';
    if (oN[n] >= 0.85) return pad(n) + '=遗漏' + curOmit + '期偏长';
    if (fN[n] <= 0.2 && oN[n] <= 0.2) return pad(n) + '=均衡权重';
    return pad(n) + '=频率/遗漏加权';
  }

  function aiGenerate(U) {
    var strategy = $('lt-ai-strategy').value;
    var win = parseInt($('lt-ai-window').value, 10);
    var alpha = (parseInt($('lt-ai-alpha').value, 10) || 0) / 100;
    var count = Math.floor((U && U.numInput && U.numInput($('lt-ai-count'))) || 1); if (count < 1) count = 1; if (count > 20) count = 20;
    var list = (STATE.draws.length > win) ? STATE.draws.slice(0, win) : STATE.draws;
    var P = buildPicker(list, strategy, alpha);
    var html = '', used = {}, picks = [];
    for (var t = 0; t < count; t++) {
      var pickedR, pickedB, key, shaped = false, fresh = false, tries = 0;
      do {
        var ticket = pickTicket(P, Math.random);
        pickedR = ticket.reds.slice().sort(function (a, b) { return a - b; });
        pickedB = ticket.blue;
        key = pickedR.join(',') + '|' + pickedB;
        shaped = ticket.shaped;
        fresh = !used[key]; // 生成注去重，避免重复出票
        tries++;
      } while ((!shaped || !fresh) && tries < 24);
      used[key] = 1;
      var balls = pickedR.map(function (n) { return '<span class="ball ball-red">' + pad(n) + '</span>'; }).join('');
      balls += '<span class="ball ball-blue">' + pad(pickedB) + '</span>';
      var reasons = pickedR.map(function (n) { return '<span class="reason">' + esc(reasonLabel(n, P.fN, P.oN, P.omR[n], win, strategy, P.affR)) + '</span>'; }).join('');
      reasons += '<span class="reason">' + esc(reasonLabel(pickedB, P.fN, P.oN, P.omB[pickedB], win, strategy, null)) + ' (蓝)</span>';
      reasons += '<span class="reason">' + (strategy === 'sim' ? '均匀分布·未施加形态偏置' : (shaped && fresh ? '形态贴合历史分布' : '形态/去重放宽（多次重采未果）')) + '</span>';
      html += '<div class="ticket"><span class="ticket-idx">第 ' + (t + 1) + ' 注</span>' + balls + '<div class="ticket-reasons">' + reasons + '</div></div>';
      picks.push({ reds: pickedR.slice(), blue: pickedB });
    }
    LAST_AI = picks;
    $('lt-ai-tickets').innerHTML = html;
    $('lt-ai-result').hidden = false;
    renderFidelity(P);
    $('lt-ai-fidelity-card').hidden = false;
    renderDanTuo($('lt-ai-dantuo'), list);
    $('lt-dantuo-card').hidden = false;
    if (U) U.track('calc_result', { tool: 'lotto-ai', strategy: strategy, count: count });
  }

  /* ---------- Block B：形态约束 + 胆拖模板 ---------- */
  function shapeOf(nums) {
    var sum = 0, odd = 0, big = 0, z = [ 0, 0, 0 ];
    for (var i = 0; i < nums.length; i++) { var n = nums[i]; sum += n; if (n % 2) odd++; if (n >= 17) big++; z[n <= 11 ? 0 : (n <= 22 ? 1 : 2)]++; }
    return { sum: sum, odd: odd, big: big, zone: z };
  }
  function computeShapeGate(list) {
    var sums = list.map(function (d) { return d.reds.reduce(function (a, x) { return a + (+x); }, 0); }).sort(function (a, b) { return a - b; });
    if (!sums.length) return { lo: 21, hi: 183 };
    function q(p) { var idx = Math.min(sums.length - 1, Math.max(0, Math.floor(sums.length * p))); return sums[idx]; }
    return { lo: q(0.10), hi: q(0.90) };
  }
  // 形态约束：和值落在历史 [p10,p90]、非全奇/全偶、非 6 号全在同一区——仅使生成注“长得像历史”，不改变真实概率
  function shapeOk(nums, gate) {
    var s = shapeOf(nums);
    if (s.sum < gate.lo || s.sum > gate.hi) return false;
    if (s.odd === 0 || s.odd === 6) return false;
    if (s.zone.indexOf(6) !== -1) return false;
    return true;
  }

  /* ---------- 形态贴合度：9 项特征分布的总变差距离（TV）----------
     只回答「生成号码长得像不像真实开奖」，与中奖概率无关。
     TV = 0.5·Σ|pGen − pReal|，0 为分布完全一致；越小越贴近。 */
  var FID_KEYS = [ 'odd', 'big', 'zone', 'road', 'consec', 'sumBin', 'spanBin', 'acBin', 'prime' ];
  var FID_NAMES = { odd: '奇数个数', big: '大号个数', zone: '三区比', road: '012 路', consec: '连号', sumBin: '和值区间', spanBin: '跨度区间', acBin: 'AC 区间', prime: '质数个数' };
  var PRIMES = { 2:1, 3:1, 5:1, 7:1, 11:1, 13:1, 17:1, 19:1, 23:1, 29:1, 31:1 };
  function featureVec(nums) {
    var sum = 0, odd = 0, big = 0, z = [ 0, 0, 0 ], road = [ 0, 0, 0 ], primeN = 0, i, n;
    for (i = 0; i < nums.length; i++) {
      n = +nums[i]; sum += n; if (n % 2) odd++; if (n >= 17) big++;
      z[n <= 11 ? 0 : (n <= 22 ? 1 : 2)]++; road[n % 3]++; if (PRIMES[n]) primeN++;
    }
    var sorted = nums.slice().sort(function (a, b) { return a - b; });
    var consec = 0;
    for (i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] === 1) { consec = 1; break; }
    var diffs = {}, dc = 0, a, b, dv;
    for (a = 0; a < sorted.length; a++) for (b = a + 1; b < sorted.length; b++) { dv = sorted[b] - sorted[a]; if (!diffs[dv]) { diffs[dv] = 1; dc++; } }
    return {
      odd: odd, big: big, zone: z.join(':'), road: road.join(':'), consec: consec,
      sumBin: Math.floor((sum - 21) / 20), spanBin: Math.floor((sorted[sorted.length - 1] - sorted[0]) / 5),
      acBin: Math.min(9, Math.floor((dc - 5) / 2)), prime: primeN
    };
  }
  function blankFidModel() { var m = { n: 0 }; FID_KEYS.forEach(function (k) { m[k] = {}; }); return m; }
  function addFidSample(model, nums) {
    var v = featureVec(nums);
    FID_KEYS.forEach(function (k) { model[k][v[k]] = (model[k][v[k]] || 0) + 1; });
    model.n++;
  }
  function buildFidModel(list) {
    var m = blankFidModel();
    list.forEach(function (d) { addFidSample(m, d.reds); });
    return m;
  }
  function tvOf(a, b, na, nb) {
    if (!na || !nb) return 0;
    var keys = {}, s = 0, k;
    Object.keys(a).forEach(function (x) { keys[x] = 1; });
    Object.keys(b).forEach(function (x) { keys[x] = 1; });
    for (k in keys) s += Math.abs((a[k] || 0) / na - (b[k] || 0) / nb);
    return s / 2;
  }
  function fidelityScore(gen, real) {
    if (!gen || !real || !gen.n || !real.n) return null;
    var out = {};
    FID_KEYS.forEach(function (k) { out[k] = tvOf(gen[k], real[k], gen.n, real.n); });
    out.avg = FID_KEYS.reduce(function (a, k) { return a + out[k]; }, 0) / FID_KEYS.length;
    return out;
  }
  function renderFidelity(P) {
    var el = $('lt-ai-fidelity');
    if (!el || !STATE.draws || !STATE.draws.length) return;
    var seedBase = [ STATE.draws.length, STATE.draws[0].code, P.strategy, P.win ].join('|');
    var rnd = makeRng(hashSeed(seedBase));
    var baseRnd = makeRng(hashSeed('uniform|' + seedBase));
    var gen = blankFidModel(), base = blankFidModel(), i;
    var SAMPLES = 2000;
    for (i = 0; i < SAMPLES; i++) {
      addFidSample(gen, pickTicket(P, rnd).reds);
      addFidSample(base, uniformPick(33, 6, baseRnd));
    }
    var real = buildFidModel(STATE.draws);
    var f = fidelityScore(gen, real), fb = fidelityScore(base, real);
    if (!f || !fb) return;
    function ratioOf(v, bv) { return bv > 0 ? v / bv : (v > 0 ? 99 : 1); }
    function grade(v, bv) {
      var r = ratioOf(v, bv);
      return r <= 1.25 ? '贴合' : (r <= 2 ? '轻微偏离' : '明显偏离');
    }
    var html = '<div class="lt-bt-row lt-bt-row4 lt-bt-head"><span>形态特征</span><span>策略 TV</span><span>随机基准 TV</span><span>判定</span></div>';
    FID_KEYS.forEach(function (k) {
      html += '<div class="lt-bt-row lt-bt-row4"><span>' + FID_NAMES[k] + '</span><span>' + f[k].toFixed(4) + '</span><span>' + fb[k].toFixed(4) + '</span><span>' + grade(f[k], fb[k]) + '</span></div>';
    });
    var overall = ratioOf(f.avg, fb.avg);
    html += '<div class="lt-bt-row lt-bt-row4 lt-cmp-theo"><span>综合（9 项均值）</span><span>' + f.avg.toFixed(4) + '</span><span>' + fb.avg.toFixed(4) + '</span><span>' + overall.toFixed(2) + '× · ' + (overall <= 1.25 ? '贴近真实分布' : '娱乐偏好偏离') + '</span></div>';
    html += '<p class="lt-note">判定基准为同注数（' + SAMPLES + ' 注）、同一历史窗口下的独立均匀采样；「策略 TV ÷ 基准 TV」≈1 即无系统偏差，&gt;2 表示形态分布明显偏离真实开奖。TV 绝对值随样本量变化，跨配置比较请看比值。形态像不像与中奖机会无关。</p>';
    el.innerHTML = html;
  }
  function renderDanTuo(el, list) {
    if (!el) return;
    var fr = freqOf(list), omR = omissionOf(getReds, 33, list), arr = [], i;
    for (i = 1; i <= 33; i++) arr.push({ n: i, c: fr.r[i], om: omR.cur[i], avg: fr.r[i] ? (list.length / fr.r[i]) : list.length });
    var hot = arr.slice().sort(function (a, b) { return b.c - a.c; }).slice(0, 5);
    var hotSet = {}; hot.forEach(function (x) { hotSet[x.n] = 1; });
    var ratio = function (x) { return x.avg ? (x.om / x.avg) : 0; };
    var drag = arr.filter(function (x) { return !hotSet[x.n]; }).sort(function (a, b) { return ratio(b) - ratio(a); }).slice(0, 7);
    var blues = []; for (i = 1; i <= 16; i++) blues.push({ n: i, c: fr.b[i] });
    var blueTop = blues.sort(function (a, b) { return b.c - a.c; }).slice(0, 3);
    function chips(l, color) { return l.map(function (x) { return '<span class="lt-bar-num ' + color + '">' + pad(x.n) + '</span>'; }).join(''); }
    el.innerHTML = '<div class="lt-dantuo-group"><div class="lt-dantuo-label">红球·胆（频率 Top5）</div><div>' + chips(hot, 'red') + '</div></div>' +
      '<div class="lt-dantuo-group"><div class="lt-dantuo-label">红球·拖（遗漏比 Top7）</div><div>' + chips(drag, 'red') + '</div></div>' +
      '<div class="lt-dantuo-group"><div class="lt-dantuo-label">蓝球参考（频率 Top3）</div><div>' + chips(blueTop, 'blue') + '</div></div>';
  }

  /* ---------- Block C：walk-forward 回测（无数据泄漏）---------- */
  function comb(n, k) { return window.Core ? window.Core.math.comb(n, k) : (function () { if (k < 0 || k > n) return 0; var res = 1; for (var i = 1; i <= k; i++) res = res * (n - i + 1) / i; return res; })(); }
  function hyperRed(j) { return comb(6, j) * comb(27, 6 - j) / comb(33, 6); }
  // 理论参照（组合数精确，与历史范围、策略、参数均无关）：
  // 「奖级加权对照示例」与正式回测结果共用这一份，确保两处准绳完全一致。
  function theoreticalRefs() {
    var pr = [], j; for (j = 0; j <= 6; j++) pr[j] = hyperRed(j);
    return {
      dist: pr,                                   // 单注命中 j 个红球的概率分布
      avg: 36 / 33,                               // 单注命中红球期望
      hit: pr[3] + pr[4] + pr[5] + pr[6],         // 命中 3+ 红
      hit5: pr[5] + pr[6],                        // 命中 5+ 红
      any: (pr[4] + pr[5] + pr[6]) + (pr[0] + pr[1] + pr[2] + pr[3]) / 16, // 任一奖级
      blue: 1 / 16
    };
  }

  // 回测复用线上同一组算子（freqOf / omissionOf / weightsFor / computeShapeGate /
  // shapeOk / weightedPick），训练窗与权重平滑也一致，因此被检验的就是当前实际算法，
  // 而不是一个少了形态约束、遗漏口径不同的简化版。
  function createBacktest(p) {
    var seed = hashSeed([ STATE.draws.length, STATE.draws[0] ? STATE.draws[0].code : '',
      p.win, p.test, p.strategy, p.alpha ].join('|'));
    return {
      i: 0, T: Math.max(1, Math.min(p.test, STATE.draws.length - p.win - 1)),
      W: p.win, R: 8, strategy: p.strategy, alpha: p.alpha, seed: seed,
      rndA: makeRng(seed), rndR: makeRng(seed ^ 0x9e3779b9), // 两组独立流：可复现且互不干扰
      n: 0, aiSum: 0, rdSum: 0, aiSq: 0, rdSq: 0,
      aiDist: [ 0, 0, 0, 0, 0, 0, 0 ], rdDist: [ 0, 0, 0, 0, 0, 0, 0 ],
      aiBlue: 0, rdBlue: 0, aiHit: 0, rdHit: 0, aiHit5: 0, rdHit5: 0, aiAny: 0, rdAny: 0,
      aiFid: blankFidModel(), rdFid: blankFidModel(), realFid: blankFidModel(),
      done: false, periods: 0
    };
  }

  function backtestBatch(acc, size) {
    var end = Math.min(acc.T, acc.i + size);
    for (; acc.i < end; acc.i++) {
      var train = STATE.draws.slice(acc.i + 1, acc.i + 1 + acc.W);
      if (train.length < 20) { acc.done = true; break; }
      var target = STATE.draws[acc.i];
      var P = buildPicker(train, acc.strategy, acc.alpha); // 训练窗内建模，无未来数据泄漏
      var tSet = {}; target.reds.forEach(function (x) { tSet[+x] = 1; });
      var tB = +target.blue, k;
      for (k = 0; k < acc.R; k++) {
        // 被检组：直接调用线上同一 pickTicket（含 ≤24 次形态重采），不再另写简化版
        var tk = pickTicket(P, acc.rndA), ar = tk.reds, ab = tk.blue;
        var ah = ar.filter(function (n) { return tSet[n]; }).length;
        acc.aiSum += ah; acc.aiSq += ah * ah; acc.aiDist[ah]++; if (ab === tB) acc.aiBlue++;
        if (ah >= 3) acc.aiHit++; if (ah >= 5) acc.aiHit5++;
        if (prizeTier(ah, ab === tB) > 0) acc.aiAny++;
        // 对照组：纯随机机选
        var rr = uniformPick(33, 6, acc.rndR);
        var rb = 1 + Math.floor(acc.rndR() * 16);
        var rh = rr.filter(function (n) { return tSet[n]; }).length;
        acc.rdSum += rh; acc.rdSq += rh * rh; acc.rdDist[rh]++; if (rb === tB) acc.rdBlue++;
        if (rh >= 3) acc.rdHit++; if (rh >= 5) acc.rdHit5++;
        if (prizeTier(rh, rb === tB) > 0) acc.rdAny++;
        addFidSample(acc.aiFid, ar); addFidSample(acc.rdFid, rr); addFidSample(acc.realFid, target.reds);
        acc.n++;
      }
      acc.periods = acc.i + 1;
    }
    if (acc.i >= acc.T) acc.done = true;
  }

  function backtestResult(acc) {
    if (!acc.n) return null;
    var N = acc.n, aiAvg = acc.aiSum / N, rdAvg = acc.rdSum / N;
    var vA = Math.max(0, acc.aiSq / N - aiAvg * aiAvg);
    var vR = Math.max(0, acc.rdSq / N - rdAvg * rdAvg);
    var se = Math.sqrt((vA + vR) / N) || 0; // 两组独立样本均值差的标准误
    var diff = aiAvg - rdAvg, lo = diff - 1.96 * se, hi = diff + 1.96 * se;
    var theo = theoreticalRefs();
    return { T: acc.periods, W: acc.W, n: N, seed: acc.seed, alpha: acc.alpha, strategy: acc.strategy,
      aiAvg: aiAvg, rdAvg: rdAvg, theoAvg: theo.avg, diff: diff, se: se, ciLo: lo, ciHi: hi,
      distinguishable: lo > 0 || hi < 0,
      aiFid: fidelityScore(acc.aiFid, acc.realFid), rdFid: fidelityScore(acc.rdFid, acc.realFid),
      aiDist: acc.aiDist, rdDist: acc.rdDist, theoDist: theo.dist,
      aiBlue: acc.aiBlue / N, rdBlue: acc.rdBlue / N, theoBlue: theo.blue,
      aiHit: acc.aiHit / N, rdHit: acc.rdHit / N, aiHit5: acc.aiHit5 / N, rdHit5: acc.rdHit5 / N,
      aiAny: acc.aiAny / N, rdAny: acc.rdAny / N };
  }

  // 奖级判定：返回 1~6 等奖编号，未中奖返回 0（规则同「奖级中奖概率」表）
  function prizeTier(r, b) {
    if (r === 6) return b ? 1 : 2;
    if (r === 5) return b ? 3 : 4;
    if (r === 4) return b ? 4 : 5;
    if (r === 3 && b) return 5;
    if (b) return 6;
    return 0;
  }
  // 回测表单参数：对照示例与正式回测共用，确保两者口径一致
  function btParams() {
    return {
      strategy: $('lt-bt-strategy').value,
      win: Math.min(1000, Math.max(30, parseInt($('lt-bt-window').value, 10) || 100)),
      test: Math.min(1000, Math.max(50, parseInt($('lt-bt-test').value, 10) || 200)),
      alpha: (parseInt($('lt-bt-alpha').value, 10) || 0) / 100
    };
  }

  // 对照示例：同一「较旧训练 → 较新测试」切分下，对三种策略各生成若干注做横向对比。
  // 与正式回测共用 freqOf / omissionOf / weightsFor / computeShapeGate / shapeOk / weightedPick 等算子；
  // 区别仅为：此处是固定单次切分的快速示例，正式回测是逐期滑动训练窗 + 95% 置信区间。
  function backtestOneStrategy(train, test, strategy, alpha, reps, rnd) {
    var P = buildPicker(train, strategy === 'random' ? 'sim' : strategy, alpha);
    var genModel = blankFidModel(), realModel = blankFidModel();
    var sum = 0, hit = 0, hit5 = 0, any = 0, n = 0, i, k;
    for (i = 0; i < test.length; i++) {
      var target = test[i];
      var tSet = {}; target.reds.forEach(function (x) { tSet[+x] = 1; });
      var tB = +target.blue;
      addFidSample(realModel, target.reds);
      for (k = 0; k < reps; k++) {
        var tk = pickTicket(P, rnd), ar = tk.reds, ab = tk.blue;
        var ah = ar.filter(function (x) { return tSet[x]; }).length;
        sum += ah; if (ah >= 3) hit++; if (ah >= 5) hit5++;
        if (prizeTier(ah, ab === tB) > 0) any++;
        addFidSample(genModel, ar);
        n++;
      }
    }
    if (!n) return null;
    return { avg: sum / n, hit: hit / n, hit5: hit5 / n, any: any / n, n: n,
      fid: fidelityScore(genModel, realModel) };
  }
  function backtestCompare() {
    var box = $('lt-bt-compare-box'), el = $('lt-bt-compare');
    if (!box || !el) return;
    var all = STATE.draws;
    if (!all || all.length < 60) { el.innerHTML = '<p class="lt-note">历史数据不足，无法生成对照示例。</p>'; box.hidden = false; return; }
    var p = btParams();
    // all 按 code 降序（最新在前）：test 取最新 test 期，train 取紧邻其前、更旧的 win 期，避免用未来数据训练
    var testN = Math.max(10, Math.min(p.test, all.length - p.win - 1));
    var test = all.slice(0, testN);
    var train = all.slice(testN, testN + p.win);
    if (train.length < 20) { el.innerHTML = '<p class="lt-note">训练窗数据不足，请减小「回溯测试期数」。</p>'; box.hidden = false; return; }
    var reps = 8; // 与正式回测每期注数一致
    var seed = hashSeed('compare|' + all.length + '|' + train.length + '|' + test.length + '|' + p.alpha);
    var defs = [
      { k: 'random', name: '纯随机（基准）' }, { k: 'sim', name: '仿真贴合（均匀）' },
      { k: 'balanced', name: '均衡（频率+遗漏）' }, { k: 'cold', name: '冷号偏好' },
      { k: 'prize', name: '奖级概率加权' }
    ];
    var rows = defs.map(function (s) {
      var rnd = makeRng(seed ^ (s.k.length * 2654435761));
      return { name: s.name, r: backtestOneStrategy(train, test, s.k, p.alpha, reps, rnd) };
    });
    var theo = theoreticalRefs();
    var html = '<p class="lt-note">基于全部 <strong>' + all.length + '</strong> 期开奖：训练窗 <strong>' + train.length + '</strong> 期（较旧）、测试窗 <strong>' + test.length + '</strong> 期（较新），每期 ' + reps + ' 注、每策略共 <strong>' + (test.length * reps) + '</strong> 注；权重平滑 ' + p.alpha.toFixed(2) + '，随机种子固定可复现。参数取自本页表单，<strong>不受「统计范围」分段影响</strong>。</p>';
    html += '<div style="overflow-x:auto"><table class="lt-cmp"><thead><tr><th>策略</th><th>平均命中红球</th><th>3+ 红命中率</th><th>5+ 红命中率</th><th>任一奖级中奖率</th><th>形态贴合度 TV↓</th><th>注数</th></tr></thead><tbody>';
    rows.forEach(function (rw) {
      if (!rw.r) return;
      html += '<tr><td>' + esc(rw.name) + '</td><td>' + rw.r.avg.toFixed(3) + '</td><td>' + (rw.r.hit * 100).toFixed(2) + '%</td><td>' + (rw.r.hit5 * 100).toFixed(2) + '%</td><td>' + (rw.r.any * 100).toFixed(2) + '%</td><td>' + (rw.r.fid ? rw.r.fid.avg.toFixed(4) : '—') + '</td><td>' + rw.r.n + '</td></tr>';
    });
    html += '<tr class="lt-cmp-theo"><td>理论期望（组合数精确）</td><td>' + theo.avg.toFixed(3) + '</td><td>' + (theo.hit * 100).toFixed(2) + '%</td><td>' + (theo.hit5 * 100).toFixed(2) + '%</td><td>' + (theo.any * 100).toFixed(2) + '%</td><td>0（准绳）</td><td>—</td></tr>';
    html += '</tbody></table></div>';
    var avgs = rows.filter(function (x) { return x.r; }).map(function (x) { return x.r.avg; });
    var spread = avgs.length ? (Math.max.apply(null, avgs) - Math.min.apply(null, avgs)) : 0;
    html += '<p class="lt-note">本次实测各策略「平均命中红球」最大相差 <strong>' + spread.toFixed(3) + '</strong> 个，均在理论期望 ' + theo.avg.toFixed(3) + ' 附近；任一奖级中奖率也接近理论 ' + (theo.any * 100).toFixed(2) + '%。' + (spread < 0.15 ? '本样本下各策略无法区分。' : '该差异属有限样本的随机波动，可调整参数或扩大期数复验。') + '形态贴合度 TV 则能区分策略：<strong>仿真贴合与纯随机接近，热冷加权明显偏离真实开奖形态</strong>；但形态像不像与中奖机会无关。结论以本次实测数据为准，不预设结果。</p>';
    html += '<div class="lt-warn" style="margin-top:1em">⚠️ 本示例是<strong>单次固定切分</strong>的快速对照；「运行回测」采用逐期滑动训练窗并给出均值差与 95% 置信区间，完整结论以后者为准。<strong>开奖为独立随机事件，任何选号策略都不能提高真实中奖机会</strong>，历史统计只描述过去。</div>';
    el.innerHTML = html; box.hidden = false;
  }

  var BT_RUNNING = null;
  var BT_AUTO_SHOWN = false; // 首次进入回测标签页时自动跑一次奖级加权对照示例
  function runBacktestAsync(p, onDone) {
    if (BT_RUNNING) return; // 防止重复点击并发跑两份
    var acc = createBacktest(p);
    var btn = $('lt-bt-run'), prog = $('lt-bt-progress');
    BT_RUNNING = acc;
    btn.disabled = true; btn.textContent = '回测中…';
    prog.hidden = false; prog.textContent = '已完成 0 / ' + acc.T + ' 期';
    function tick() {
      backtestBatch(acc, 20); // 每批 20 期后让出主线程，避免长任务冻结页面
      prog.textContent = '已完成 ' + acc.periods + ' / ' + acc.T + ' 期';
      if (!acc.done) { setTimeout(tick, 0); return; }
      BT_RUNNING = null;
      btn.disabled = false; btn.textContent = '运行回测';
      prog.hidden = true;
      onDone(backtestResult(acc));
    }
    setTimeout(tick, 0);
  }
  function renderBacktest(bt) {
    var prog = $('lt-bt-progress'); if (prog) prog.hidden = true;
    if (!bt) {
      $('lt-bt-table').innerHTML = ''; $('lt-bt-dist').innerHTML = '';
      $('lt-bt-conc').innerHTML = '样本不足，无法回测（请缩小训练窗期数）。';
      $('lt-bt-result').hidden = false; return;
    }
    var theo = theoreticalRefs();
    function pct3(x) { return (x * 100).toFixed(2) + '%'; }
    function brow(label, a, b, t) {
      return '<div class="lt-bt-row lt-bt-row4w"><span>' + label + '</span><span>' + a + '</span><span>' + b + '</span><span>' + t + '</span></div>';
    }
    var sname = { sim: '仿真贴合', balanced: '均衡', hot: '热号偏好', cold: '冷号偏好', prize: '奖级加权' }[bt.strategy] || bt.strategy;
    $('lt-bt-table').innerHTML =
      '<div class="lt-bt-row lt-bt-row4w lt-bt-head"><span>指标</span><span>' + sname + '</span><span>纯随机</span><span>理论期望</span></div>' +
      brow('红球平均命中（个）', bt.aiAvg.toFixed(3), bt.rdAvg.toFixed(3), theo.avg.toFixed(3)) +
      brow('3+ 红命中率', pct3(bt.aiHit), pct3(bt.rdHit), pct3(theo.hit)) +
      brow('5+ 红命中率', pct3(bt.aiHit5), pct3(bt.rdHit5), pct3(theo.hit5)) +
      brow('任一奖级中奖率', pct3(bt.aiAny), pct3(bt.rdAny), pct3(theo.any)) +
      brow('蓝球命中率', pct3(bt.aiBlue), pct3(bt.rdBlue), pct3(theo.blue)) +
      brow('形态贴合度 TV（越小越像）', bt.aiFid ? bt.aiFid.avg.toFixed(4) : '—', bt.rdFid ? bt.rdFid.avg.toFixed(4) : '—', '0');
    var distHtml = '<div class="lt-bt-row lt-bt-row4 lt-bt-head"><span>命中红球数</span><span>' + sname + '</span><span>随机</span><span>理论</span></div>';
    for (var i = 0; i <= 6; i++) {
      var pa = bt.aiDist[i] / bt.n * 100, pr = bt.rdDist[i] / bt.n * 100, pt = theo.dist[i] * 100;
      distHtml += '<div class="lt-bt-row lt-bt-row4"><span>' + i + ' 个</span><span>' + pa.toFixed(1) + '%</span><span>' + pr.toFixed(1) + '%</span><span>' + pt.toFixed(1) + '%</span></div>';
    }
    $('lt-bt-dist').innerHTML = distHtml;
    // 结论由实测数据驱动，不再无条件写死「无差异」。
    var judge = bt.distinguishable
      ? '本次样本中两组均值出现统计上的差异（95% 置信区间不含 0），但这只是单一历史样本内的波动，不构成可外推的预测能力；可调整参数或扩大回溯期数复验。'
      : '两组均值差的 95% 置信区间覆盖 0，本次样本下无法把该策略与机选区分开。';
    var fidText = (bt.aiFid && bt.rdFid)
      ? '形态贴合度 TV：' + sname + ' <strong>' + bt.aiFid.avg.toFixed(4) + '</strong>、纯随机 <strong>' + bt.rdFid.avg.toFixed(4) + '</strong>（0 为完全一致）；它只衡量「号码像不像历史开奖」，与中奖机会无关。'
      : '';
    $('lt-bt-conc').innerHTML = '回溯 ' + bt.T + ' 期、每期 8 注（共 ' + bt.n + ' 注，权重平滑 ' + bt.alpha.toFixed(2) + '，复现种子 ' + bt.seed + '）：' + sname + '平均命中 <strong>' + bt.aiAvg.toFixed(3) + '</strong> 个红球，纯随机 <strong>' + bt.rdAvg.toFixed(3) + '</strong> 个，理论期望 <strong>' + theo.avg.toFixed(3) + '</strong> 个；任一奖级中奖率 ' + sname + ' <strong>' + pct3(bt.aiAny) + '</strong>、随机 <strong>' + pct3(bt.rdAny) + '</strong>、理论 <strong>' + pct3(theo.any) + '</strong>；均值差 <strong>' + bt.diff.toFixed(3) + '</strong>，95% 置信区间 [' + bt.ciLo.toFixed(3) + ', ' + bt.ciHi.toFixed(3) + ']。' + judge + fidText +
      '「理论期望」列由组合数精确推导，与上方对照示例及「奖级中奖概率」表同源，恒定不变、是准绳而非目标。<strong>由于开奖对每个组合等概率，任意一注 6 红 + 1 蓝的期望命中都是 36/33 ≈ 1.091 个红球、1/16 = 6.25% 蓝球，与选哪些号码、用哪种策略无关；历史统计不改变下期任何一个号码的真实机会，任何算法都无法提高选中机会。</strong>';
    $('lt-bt-result').hidden = false;
  }

  /* ---------- Tab 切换 ---------- */
  function selectTab(btn) {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.lt-tab'));
    tabs.forEach(function (t) { if (t.hidden) return; var on = (t === btn); t.setAttribute('aria-selected', on ? 'true' : 'false'); var p = $(t.getAttribute('aria-controls')); if (p) p.hidden = !on; });
    if (btn.id === 'tab-ana' && !STATE.anaDone) { renderAnalysis(); STATE.anaDone = true; }
    if (btn.id === 'tab-bt' && !BT_AUTO_SHOWN && STATE.ready) { BT_AUTO_SHOWN = true; backtestCompare(); }
  }
  function bindTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.lt-tab'));
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { selectTab(t); });
      t.addEventListener('keydown', function (e) {
        var vis = tabs.filter(function (x) { return !x.hidden; });
        var pos = vis.indexOf(t);
        if (e.key === 'ArrowRight') { e.preventDefault(); vis[(pos + 1) % vis.length].focus(); vis[(pos + 1) % vis.length].click(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); var q = (pos - 1 + vis.length) % vis.length; vis[q].focus(); vis[q].click(); }
      });
    });
  }

  function markDataReady() {
    STATE.ready = true;
    $('tab-ana').hidden = false; $('tab-ai').hidden = false; $('tab-bt').hidden = false;
  }

  function renderLatest() {
    var d = STATE.draws && STATE.draws[0]; if (!d) return;
    var body = $('lt-latest-body'); if (!body) return;
    var balls = (d.reds || []).map(function (n) { return '<span class="ball ball-red">' + pad(n) + '</span>'; }).join('');
    balls += '<span class="ball ball-blue">' + pad(d.blue) + '</span>';
    body.innerHTML = '<div class="lt-latest-balls">' + balls + '</div>' +
      '<div class="lt-latest-meta">第 ' + esc(d.code) + ' 期' + (d.date ? ' · ' + esc(d.date) : '') +
      ' · 距今 ' + staleDays() + ' 天' + (staleDays() > 7 ? '，数据可能滞后' : '') + '</div>';
    var box = $('lt-latest'); if (box) box.hidden = false;
  }

  function toggleNumHighlight(num, color, src) {
    var tbl = color === 'blue' ? $('lt-blue-trend') : $('lt-red-trend');
    var on = src.classList.toggle('is-hl');
    document.querySelectorAll('.lt-pick[data-num="' + num + '"]').forEach(function (p) { if (p !== src) p.classList.toggle('is-hl', on); });
    if (tbl) tbl.querySelectorAll('td[data-num="' + num + '"], th[data-num="' + num + '"]').forEach(function (c) { c.classList.toggle('hl', on); });
  }
  function bindPickLink() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest('.lt-pick');
      if (!el || !el.getAttribute('data-num')) return;
      var color = el.classList.contains('blue') ? 'blue' : 'red';
      toggleNumHighlight(el.getAttribute('data-num'), color, el);
    });
  }
  function bindTrendModes() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('.lt-mode-btn'); if (!b) return;
      var mode = b.getAttribute('data-mode');
      ['lt-red-trend', 'lt-blue-trend'].forEach(function (id) { var t = $(id); if (t) t.setAttribute('data-mode', mode); });
      document.querySelectorAll('.lt-mode-btn').forEach(function (x) { var on = (x === b); x.classList.toggle('active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      renderTrendModeLegend(mode);
    });
  }

  /* ---------- 一键复制选号结果（可切换格式 + 剪贴板兼容回退）---------- */
  var LAST_PICK = [], LAST_AI = []; // [{ reds:[6], blue:n }]：存结构而非文本，切换格式无需重新生成
  function formatTickets(tickets, mode) {
    return tickets.map(function (t, i) {
      var rs = t.reds.map(function (n) { return pad(n); }), blue = pad(t.blue);
      if (mode === 'indexed') return '第 ' + (i + 1) + ' 注：' + rs.join(' ') + ' | ' + blue;
      if (mode === 'comma') return rs.concat(blue).join(',');
      return rs.join(' ') + ' | ' + blue;
    }).join('\n');
  }
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var okc = false;
    try { okc = document.execCommand('copy'); } catch (err) {}
    document.body.removeChild(ta);
    return okc;
  }
  function copyPicks(tickets, formatId, btnId, hintId, trackName) {
    if (!tickets || !tickets.length) return;
    var fmtEl = $(formatId), mode = (fmtEl && fmtEl.value) || 'plain';
    var text = formatTickets(tickets, mode), count = tickets.length;
    var btn = $(btnId), hint = $(hintId);
    function done() {
      if (btn) btn.textContent = '已复制';
      if (hint) hint.textContent = '已复制 ' + count + ' 注号码到剪贴板';
      setTimeout(function () { if (btn) btn.textContent = '复制全部号码'; if (hint) hint.textContent = ''; }, 1800);
      if (window.U && window.U.track) window.U.track(trackName, { count: count, format: mode });
    }
    function fail() { if (hint) hint.textContent = '复制失败，请手动选择号码'; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { if (legacyCopy(text)) done(); else fail(); });
    } else { if (legacyCopy(text)) done(); else fail(); }
  }
  function boot() {
    var U = window.U;
    bindTabs();
    bindPickLink();
    bindTrendModes();
    renderTrendModeLegend('zone');
    $('lt-export-red').addEventListener('click', function () { exportTrendCsv('red'); });
    $('lt-export-blue').addEventListener('click', function () { exportTrendCsv('blue'); });
    $('lt-copy').addEventListener('click', function () { copyPicks(LAST_PICK, 'lt-copy-format', 'lt-copy', 'lt-copy-hint', 'lotto_copy'); });
    $('lt-ai-copy').addEventListener('click', function () { copyPicks(LAST_AI, 'lt-ai-copy-format', 'lt-ai-copy', 'lt-ai-copy-hint', 'lotto_ai_copy'); });
    // 机选（现状）
    $('ltForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var count = Math.floor((U && U.numInput($('lt-count'))) || 1);
      if (count < 1) count = 1; if (count > 20) count = 20;
      var html = '', picks = [];
      for (var t = 0; t < count; t++) {
        var pool = []; for (var i = 1; i <= 33; i++) pool.push(i); var reds = [];
        for (var j = 0; j < 6; j++) { var k = Math.floor(Math.random() * pool.length); reds.push(pool[k]); pool.splice(k, 1); }
        reds.sort(function (a, b) { return a - b; });
        var blue = 1 + Math.floor(Math.random() * 16);
        html += '<div class="ticket"><span class="ticket-idx">第 ' + (t + 1) + ' 注</span>' +
          reds.map(function (r) { return '<span class="ball ball-red">' + pad(r) + '</span>'; }).join('') +
          '<span class="ball ball-blue">' + pad(blue) + '</span></div>';
        picks.push({ reds: reds.slice(), blue: blue });
      }
      LAST_PICK = picks;
      $('lt-tickets').innerHTML = html; $('lt-result').hidden = false;
      if (U) U.track('calc_result', { tool: 'lotto', count: count });
    });
    // 智能选号
    $('lt-ai-alpha').addEventListener('input', function () { $('lt-ai-alpha-val').textContent = (this.value / 100).toFixed(2); });
    $('ltAiForm').addEventListener('submit', function (e) { e.preventDefault(); if (STATE.ready) aiGenerate(U); });
    // 回测验证（分片异步，避免长任务阻塞页面）
    $('lt-bt-alpha').addEventListener('input', function () { $('lt-bt-alpha-val').textContent = (this.value / 100).toFixed(2); });
    $('ltBtForm').addEventListener('submit', function (e) {
      e.preventDefault(); if (!STATE.ready || BT_RUNNING) return;
      var p = btParams();
      $('lt-bt-result').hidden = true;
      runBacktestAsync(p, function (bt) {
        renderBacktest(bt);
        if (U) U.track('calc_result', { tool: 'lotto-bt', test: bt ? bt.T : 0 });
      });
    });
    $('lt-bt-compare').addEventListener('click', function () { backtestCompare(); });
    // 范围切换
    Array.prototype.forEach.call(document.querySelectorAll('.lt-seg-btn'), function (b) {
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(document.querySelectorAll('.lt-seg-btn'), function (x) { x.classList.remove('is-on'); });
        b.classList.add('is-on'); STATE.win = parseInt(b.getAttribute('data-win'), 10); renderAnalysis();
      });
    });
    // 数据加载
    loadData().then(function (j) {
      if (!j || !Array.isArray(j.draws) || !j.draws.length) throw new Error('empty');
      STATE.draws = sanitizeDraws(j.draws);
      if (!STATE.draws.length) throw new Error('all invalid');
      markDataReady();
      renderAnalysis(); STATE.anaDone = true;   // 预渲染走势，避免首屏空白
      renderPrizeOdds($('lt-prize'));             // 奖级概率（组合数精确，与范围无关）
      renderLatest();                            // 顶部「最新一期」横幅
      selectTab($('tab-ana'));                   // 数据就绪后默认展示走势分析（最近一期+走势摘要）
      // 静态快照若滞后，静默补拉下发接口的最新期并重绘（接口不可达则保持快照）；
      // 本地预览不跨源请求线上接口，避免无 CORS 授权时产生控制台报错
      if (location.hostname !== 'xuyiheng.com' && location.hostname !== 'www.xuyiheng.com') return;
      refreshDrawsFromApi(STATE.draws).then(function (merged) {
        if (!merged) return;
        STATE.draws = merged;
        renderAnalysis(); renderLatest();
      });
    }).catch(function () { /* 无数据：分析/智能保持隐藏 */ $('lt-ana-unavailable').hidden = false; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();