#!/usr/bin/env node
'use strict';
/* ==========================================================================
   build-en-phrases.js · 从 data/i18n/en-phrases/*.json 派生运行期英文词典
   产物 assets/js/en-phrases.js 走标准 minify → fingerprint 管线，
   英文 68 页共享一份缓存，避免逐页内联造成体积膨胀。
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'i18n', 'en-phrases');
const OUT = path.join(ROOT, 'assets', 'js', 'en-phrases.js');

function run() {
  const dict = {};
  if (fs.existsSync(DIR)) {
    for (const name of fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()) {
      Object.assign(dict, JSON.parse(fs.readFileSync(path.join(DIR, name), 'utf8')));
    }
  }
  const pairs = require('./build-en').buildPairs(require(path.join(ROOT, 'data', 'i18n-en.json')));
  const exact = Object.assign({}, dict);
  const substr = Object.assign({}, dict);
  pairs.forEach(([zh, en]) => {
    exact[zh] = en;
    if (zh.length >= 4) substr[zh] = en;
  });
  const body = '/* 由 scripts/build-en-phrases.js 从 data/i18n/en-phrases/*.json 生成，勿手改 */\n' +
    'window.__EN_PHRASES__=' + JSON.stringify(substr).replace(/</g, '\\u003c') + ';\n' +
    'window.__EN_EXACT__=' + JSON.stringify(exact).replace(/</g, '\\u003c') + ';\n' +
    'window.__EN_RESERVED__=' + JSON.stringify(pairs.map((p) => p[0])).replace(/</g, '\\u003c') + ';\n';
  fs.writeFileSync(OUT, body);
  return Object.keys(dict).length;
}

if (require.main === module) console.log('[build-en-phrases] 写入英文短语 ' + run() + ' 条');
module.exports = { run };
