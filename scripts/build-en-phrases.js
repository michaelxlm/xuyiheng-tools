#!/usr/bin/env node
'use strict';
/* ==========================================================================
   build-en-phrases.js · 从 data/i18n/en-phrases/*.json 派生运行期英文词典
   --------------------------------------------------------------------------
   构建期静态英文化由 scripts/build-en.js 直接读全部 JSON 完成；本脚本只负责
   「运行期 site-i18n.en.js 翻译动态 DOM」所需的短语子集，按 core + 分类拆包：
     - en-phrases.core.js       全站公共脚本短语 + 工具/站点名精确映射 + reserved
     - en-phrases.g-<cat>.js    仅该分类专属脚本短语（英文页按需加载一份）
   分类名用短别名，避免长分类名（如 calculator）撞上构建管线的 8–12 位哈希文件规则。
   只纳入真正出现在 JS 源中的键，避免把 190+ KB 静态模板文案下发到每个英文页；
   exact 与 substr 不再各存一份全量拷贝，由 site-i18n.en.js 合并查表。
   产物走标准 minify → fingerprint 管线，英文页按分类引用哈希名。
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'i18n', 'en-phrases');
const JS_DIR = path.join(ROOT, 'assets', 'js');
const CORE_NAME = 'en-phrases.core.js';
const CORE_OUT = path.join(JS_DIR, CORE_NAME);
const CAT_ALIAS = {
  calculator: 'calc', calendar: 'cal', combo: 'combo', tools: 'tools',
  fortune: 'fortune', info: 'info', core: 'core', other: 'other'
};
// 生成物/注册表由专门的单源脚本维护，不作为短语来源；其余根级 JS 与 core/ 为全站公共脚本
const GENERATED = new Set([ 'en-phrases.js', 'site-registry.js', 'site-registry.en.js', 'site-i18n.en.js', CORE_NAME ]);
const isGenerated = (name) => GENERATED.has(name) || /^en-phrases\.g-[a-z0-9-]+\.js$/.test(name);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, out);
    else if (/^(?!.*\.(?:min|[A-Za-z0-9_-]{8,12})\.js$).+\.js$/.test(ent.name) && !isGenerated(ent.name)) out.push(full);
  }
  return out;
}

function loadDict() {
  const dict = {};
  if (fs.existsSync(DIR)) {
    for (const name of fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()) {
      Object.assign(dict, JSON.parse(fs.readFileSync(path.join(DIR, name), 'utf8')));
    }
  }
  return dict;
}

function readText(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function jsonLiteral(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function scriptFor(body) {
  return '/* 由 scripts/build-en-phrases.js 从 data/i18n/en-phrases/*.json 生成，勿手改 */\n' + body;
}

function assignScript(varName, obj) {
  return 'window.' + varName + '=Object.assign(window.' + varName + '||{},' + jsonLiteral(obj) + ');\n';
}

function aliasOf(category) {
  return CAT_ALIAS[String(category || '')] || null;
}

function run() {
  const dict = loadDict();
  const keys = Object.keys(dict);
  const pairs = require('./build-en').buildPairs(require(path.join(ROOT, 'data', 'i18n-en.json')));
  const registry = require(path.join(ROOT, 'data', 'tool-registry.json')).tools || [];

  const staticCore = walk(JS_DIR)
    .filter((f) => path.dirname(f) === JS_DIR && !isGenerated(path.basename(f)));
  // 注册表与广告/站点数据是英文页运行期注入卡片与广告文案的来源，必须计入 core 词典
  const dataSources = [ 'assets/js/site-registry.js', 'assets/js/ad-slots.json',
    'data/pages.json', 'data/site.json' ].map((rel) => path.join(ROOT, rel));
  const coreSources = staticCore.concat(walk(path.join(JS_DIR, 'core')), dataSources);
  const coreText = coreSources.map(readText).join('\n');

  const categoryFiles = {};
  for (const tool of registry) {
    const alias = aliasOf(tool.category);
    if (!alias || alias === 'core') continue; // core 分类路由只加载全站 core
    const set = categoryFiles[alias] || (categoryFiles[alias] = new Set());
    for (const rel of [ tool.entryScript, tool.module ? 'assets/js/tools/' + tool.module + '.js' : null ]) {
      if (rel && fs.existsSync(path.join(ROOT, rel))) set.add(path.join(ROOT, rel));
    }
  }
  const categoryText = {};
  for (const [ alias, files ] of Object.entries(categoryFiles)) {
    categoryText[alias] = [ ...files ].map(readText).join('\n');
  }
  const aliases = Object.keys(categoryText);

  const groups = { core: {} };
  const reserved = pairs.map((p) => p[0]);
  for (const key of keys) {
    const inCore = coreText.includes(key);
    const hits = aliases.filter((a) => categoryText[a].includes(key));
    if (!inCore && !hits.length) continue; // 静态模板文案已由 build-en 构建期翻译
    const group = inCore || hits.length !== 1 ? 'core' : hits[0];
    (groups[group] || (groups[group] = {}))[key] = dict[key];
  }

  const coreDict = Object.assign({}, groups.core);
  const exactExtra = {};
  const substrExtra = {};
  pairs.forEach(([ zh, en ]) => {
    exactExtra[zh] = en;
    if (zh.length >= 4 && !reserved.some((r) => r !== zh && r.includes(zh))) substrExtra[zh] = en;
  });
  fs.writeFileSync(CORE_OUT, scriptFor(
    'window.__EN_PHRASES__=' + jsonLiteral(Object.assign(coreDict, substrExtra)) + ';\n' +
    'window.__EN_EXACT__=' + jsonLiteral(exactExtra) + ';\n' +
    'window.__EN_RESERVED__=' + jsonLiteral(reserved) + ';\n'));

  const chunkKeys = [];
  for (const [ alias, sub ] of Object.entries(groups)) {
    if (alias === 'core' || !Object.keys(sub).length) continue;
    const out = path.join(JS_DIR, 'en-phrases.g-' + alias + '.js');
    fs.writeFileSync(out, scriptFor(assignScript('__EN_PHRASES__', sub)));
    chunkKeys.push(alias);
  }
  // 清理已废弃的全量词典与不再存在的分类包（含历史未加 g- 前缀的 .min / 哈希副本）
  const stale = fs.readdirSync(JS_DIR).filter((f) => {
    if (f === 'en-phrases.js' || f === 'en-phrases.min.js' || /^en-phrases\.min\.[A-Za-z0-9_-]+\.js$/.test(f)) return true;
    const g = /^en-phrases\.g-([a-z0-9-]+)(?:\.min(?:\.[A-Za-z0-9_-]+)?)?\.js$/.exec(f);
    if (g) return !chunkKeys.includes(g[1]);
    const old = /^en-phrases\.([a-z0-9-]+)(?:\.min(?:\.[A-Za-z0-9_-]+)?)?\.js$/.exec(f);
    return Boolean(old) && old[1] !== 'core';
  }).map((f) => path.join(JS_DIR, f));
  for (const f of stale) if (fs.existsSync(f)) fs.unlinkSync(f);
  return { total: keys.length, runtime: Object.values(groups).reduce((n, g) => n + Object.keys(g).length, 0), chunks: chunkKeys };
}

if (require.main === module) {
  const r = run();
  console.log('[build-en-phrases] 运行期英文短语 ' + r.runtime + '/' + r.total + ' 条 · core + ' + r.chunks.join(', ') + ' 按需分包');
}
module.exports = { run, loadDict, aliasOf };
