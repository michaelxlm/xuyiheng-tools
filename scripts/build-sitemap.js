#!/usr/bin/env node
'use strict';
/* ==========================================================================
   build-sitemap.js · 生成 sitemap.xml（零依赖，单一事实源）
   --------------------------------------------------------------------------
   收敛显式路由与可索引路由两谱系的差异，通过 data/site.json 的 site.build.sitemapMode 切换：
     - "explicit"（默认）：仅收录显式标记 sitemap 的路由
     - "indexable"        ：收录所有 indexable!==false 的路由（xuyiheng 口径）
   priority 兼容两谱系：explicit 优先取 r.sitemap.priority，否则按类型/默认。
   依赖同目录 prerender.js 的 urlPathOf（prerender 仍为各站自管，不纳入 kit）。
   重建 sitemap.xml 时保留既有 DYNAMIC-SITEMAP（API 动态详情）与
   ENTITY-PAGES-SITEMAP（build-entity-pages.js 静态实体页）标记块，避免上游步骤
   因接口不可达/快照缺省失败时丢失上次有效的 URL。

   WO-402：lastmod 单源——优先取路由数据的 updated / lastmod（YYYY-MM-DD），
   否则取页面产物文件的 mtime；禁止全站统一常量日期。/sites.html 由
   apply-site-shell.js 单独注入并使用该文件自身 mtime，不在这里重复生成。
   生成后断言 distinct lastmod ≥2：普通构建记警告，--check 只读门禁退出码 1。

   用法：node scripts/build-sitemap.js [--check]
   ========================================================================== */

const fs = require('fs');
const path = require('path');

// 与 build-sitemap-dynamic.js / build-entity-pages.js 约定的标记块，重建时保留
const DYN_START = '<!-- DYNAMIC-SITEMAP:START -->';
const DYN_END = '<!-- DYNAMIC-SITEMAP:END -->';
const ENT_START = '<!-- ENTITY-PAGES-SITEMAP:START -->';
const ENT_END = '<!-- ENTITY-PAGES-SITEMAP:END -->';
const SHELL_START = '<!-- SITE-SHELL:SITEMAP:START -->';
const SHELL_END = '<!-- SITE-SHELL:SITEMAP:END -->';

const ROOT = path.resolve(__dirname, '..');

function defaultUrlPathOf(route) {
  const p = String((route && route.path) || '');
  if (!p || p === 'index') return '/';
  return '/' + p.replace(/^\/+|\/+$/g, '') + '.html';
}

function loadUrlPathOf() {
  try {
    return require('./prerender').urlPathOf || defaultUrlPathOf;
  } catch (e) {
    return defaultUrlPathOf;
  }
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** 取 YYYY-MM-DD 日期部分；非日期值返回空串。 */
function datePart(value) {
  const m = String(value == null ? '' : value).match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : '';
}

/**
 * WO-402 lastmod 单源：数据 updated > 文件 mtime > 构建日兜底。
 * @param {string} root 站点根目录
 * @param {string} relPath 页面产物相对路径（如 'calculator/tax.html' 或 'index.html'）
 * @param {*} updated 路由数据中的 updated / lastmod 字段
 * @param {string} fallback 文件缺失时的兜底日期
 * @returns {string} YYYY-MM-DD
 */
function lastmodFor(root, relPath, updated, fallback) {
  const fromData = datePart(updated);
  if (fromData) return fromData;
  try {
    return fs.statSync(path.join(root, relPath)).mtime.toISOString().slice(0, 10);
  } catch (e) {
    return datePart(fallback) || new Date().toISOString().slice(0, 10);
  }
}

/** 抽取 xml 内所有 lastmod 文本（含保留标记块）。 */
function collectLastmods(xml) {
  const out = [];
  const re = /<lastmod\b[^>]*>\s*([^<]+?)\s*<\/lastmod>/gi;
  let m;
  while ((m = re.exec(String(xml || ''))) !== null) out.push(m[1].trim());
  return out;
}

function distinctLastmods(xml) {
  return new Set(collectLastmods(xml)).size;
}

function run(argv) {
  const args = Array.isArray(argv) ? argv : process.argv.slice(2);
  const check = args.includes('--check');
  // --check 是只读门禁：校验完整构建链产出的 sitemap.xml（apply-site-shell 已注入
  // /sites.html 独立 mtime），不在内存中重建，避免把未注入 hub 的中间态误判为全站同日。
  if (check) {
    let xml = '';
    try { xml = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'); }
    catch (e) { console.error('✗ build-sitemap --check：缺 sitemap.xml'); process.exitCode = 1; return 0; }
    const distinct = distinctLastmods(xml);
    if (distinct < 2) {
      console.error('✗ build-sitemap --check：distinct lastmod=' + distinct +
        '（全站同一日期，检查数据 updated 或页面产物 mtime）');
      process.exitCode = 1;
    } else {
      console.log('build-sitemap --check：distinct lastmod=' + distinct + ' ✓');
    }
    return distinct;
  }
  const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'site.json'), 'utf8'));
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'pages.json'), 'utf8'));
  const mode = (site.build && site.build.sitemapMode) || 'explicit';
  const origin = site.url.replace(/\/+$/, '');
  const today = new Date().toISOString().slice(0, 10);
  const urlPathOf = loadUrlPathOf();

  const routes = (data.routes || []).filter((r) =>
    mode === 'explicit' ? !!r.sitemap : r.indexable !== false
  );

  const urlEntry = (loc, lastmod, freq, pri) =>
    '  <url>\n    <loc>' + esc(loc) + '</loc>\n    <lastmod>' + lastmod +
    '</lastmod>\n    <changefreq>' + freq + '</changefreq>\n    <priority>' + pri + '</priority>\n  </url>';

  const urls = routes.map((r) => {
    const urlPath = urlPathOf(r);
    // /sites.html 由 apply-site-shell.js 注入并带自身 mtime；主索引不得重复生成
    const relPath = urlPath === '/' ? 'index.html' : String(urlPath).replace(/^\/+/, '');
    const lastmod = lastmodFor(ROOT, relPath, r.updated || r.lastmod || r.date, today);
    let pri = '0.6';
    let freq = 'weekly';
    if (mode === 'explicit') {
      const cfg = r.sitemap === true ? {} : r.sitemap || {};
      pri = cfg.priority || (r.path === 'index' ? '1.0' : '0.6');
      freq = cfg.changefreq || 'weekly';
    } else {
      pri = r.path === 'index' ? '1.0' : r.type === 'tool' ? '0.8' : '0.6';
    }
    // 英文镜像与中文页同源同批产出，共用 lastmod/locale -neutral 优先级，由 hreflang 配对
    const enPath = urlPath === '/' ? '/en/' : '/en' + urlPath;
    return [urlEntry(origin + urlPath, lastmod, freq, pri), urlEntry(origin + enPath, lastmod, freq, pri)].join('\n');
  }).join('\n');

  let xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls + '\n</urlset>\n';
  // 保留既有标记块（按原文件出现顺序回放）：
  //   DYNAMIC-SITEMAP      → build-sitemap-dynamic 写入的 ?id= 动态详情 URL
  //   ENTITY-PAGES-SITEMAP → build-entity-pages 写入的静态实体详情页 URL
  // 即便后续步骤因 API 不可达 / 快照缺省失败，上次有效 URL 也不丢失。
  try {
    const old = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
    const blocks = [];
    [[DYN_START, DYN_END], [ENT_START, ENT_END], [SHELL_START, SHELL_END]].forEach((pair) => {
      const i = old.indexOf(pair[0]), j = old.indexOf(pair[1]);
      if (i !== -1 && j !== -1 && j > i) {
        blocks.push({ at: i, text: old.slice(i, j + pair[1].length) });
      }
    });
    blocks.sort((a, b) => a.at - b.at);
    if (blocks.length) {
      const joined = blocks.map((b) => b.text).join('\n');
      xml = xml.replace(/<\/urlset>/i, joined + '\n</urlset>');
    }
  } catch (e) { /* 首次生成无旧 sitemap.xml，忽略 */ }

  const distinct = distinctLastmods(xml);
  if (distinct < 2) {
    console.warn('⚠ build-sitemap[' + mode + ']：本轮静态 URL distinct lastmod=' + distinct +
      '（apply-site-shell 注入 /sites.html 独立 mtime 后应满足 ≥2，可在构建后跑 --check 验证）');
  } else {
    console.log('build-sitemap[' + mode + ']：distinct lastmod=' + distinct);
  }

  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml);
  console.log('build-sitemap[' + mode + ']：写入 sitemap.xml（' + routes.length + ' 条静态 URL）');
  return routes.length;
}

if (require.main === module) run();
module.exports = { run, lastmodFor, collectLastmods, distinctLastmods, datePart };
