'use strict';
/* ==========================================================================
   prerender.js · 构建期预渲染引擎（零依赖纯 Node）
   --------------------------------------------------------------------------
   为 data/pages.json 的每个路由生成完整静态 HTML：
     - head：charset/viewport/title/desc/keywords/canonical/OG/robots/favicon
     - FOUC 防护内联脚本（读 localStorage/prefers-color-scheme 落 data-theme）
     - body 壳：skip-link + header + site-body(sidebar + main[breadcrumb + 内容 + 广告/券位]) + bottom-nav + footer
     - JSON-LD（站点级 / 工具级 WebApplication / 面包屑）
     - 公共脚本按序：tracker → ad-slots → coupon-slot（页面脚本由各页模板自带）
   页面正文来自 templates/pages/<slug>.html；缺省用占位提示（迁移前占位）。
   URL 口径：首页 /，其余为显式 .html（如 /calculator/tax.html），与磁盘产物一一对应。

   由 build.js 调用：renderRoute(site, route, ctx) → HTML 字符串
   ctx = { manifest, nowIso }
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const P = require('./shared-partials');
const I = require('./icons');
/* 首屏主题 boot 走单源（WO-197 契约）：本行曾硬编码 localStorage.getItem("theme") 的两态
   写法，使本站长期停留在站群旧键上。契约 boot 先把 auto 解析成 light/dark 再写
   data-theme，并把本站历史键 theme 做一次性单向迁移到 mrx_theme。 */
const KIT = require('@xuyiheng/static-build-kit/shared-partials');
const { counts: toolCounts } = require('./tool-count');

const ROOT = path.resolve(__dirname, '..');
const TPL_DIR = path.join(ROOT, 'templates', 'pages');

/** 工具能力单一事实源：从 data/tool-registry.json 派生，供注册表、工具页与统计共用 */
let _registryCache = null;
function registryTools() {
  if (!_registryCache) {
    const file = path.join(ROOT, 'data', 'tool-registry.json');
    _registryCache = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')).tools || []) : [];
  }
  return _registryCache;
}
const CAP_MODE_LABEL = { local: '本地计算', api: '联网查询', hybrid: '本地+联网' };
function capClass(mode) {
  return mode === 'api' ? 'api' : (mode === 'hybrid' ? 'hybrid' : 'local');
}

/** 品牌图标（apple-touch-icon / manifest 共用，字体无关的内联 SVG） */
const BRAND_ICON_URI = 'data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%20512%20512%27%3E%3Crect%20width%3D%27512%27%20height%3D%27512%27%20rx%3D%2796%27%20fill%3D%27%232563eb%27%2F%3E%3Crect%20x%3D%27120%27%20y%3D%27120%27%20width%3D%27112%27%20height%3D%27112%27%20rx%3D%2724%27%20fill%3D%27%23fff%27%2F%3E%3Crect%20x%3D%27280%27%20y%3D%27120%27%20width%3D%27112%27%20height%3D%27112%27%20rx%3D%2724%27%20fill%3D%27%23bcd0ff%27%2F%3E%3Crect%20x%3D%27120%27%20y%3D%27280%27%20width%3D%27112%27%20height%3D%27112%27%20rx%3D%2724%27%20fill%3D%27%23bcd0ff%27%2F%3E%3Crect%20x%3D%27280%27%20y%3D%27280%27%20width%3D%27112%27%20height%3D%27112%27%20rx%3D%2724%27%20fill%3D%27%23fff%27%2F%3E%3C%2Fsvg%3E';

/** 路由 → 语义 slug（模板/页面资源文件名） */
function slugOf(route) {
  // 全站为显式 .html 文件（URL 与磁盘产物一一对应，无目录式 /x/ 路由）；
  // 直接基于 output 去 .html 后缀、再把 / 转 - 即可得到模板名（combo/index.html → combo-index）。
  const o = String(route.output || route.path + '.html' || '')
    .replace(/\.html$/, '');
  if (o === 'index' || o === '') return 'home';
  return o.replace(/\//g, '-');
}

/** 路由 → 站点绝对路径（显式 .html，首页为 /） */
function urlPathOf(route) {
  const p = String(route.path || '');
  if (!p || p === 'index') return '/';
  return '/' + p.replace(/^\/+|\/+$/g, '') + '.html';
}

/** WO-358：资源引用直接使用 manifest 中的文件名内容哈希 URL。 */
function sourceAssetUrl(rel) {
  return String(rel || '')
    .replace(/[?#].*$/, '')
    .replace(/(\.[A-Za-z0-9_-]{8,12})(\.[A-Za-z0-9]+)$/, '$2');
}

function assetUrl(rel, manifest) {
  const href = '/' + String(rel || '').replace(/^\/+/, '').replace(/[?#].*$/, '');
  return (manifest && manifest[sourceAssetUrl(href)]) || href;
}

/** 模板内遗留的裸名、旧哈希名或查询串统一按当前 manifest 重写。 */
function versionTemplateAssets(html, manifest) {
  return String(html || '').replace(
    /((?:src|href)=)(["'])(\/assets\/[^"'?#]+)(?:\?v=[^"']*)?\2/gi,
    (match, attr, quote, pathname) => attr + quote + assetUrl(pathname, manifest) + quote
  );
}

/* ---------------------------- JSON-LD ---------------------------- */
function buildJsonLd(site, route) {
  const origin = site.url.replace(/\/+$/, '');
  const pageUrl = origin + urlPathOf(route);
  const graph = [];

  if (route.path === 'index') {
    graph.push({
      '@type': 'WebSite',
      '@id': origin + '/#website',
      url: origin + '/',
      name: site.site_name,
      description: site.description,
      inLanguage: 'zh-CN',
      publisher: { '@id': origin + '/#organization' },
    });
    graph.push({
      '@type': 'Organization',
      '@id': origin + '/#organization',
      url: origin + '/',
      name: site.site_name,
      description: site.description,
      logo: origin + (site.logo || '/assets/img/logo.svg'),
    });
    // 全量工具清单：与首页可见卡片同源（site.sidebar_categories），参照 color-tool 首页 ItemList。
    // 不另设硬编码数组，新增/改名工具只改 site.json 并经 check-tools-sync 双向校验。
    const toolEntries = [];
    (site.sidebar_categories || []).forEach((cat) => {
      (cat.items || []).forEach((it) => {
        // WO-370：ItemList 只保留 position/name/url，描述由可见卡片与 site-registry.js 承载，避免首页内联重复膨胀。
        toolEntries.push({ '@type': 'ListItem', position: toolEntries.length + 1, name: it.label, url: origin + it.url });
      });
    });
    if (toolEntries.length) {
      graph.push({
        '@type': 'ItemList',
        '@id': origin + '/#tool-list',
        name: site.site_name + ' 全部工具',
        numberOfItems: toolEntries.length,
        itemListElement: toolEntries,
      });
    }
  }

  if (route.type === 'tool') {
    graph.push({
      '@type': 'WebApplication',
      name: route.title,
      url: pageUrl,
      description: route.description,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any',
      inLanguage: 'zh-CN',
      isAccessibleForFree: true,
    });
  } else {
    graph.push({
      '@type': 'WebPage',
      name: route.title,
      url: pageUrl,
      description: route.description,
      inLanguage: 'zh-CN',
      isPartOf: { '@id': origin + '/#website' },
    });
  }

  // 面包屑
  const crumbs = [{ name: '首页', item: origin + '/' }];
  if (route.path !== 'index') {
    crumbs.push({ name: route.title.split(' - ')[0], item: pageUrl });
  }
  graph.push({
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.item })),
  });

  // FAQPage：与正文模板里的可见「常见问题」同源（route.faq 由 data/pages.json 提供）
  if (route.indexable !== false && Array.isArray(route.faq) && route.faq.length) {
    graph.push({
      '@type': 'FAQPage',
      inLanguage: 'zh-CN',
      mainEntity: route.faq
        .filter(function (f) { return f && f.q && f.a; })
        .map(function (f) {
          return { '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } };
        }),
    });
  }

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
}

/* JSON-LD 必须内联：<script type="application/ld+json" src="..."> 是数据块，
   浏览器不会按 src 取文件，搜索引擎也读不到结构化数据。原 WO-370 外置方案已废弃。 */
function authorEntity(site) {
  const origin = site.url.replace(/\/+$/, '');
  return {
    '@type': 'Person',
    '@id': origin + '/about.html#author',
    name: 'Michaelxlm',
    url: origin + '/about.html',
    jobTitle: '独立开发者',
    description: 'Michaelxlm，独立开发者，主理明先生日常、cs调色盘、访客小站、小满券仓、小满美图、实测手记、年表拾遗、一珩成长笔记等多个站点，倡导隐私优先、开放标准与免费可达的 Web 体验。',
    sameAs: [ 'https://2002cs.com/about.html#author', 'https://xuliming.com/#author', 'https://antucao.com' ],
  };
}

function jsonLdDocument(site, route) {
  const doc = JSON.parse(buildJsonLd(site, route));
  doc['@graph'].push(authorEntity(site));
  return JSON.stringify(doc).replace(/</g, '\\u003c');
}

function buildJsonLdScript(route, ctx) {
  const site = ctx.site || requireJsonSite();
  return '<script type="application/ld+json">' + jsonLdDocument(site, route) + '</script>';
}

let _siteForJsonLd = null;
function requireJsonSite() {
  if (!_siteForJsonLd) _siteForJsonLd = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'site.json'), 'utf8'));
  return _siteForJsonLd;
}

function externalizeIconRefs(html, manifest) {
  const sprite = assetUrl('assets/img/icons.svg', manifest);
  return String(html || '').replace(/(<use\s+href=["'])#i-/gi, (match, prefix) => prefix + sprite + '#i-');
}

/* 工具页「相关工具」静态区块：构建期生成，无 JS 也完整，利于 SEO 与健壮性 */
function relatedToolsSection(route, site) {
  if (!route.path || route.path === 'index') return '';
  const cur = '/' + route.path + '.html';
  const cats = site.sidebar_categories || [];
  let cat = null;
  let others = [];
  for (const c of cats) {
    const items = c.items || [];
    if (items.some((it) => it.url === cur)) {
      cat = c;
      others = items.filter((it) => it.url !== cur);
      break;
    }
  }
  if (!cat || !others.length) return '';
  const idx = routesIndex();
  const cards = others.slice(0, 6).map((it) =>
    toolCardHtml({ url: it.url, label: it.label, icon: it.icon }, cat.label, idx, false)
  ).join('\n          ');
  return '        <section class="home-section" id="related" aria-label="相关工具">\n' +
    '          <h2 class="section-title"><span class="dot" aria-hidden="true"></span>相关工具</h2>\n' +
    '          <div class="tool-grid">\n          ' + cards + '\n          </div>\n' +
    '        </section>';
}

/* ---------------------------- 页级资源检测 ---------------------------- */
function hasPageAsset(kind, slug, ext) {
  // kind: 'css' | 'js' → assets/<kind>/pages/<slug>.<ext>
  return fs.existsSync(path.join(ROOT, 'assets', kind, 'pages', slug + '.' + ext));
}

/* ---------------------------- 读页面正文模板 ---------------------------- */
function loadContent(route, site) {
  if (route.path === 'index') return buildHomeContent(site);
  const slug = slugOf(route);
  const file = path.join(TPL_DIR, slug + '.html');
  if (fs.existsSync(file)) {
    let html = fs.readFileSync(file, 'utf8').trim();
    // WO-384：节气名称唯一事实源 data/solar-terms.json，构建期注入模板，避免页面与色卡各存一份。
    if (html.indexOf('/*SOLAR_TERMS_JSON*/') >= 0) {
      const solarTerms = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/solar-terms.json'), 'utf8'));
      html = html.replace('/*SOLAR_TERMS_JSON*/', JSON.stringify(solarTerms.groups));
    }
    return html;
  }
  // 无正文模板时的兜底：给出可用入口，不输出无信息量占位
  return [
    '        <section class="page-heading">',
    '          <h1>' + P.escapeHtml(route.title.split(' - ')[0]) + '</h1>',
    '          <p>' + P.escapeHtml(route.description || '') + '</p>',
    '        </section>',
    '        <div class="card"><p class="text-muted">可前往 <a href="/tools.html">全部工具</a> 选择需要的功能。</p></div>',
  ].join('\n');
}

/* ---------------------------- 首页正文（从 site.json 分类自动生成） ---------------------------- */
let _routesIndex = null;
function routesIndex() {
  if (_routesIndex) return _routesIndex;
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'pages.json'), 'utf8'));
  _routesIndex = {};
  (data.routes || []).forEach((r) => { _routesIndex[urlPathOf(r)] = r; });
  return _routesIndex;
}

const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.2-3.2"></path></svg>';
// 「场景组合」为主入口（见 buildHomeContent），FEATURED 退居「热门工具」次级区，放单点高频工具
const FEATURED = ['/calculator/tax.html', '/calendar.html', '/calculator/prepay.html', '/calculator/pension.html', '/calculator/baby-name.html', '/vision.html'];
// 娱乐向场景（与工具站专业调性区隔，卡片加「娱乐」徽标）
const ENTERTAINMENT = ['/combo/fun-test.html', '/combo/color-lab.html',
  '/fortune/bazi.html', '/fortune/ziwei.html', '/fortune/natal.html',
  '/fortune/horoscope.html', '/fortune/zodiac-match.html', '/fortune/tarot.html'];

/* WO-191 构建期可选热度覆盖：data/tool-popularity.json 有数据时按 clicks 降序
   重排 FEATURED；文件缺失 / tools 为空 / 无正点击数时返回 null，保持原硬编码
   顺序（诚实降级，不编造 PV）。数据由 scripts/aggregate-popularity.js 生成。 */
function featuredPopularity() {
  const f = path.join(ROOT, 'data', 'tool-popularity.json');
  if (!fs.existsSync(f)) return null;
  try {
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!d || !Array.isArray(d.tools) || !d.tools.length) return null;
    const clicks = {};
    d.tools.forEach((t) => {
      if (t && typeof t.url === 'string' && Number(t.clicks) > 0) {
        clicks[t.url] = (clicks[t.url] || 0) + Number(t.clicks);
      }
    });
    return Object.keys(clicks).length ? clicks : null;
  } catch (e) { return null; }
}

/* WO-191 决策页 next 位：读站内自营库存，并取 site-shell-registry.js 的 next 硬配额 */
function affiliateInventory() {
  const f = path.join(ROOT, 'data', 'affiliate-inventory.json');
  if (!fs.existsSync(f)) return [];
  try {
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    return Array.isArray(d) ? d : (d && Array.isArray(d.items) ? d.items : []);
  } catch (e) { return []; }
}
function nextQuota() {
  try { return require('./site-shell-registry').quotaFor('xuyiheng-tools').next; }
  catch (e) { return 1; }
}

function toolCardHtml(item, catLabel, idx, wide, badge) {
  const r = idx[item.url] || {};
  const iconMarkup = I.iconRef(item.icon);
  const key = P.catKey(catLabel);
  const ent = ENTERTAINMENT.indexOf(item.url) >= 0 ? '<span class="ent-badge" title="娱乐向内容，结果仅供娱乐参考">娱乐</span>' : '';
  const badgeHtml = badge ? '<span class="tool-badge">' + P.escapeHtml(badge) + '</span>' : '';
  return '          <a class="tool-card' + (wide ? ' is-wide' : '') + '"' + (key ? ' data-cat="' + key + '"' : '') + ' href="' + P.escapeHtml(item.url) + '">' +
    '<span class="tool-card-icon">' + iconMarkup + '</span>' +
    '<span class="tool-card-title">' + P.escapeHtml(item.label) + ent + badgeHtml + '</span>' +
    '<span class="tool-card-desc">' + P.escapeHtml((r.description || '').slice(0, 60)) + '</span></a>';
}

/* 首页「全部工具速览」：把 site.json 的全部工具按分类压成一屏可见的紧凑入口，
   参照 color-tool 首页把工具直接摆出来的做法。仍由 site.sidebar_categories 单一源派生。 */
function buildQuickTools(site) {
  const cats = site.sidebar_categories || [];
  const total = cats.reduce((n, c) => n + (c.items || []).length, 0);
  const groups = cats.map((cat) => {
    const key = P.catKey(cat.label);
    const links = (cat.items || []).map((it) =>
      '<a class="quick-link" href="' + P.escapeHtml(it.url) + '">' + P.escapeHtml(it.label) + '</a>'
    ).join('');
    return '          <div class="quick-group"' + (key ? ' data-cat="' + P.escapeHtml(key) + '"' : '') + '>\n' +
      '            <h3 class="quick-group-title">' + P.escapeHtml(cat.label) + '<span class="count">' + (cat.items || []).length + '</span></h3>\n' +
      '            <div class="quick-links">' + links + '</div>\n' +
      '          </div>';
  }).join('\n');
  return [
    '        <section class="home-section home-quick" id="all-tools">',
    '          <h2 class="section-title"><span class="dot" aria-hidden="true"></span>全部工具 · 一屏速览<span class="count">' + total + '</span></h2>',
    '          <p class="section-sub">按类别列出全部工具（' + toolCounts().tools + ' 个独立工具 + 1 个场景组合总览），点名称直接打开；下方是带说明的卡片视图。</p>',
    '          <div class="quick-grid">',
    groups,
    '          </div>',
    '        </section>',
  ].join('\n');
}

/* 无 JS 兜底：color-tool 同款 <noscript> 全量工具清单，侧栏单源派生 */
function buildNoscriptToolList(site) {
  const lines = ['  <noscript>', '    <div class="noscript-tools">', '      <h2>全部工具</h2>', '      <ul>'];
  (site.sidebar_categories || []).forEach((cat) => {
    (cat.items || []).forEach((it) => {
      // WO-370：noscript 兜底只留工具名与链接，描述见可见卡片与 site-registry.js，避免重复正文。
      lines.push('        <li><a href="' + P.escapeHtml(it.url) + '">' + P.escapeHtml(it.label) + '</a></li>');
    });
  });
  lines.push('      </ul>', '      <p>本地计算工具的输入不上传服务器，实时查询类工具需联网获取公开数据；无需注册登录。启用 JavaScript 可使用搜索与分类定位。</p>', '    </div>', '  </noscript>');
  return lines.join('\n');
}

/* WORKBENCH-2026 · 首页工具台
   默认放随机数工具（真实点击最高）：表单 DOM id 与 templates/pages/random.html 完全一致，
   直接复用 pages/random.js + tools/random.js，计算逻辑零改动。切换工具下拉跳到对应工具页，
   不在首页重复实现其余工具脚本。侧栏只用真实数据，不编造公告。 */
function buildHomeWorkbench(site) {
  const idx = routesIndex();
  const switchUrls = ['/random.html', '/calculator/tax.html', '/calendar.html',
    '/calculator/body-fat.html', '/combo/buy-house.html'];
  const switchLinks = switchUrls.filter((u) => idx[u]).map((u) =>
    '            <a href="' + P.escapeHtml(u) + '">' + P.escapeHtml(idx[u].title || u) + '</a>'
  ).join('\n');

  const workbench = [
    '        <section class="wb-workbench" aria-label="随机数工具台">',
    '          <div class="wb-panel">',
    '            <div class="wb-panel-head">',
    '              <div><h2>随机数生成器</h2><span class="wb-sub">浏览器本地生成，不上传输入</span></div>',
    '              <details class="wb-switch"><summary>切换工具</summary>',
    '                <div class="wb-switch-panel">',
    switchLinks,
    '                </div>',
    '              </details>',
    '            </div>',
    '            <form class="card" id="rndForm">',
    '              <div class="field-grid">',
    '                <div class="form-group"><label class="form-label" for="rnd-min">最小值</label><div class="input-with-unit"><input class="form-input" id="rnd-min" type="number" inputmode="numeric" step="1" value="1" required></div></div>',
    '                <div class="form-group"><label class="form-label" for="rnd-max">最大值</label><div class="input-with-unit"><input class="form-input" id="rnd-max" type="number" inputmode="numeric" step="1" value="100" required></div></div>',
    '                <div class="form-group"><label class="form-label" for="rnd-count">生成个数</label><div class="input-with-unit"><input class="form-input" id="rnd-count" type="number" inputmode="numeric" min="1" max="1000" step="1" value="1" required><span class="unit-tag">个</span></div></div>',
    '              </div>',
    '              <div class="form-row">',
    '                <div class="form-group"><label class="form-label" for="rnd-type">数值类型</label><select class="form-select" id="rnd-type"><option value="int">整数</option><option value="float">小数（2 位）</option></select></div>',
    '                <div class="form-group"><label class="form-label" for="rnd-unique">重复设置</label><select class="form-select" id="rnd-unique"><option value="allow">允许重复</option><option value="norep">整数不重复</option></select></div>',
    '              </div>',
    '              <p id="rnd-error" class="form-error" role="alert" hidden></p>',
    '              <div class="btn-row"><button class="btn btn-primary" type="submit" data-track="calc_click" data-track-props=\'{"tool":"random"}\'>生成随机数</button></div>',
    '            </form>',
    '          </div>',
    '          <div class="wb-panel wb-preview">',
    '            <div class="wb-preview-label">结果预览</div>',
    '            <div class="wb-preview-empty">',
    '              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><path d="M14 14h3v3h-3zM19 19h2v2h-2z"></path></svg>',
    '              <span>设置参数后点击生成，结果将在这里显示</span>',
    '            </div>',
    '            <div class="result-box" id="rnd-result" hidden aria-live="polite">',
    '              <div class="result-row"><div><div class="result-label">生成结果</div><div class="result-value" id="rnd-out" style="font-size:var(--text-xl);word-break:break-all">--</div></div></div>',
    '              <dl class="result-detail" id="rnd-detail"></dl>',
    '              <div id="rnd-explain" class="mt-4"></div>',
    '              <div class="btn-row"><button class="btn btn-secondary" type="button" id="rnd-copy">复制结果</button></div>',
    '            </div>',
    '          </div>',
    '        </section>',
  ].join('\n');

  // 应用方案：场景组合单源派生（图标网格，打开即用）；描述按句读收尾，避免硬切半句
  const briefDesc = (s, max) => {
    const t = String(s || '').trim();
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    const stop = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('，'), cut.lastIndexOf('；'));
    return (stop >= max * 0.55 ? cut.slice(0, stop + 1) : cut) + '…';
  };
  const comboCat = (site.sidebar_categories || []).find((c) => c.label === '场景组合');
  const apps = comboCat ? (comboCat.items || []).map((item) => {
    const r = idx[item.url] || {};
    return '          <a class="wb-app" href="' + P.escapeHtml(item.url) + '">' +
      '<span class="wb-app-ico"><svg class="ico" aria-hidden="true" focusable="false"><use href="#i-' + (item.icon || 'tool') + '"></use></svg></span>' +
      '<span class="wb-app-name">' + P.escapeHtml(item.label) + '</span>' +
      '<span class="wb-app-desc">' + P.escapeHtml(briefDesc(r.description, 46)) + '</span></a>';
  }).join('\n') : '';

  // 侧栏：常用工具取真实点击数据（无数据时回退到热门硬编码），不编造更新公告
  const pop = featuredPopularity();
  let common = [];
  if (pop) {
    common = Object.keys(pop).filter((u) => idx[u]).sort((a, b) => pop[b] - pop[a]).slice(0, 4);
  }
  if (!common.length) common = FEATURED.filter((u) => idx[u]).slice(0, 4);
  const commonHtml = common.map((u) =>
    '            <li><a href="' + P.escapeHtml(u) + '">' + P.escapeHtml(idx[u].title || u) + '</a></li>'
  ).join('\n');

  const lower = [
    '        <section class="wb-lower" aria-label="应用方案与常用工具">',
    '          <div class="wb-apps">',
    '            <div class="wb-section-title"><h2>应用方案</h2><a href="/tools.html">查看全部工具 →</a></div>',
    '            <div class="wb-appgrid">',
    apps,
    '            </div>',
    '          </div>',
    '          <aside class="wb-aside">',
    '            <div class="wb-mini-card">',
    '              <h3>使用提示</h3>',
    '              <ul>',
    '                <li><a href="/about.html">能力透明·按需选择<small>本地计算不上传输入，联网查询仅取所填条件</small></a></li>',
    '                <li><a href="/privacy.html">隐私说明<small>无注册登录，结果仅存本地</small></a></li>',
    '              </ul>',
    '            </div>',
    '            <div class="wb-mini-card">',
    '              <h3>大家常用</h3>',
    '              <ul>',
    commonHtml,
    '              </ul>',
    '            </div>',
    '          </aside>',
    '        </section>',
  ].join('\n');

  const personal = [
    '        <section class="wb-personal" id="homePersonal" hidden aria-label="我的收藏与最近使用">',
    '          <div class="wb-section-title"><h2>我的收藏与最近使用</h2><a href="/combo/workflow.html">编排工作流 →</a></div>',
    '          <div class="chips" id="homePersonalTabs" role="tablist">',
    '            <button type="button" class="chip active" data-tab="fav" role="tab" aria-pressed="true">我的收藏</button>',
    '            <button type="button" class="chip" data-tab="recent" role="tab" aria-pressed="false">最近使用</button>',
    '          </div>',
    '          <div class="tool-grid mt-2" id="homePersonalGrid"></div>',
    '        </section>',
  ].join('\n');
  return workbench + '\n' + lower + '\n' + personal;
}

function buildHomeContent(site) {
  const idx = routesIndex();
  const cats = site.sidebar_categories || [];
  const flat = {};
  cats.forEach((cat) => (cat.items || []).forEach((it) => { flat[it.url] = { label: it.label, cat: cat.label, icon: it.icon }; }));
  // WO-454：hero 工具数由 tool-registry.json 派生（45 独立工具），不再数侧栏条目（含 combo 汇总页=46）。
  const total = toolCounts().tools;

  const hero = [
    '        <section class="home-hero">',
    '          <span class="hero-badge">✦ ' + total + ' 个免费在线工具 · 本地计算 + 联网查询</span>',
    '          <h1>' + P.escapeHtml(site.site_name) + '</h1>',
    '          <p class="hero-sub">' + P.escapeHtml(site.description) + '</p>',
    '          <form class="hero-search" action="/search.html" method="get" role="search">',
    '            ' + SEARCH_ICON,
    '            <input type="search" name="q" placeholder="搜索工具" aria-label="搜索工具" autocomplete="off">',
    '            <button class="btn btn-primary" type="submit">搜索</button>',
    '          </form>',
    '        </section>',
  ].join('\n');

  // 主入口：场景组合（决策流）——把离散单点工具聚合成买房/买车/健康/理财/人生规划等决策入口，首屏优先展示
  const comboCat = cats.find((c) => c.label === '场景组合');
  const comboKey = comboCat ? P.catKey(comboCat.label) : '';
  let scenario = '';
  if (comboCat && (comboCat.items || []).length) {
    const scCards = comboCat.items.map((item) => {
      const r = idx[item.url] || {};
      const iconMarkup = I.iconRef(item.icon);
      const ent = ENTERTAINMENT.indexOf(item.url) >= 0 ? '<span class="ent-badge" title="娱乐向内容，结果仅供娱乐参考">娱乐</span>' : '';
      return '          <a class="tool-card is-wide"' + (comboKey ? ' data-cat="' + comboKey + '"' : '') + ' href="' + P.escapeHtml(item.url) + '">' +
        '<span class="tool-card-icon">' + iconMarkup + '</span>' +
        '<span class="tool-card-title">' + P.escapeHtml(item.label) + ent + '</span>' +
        '<span class="tool-card-desc">' + P.escapeHtml((r.description || '').slice(0, 60)) + '</span></a>';
    }).join('\n');
    scenario = [
      '        <section class="home-section home-scenario" id="cat-' + P.escapeHtml(comboKey) + '"' + (comboKey ? ' data-cat="' + comboKey + '"' : '') + '>',
      '          <h2 class="section-title"><span class="dot" aria-hidden="true"></span>按场景进入 · 一站算清<span class="count">' + comboCat.items.length + '</span></h2>',
      '          <p class="section-sub">把分散的单点工具聚合成决策流：买房、买车、健康体检、理财宝箱、人生规划，进一个场景算清一整笔账。</p>',
      '          <div class="tool-grid">',
      scCards,
      '          </div>',
      '        </section>',
    ].join('\n');
  }

  // WO-191：有构建期热度覆盖时，热门区取「真实 PV 最高的在侧栏工具」Top 6；
  // 无数据时保持 FEATURED 硬编码顺序（诚实降级）。两者都须在 flat 内，绝不拼造 URL。
  // 说明：原实现只对 FEATURED 这 6 个重排，导致高 PV 但不在硬编码名单的工具（如 random）
  // 永远进不了热门区；本改法让真实统计真正生效，同时用上限 6 保持版位规模不变。
  const popularity = featuredPopularity();
  let featList;
  if (popularity) {
    const ranked = Object.keys(popularity)
      .filter((u) => flat[u] && popularity[u] > 0)
      .sort((a, b) => (popularity[b] || 0) - (popularity[a] || 0));
    // 真实 PV 不足 6 个时，余位用 FEATURED 补足（去重、仍在 flat 内）
    featList = ranked.slice(0, FEATURED.length).slice();
    FEATURED.forEach((u) => {
      if (featList.length < FEATURED.length && flat[u] && featList.indexOf(u) < 0) featList.push(u);
    });
  } else {
    featList = FEATURED.filter((u) => flat[u]).slice();
  }
  const featCards = featList.map((u, i) =>
    toolCardHtml({ url: u, label: flat[u].label, icon: flat[u].icon }, flat[u].cat, idx, i === 0, i === 0 ? '热门' : '')
  ).join('\n');
  const featured = [
    '        <section class="home-section" id="featured">',
    '          <h2 class="section-title"><span class="dot" aria-hidden="true"></span>热门工具</h2>',
    '          <div class="tool-grid">',
    featCards,
    '          </div>',
    '        </section>',
  ].join('\n');

  // 最近使用（动态区，layout.js 依据 localStorage['xt_recent'] 填充；无记录时整段隐藏）
  const recent = [
    '        <section class="home-section" id="recent" hidden>',
    '          <h2 class="section-title"><span class="dot" aria-hidden="true"></span>最近使用<a class="recent-clear" href="#" title="清除使用记录">清除</a></h2>',
    '          <div class="tool-grid" id="recent-grid"></div>',
    '        </section>',
  ].join('\n');

  const sections = cats.filter((cat) => cat !== comboCat).map((cat) => {
    const key = P.catKey(cat.label);
    const cards = (cat.items || []).map((item) => toolCardHtml(item, cat.label, idx, false)).join('\n');
    return '        <section class="home-section" id="cat-' + P.escapeHtml(key) + '"' + (key ? ' data-cat="' + key + '"' : '') + '>\n' +
      '          <h2 class="section-title"><span class="dot" aria-hidden="true"></span>' + P.escapeHtml(cat.label) + '<span class="count">' + (cat.items || []).length + '</span></h2>\n' +
      '          <div class="tool-grid">\n' + cards + '\n          </div>\n' +
      '        </section>';
  }).join('\n');

  // WORKBENCH-2026：首页只保留 hero + 工具台（默认工具 + 应用方案 + 侧栏），
  // 全部工具入口已上移到顶部菜单（shared-partials.renderHeader 的几个大类下拉），
  // 不再在首页堆 quick/scenario/featured/分类长目录。全量工具仍由 noscript 清单
  // 与 /tools.html 承载，SEO 与无 JS 降级不受影响。
  const workbench = buildHomeWorkbench(site);
  return hero + '\n' + workbench;
}

/* ---------------------------- 工具注册表（供前端动态拼卡片） ----------------------------
   输出 window.__TOOLS__（全量工具 {url,label,icon,cat,key,desc,mode,offline}）、
   window.__TOOL_STATS__（能力分布）与 window.__ENT__（娱乐向 URL 列表），
   供 layout.js 渲染「最近使用 / 相关工具」、工具箱 / 搜索页能力标签与无后端即时拼卡。
   能力字段由 data/tool-registry.json 单源派生，不另建第二份清单。 */
function prepareToolsRegistry(site) {
  const idx = routesIndex();
  const caps = {};
  registryTools().forEach((t) => { caps[t.url] = t; });
  const items = [];
  (site.sidebar_categories || []).forEach(function (cat) {
    const key = P.catKey(cat.label);
    (cat.items || []).forEach(function (it) {
      const r = idx[it.url] || {};
      const cap = caps[it.url] || {};
      items.push({
        url: it.url, label: it.label, icon: it.icon,
        cat: cat.label, key: key, desc: (r.description || '').slice(0, 60),
        mode: cap.computationMode || 'local', offline: !!cap.offlineEligible
      });
    });
  });
  const stats = {
    total: items.length,
    local: items.filter((t) => t.mode === 'local').length,
    api: items.filter((t) => t.mode === 'api').length,
    hybrid: items.filter((t) => t.mode === 'hybrid').length,
    offline: items.filter((t) => t.offline).length
  };
  // WO-191：注入决策页 next 位的站内自营库存与硬配额（供 combo-popularity.js 择优、限量渲染）
  const invJson = JSON.stringify(affiliateInventory()).replace(/</g, '\\u003c');
  // WO-370：全站共用注册表外置为可缓存脚本，避免每个 HTML 重复携带大块数据。
  const body = 'window.__TOOLS__=' + JSON.stringify(items) + ';window.__TOOL_STATS__=' + JSON.stringify(stats)
    + ';window.__ENT__=' + JSON.stringify(ENTERTAINMENT)
    + ';window.__AFFILIATE_INVENTORY__=' + invJson
    + ';window.__NEXT_QUOTA__=' + JSON.stringify(nextQuota()) + ';';
  const file = path.join(ROOT, 'assets', 'js', 'site-registry.js');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
  const sprite = path.join(ROOT, 'assets', 'img', 'icons.svg');
  fs.mkdirSync(path.dirname(sprite), { recursive: true });
  fs.writeFileSync(sprite, I.spriteDocument());
  // 英文版注册表覆盖脚本：与中文版同源同能力字段，仅工具名/描述/分类改为英文，
  // 由英文页在 site-registry.js 之后以 defer 加载，保证 tools.html / search.html 动态卡片英文化。
  const i18nPath = path.join(ROOT, 'data', 'i18n-en.json');
  if (fs.existsSync(i18nPath)) {
    const en = JSON.parse(fs.readFileSync(i18nPath, 'utf8'));
    const enItems = items.map((t) => {
      const m = en.tools[t.url] || [];
      return Object.assign({}, t, {
        label: m[0] || t.label, desc: m[1] || t.desc, cat: en.categories[t.key] || t.cat
      });
    });
    fs.writeFileSync(path.join(ROOT, 'assets', 'js', 'site-registry.en.js'),
      'window.__TOOLS__=' + JSON.stringify(enItems) + ';window.__ENT__=' + JSON.stringify(ENTERTAINMENT) + ';');
  }
}

function buildToolsRegistryScript(site, manifest) {
  // defer 脚本按文档顺序执行：头部先声明、底部各 defer 脚本仍在其后执行；
  // 列表页在 DOMContentLoaded 里读 window.__TOOLS__，时机同样安全。
  return '<script src="' + assetUrl('assets/js/site-registry.js', manifest) + '" defer></script>';
}

/* 源产物指纹：模板、路由元数据、注册表与公共脚本变化都会要求重新构建。 */
function sourceDigest(site, route) {
  const h = crypto.createHash('sha256');
  h.update(JSON.stringify(site));
  h.update(JSON.stringify(route));
  const registry = path.join(ROOT, 'data/tool-registry.json');
  if (fs.existsSync(registry)) h.update(fs.readFileSync(registry));
  const slug = slugOf(route);
  const template = route.path === 'index' ? null : path.join(TPL_DIR, slug + '.html');
  if (template && fs.existsSync(template)) h.update(fs.readFileSync(template));
  for (const rel of ['assets/js/tool-core.js', 'assets/js/utils.js', 'assets/js/pages/' + slug + '.js']) {
    const file = path.join(ROOT, rel);
    if (fs.existsSync(file)) h.update(rel).update(fs.readFileSync(file));
  }
  const registryData = fs.existsSync(registry) ? JSON.parse(fs.readFileSync(registry, 'utf8')) : { tools: [] };
  const tool = (registryData.tools || []).find((t) => t.route === route.path);
  if (tool && tool.module) {
    for (const rel of [
      'assets/js/core/result.js',
      'assets/js/core/result-view.js',
      'assets/js/tools/' + tool.module + '.js',
    ]) {
      const file = path.join(ROOT, rel);
      if (fs.existsSync(file)) h.update(rel).update(fs.readFileSync(file));
    }
    for (const policy of tool.policyDependencies || []) {
      const rel = 'data/policies/' + policy + '.json';
      const file = path.join(ROOT, rel);
      if (fs.existsSync(file)) h.update(rel).update(fs.readFileSync(file));
    }
  }
  return h.digest('hex').slice(0, 16);
}

/* ---------------------------- 主渲染 ---------------------------- */
function renderRoute(site, route, ctx) {
  ctx = ctx || {};
  const manifest = ctx.manifest || {};
  const slug = slugOf(route);
  const urlPath = urlPathOf(route);
  const origin = site.url.replace(/\/+$/, '');
  const canonical = origin + urlPath;
  const ogImage = site.og_image || (origin + '/og-cover.png');
  const indexable = route.indexable !== false;

  // head 资源
  const cssLinks = [
    '    <link rel="stylesheet" href="' + assetUrl('assets/css/tokens.min.css', manifest) + '">',
    '    <link rel="stylesheet" href="' + assetUrl('assets/css/theme.min.css', manifest) + '">',
  ];
  if (hasPageAsset('css', slug, 'css')) {
    cssLinks.push('    <link rel="stylesheet" href="' + assetUrl('assets/css/pages/' + slug + '.min.css', manifest) + '">');
  }
  const isFortune = String(route.path || '').indexOf('fortune/') === 0;
  const isHome = route.path === 'index';
  if (isFortune) {
    cssLinks.push('    <link rel="stylesheet" href="' + assetUrl('assets/css/fortune.min.css', manifest) + '">');
  }

  const registryData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tool-registry.json'), 'utf8'));
  const tool = (registryData.tools || []).find((t) => t.route === route.path);
  const scriptTags = [
    // 广告位使用独立分片，避免与小程序库存混用；ad-slots.js 默认 site 为 aiweb，必须显式声明。
    // 本地兜底用绝对路径（深层路由 /calculator/xxx/ 下相对路径会 404）。
    // TrackerConfig.project 用本站独立代号 xuyiheng-tools（WO-219）：旧代号 main-tool 与 uni-app 小程序共用，
    //   性能腿无法把本站 cwv 归因（多对一），独立后中台 seoPerfAudit 的 PROJECT_SITE_MAP 已登记本代号。
    '    <script>window.AdSlotsConfig={site:"xuyiheng-tools",fallbackSrc:"/assets/js/ad-slots.json"};window.TrackerConfig={project:\'xuyiheng-tools\'};</script>',
    '    <script src="' + assetUrl('assets/js/tracker.min.js', manifest) + '" defer></script>',
    // WO-210：ad-slots / coupon-slot 合并进 slot-loader.js（本站无 img-slot）；经 assetUrl 带 ?v=<token>。
    '    <script src="' + assetUrl('assets/js/slot-loader.js', manifest) + '" defer></script>',
    '    <script src="' + assetUrl('assets/js/utils.min.js', manifest) + '" defer></script>',
    // 共享计算内核：收敛贷款/复利/BMI/组合数等重复公式，须在 utils 之后、页面脚本之前
    '    <script src="' + assetUrl('assets/js/tool-core.min.js', manifest) + '" defer></script>',
    '    <script src="' + assetUrl('assets/js/http-api.min.js', manifest) + '" defer></script>',
    '    <script src="' + assetUrl('assets/js/layout.min.js', manifest) + '" defer></script>',
  ];
  if (tool && tool.module) {
    scriptTags.push('    <script src="' + assetUrl('assets/js/core/result.min.js', manifest) + '" defer></script>');
    scriptTags.push('    <script src="' + assetUrl('assets/js/core/result-view.min.js', manifest) + '" defer></script>');
    const policies = {};
    for (const policy of tool.policyDependencies || []) {
      const file = path.join(ROOT, 'data/policies', policy + '.json');
      if (!fs.existsSync(file)) throw new Error('工具 ' + tool.id + ' 缺少政策快照：' + policy);
      policies[policy] = JSON.parse(fs.readFileSync(file, 'utf8'));
    }
    const policyJson = JSON.stringify(policies).replace(/</g, '\\u003c');
    scriptTags.push('    <script>window.__TOOL_POLICIES__=' + policyJson + ';</script>');
  }
  if (isFortune) {
    // 命理计算已上移中台（main-api/app/lib/fortune-engine.js），站内只注入请求适配层。
    scriptTags.push('    <script src="' + assetUrl('assets/js/fortune-api.min.js', manifest) + '" defer></script>');
  }
  if (tool && tool.module) {
    scriptTags.push('    <script src="' + assetUrl('assets/js/tools/' + tool.module + '.min.js', manifest) + '" defer></script>');
  }
  if (hasPageAsset('js', slug, 'js')) {
    scriptTags.push('    <script src="' + assetUrl('assets/js/pages/' + slug + '.min.js', manifest) + '" defer></script>');
  }
  // 516 KB 的 pdf-lib 由 PDF 页在点击「开始合并/拆分」时按需加载，首屏不请求
  if (route.path === 'tool/pdf-tools') {
    scriptTags.push('    <script>window.__PDF_LIB_URL__=' + JSON.stringify(assetUrl('assets/js/vendor/pdf-lib.min.js', manifest)) + ';</script>');
  }
  // WORKBENCH-2026：首页工具台复用随机数工具的完整脚本链（计算逻辑零改动）。
  // 顺序：result 契约 → result-view 渲染 → tools/random 计算 → pages/random 控制器。
  if (isHome) {
    scriptTags.push('    <script src="' + assetUrl('assets/js/core/result.min.js', manifest) + '" defer></script>');
    scriptTags.push('    <script src="' + assetUrl('assets/js/core/result-view.min.js', manifest) + '" defer></script>');
    scriptTags.push('    <script src="' + assetUrl('assets/js/tools/random.min.js', manifest) + '" defer></script>');
    scriptTags.push('    <script src="' + assetUrl('assets/js/pages/random.min.js', manifest) + '" defer></script>');
  }
  // WO-133 工具站留存钩子：分享链接（输入→#s=）+ 首页最近使用；置于页面脚本之后，
  // 使 restoreState 派发的事件能被已绑定的页面监听器接住（敏感页内部自行豁免）。
  scriptTags.push('    <script src="' + assetUrl('assets/js/tool-state.min.js', manifest) + '" defer></script>');
  // 无障碍偏好与个人默认参数（仅本机 localStorage，敏感页豁免）
  scriptTags.push('    <script src="' + assetUrl('assets/js/a11y.min.js', manifest) + '" defer></script>');
  // 计算方案对比（工具页结果区注入「存为对比方案」，最多 3 组）
  scriptTags.push('    <script src="' + assetUrl('assets/js/compare.min.js', manifest) + '" defer></script>');
  // 全站计算历史（本地 60 条上限，自动记录非敏感页结果摘要）
  scriptTags.push('    <script src="' + assetUrl('assets/js/history.min.js', manifest) + '" defer></script>');
  // 场景联盟位：localStorage 本地热度排序，替代六站共用 ad-slots.js 的 next 位
  scriptTags.push('    <script src="' + assetUrl('assets/js/combo-popularity.js', manifest) + '" defer></script>');
  // 离线 PWA：只注册站点根 /sw.js（预缓存清单由 build-offline-manifest 在构建期内联，
  // 判据是工具注册表的 offlineEligible）。放全部业务脚本之后、注册推迟到 window load，
  // 不与首屏计算/埋点抢带宽；注册失败静默降级，不影响在线行为。
  scriptTags.push('    <script src="' + assetUrl('assets/js/sw-register.min.js', manifest) + '" defer></script>');
  // WO-146 工具站 AI 兜底问答（右下角气泡 + 面板）：共享 widget 由 main-api 侧 /public/ai-widget.js 提供，
  // 分站灰度开关与 prompt 分派全在中台，前端只靠 data-site 识别站点。中台默认关。
  scriptTags.push('    <script src="https://api.xuyiheng.com/public/ai-widget.js" data-site="xuyihengTools" defer onerror="this.remove()"></script>');

  const robots = indexable ? 'index, follow' : 'noindex, nofollow';

  const head = [
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '  <title>' + P.escapeHtml(route.title) + '</title>',
    '  <meta name="description" content="' + P.escapeHtml(route.description || '') + '">',
    '  <meta name="author" content="Michaelxlm">',
    '  <meta name="xuyiheng-source-digest" content="' + sourceDigest(site, route) + '">',
    route.keywords ? '  <meta name="keywords" content="' + P.escapeHtml(route.keywords) + '">' : '',
    '  <link rel="canonical" href="' + P.escapeHtml(canonical) + '">',
    '  <meta name="robots" content="' + robots + '">',
    '  <meta property="og:type" content="website">',
    '  <meta property="og:title" content="' + P.escapeHtml(route.title) + '">',
    '  <meta property="og:description" content="' + P.escapeHtml(route.description || '') + '">',
    '  <meta property="og:url" content="' + P.escapeHtml(canonical) + '">',
    '  <meta property="og:site_name" content="' + P.escapeHtml(site.site_name) + '">',
    '  <meta property="og:locale" content="zh_CN">',
    '  <meta property="og:image" content="' + P.escapeHtml(ogImage) + '">',
    '  <meta property="og:image:type" content="image/png">',
    '  <meta property="og:image:width" content="1200">',
    '  <meta property="og:image:height" content="630">',
    '  <meta name="twitter:card" content="summary_large_image">',
    '  <meta name="twitter:title" content="' + P.escapeHtml(route.title) + '">',
    '  <meta name="twitter:description" content="' + P.escapeHtml(route.description || '') + '">',
    '  <meta name="twitter:image" content="' + P.escapeHtml(ogImage) + '">',
    '  <meta name="theme-color" content="#2563eb" media="(prefers-color-scheme: light)">',
    '  <meta name="theme-color" content="#0b1220" media="(prefers-color-scheme: dark)">',
    '  <link rel="dns-prefetch" href="//api.xuyiheng.com">',
    '  <link rel="preconnect" href="https://api.xuyiheng.com" crossorigin>',
    '  <link rel="icon" href="' + (site.favicon || '/assets/img/favicon.svg') + '">',
    '  <link rel="apple-touch-icon" href="' + BRAND_ICON_URI + '">',
    '  <link rel="manifest" href="/site.webmanifest">',
    '  ' + KIT.renderThemeBoot({ legacy: ['theme'] }),
    buildToolsRegistryScript(site, manifest),
    cssLinks.join('\n'),
    buildJsonLdScript(route, { site }),
  ].filter(Boolean).join('\n');

  // body 内容
  let content = versionTemplateAssets(loadContent(route, site), manifest);
  // 能力透明：由 tool-registry.json 单源派生，在工具页 page-heading 之后展示
  if (tool) {
    const tags = [
      '<span class="cap-tag cap-tag--' + capClass(tool.computationMode) + '">' +
        (CAP_MODE_LABEL[tool.computationMode] || '本地计算') + '</span>'
    ];
    if (tool.offlineEligible) tags.push('<span class="cap-tag cap-tag--offline">可离线</span>');
    if (ENTERTAINMENT.indexOf(urlPath) >= 0) tags.push('<span class="cap-tag cap-tag--ent">娱乐</span>');
    if ((tool.policyDependencies || []).length) tags.push('<span class="cap-tag cap-tag--policy">含政策快照</span>');
    const capBar = '<div class="tool-cap" aria-label="工具能力说明">' + tags.join('') + '</div>';
    content = content.replace(/(<section class="page-heading">[\s\S]*?<\/section>)/, '$1\n        ' + capBar);
  }
  const header = P.renderHeader(site, route);
  const bottomNav = P.renderBottomNav(site, route);
  const footer = P.renderFooter(site);
  const related = relatedToolsSection(route, site);

  // 全站统一的广告位 / 券位（运行期由 ad-slots.js / coupon-slot.js 扫描填充）
  const slots = [
    '        <div class="ad-slot" data-ad-slot="inline"></div>',
    '        <div class="coupon-slot" data-coupon-slot="strip"></div>',
  ].join('\n');

  // 分类导航已上移到顶部菜单（nav-cats），页面内不再渲染 cat-bar（锚点已移除）。
  const catBarNav = '';
  const noScriptTools = route.path === 'index' ? buildNoscriptToolList(site) : '';

  // WORKBENCH-2026：首页与工具页打工作台标记，列表页保持原样。
  // 工具页仅在「标准 form + result-box」结构时启用双栏，特殊结构保留单栏避免破损。
  let wbAttr = '';
  if (isHome) {
    wbAttr = ' data-wb="home"';
  } else if (tool) {
    const hasForm = content.indexOf('<form class="card"') >= 0;
    const hasResult = content.indexOf('class="result-box"') >= 0;
    wbAttr = ' data-wb="tool"' + (hasForm && hasResult ? ' data-wb-split="1"' : '');
  }

  const body = [
    '<body data-page="' + P.escapeHtml(slug) + '" data-page-id="' + P.escapeHtml(slug) + '">',
    '<a class="skip-link" href="#main">跳至内容</a>',
    header,
    '<div class="site-body">',
    '  <main class="site-main' + (route.path === 'index' ? '' : ' site-main--flat') + '" id="main"' + wbAttr + '>',
    '    <div class="main-inner">',
    (catBarNav ? catBarNav + '\n' : '') + content +
      (noScriptTools ? '\n' + noScriptTools : '') +
      (related ? '\n' + related : '') + '\n' + slots,
    '    </div>',
    '  </main>',
    '</div>',
    bottomNav,
    footer,
    scriptTags.join('\n'),
    '</body>',
  ].join('\n');

  const html = '<!doctype html>\n<html lang="' + (site.lang || 'zh-CN') + '">\n<head>\n' + head + '\n</head>\n' + body + '\n';
  return externalizeIconRefs(html, manifest);
}

module.exports = { renderRoute, slugOf, urlPathOf, assetUrl, versionTemplateAssets, sourceDigest, prepareToolsRegistry };
