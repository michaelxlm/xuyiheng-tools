'use strict';
/* ==========================================================================
   inject-scripts.js · 公共脚本/样式完整性守卫（零依赖，幂等）
   --------------------------------------------------------------------------
   扫描构建产物 HTML，确认每页都按序引用公共依赖：
   tokens.min.css → theme.min.css → tracker → ad-slots → coupon-slot →
   img-slot → wx-h5 → utils → http-api。缺失即 exit 1，防止手写整页漏引。
   slot 类组件（img-slot / wx-h5 等）按站点差异挂载——某依赖仅当本站
   至少有一页引用了它才纳入必选（即“本站启用了该组件”），被 0 页引用的
   组件（如仅用 mp-slot 的站点的 wx-h5/img-slot）不激活，避免误红。
   ========================================================================== */

const fs = require('fs');
const path = require('path');

// 站点根目录双态解析：被站点 build.js require 时（WO-164 ④ 私有包化，模块位于
// node_modules/@xuyiheng/static-build-kit）以进程入口为基准；直接 CLI 运行
// （各站 scripts/ 本地副本）时以自身位置为基准；无入口（node -e）时约定 cwd 即站点根。
const ROOT = require.main === module
  ? path.resolve(__dirname, '..')
  : require.main
    ? path.resolve(path.dirname(require.main.filename), '..')
    : process.cwd();
const SKIP = new Set(['node_modules', '.git', '.github', 'scripts', 'data', 'templates', 'assets', 'reports', 'deploy']);

const REQUIRED = [
  'assets/css/tokens.min.css',
  'assets/css/theme.min.css',
  'assets/js/tracker.min.js',
  // WO-210：4 个 slot 外部脚本（ad-slots / coupon-slot / img-slot / mp-slot）合并为单一
  // slot-loader.js（单源由 site-sdk/sync.js 的 buildSlotLoader 拼接）。原三个 .min 依赖不再
  // 单独下发，改为校验合并加载器；依赖匹配同时接受裸文件名与内容哈希文件名。
  'assets/js/slot-loader.js',
  'assets/js/wx-h5.min.js',
  'assets/js/utils.min.js',
  'assets/js/http-api.min.js',
];

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const ent of entries) {
    if (ent.isDirectory()) {
      if (SKIP.has(ent.name)) continue;
      walk(path.join(dir, ent.name), out);
    } else if (ent.name.endsWith('.html')) {
      out.push(path.join(dir, ent.name));
    }
  }
  return out;
}

// WO-358：依赖守卫不再用裸字符串，避免文件名哈希后出现假阴性。
function depPattern(dep) {
  const escaped = dep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped.replace(/\\\.(css|js)$/, '(?:\\.[A-Za-z0-9_-]{8,12})?\\.$1'));
}

function run() {
  const files = walk(ROOT, []);
  const patterns = new Map(REQUIRED.map(dep => [dep, depPattern(dep)]));
  // 先读全部页面，据此判定「本站实际启用」的依赖：某依赖只要被至少一页引用，
  // 即视为本站启用、要求每页都引用（防手写整页漏引）；被 0 页引用的组件不激活，
  // 从而同一份单源守卫能适配挂载不同 slot 组件的各站（mp-slot 型站点不再被 wx-h5 误红）。
  // sites.html 等站群导航页由 apply-site-shell.js 生成（带 data-site-shell-hub 标记），
  // 是只引 site-shell.css 的独立轻量页、不挂载公共组件；排除之，避免误判「整页漏引」打断部署。
  // 500 品牌错误页同样保持轻量，不能因为缺业务脚本而阻断整站发布。
  const pages = files
    .map((f) => ({ f, html: fs.readFileSync(f, 'utf8') }))
    .filter((p) => p.html.indexOf('data-site-shell-hub') === -1 && p.html.indexOf('data-site-shell-error') === -1);
  const active = REQUIRED.filter((dep) => pages.some((p) => patterns.get(dep).test(p.html)));
  let bad = 0;
  pages.forEach((p) => {
    const missing = active.filter((dep) => !patterns.get(dep).test(p.html));
    if (missing.length) {
      bad++;
      console.log('  ✗ ' + path.relative(ROOT, p.f).replace(/\\/g, '/') + '  缺：' + missing.join(', '));
    }
  });
  if (bad) {
    console.error('inject-scripts：' + bad + '/' + pages.length + ' 页缺公共依赖');
    process.exit(1);
  }
  console.log('inject-scripts：' + pages.length + ' 页公共依赖齐全 ✓');
  return pages.length;
}

if (require.main === module) run();
module.exports = { run, REQUIRED };
