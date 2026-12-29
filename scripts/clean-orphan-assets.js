#!/usr/bin/env node
'use strict';
/* ==========================================================================
   clean-orphan-assets.js · 清理历史指纹孤儿产物（零依赖）
   --------------------------------------------------------------------------
   fingerprint.js 只清理「同源 stem 的旧变体」，跨源更名或停用资源留下的
   <name>.<8~12位hash>.(css|js|svg) 会长期滞留并被 tar 同步到生产机。
   本脚本在完整构建的最后一步执行：仅删除 assets/ 下带哈希后缀、
   且不在 assets/manifest.json 当前引用集合内的文件；不触碰源文件与数据目录。
   用法：node scripts/clean-orphan-assets.js [--dry]
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const HASHED = /\.[A-Za-z0-9_-]{8,12}\.(css|js|svg)$/;

function run(dry) {
  const manifestPath = path.join(ASSETS, 'manifest.json');
  if (!fs.existsSync(manifestPath)) throw new Error('缺少 assets/manifest.json，拒绝清理');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const live = new Set(Object.values(manifest).map((v) => String(v).replace(/^\/+/, '')));
  // 离线清单与页面/CSS 可能引用 manifest 之外的历史哈希资源（如 apply-site-shell 注入的样式），
  // 一并纳入活体集合，避免误删仍被线上页面依赖的文件。
  const offlinePath = path.join(ROOT, 'data', 'offline-manifest.json');
  if (fs.existsSync(offlinePath)) {
    const off = JSON.parse(fs.readFileSync(offlinePath, 'utf8'));
    (off.urls || []).forEach((u) => { if (u.startsWith('/assets/')) live.add(u.slice(1)); });
  }
  const REF = /(?:src|href)="(\/assets\/[^"?#]+)"/g;
  const collectRefs = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) { if (!['.git', 'node_modules'].includes(ent.name)) collectRefs(abs); }
      else if (/\.(html|css)$/i.test(ent.name)) {
        const text = fs.readFileSync(abs, 'utf8');
        let m;
        REF.lastIndex = 0;
        while ((m = REF.exec(text))) live.add(m[1].slice(1));
      }
    }
  };
  collectRefs(ROOT);
  const orphans = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(abs);
      else {
        const rel = path.relative(ROOT, abs).replace(/\\/g, '/');
        if (HASHED.test(ent.name) && !live.has(rel)) orphans.push({ abs, rel, size: fs.statSync(abs).size });
      }
    }
  };
  walk(ASSETS);
  for (const o of orphans) if (!dry) fs.unlinkSync(o.abs);
  const mb = (orphans.reduce((n, o) => n + o.size, 0) / 1048576).toFixed(2);
  console.log('[clean-orphan-assets] ' + (dry ? '[dry] ' : '') + '清理 ' + orphans.length + ' 个孤儿哈希产物（' + mb + ' MB）');
  return orphans;
}

if (require.main === module) run(process.argv.includes('--dry'));
module.exports = { run };
