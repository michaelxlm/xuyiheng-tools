#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MAX_ERROR_PAGE_BYTES = 8000;
const REQUIRED_STYLES = [
  '/assets/css/tokens.css',
  '/assets/css/site-shell(?:\\.[A-Za-z0-9_-]{8,12})?\\.css',
  '/assets/css/ui-baseline(?:\\.[A-Za-z0-9_-]{8,12})?\\.css',
];
const REQUIRED_SHELL_MARKERS = [
  '<!-- SITE-SHELL:CSS:START -->',
  '<!-- SITE-SHELL:RUNTIME:START -->',
];
const HEAVY_SCRIPT_RE = /(?:^|\/)(?:tracker|slot-loader|utils|tool-core|http-api|layout|tool-state|combo-popularity|sw-register|wx-h5|ai-widget)(?:\.min)?\.js(?:[?#]|$)/i;

function run() {
  const errors = [];
  const sizes = {};
  const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site.json'), 'utf8'));

  for (const status of [ 404, 500 ]) {
    const rel = status + '.html';
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) {
      errors.push('缺少错误页：' + rel);
      continue;
    }

    const buffer = fs.readFileSync(file);
    const html = buffer.toString('utf8');
    sizes[status] = buffer.length;

    if (buffer.length > MAX_ERROR_PAGE_BYTES) {
      errors.push(rel + ' 超过 ' + MAX_ERROR_PAGE_BYTES + ' B：当前 ' + buffer.length + ' B');
    }
    if (!/<meta\b[^>]*name=["']viewport["'][^>]*viewport-fit=cover/i.test(html)) {
      errors.push(rel + ' 缺少 viewport-fit=cover');
    }
    if (!html.includes(site.site_name)) errors.push(rel + ' 缺少站点品牌：' + site.site_name);
    if (!/<body\b[^>]*\bdata-site-shell-error=(?:"1"|'1')/i.test(html)) {
      errors.push(rel + ' 缺少 data-site-shell-error="1" 安全壳标记');
    }
    for (const style of REQUIRED_STYLES) {
      if (!new RegExp(style).test(html)) errors.push(rel + ' 缺少必要样式：' + style);
    }
    if (!/<script\b[^>]*\bsrc=["']\/assets\/js\/site-shell(?:\.[A-Za-z0-9_-]{8,12})?\.js["']/i.test(html)) {
      errors.push(rel + ' 缺少共享外壳脚本');
    }
    for (const marker of REQUIRED_SHELL_MARKERS) {
      if (!html.includes(marker)) errors.push(rel + ' 缺少安全壳标记：' + marker);
    }
    for (const match of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
      if (HEAVY_SCRIPT_RE.test(match[1])) errors.push(rel + ' 引入业务重脚本：' + match[1]);
    }
  }

  if (errors.length) {
    console.error('[check-error-pages] 失败：');
    for (const error of errors) console.error('  - ' + error);
    process.exitCode = 1;
  } else {
    console.log('[check-error-pages] 通过：404=' + sizes[404] + ' B；500=' + sizes[500]
      + ' B；均不超过 ' + MAX_ERROR_PAGE_BYTES + ' B，且无业务重脚本');
  }
  return errors;
}

if (require.main === module) run();
module.exports = { run };
