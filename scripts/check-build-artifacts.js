#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const minify = require('@xuyiheng/static-build-kit/minify');

function contentHash(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('base64url').slice(0, 10);
}

const SHELL_URLS = [
  '/assets/css/site-shell.css',
  '/assets/css/ui-baseline.css',
  '/assets/js/site-shell.js',
];

// 域名售卖脚本由 apply-site-shell 在指纹步骤之后注入，按设计保留裸路径引用。
// 与 SHELL_URLS 直连资源同样对待：允许裸引用，但仍要求文件真实存在。
const DIRECT_URLS = new Set(['/assets/js/domain-sale.js']);

function run() {
  const errors = [];
  const expectedManifestUrls = new Set();
  for (const kind of ['css', 'js']) {
    for (const source of minify.walkSourceFiles(path.join(ROOT, 'assets', kind))) {
      const text = fs.readFileSync(source, 'utf8');
      if (kind === 'js') {
        try { new vm.Script(text, { filename: path.relative(ROOT, source) }); }
        catch (error) { errors.push('JavaScript 源文件语法错误：' + path.relative(ROOT, source) + '：' + error.message); }
      }
      const expected = (kind === 'css' ? minify.minifyCss(text) : minify.minifyJs(text)) + '\n';
      const target = source.replace(/\.(css|js)$/, '.min.$1');
      expectedManifestUrls.add('/' + path.relative(ROOT, target).replace(/\\/g, '/'));
      if (!fs.existsSync(target)) errors.push('缺少 min 产物：' + path.relative(ROOT, target));
      else {
        const artifact = fs.readFileSync(target, 'utf8');
        if (kind === 'js') {
          try { new vm.Script(artifact, { filename: path.relative(ROOT, target) }); }
          catch (error) { errors.push('JavaScript 构建产物语法错误：' + path.relative(ROOT, target) + '：' + error.message); }
        }
        if (artifact !== expected) errors.push('min 产物过期：' + path.relative(ROOT, target));
      }
    }
  }

  const manifestPath = path.join(ROOT, 'assets/manifest.json');
  let manifest = {};
  const hashedUrls = new Map();
  if (!fs.existsSync(manifestPath)) errors.push('缺少 assets/manifest.json');
  else {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    for (const [source, hashed] of Object.entries(manifest)) {
      const sourceFile = path.join(ROOT, source.replace(/^\/+/, ''));
      const hashedFile = path.join(ROOT, hashed.replace(/^\/+/, ''));
      if (!fs.existsSync(sourceFile)) errors.push('manifest 源资源缺失：' + source);
      else if (!fs.existsSync(hashedFile)) errors.push('manifest 指向缺失哈希资源：' + hashed);
      else if (!fs.readFileSync(sourceFile).equals(fs.readFileSync(hashedFile))) {
        errors.push('manifest 哈希资源与源文件不一致：' + source + ' → ' + hashed);
      } else if (!new RegExp('\\.[A-Za-z0-9_-]{8,12}\\.[A-Za-z0-9]+$').test(hashed)
        || hashed !== source.replace(/(\.[A-Za-z0-9]+)$/, '.' + contentHash(sourceFile) + '$1')) {
        errors.push('manifest 哈希文件名过期：' + source + ' → ' + hashed);
      }
      hashedUrls.set(hashed, source);
    }
    for (const url of [...expectedManifestUrls, ...SHELL_URLS]) {
      if (!Object.prototype.hasOwnProperty.call(manifest, url)) errors.push('manifest 缺少资源版本：' + url);
    }
  }

  const shellUrls = new Set(SHELL_URLS);
  const pages = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pages.json'), 'utf8'));
  const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site.json'), 'utf8'));
  const { sourceDigest } = require('./prerender');
  for (const route of pages.routes || []) {
    const output = route.output || (route.path === 'index' ? 'index.html' : route.path + '.html');
    const isErrorPage = /^(?:404|500)\.html$/.test(output);
    const file = path.join(ROOT, output);
    if (!fs.existsSync(file)) errors.push('缺少页面产物：' + output);
    else {
      const html = fs.readFileSync(file, 'utf8');
      const digest = sourceDigest(site, route);
      if (!html.includes('name="xuyiheng-source-digest" content="' + digest + '"')) errors.push('页面产物与源文件不一致：' + output);
      // 404/500 是刻意保持轻量的安全壳页，不走 prerender，也不参与结构化数据/注册表门禁。
      if (!isErrorPage) {
        const ldJson = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
        if (!ldJson) errors.push('页面缺少内联 JSON-LD：' + output);
        else {
          try {
            const doc = JSON.parse(ldJson[1]);
            if (doc['@context'] !== 'https://schema.org' || !Array.isArray(doc['@graph'])) {
              errors.push('内联 JSON-LD 结构不完整：' + output);
            }
          } catch (error) {
            errors.push('内联 JSON-LD 不是合法 JSON：' + output + '（' + error.message + '）');
          }
        }
        if (/<script\b[^>]*\btype="application\/ld\+json"[^>]*\bsrc=/.test(html)
          || /<script\b[^>]*\bsrc=[^>]*\btype="application\/ld\+json"/.test(html)) {
          errors.push('JSON-LD 禁止外置 src（浏览器不会取用）：' + output);
        }
        if (html.includes('/assets/jsonld/')) errors.push('页面仍引用已废弃的 /assets/jsonld/：' + output);
        for (const tag of html.matchAll(/<script\b[^>]*\bsrc="\/assets\/js\/site-registry[^"]*"[^>]*>/g)) {
          if (!/\bdefer\b/.test(tag[0])) errors.push('site-registry.js 必须 defer，避免首屏阻塞：' + output);
        }
      }
      const checkedRefs = new Set();
      for (const match of html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g)) {
        const ref = match[1];
        if (checkedRefs.has(ref)) continue;
        checkedRefs.add(ref);
        const parsed = new URL(ref, 'https://local.invalid');
        if (parsed.search) {
          errors.push('HTML 资源引用禁止查询串版本（WO-358）：' + output + ' → ' + ref);
        } else if (manifest[parsed.pathname] && !DIRECT_URLS.has(parsed.pathname)) {
          errors.push('HTML 已登记资源仍使用裸文件名：' + output + ' → ' + ref);
        } else {
          const source = hashedUrls.get(parsed.pathname);
          if (source) {
            if (shellUrls.has(source) && manifest[source] !== parsed.pathname) {
              errors.push('HTML 共享外壳资源版本过期：' + output + ' → ' + ref);
            }
          } else if (/\.min\.(?:css|js)$/.test(parsed.pathname) || /\.min\.[A-Za-z0-9_-]{8,12}\.(?:css|js)$/.test(parsed.pathname) || shellUrls.has(parsed.pathname)) {
            errors.push('HTML 引用未登记资源：' + output + ' → ' + parsed.pathname);
          } else if (!fs.existsSync(path.join(ROOT, parsed.pathname.replace(/^\/+/, '')))) {
            errors.push('HTML 引用缺失资源：' + output + ' → ' + parsed.pathname);
          }
        }
      }
    }
  }

  // 离线 PWA 产物：sw.js 与离线清单同为构建产物，按当前注册表/页面重算逐字比对，
  // 并同时断言安全不变量（不含接口/跨域/敏感工具页）——改了注册表或模板而未重建即红。
  for (const error of require('./build-offline-manifest').verify()) errors.push(error);

  if (errors.length) {
    console.error('[check-build-artifacts] 失败：\n  ' + errors.join('\n  '));
    process.exitCode = 1;
  } else console.log('[check-build-artifacts] 通过：min、manifest 与全部页面源产物一致');
  return errors;
}

if (require.main === module) run();
module.exports = { run };
