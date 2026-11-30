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
 *   即只有「纯本地计算、且输入不含敏感字段」的工具页进清单。API / HYBRID 页
 *   离线算不出结果，缓存它们等于把不可用的页面伪装成可离线；含薪资、出生信息、
 *   健康数据等敏感字段的页面即使本地可算，也不把副本落到设备共享缓存里。
 *
 * 拦截边界（宁可不接管，也不错缓存）
 *   - 跨域请求全部透传：api.xuyiheng.com 接口、/public/ai-widget.js、广告券位；
 *   - 同源 /api/ 前缀一律透传（当前站内没有同源接口，留作前向保护）；
 *   - /assets/ 且文件名带内容哈希的资源不可变 → cache-first；裸文件名不缓存；
 *   - 文档与导航请求网络优先：在线永远拿最新，断网才回落预缓存副本；
 *     白名单之外不用首页副本冒充成功，把真实网络错误交回浏览器。
 * ========================================================================== */

var CACHE_NAME = "xuyiheng-tools-28b6bb18b8";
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
  "/assets/css/site-shell.vrqO04Tvur.css",
  "/assets/css/theme.min._9dG7F_7HQ.css",
  "/assets/css/tokens.min.h0LPLE_RBq.css",
  "/assets/css/ui-baseline.48H1dcK_d2.css",
  "/assets/img/favicon.svg",
  "/assets/img/icons.yZuu_BwHgL.svg#i-activity",
  "/assets/img/icons.yZuu_BwHgL.svg#i-bar-chart-2",
  "/assets/img/icons.yZuu_BwHgL.svg#i-calendar",
  "/assets/img/icons.yZuu_BwHgL.svg#i-car",
  "/assets/img/icons.yZuu_BwHgL.svg#i-cards",
  "/assets/img/icons.yZuu_BwHgL.svg#i-clock",
  "/assets/img/icons.yZuu_BwHgL.svg#i-compass",
  "/assets/img/icons.yZuu_BwHgL.svg#i-dollar-sign",
  "/assets/img/icons.yZuu_BwHgL.svg#i-droplet",
  "/assets/img/icons.yZuu_BwHgL.svg#i-edit-3",
  "/assets/img/icons.yZuu_BwHgL.svg#i-eye",
  "/assets/img/icons.yZuu_BwHgL.svg#i-file-text",
  "/assets/img/icons.yZuu_BwHgL.svg#i-gift",
  "/assets/img/icons.yZuu_BwHgL.svg#i-globe",
  "/assets/img/icons.yZuu_BwHgL.svg#i-grid",
  "/assets/img/icons.yZuu_BwHgL.svg#i-heart",
  "/assets/img/icons.yZuu_BwHgL.svg#i-home",
  "/assets/img/icons.yZuu_BwHgL.svg#i-lock",
  "/assets/img/icons.yZuu_BwHgL.svg#i-paw",
  "/assets/img/icons.yZuu_BwHgL.svg#i-percent",
  "/assets/img/icons.yZuu_BwHgL.svg#i-repeat",
  "/assets/img/icons.yZuu_BwHgL.svg#i-search",
  "/assets/img/icons.yZuu_BwHgL.svg#i-shield",
  "/assets/img/icons.yZuu_BwHgL.svg#i-shirt",
  "/assets/img/icons.yZuu_BwHgL.svg#i-shuffle",
  "/assets/img/icons.yZuu_BwHgL.svg#i-smile",
  "/assets/img/icons.yZuu_BwHgL.svg#i-star",
  "/assets/img/icons.yZuu_BwHgL.svg#i-sun",
  "/assets/img/icons.yZuu_BwHgL.svg#i-tag",
  "/assets/img/icons.yZuu_BwHgL.svg#i-taiji",
  "/assets/img/icons.yZuu_BwHgL.svg#i-target",
  "/assets/img/icons.yZuu_BwHgL.svg#i-trending-up",
  "/assets/img/icons.yZuu_BwHgL.svg#i-type",
  "/assets/js/combo-popularity.vg8ASoVfCI.js",
  "/assets/js/core/result-view.min.oH5PsVjom9.js",
  "/assets/js/core/result.min.iKzMR7wFAt.js",
  "/assets/js/http-api.min.o4BEWsjTre.js",
  "/assets/js/layout.min.oqBwG03Qtz.js",
  "/assets/js/pages/calculator-discount.min.puxB3-LhH2.js",
  "/assets/js/pages/calculator-percentage.min.q2xwG8MgEu.js",
  "/assets/js/pages/calculator-scientific.min.xXgLw9vD5q.js",
  "/assets/js/pages/calculator-unit.min.g2QqEf5pV5.js",
  "/assets/js/pages/home.min.4wKFEsyg0M.js",
  "/assets/js/pages/random.min.F9X9Lyzlvl.js",
  "/assets/js/pages/vision.min.aSgiIVLe_o.js",
  "/assets/js/site-registry.DEMB5u5rzi.js",
  "/assets/js/site-shell.F2h_-KiTgB.js",
  "/assets/js/slot-loader.brvQ-SnrH8.js",
  "/assets/js/sw-register.min.zsolTm4YYs.js",
  "/assets/js/tool-core.min.rVGoIvbW5F.js",
  "/assets/js/tool-state.min.loi_4u_BaZ.js",
  "/assets/js/tools/percentage.min.H8YWsCDOL0.js",
  "/assets/js/tools/random.min.zBHXcUbDCm.js",
  "/assets/js/tools/scientific.min.HRCwXD5H81.js",
  "/assets/js/tools/vision.min.I_dGKv8dPf.js",
  "/assets/js/tracker.min.6Vw4wT1y8h.js",
  "/assets/js/utils.min.Mt4tK_CGyu.js",
  "/assets/jsonld/01a798129d8c.OJpusqnTWZ.json",
  "/assets/jsonld/03eb6675f78a.Dqi5039_p3.json",
  "/assets/jsonld/05a89a81e315.fX4cPvW0EF.json",
  "/assets/jsonld/2237bcf9f45b.eVCV7_i1ak.json",
  "/assets/jsonld/239ec9a25d13.XZiuSP9A_-.json",
  "/assets/jsonld/3f6ecb8c4ca3.3eX0YxYusu.json",
  "/assets/jsonld/426cee604586.zAUaV-jp7I.json",
  "/assets/jsonld/4a1425c3058f.Ky1pEV71IL.json",
  "/assets/jsonld/5a4f63b31a13.O41EKamZry.json",
  "/assets/jsonld/84619c025f1d.sC8k60Ja50.json",
  "/assets/jsonld/8dbf367aa4a0.q0TrrLrB6h.json",
  "/assets/jsonld/a652c715c532.vV1fsiHbTd.json",
  "/assets/jsonld/d4cc0b89f770.0vsb4X0M6A.json",
  "/assets/jsonld/d8fdb781373c.M5gwEPzftn.json",
  "/assets/jsonld/df33058c59fd.9v9IXIRCxF.json",
  "/assets/jsonld/e0ff27262e39.WOCRifLsTn.json",
  "/assets/jsonld/ef80ecc0a209.UEIwAYuS5i.json",
  "/assets/jsonld/f469529c78e0.RSLl5AtAfY.json",
  "/assets/jsonld/f72eb52fba12.SvnSjpni58.json",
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
  "/lotto.html"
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
