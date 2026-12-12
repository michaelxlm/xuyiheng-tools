#!/usr/bin/env node
'use strict';
/* ==========================================================================
   tool-count.js · WO-454 工具计数单一源（零依赖）

   全站「工具数」一律由 data/tool-registry.json 派生，不再在 README / site.json /
   预渲染 hero / 门禁脚本里各写一份魔数。registry.tools.length = 独立工具数（45），
   combo/index 是场景汇总页、不计入工具数；展示页总数 = 工具数 + 1。

   用法：
     node scripts/tool-count.js            # 打印计数
     node scripts/tool-count.js --check    # 校验 README / site.json / registry 计数一致（门禁）
   ========================================================================== */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function readText(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

/** 由 registry 派生的计数：tools=独立工具数，pages=含 combo 汇总页的展示总数。 */
function counts() {
  const registry = readJson('data/tool-registry.json');
  const tools = (registry.tools || []).length;
  return { tools, pages: tools + 1 };
}

/** 文案计数校验：README 与 site.json description 里出现的「N 个工具」须等于 registry 工具数。
 *  仅校验「N 个（免费）在线工具 / N 个工具」这种明确计数短语，不误伤数字型工具名。 */
function checkCopyCounts() {
  const { tools } = counts();
  const problems = [];
  const patterns = [
    { rel: 'README.md', label: 'README', re: /(\d+)\s*个在线工具/g },
    { rel: 'data/site.json', label: 'site.json description', re: /(\d+)\s*个免费在线工具/g },
    { rel: 'data/pages.json', label: 'pages.json meta description', re: /(\d+)\s*个在线工具/g },
  ];
  for (const p of patterns) {
    const text = readText(p.rel);
    const found = [ ...text.matchAll(p.re) ].map(m => Number(m[1]));
    for (const n of found) {
      if (n !== tools) problems.push(`${p.label} 计数 ${n} ≠ tool-registry.json 派生工具数 ${tools}`);
    }
    if (!found.length) problems.push(`${p.label} 未找到明确工具计数短语（无法与 registry 对齐）`);
  }
  return problems;
}

function main() {
  const c = counts();
  console.log(`独立工具 ${c.tools} · 展示页 ${c.pages}（含 combo/index 汇总页）· 源 data/tool-registry.json`);
  if (process.argv.includes('--check')) {
    const problems = checkCopyCounts();
    if (problems.length) {
      problems.forEach(p => console.error('  [!] ' + p));
      process.exit(1);
    }
    console.log('[tool-count] README / site.json / registry 计数一致。');
  }
}

if (require.main === module) main();
module.exports = { counts, checkCopyCounts };
