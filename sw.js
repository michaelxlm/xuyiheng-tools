'use strict';

/* ==========================================================================
 * sw.js · 一珩成长笔记（xuyiheng-tools）离线 Service Worker —— 模板（源文件）
 * --------------------------------------------------------------------------
 * ⚠ 本文件不是站点产物：站点根级 sw.js 由 scripts/build-offline-manifest.js
 *   用本模板 + data/offline-manifest.json 生成。改离线逻辑改这里，
 *   改离线范围改 data/tool-registry.json 的 offlineEligible，不要手改产物 sw.js。
 *   下方三个 CACHE_NAME / PRECACHE_URLS / OFFLINE_PAGES 赋值行是构建期注入点，
 *   变量名与赋值形式不可改（build-offline-manifest 按整行匹配，缺失即报错）。
 *
 * 离线范围口径（唯一事实源 = 工具注册表的 offlineEligible）
 *   offlineEligible = computationMode === 'local' && sensitiveFields.length === 0
 *   即只有「纯本地计算、且输入不含敏感字段」的工具页进清单，并同步预缓存其 /en/
 *   英文镜像及英文按需短语包。API / HYBRID 页离线算不出结果，缓存它们等于把
 *   不可用的页面伪装成可离线；含薪资、出生信息、健康数据等敏感字段的页面即使
 *   本地可算，也不把副本落到设备共享缓存里。
 *
 * 拦截边界（宁可不接管，也不错缓存）
 *   - 跨域请求全部透传：api.xuyiheng.com 接口、/public/ai-widget.js、广告券位；
 *   - 同源 /api/ 前缀一律透传（当前站内没有同源接口，留作前向保护）；
 *   - /assets/ 且文件名带内容哈希的资源不可变 → cache-first；裸文件名不缓存；
 *   - 文档与导航请求网络优先：在线永远拿最新，断网才回落预缓存副本；
 *     白名单之外不用首页副本冒充成功，把真实网络错误交回浏览器。
 * ========================================================================== */

var CACHE_NAME = "xuyiheng-tools-85cf9449f4";
var CACHE_PREFIX = 'xuyiheng-tools-';
var PRECACHE_URLS = [
  "/",
  "/index.html",
  "/calculator/unit.html",
  "/calculator/pension.html",
  "/calculator/decoration.html",
  "/calculator/size.html",
  "/calculator/scientific.html",
  "/calculator/discount.html",
  "/calculator/date-calc.html",
  "/calculator/due-date.html",
  "/calculator/pace.html",
  "/calculator/pet-age.html",
  "/calculator/percentage.html",
  "/calculator/overtime.html",
  "/calculator/height-predict.html",
  "/calculator/fuel-cost.html",
  "/probability.html",
  "/random.html",
  "/vision.html",
  "/lotto.html",
  "/tool/json-formatter.html",
  "/tool/regex-tester.html",
  "/tool/encoder.html",
  "/tool/timestamp.html",
  "/tool/uuid.html",
  "/tool/markdown.html",
  "/tool/image-studio.html",
  "/tool/pdf-tools.html",
  "/combo/workflow.html",
  "/en/",
  "/en/index.html",
  "/en/calculator/unit.html",
  "/en/calculator/pension.html",
  "/en/calculator/decoration.html",
  "/en/calculator/size.html",
  "/en/calculator/scientific.html",
  "/en/calculator/discount.html",
  "/en/calculator/date-calc.html",
  "/en/calculator/due-date.html",
  "/en/calculator/pace.html",
  "/en/calculator/pet-age.html",
  "/en/calculator/percentage.html",
  "/en/calculator/overtime.html",
  "/en/calculator/height-predict.html",
  "/en/calculator/fuel-cost.html",
  "/en/probability.html",
  "/en/random.html",
  "/en/vision.html",
  "/en/lotto.html",
  "/en/tool/json-formatter.html",
  "/en/tool/regex-tester.html",
  "/en/tool/encoder.html",
  "/en/tool/timestamp.html",
  "/en/tool/uuid.html",
  "/en/tool/markdown.html",
  "/en/tool/image-studio.html",
  "/en/tool/pdf-tools.html",
  "/en/combo/workflow.html",
  "/assets/css/editorial-grid.SzNKhhpMqk.css",
  "/assets/css/site-shell.wEUZu-p64F.css",
  "/assets/css/theme.min.Z8un1FHvG2.css",
  "/assets/css/tokens.min._hpeOaAgvZ.css",
  "/assets/css/ui-baseline.jeRegAWpk1.css",
  "/assets/img/favicon.svg",
  "/assets/img/icons.52xuZz_Aas.svg#i-bar-chart-2",
  "/assets/img/icons.52xuZz_Aas.svg#i-book-open",
  "/assets/img/icons.52xuZz_Aas.svg#i-braces",
  "/assets/img/icons.52xuZz_Aas.svg#i-car",
  "/assets/img/icons.52xuZz_Aas.svg#i-clock",
  "/assets/img/icons.52xuZz_Aas.svg#i-code",
  "/assets/img/icons.52xuZz_Aas.svg#i-compass",
  "/assets/img/icons.52xuZz_Aas.svg#i-dollar-sign",
  "/assets/img/icons.52xuZz_Aas.svg#i-droplet",
  "/assets/img/icons.52xuZz_Aas.svg#i-eye",
  "/assets/img/icons.52xuZz_Aas.svg#i-file-text",
  "/assets/img/icons.52xuZz_Aas.svg#i-fingerprint",
  "/assets/img/icons.52xuZz_Aas.svg#i-grid",
  "/assets/img/icons.52xuZz_Aas.svg#i-heart",
  "/assets/img/icons.52xuZz_Aas.svg#i-home",
  "/assets/img/icons.52xuZz_Aas.svg#i-key",
  "/assets/img/icons.52xuZz_Aas.svg#i-percent",
  "/assets/img/icons.52xuZz_Aas.svg#i-repeat",
  "/assets/img/icons.52xuZz_Aas.svg#i-search",
  "/assets/img/icons.52xuZz_Aas.svg#i-shield",
  "/assets/img/icons.52xuZz_Aas.svg#i-shuffle",
  "/assets/img/icons.52xuZz_Aas.svg#i-smile",
  "/assets/img/icons.52xuZz_Aas.svg#i-star",
  "/assets/img/icons.52xuZz_Aas.svg#i-tag",
  "/assets/img/icons.52xuZz_Aas.svg#i-target",
  "/assets/img/icons.52xuZz_Aas.svg#i-type",
  "/assets/img/icons.52xuZz_Aas.svg#i-wind",
  "/assets/img/icons.52xuZz_Aas.svg#i-workflow",
  "/assets/js/a11y.min.pA_Px_NmfK.js",
  "/assets/js/combo-popularity.vg8ASoVfCI.js",
  "/assets/js/compare.min.mSGw1MtDYx.js",
  "/assets/js/core/result-view.min.usyoABjs1d.js",
  "/assets/js/core/result.min.iKzMR7wFAt.js",
  "/assets/js/en-phrases.core.min.yx7klqNMFM.js",
  "/assets/js/en-phrases.g-calc.min.BwLM72aIDb.js",
  "/assets/js/en-phrases.g-combo.min.Wex43bB6h-.js",
  "/assets/js/en-phrases.g-tools.min.ez2k2mWBDt.js",
  "/assets/js/history.min.NixonSsEeM.js",
  "/assets/js/http-api.min.oY-DVcGx5H.js",
  "/assets/js/layout.min.fdruZkueLf.js",
  "/assets/js/pages/calculator-discount.min.puxB3-LhH2.js",
  "/assets/js/pages/calculator-percentage.min.q2xwG8MgEu.js",
  "/assets/js/pages/calculator-scientific.min.xXgLw9vD5q.js",
  "/assets/js/pages/calculator-unit.min.g2QqEf5pV5.js",
  "/assets/js/pages/combo-workflow.min.V5TCjHhyU6.js",
  "/assets/js/pages/home.min.4wKFEsyg0M.js",
  "/assets/js/pages/lotto.min.32dizcinLC.js",
  "/assets/js/pages/random.min.F9X9Lyzlvl.js",
  "/assets/js/pages/tool-encoder.min.8N4DBr-y-m.js",
  "/assets/js/pages/tool-image-studio.min.DPPawwA9N5.js",
  "/assets/js/pages/tool-json-formatter.min.UoJ3uKTjK3.js",
  "/assets/js/pages/tool-markdown.min.wTr2kg6cgh.js",
  "/assets/js/pages/tool-pdf-tools.min.CYK7I0tSxw.js",
  "/assets/js/pages/tool-regex-tester.min.c71up5uAre.js",
  "/assets/js/pages/tool-timestamp.min.HRDrwJaK0p.js",
  "/assets/js/pages/tool-uuid.min.j6dJRN9kJ4.js",
  "/assets/js/pages/vision.min.aSgiIVLe_o.js",
  "/assets/js/quick-nav.min.vUoFQSHCOZ.js",
  "/assets/js/site-i18n.en.min.AQ7ngqmg2w.js",
  "/assets/js/site-registry.en.min.GvknMpQQY0.js",
  "/assets/js/site-registry.xA8JfqOEve.js",
  "/assets/js/site-shell.as2dhxD0a3.js",
  "/assets/js/slot-loader.Uf5iMpBxU_.js",
  "/assets/js/sw-register.min.zsolTm4YYs.js",
  "/assets/js/tool-core.min.rVGoIvbW5F.js",
  "/assets/js/tool-state.min.ji9IfBbY4I.js",
  "/assets/js/tools/percentage.min.H8YWsCDOL0.js",
  "/assets/js/tools/random.min.zBHXcUbDCm.js",
  "/assets/js/tools/scientific.min.HRCwXD5H81.js",
  "/assets/js/tools/vision.min.I_dGKv8dPf.js",
  "/assets/js/tracker.min.gTNiDnKyF1.js",
  "/assets/js/utils.min.xjy8HH9TsT.js",
  "/assets/js/vendor/pdf-lib.min.D5pcrQeUHw.js",
  "/site.webmanifest"
];
var OFFLINE_PAGES = [
  "/",
  "/index.html",
  "/calculator/unit.html",
  "/calculator/pension.html",
  "/calculator/decoration.html",
  "/calculator/size.html",
  "/calculator/scientific.html",
  "/calculator/discount.html",
  "/calculator/date-calc.html",
  "/calculator/due-date.html",
  "/calculator/pace.html",
  "/calculator/pet-age.html",
  "/calculator/percentage.html",
  "/calculator/overtime.html",
  "/calculator/height-predict.html",
  "/calculator/fuel-cost.html",
  "/probability.html",
  "/random.html",
  "/vision.html",
  "/lotto.html",
  "/tool/json-formatter.html",
  "/tool/regex-tester.html",
  "/tool/encoder.html",
  "/tool/timestamp.html",
  "/tool/uuid.html",
  "/tool/markdown.html",
  "/tool/image-studio.html",
  "/tool/pdf-tools.html",
  "/combo/workflow.html",
  "/en/",
  "/en/index.html",
  "/en/calculator/unit.html",
  "/en/calculator/pension.html",
  "/en/calculator/decoration.html",
  "/en/calculator/size.html",
  "/en/calculator/scientific.html",
  "/en/calculator/discount.html",
  "/en/calculator/date-calc.html",
  "/en/calculator/due-date.html",
  "/en/calculator/pace.html",
  "/en/calculator/pet-age.html",
  "/en/calculator/percentage.html",
  "/en/calculator/overtime.html",
  "/en/calculator/height-predict.html",
  "/en/calculator/fuel-cost.html",
  "/en/probability.html",
  "/en/random.html",
  "/en/vision.html",
  "/en/lotto.html",
  "/en/tool/json-formatter.html",
  "/en/tool/regex-tester.html",
  "/en/tool/encoder.html",
  "/en/tool/timestamp.html",
  "/en/tool/uuid.html",
  "/en/tool/markdown.html",
  "/en/tool/image-studio.html",
  "/en/tool/pdf-tools.html",
  "/en/combo/workflow.html"
];

/* 预缓存逐条写入而非 addAll：单个资源 404 不应让整次安装失败（安装失败会让
   离线能力整体归零，而缺一项只影响那一项的离线可用）。 */
self.addEventListener('install', function (event) {
  event.waitUntil(PRECACHE_URLS.reduce(function (chain, url) {
    return chain.then(function () {
      return caches.open(CACHE_NAME).then(function (cache) {
        return cache.add(new Request(url, { cache: 'reload' }));
      });
    });
  }, Promise.resolve()).catch(function (error) {
    console.warn('[sw] 预缓存未完成：' + (error && error.message ? error.message : error));
  }).then(function () {
    return self.skipWaiting();
  }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) {
      return key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME;
    }).map(function (key) {
      return caches.delete(key);
    }));
  }).then(function () {
    return self.clients.claim();
  }));
});

function isOfflinePage(pathname) {
  if (OFFLINE_PAGES.indexOf(pathname) === -1) return false;
  return true;
}

/* 文档 / 工具页：网络优先，失败回落副本。命中网络时顺手刷新副本，
   使「在线用过一次」的页面在下次断网时仍可用。 */
function handlePage(request, pathname) {
  return fetch(request).then(function (response) {
    if (response && response.ok && isOfflinePage(pathname)) {
      var copy = response.clone();
      caches.open(CACHE_NAME).then(function (cache) {
        cache.put(request, copy);
      });
    }
    return response;
  }).catch(function (networkError) {
    return caches.match(request).then(function (cached) {
      if (cached) return cached;
      throw networkError;
    });
  });
}

/* 版本化静态资源：cache-first（URL 已含内容哈希令牌，同名即同内容，不会陈旧）。 */
function handleAsset(request, url) {
  if (!/\.[A-Za-z0-9_-]{8,12}\.[A-Za-z0-9]+$/.test(url.pathname)) return fetch(request);
  return caches.match(request).then(function (cached) {
    if (cached) return cached;
    return fetch(request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(request, copy);
        });
      }
      return response;
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0) return;

  if (url.pathname.indexOf('/assets/') === 0) {
    event.respondWith(handleAsset(request, url));
    return;
  }

  /* 只接管已知页面与站点入口；其余（图片上传、数据导出、未列入清单的路由、
     /data/ 与 /reports/ 等源目录）交回浏览器默认行为，不引入任何缓存语义。 */
  if (isOfflinePage(url.pathname)) {
    event.respondWith(handlePage(request, url.pathname));
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request));
  }
});
