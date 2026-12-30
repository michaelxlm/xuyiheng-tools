#!/usr/bin/env node
'use strict';
/* ==========================================================================
   build-en.js · 英文版站点层（构建期由中文产物派生，零运行时依赖）
   --------------------------------------------------------------------------
   - 为每个中文 HTML 产物生成 /en/<output> 英文镜像：英文 SEO 元数据、hreflang、
     英文标题/导航/分类/工具卡、能力标签与语言切换；表单与动态结果由英文短语词典
     （data/i18n/en-phrases/*.json）+ 运行期 site-i18n.en.js 完整英文化。
   - JSON-LD 用 data/i18n/en-faq/*.json 与 data/i18n-en.json 整体替换 FAQPage /
     应用描述 / 作者描述 / 面包屑，不靠短语子串逐词翻译。
   - 中文页同步补 hreflang="en" 与 EN 切换按钮。
   - 英文动态卡片由 assets/js/site-registry.en.js（prerender 同单源生成）覆盖。
   用法：node scripts/build-en.js（由 build.js 在 apply-site-shell 之后调用）
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://xuyiheng.com';

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}
/** 英文短语词典：data/i18n/en-phrases/*.json 合并为单一运行期字典（按长度降序替换） */
function loadPhrases() {
  const dir = path.join(ROOT, 'data', 'i18n', 'en-phrases');
  const merged = {};
  if (!fs.existsSync(dir)) return merged;
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    Object.assign(merged, JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')));
  }
  return merged;
}
/** 英文内嵌脚本数据单一事实源：data/i18n/en-script-data.json（按长度降序替换 <script> 内中文残余） */
function loadScriptData() {
  const f = path.join(ROOT, 'data', 'i18n', 'en-script-data.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
}
/** 仅作用于非 JSON-LD 脚本块，避免污染已由 applyEnJsonLd 整体替换的结构化数据 */
function applyScriptData(html, scriptData) {
  const keys = Object.keys(scriptData || {}).sort((a, b) => b.length - a.length);
  if (!keys.length) return html;
  return html.replace(/(<script(?:\s[^>]*)?>)([\s\S]*?)(<\/script>)/gi, (m, open, body, close) => {
    if (/application\/ld\+json/i.test(open)) return m;
    let out = body;
    // 多轮至不动点：前一轮替换可能拼出更早（更长）键的新匹配，单次遍历会有残留
    for (let pass = 0; pass < 4; pass++) {
      let changed = false;
      for (const k of keys) {
        if (out.includes(k)) { out = out.split(k).join(scriptData[k]); changed = true; }
      }
      if (!changed) break;
    }
    return open + out + close;
  });
}
/** 英文 FAQ 单一事实源：data/i18n/en-faq/*.json 与 data/pages.json 的 route.faq 逐条对齐 */
function loadEnFaq() {
  const dir = path.join(ROOT, 'data', 'i18n', 'en-faq');
  const merged = {};
  if (!fs.existsSync(dir)) return merged;
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    Object.assign(merged, JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')));
  }
  return merged;
}
/** 用英文单一事实源整体替换 JSON-LD 的 FAQPage / WebApplication.description / Person.description */
function applyEnJsonLd(html, route, enFaq, i18n) {
  const zhFaq = Array.isArray(route.faq) && route.faq.filter((f) => f && f.q && f.a);
  let mainEntity = null;
  if (zhFaq && zhFaq.length) {
    const en = enFaq[route.path];
    if (!Array.isArray(en) || en.length !== zhFaq.length) {
      throw new Error('英文 FAQ 映射缺失或条数不一致：' + route.path +
        '（中文 ' + zhFaq.length + ' / 英文 ' + (en ? en.length : 0) + '）');
    }
    mainEntity = en.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a }
    }));
  }
  const desc = englishDesc(route, i18n);
  const title = englishTitle(route, i18n);
  return html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/gi, (m, open, body, close) => {
    let doc;
    try { doc = JSON.parse(body); } catch (e) { return m; }
    let changed = false;
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node['@type'] === 'FAQPage' && mainEntity) {
        node.mainEntity = mainEntity;
        node.inLanguage = 'en';
        changed = true;
      } else if ((node['@type'] === 'WebApplication' || node['@type'] === 'WebPage') && desc) {
        node.description = desc;
        node.inLanguage = 'en';
        if (title) node.name = node['@type'] === 'WebApplication' ? title.split(' - ')[0] : title;
        changed = true;
      } else if (node['@type'] === 'BreadcrumbList' && Array.isArray(node.itemListElement) && title) {
        const last = node.itemListElement[node.itemListElement.length - 1];
        if (last && last.name) { last.name = title.split(' - ')[0]; changed = true; }
      } else if (node['@type'] === 'Person' && i18n.ui.authorDescription) {
        node.description = i18n.ui.authorDescription;
        changed = true;
      }
      if (Array.isArray(node['@graph'])) node['@graph'].forEach(visit);
    };
    visit(doc);
    return changed ? open + JSON.stringify(doc) + close : m;
  });
}
/**
 * 两阶段替换：
 *  - substr：明确无歧义的长短语，可出现在句子或模板 JS 字面量中；
 *  - exact ：单字单位、短通用词与工具/站点名，只在「整个文本节点或整个属性值」匹配，
 *            避免「计算」把「个人所得税计算器」拆成「个人所得税Calculate器」。
 */
function applyPhrases(html, dict, exactPairs) {
  const reserved = exactPairs.map((p) => p[0]);
  const exact = Object.assign({}, dict);
  exactPairs.forEach(([zh, en]) => { exact[zh] = en; });
  // 长工具名/站点名（≥4 字）可在包含前后缀的文本节点中安全子串替换
  const longExact = {};
  exactPairs.forEach(([zh, en]) => { if (zh.length >= 4) longExact[zh] = en; });
  const substrMap = Object.assign({}, dict, longExact);
  const substrKeys = Object.keys(substrMap).filter((k) =>
    k.length > 1 && !reserved.some((r) => r !== k && r.includes(k))
  ).sort((a, b) => b.length - a.length);
  let out = html;
  // 长整句（≥20 字，如 JSON-LD 作者/FAQ 说明）先精确整段替换，避免被短词切碎
  for (const key of Object.keys(exact).filter((k) => k.length >= 20).sort((a, b) => b.length - a.length)) {
    if (out.includes(key)) out = out.split(key).join(exact[key]);
  }
  for (const key of substrKeys) {
    if (out.includes(key)) out = out.split(key).join(substrMap[key]);
  }
  const exactKeys = Object.keys(exact).sort((a, b) => b.length - a.length);
  const exactMap = {};
  exactKeys.forEach((k) => { exactMap[k] = exact[k]; });
  const rep = (s) => {
    const t = s.trim();
    return Object.prototype.hasOwnProperty.call(exactMap, t) ? s.replace(t, exactMap[t]) : s;
  };
  out = out.replace(/>([^<>]+)</g, (m, inner) => '>' + rep(inner) + '<')
    .replace(/\b(placeholder|title|aria-label|alt|content)=("[^"]*")/gi, (m, attr, qval) => {
      const val = qval.slice(1, -1);
      return attr + '="' + rep(val) + '"';
    });
  return out;
}
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function stripTags(s) {
  return String(s || '').replace(/<[^>]+>/g, '').trim();
}
function enUrlOf(route) {
  const p = String(route.path || '');
  return p === 'index' ? ORIGIN + '/en/' : ORIGIN + '/en/' + p.replace(/^\/+|\/+$/g, '') + '.html';
}
function zhUrlOf(route) {
  const p = String(route.path || '');
  return p === 'index' ? ORIGIN + '/' : ORIGIN + '/' + p.replace(/^\/+|\/+$/g, '') + '.html';
}
function outPathOf(route) {
  const out = String(route.output || (route.path === 'index' ? 'index.html' : route.path + '.html'));
  return path.join(ROOT, 'en', out.replace(/\//g, path.sep));
}
function zhPathOf(route) {
  const out = String(route.output || (route.path === 'index' ? 'index.html' : route.path + '.html'));
  return path.join(ROOT, out.replace(/\//g, path.sep));
}

function buildPairs(i18n) {
  const pairs = [];
  const add = (zh, en) => { if (zh && en && zh !== en) pairs.push([String(zh), String(en)]); };
  add('一珩成长笔记', i18n.site.name);
  add('一珩工具', i18n.site.short);
  Object.keys(i18n.nav || {}).forEach((u) => add(u === '/' ? '首页' : '', i18n.nav[u]));
  Object.keys(i18n.categories || {}).forEach((k) => {
    const zh = { calc: '计算器', cal: '日历工具', combo: '场景组合', other: '其他工具', fortune: '命理星盘', text: '文本工具' }[k];
    add(zh, i18n.categories[k]);
  });
  const site = readJson('data/site.json');
  (site.sidebar_categories || []).forEach((cat) => (cat.items || []).forEach((it) => {
    add(it.label, (i18n.tools[it.url] || [])[0]);
  }));
  // 面包屑与 JSON-LD 使用 pages.json 的完整标题，与英文工具名建立精确映射
  const pages = readJson('data/pages.json');
  (pages.routes || []).forEach((r) => {
    const url = r.path === 'index' ? '/' : '/' + r.path + '.html';
    const zh = String(r.title || '').split(' - ')[0];
    add(zh, (i18n.tools[url] || [])[0]);
  });
  const extra = {
    '更多站点': 'Sister Sites', '热门工具': 'Popular Tools', '生活工具': 'Life Tools',
    '关于我们': 'About', '隐私政策': 'Privacy Policy', '实用工具箱': 'All Tools',
    '全部工具': 'All Tools', '查看全部工具': 'View All Tools', '查看全部工具 →': 'View All Tools →',
    '关于本工具': 'About This Tool', '常见问题': 'FAQ', '本地计算': i18n.ui.local,
    '联网查询': i18n.ui.api, '本地+联网': i18n.ui.hybrid, '可离线': i18n.ui.offline,
    '娱乐': i18n.ui.entertainment, '含政策快照': i18n.ui.policy,
    '首页': 'Home', '发现': 'Discover', '搜索': 'Search', '关于': 'About', '搜索工具': 'Search Tools',
    '按场景进入 · 一站算清': 'Scenario Flows', '应用方案': 'Scenario Picks',
    '使用提示': 'Tips', '大家常用': 'Popular', '全部': 'All',
    '工具箱': 'All Tools', '数据在本地': 'Local-first', '能力透明·按需选择': 'Transparent capabilities',
    '能力透明': 'Transparent capabilities', '实用工具平台': 'Practical Tools',
    '返回首页': 'Back to Home', '页面不存在': 'Page Not Found', '跳至内容': 'Skip to content',
    '回到顶部': 'Back to top', '搜索工具…': 'Search tools…',
    'Copyright': 'Copyright', '备案号': 'ICP'
  };
  Object.keys(extra).forEach((k) => add(k, extra[k]));
  // 按中文长度降序，避免短词先替换破坏长词
  return pairs.filter((p) => p[1]).sort((a, b) => b[0].length - a[0].length);
}
const ROOT_ONLY = new Set([ '/site.webmanifest', '/sitemap.xml', '/sites.html', '/robots.txt', '/llms.txt', '/og-cover.png', '/ads.txt' ]);
function applyPairs(html, pairs) {
  let out = html;
  for (const [zh, en] of pairs) out = out.split(zh).join(en);
  return out;
}

function englishTitle(route, i18n) {
  const tool = i18n.tools[route.path === 'index' ? '/' : '/' + route.path + '.html'];
  const page = i18n.pages && i18n.pages[route.path];
  if (tool) return tool[0] + ' - ' + i18n.site.name;
  if (page) return page[0] + ' - ' + i18n.site.name;
  if (route.path === 'index') return i18n.site.name + ' - ' + i18n.ui.allTools;
  if (route.path === 'tools') return i18n.ui.directory + ' - ' + i18n.site.name;
  if (route.path === 'search') return i18n.ui.search + ' - ' + i18n.site.name;
  if (route.path === 'about') return i18n.ui.aboutHeading + ' - ' + i18n.site.name;
  if (route.path === 'privacy') return i18n.ui.privacyHeading + ' - ' + i18n.site.name;
  if (route.path === 'discover') return i18n.ui.discoverHeading + ' - ' + i18n.site.name;
  return (route.title || i18n.site.name).split(' - ')[0] + ' - ' + i18n.site.name;
}
function englishDesc(route, i18n) {
  const tool = i18n.tools[route.path === 'index' ? '/' : '/' + route.path + '.html'];
  const page = i18n.pages && i18n.pages[route.path];
  if (tool) return tool[1] + '. ' + i18n.site.description;
  if (page) return page[1];
  if (route.path === 'index') return i18n.site.description;
  if (route.path === 'tools') return i18n.ui.directoryDesc;
  if (route.path === 'search') return i18n.ui.search + ': ' + i18n.site.description;
  if (route.path === 'about') return i18n.ui.aboutBody;
  if (route.path === 'privacy') return i18n.ui.privacyBody;
  return i18n.ui.discoverBody;
}
/** 英文关键词由英文标题/站点名/分类单源派生，避免中文 keywords 残留（SEO） */
function englishKeywords(route, i18n) {
  const title = englishTitle(route, i18n).split(' - ')[0];
  const words = [ title, i18n.site.name, i18n.ui.allTools, i18n.ui.local, i18n.ui.api ];
  const cat = String(route.category || route.cat || '');
  if (cat && i18n.categories[cat]) words.push(i18n.categories[cat]);
  return [...new Set(words.filter(Boolean))].join(', ');
}

function withAlternates(html, zh, en) {
  const tag = '<link rel="alternate" hreflang="zh-CN" href="' + zh + '">\n' +
    '    <link rel="alternate" hreflang="en" href="' + en + '">';
  if (html.includes('hreflang="en"')) return html.replace(/[ \t]*<link rel="alternate" hreflang="zh-CN"[^>]*>\s*<link rel="alternate" hreflang="en"[^>]*>\s*/gi, '    ' + tag + '\n');
  return html.replace('</head>', '    ' + tag + '\n  </head>');
}
function withLangToggle(html, href, label) {
  const link = '<a class="lang-toggle" href="' + href + '" hreflang="' + (label === 'EN' ? 'en' : 'zh-CN') + '">' + label + '</a>';
  if (html.includes('class="lang-toggle"')) return html.replace(/<a class="lang-toggle"[^>]*>[^<]*<\/a>/, link);
  return html.replace('</div>\n    </div>\n  </div>\n</header>', '        ' + link + '\n      </div>\n    </div>\n  </div>\n</header>');
}

const EN_START = '<!-- EN-SITEMAP:START -->';
const EN_END = '<!-- EN-SITEMAP:END -->';

/** 把中文 sitemap 中可索引的 URL 对应英文镜像追加到 sitemap.xml（幂等，单源派生） */
function appendEnSitemap() {
  const file = path.join(ROOT, 'sitemap.xml');
  if (!fs.existsSync(file)) return 0;
  let xml = fs.readFileSync(file, 'utf8');
  xml = xml.replace(/<!-- EN-SITEMAP:START -->[\s\S]*?<!-- EN-SITEMAP:END -->\s*/g, '');
  const enUrls = [];
  for (const m of xml.matchAll(/  <url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g)) {
    const loc = m[1];
    if (!loc.startsWith(ORIGIN + '/') || loc.startsWith(ORIGIN + '/en/')) continue;
    const p = loc.slice(ORIGIN.length);
    const enPath = p === '/' ? '/en/' : '/en' + p;
    const enFile = path.join(ROOT, 'en', p === '/' ? 'index.html' : p.replace(/^\/+/, ''));
    if (!fs.existsSync(enFile)) continue;
    enUrls.push('  <url>\n    <loc>' + esc(ORIGIN + enPath) + '</loc>' + m[2] + '</url>');
  }
  if (enUrls.length) {
    const block = EN_START + '\n' + enUrls.join('\n') + '\n' + EN_END + '\n';
    xml = xml.replace(/<\/urlset>/i, block + '</urlset>');
    fs.writeFileSync(file, xml);
  }
  return enUrls.length;
}

function run() {
  const i18n = readJson('data/i18n-en.json');
  const routes = readJson('data/pages.json').routes || [];
  const manifest = readJson('assets/manifest.json');
  const pairs = buildPairs(i18n);
  const phrases = loadPhrases();
  const scriptData = loadScriptData();
  const enFaq = loadEnFaq();
  const enRegistry = manifest['/assets/js/site-registry.en.min.js'] || '/assets/js/site-registry.en.min.js';
  const enPhrasesCore = manifest['/assets/js/en-phrases.core.min.js'] || '/assets/js/en-phrases.core.min.js';
  const enI18n = manifest['/assets/js/site-i18n.en.min.js'] || '/assets/js/site-i18n.en.min.js';
  const phraseChunks = {};
  for (const [ key, url ] of Object.entries(manifest)) {
    const m = /^\/assets\/js\/en-phrases\.g-([a-z0-9-]+)\.min\.js$/.exec(key);
    if (m) phraseChunks[m[1]] = url;
  }
  const aliasOf = require('./build-en-phrases').aliasOf;
  const toolCategoryByUrl = new Map((readJson('data/tool-registry.json').tools || [])
    .map((t) => [ t.url, t.category ]));
  let written = 0;

  for (const route of routes) {
    const zhFile = zhPathOf(route);
    if (!fs.existsSync(zhFile)) continue;
    let zhHtml = fs.readFileSync(zhFile, 'utf8');
    const zh = zhUrlOf(route), en = enUrlOf(route);
    const zhRel = route.path === 'index' ? '/' : '/' + route.path + '.html';
    const enRel = route.path === 'index' ? '/en/' : '/en/' + route.path + '.html';

    // 中文页补 hreflang 与 EN 按钮
    const zhUpdated = withLangToggle(withAlternates(zhHtml, zh, en), enRel, 'EN');
    if (zhUpdated !== zhHtml) { fs.writeFileSync(zhFile, zhUpdated); }
    zhHtml = zhUpdated;

    // 英文页以中文产物为基础派生
    let h = zhHtml
      .replace('<html lang="zh-CN"', '<html lang="en"')
      .replace(/<title>[\s\S]*?<\/title>/, '<title>' + esc(englishTitle(route, i18n)) + '</title>')
      .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(englishDesc(route, i18n)) + '">')
      .replace(/<meta name="keywords" content="[^"]*">/, '<meta name="keywords" content="' + esc(englishKeywords(route, i18n)) + '">')
      .replace(/<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + esc(englishTitle(route, i18n)) + '">')
      .replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="' + esc(englishDesc(route, i18n)) + '">')
      .replace(/<meta name="twitter:title" content="[^"]*">/, '<meta name="twitter:title" content="' + esc(englishTitle(route, i18n)) + '">')
      .replace(/<meta name="twitter:description" content="[^"]*">/, '<meta name="twitter:description" content="' + esc(englishDesc(route, i18n)) + '">')
      .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + en + '">');
    // 英文动态卡片覆盖脚本（defer 顺序在中文注册表之后）
    h = h.replace(/(<script src="[^"]*site-registry[^"]*" defer><\/script>)/,
      '$1\n    <script src="' + enRegistry + '" defer></script>');

    // 站内链接指向英文镜像（资源 /assets/ 不动）
    h = h.replace(/(href|action)="\/"/g, '$1="/en/"')
      .replace(/(href|action)="\/([^"#?]+)"/g, (m, attr, p) =>
        p[0] === '/' || p.startsWith('assets/') || p.startsWith('en/') || ROOT_ONLY.has('/' + p)
          ? m : attr + '="/en/' + p + '"');
    // JSON-LD 中的绝对 URL 英文化
    h = h.split(ORIGIN + '/en/').join('__EN_ORIGIN__/')
      .split(ORIGIN + '/').join(ORIGIN + '/en/')
      .split('__EN_ORIGIN__/').join(ORIGIN + '/en/');

    // 页面标题与导语文案
    const tool = i18n.tools[route.path === 'index' ? '/' : '/' + route.path + '.html'];
    const heading = tool ? '<h1>' + esc(tool[0]) + '</h1>' : '';
    const lead = tool ? '<p>' + esc(tool[1] + '. ' + i18n.ui.banner) + '</p>' : '';
    if (tool) {
      h = h.replace(/(<section class="page-heading">\s*)<h1>[\s\S]*?<\/h1>\s*<p>[\s\S]*?<\/p>/,
        '$1' + heading + '\n          ' + lead);
    }
    // 短语词典 + 工具名精确映射（两阶段，避免短词切碎工具名）；head 内 JSON-LD/meta 用旧映射兜底
    h = applyPhrases(h, phrases, pairs);
    h = applyScriptData(h, scriptData);
    h = h.replace(/(<head[\s\S]*?<\/head>)/i, (part) => applyPairs(part, pairs));
    // JSON-LD 用英文单一事实源整体替换（FAQPage / 应用描述 / 作者描述）
    h = applyEnJsonLd(h, route, enFaq, i18n);
    // JSON-LD 语言标记同步英文化
    h = h.replace(/"inLanguage":"zh-CN"/g, '"inLanguage":"en"');
    // 工具页能力标签英文化（替换可能因 HTML 内嵌空格/顺序而漏网的中文标签）
    h = h.replace(/<div class="tool-cap"[^>]*>([\s\S]*?)<\/div>/, (m, inner) =>
      '<div class="tool-cap" aria-label="' + esc(i18n.ui.capabilities) + '">' +
      inner.replace(/本地计算/g, i18n.ui.local).replace(/联网查询/g, i18n.ui.api)
        .replace(/本地\+联网/g, i18n.ui.hybrid).replace(/可离线/g, i18n.ui.offline)
        .replace(/娱乐/g, i18n.ui.entertainment).replace(/含政策快照/g, i18n.ui.policy) + '</div>');

    // 头部语言切换、hreflang 与英文说明横幅（须在 URL 重写之后插入，避免中文 alternate 被改写）
    h = withAlternates(h, zh, en);
    h = withLangToggle(h, zhRel, i18n.ui.switchZh);
    const banner = '    <div class="en-banner">' + esc(i18n.ui.banner) +
      ' <a href="' + zhRel + '">' + esc(i18n.ui.switchZh) + '</a></div>';
    h = h.replace(/(<div class="main-inner">\s*)/, '$1' + banner + '\n');
    // 英文页内的分类筛选数组文案
    h = h.replace(/'计算器'/g, "'" + i18n.categories.calc + "'")
      .replace(/'日历工具'/g, "'" + i18n.categories.cal + "'")
      .replace(/'场景组合'/g, "'" + i18n.categories.combo + "'")
      .replace(/'其他工具'/g, "'" + i18n.categories.other + "'")
      .replace(/'命理星盘'/g, "'" + i18n.categories.fortune + "'")
      .replace(/'文本工具'/g, "'" + i18n.categories.text + "'");
    // 运行期英文兜底翻译器 + 按需短语分包（core + 当前路由所属分类，仅 /en/ 页加载）
    const routeUrl = route.path === 'index' ? '/' : '/' + route.path + '.html';
    const category = toolCategoryByUrl.get(routeUrl) || route.category || '';
    const chunk = phraseChunks[aliasOf(category)];
    const phraseTags = '  <script src="' + enPhrasesCore + '" defer></script>\n' +
      (chunk ? '  <script src="' + chunk + '" defer></script>\n' : '') +
      '  <script src="' + enI18n + '" defer></script>\n</body>';
    h = h.replace(/<\/body>/i, phraseTags);

    const dest = outPathOf(route);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, h);
    written++;
  }
  const enSitemap = appendEnSitemap();
  console.log('[build-en] 英文版镜像 ' + written + ' 页（/en/）· 中文页已补 hreflang 与语言切换 · sitemap 追加 ' + enSitemap + ' 条英文 URL');
}

if (require.main === module) run();
module.exports = { run, buildPairs, loadEnFaq };
