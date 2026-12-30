#!/usr/bin/env node
'use strict';
/* ==========================================================================
   check-tools-sync.js · 工具清单一致性门禁（零依赖）
   --------------------------------------------------------------------------
   单一事实源约束：
     - data/site.json → sidebar_categories 是「展示清单」唯一事实源
     - data/pages.json → type==='tool' 且 indexable!==false 的路由是「可展示页面」全集
     - combo/index 是场景汇总页，不计入 45 个独立工具
   两者必须双向一致：
     1) 任一可展示工具都必须在侧栏导航列出（否则新增工具只改 pages.json 就不会在 UI 出现）
     2) 侧栏任一链接都必须对应一个真实路由（杜绝死链）
   失败 exit 1（构建门禁）；成功打印通过信息与工具数。
   用法：node scripts/check-tools-sync.js
   ========================================================================== */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const { counts: toolCounts } = require('./tool-count');

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function urlOf(r) {
  const p = String(r.path || '');
  if (!p || p === 'index') return '/';
  return '/' + p.replace(/^\/+|\/+$/g, '') + '.html';
}

function run() {
  const site = readJson('data/site.json');
  const data = readJson('data/pages.json');

  const nav = new Set();
  (site.sidebar_categories || []).forEach((cat) => {
    (cat.items || []).forEach((it) => { if (it.url) nav.add(it.url); });
  });

  const errors = [];
  const routes = data.routes || [];
  const allUrls = new Set(routes.map(urlOf));
  const pageUrls = new Set(
    routes.filter((r) => r.type === 'tool' && r.indexable !== false).map(urlOf)
  );
  const toolUrls = new Set([...pageUrls].filter((url) => url !== '/combo/index.html'));
  const expected = toolCounts(); // 源自 data/tool-registry.json
  if (pageUrls.size !== expected.pages || toolUrls.size !== expected.tools) {
    errors.push('工具口径应为 ' + expected.tools + ' 个独立工具 + 1 个 combo/index 汇总页，实际为 ' + toolUrls.size + ' + ' + (pageUrls.size - toolUrls.size));
  }

  pageUrls.forEach((u) => { if (!nav.has(u)) errors.push('工具或汇总页未在任何侧栏分类列出（pages.json 已收录但 UI 不可见）: ' + u); });
  nav.forEach((u) => { if (!allUrls.has(u)) errors.push('侧栏链接指向不存在的路由（死链）: ' + u); });

  // 图标契约：侧栏声明与页面 <use href="#i-..."> 必须都在 icons.js 雪碧图内，杜绝空白方块图标
  const ICONS = require('./icons').ICONS;
  (site.sidebar_categories || []).forEach((cat) => {
    (cat.items || []).forEach((it) => {
      if (it.icon && !ICONS[it.icon]) errors.push('侧栏图标未在 icons.js 定义（会渲染为空白）: ' + it.icon + ' (' + it.label + ')');
    });
  });
  // 敏感页豁免名单四处一致：tool-state（不编码 URL）/ a11y（不记默认参数）/ compare（不记对比摘要）/ history（不记历史）
  const SENSITIVE_FILES = [
    'assets/js/tool-state.js', 'assets/js/a11y.js', 'assets/js/compare.js', 'assets/js/history.js'
  ];
  const sensitiveSets = SENSITIVE_FILES.map((rel) => {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const block = /SENSITIVE\s*=\s*\{([\s\S]*?)\};/.exec(text);
    if (!block) { errors.push('敏感页名单缺失：' + rel); return new Set(); }
    return new Set((block[1].match(/'([a-z0-9-]+)'/g) || []).map((s) => s.slice(1, -1)));
  });
  sensitiveSets.slice(1).forEach((set, i) => {
    const base = sensitiveSets[0];
    const miss = [...base].filter((x) => !set.has(x));
    const extra = [...set].filter((x) => !base.has(x));
    if (miss.length || extra.length) {
      errors.push('敏感页名单漂移：' + SENSITIVE_FILES[0] + ' 与 ' + SENSITIVE_FILES[i + 1] +
        ' 不一致（缺 ' + miss.join(',') + ' / 多 ' + extra.join(',') + '）');
    }
  });

  const walkHtml = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      if (name === '.git' || name === 'node_modules') continue;
      const abs = path.join(dir, name);
      if (fs.statSync(abs).isDirectory()) walkHtml(abs);
      else if (name.endsWith('.html')) {
        const text = fs.readFileSync(abs, 'utf8');
        for (const m of text.matchAll(/#i-([a-z0-9-]+)/g)) {
          if (!ICONS[m[1]]) errors.push('页面图标未在 icons.js 定义: ' + m[1] + ' (' + path.relative(ROOT, abs) + ')');
        }
      }
    }
  };
  walkHtml(ROOT);

  // 工具说明契约：每个独立工具页须有「关于本工具」区块（combo/index 是场景汇总页，豁免）
  pageUrls.forEach((u) => {
    if (u === '/combo/index.html') return;
    const out = String(u).replace(/^\/+/, '');
    const file = path.join(ROOT, out);
    if (!fs.existsSync(file)) { errors.push('工具产物缺失：' + out); return; }
    const html = fs.readFileSync(file, 'utf8');
    if (!/class="tool-info"[\s\S]*?<h2[^>]*>关于本工具<\/h2>/.test(html)) {
      errors.push('工具缺少「关于本工具」说明区块：' + out);
    }
  });

  // 英文镜像完整性：每个路由的 /en/ 页面须存在且声明 lang="en" 与双向 hreflang
  // 英文 FAQ 单一事实源：data/i18n/en-faq/*.json 与 pages.json 逐条对齐，且 JSON-LD FAQPage 无中文残留
  const enFaq = require('./build-en').loadEnFaq();
  const CJK = /[\u4e00-\u9fff]/;
  let enCount = 0, enFaqCount = 0;
  routes.forEach((r) => {
    const out = String(r.output || (r.path === 'index' ? 'index.html' : r.path + '.html'));
    const enFile = path.join(ROOT, 'en', out);
    if (!fs.existsSync(enFile)) { errors.push('英文版镜像缺失：en/' + out); return; }
    const html = fs.readFileSync(enFile, 'utf8');
    if (!/<html lang="en"(?:\s|>)/.test(html)) errors.push('英文版 html lang 错误：en/' + out);
    if (!html.includes('hreflang="zh-CN"') || !html.includes('hreflang="en"')) {
      errors.push('英文版缺少双向 hreflang：en/' + out);
    }
    // 英文 SEO 元信息与可见正文不得残留中文（白名单：语言切换/备案号；polyphone 汉字读音示例例外）
    const kw = /<meta name="keywords" content="([^"]*)"/i.exec(html);
    if (kw && CJK.test(kw[1])) errors.push('英文版 keywords 残留中文：en/' + out);
    if (r.path !== 'tool/polyphone') {
      const visible = html
        .replace(/<head[\s\S]*?<\/head>/gi, '')
        .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, '')
        .replace(/中文版|京ICP备18062653号-13/g, '');
      if (CJK.test(visible)) errors.push('英文版可见正文残留中文：en/' + out);
    }
    const zhFaq = Array.isArray(r.faq) && r.faq.filter((f) => f && f.q && f.a);
    const map = enFaq[r.path];
    if (zhFaq && zhFaq.length) {
      if (!Array.isArray(map) || map.length !== zhFaq.length) {
        errors.push('英文 FAQ 映射与 pages.json 不一致：' + r.path);
      } else {
        map.forEach((item, i) => {
          enFaqCount++;
          // tool/polyphone 的释义需保留汉字示例（如 银行（háng）），其余问答须纯英文
          if (CJK.test(item.q) || (r.path !== 'tool/polyphone' && CJK.test(item.a))) {
            errors.push('英文 FAQ 含中文：' + r.path + '#' + i);
          }
        });
      }
      // 迁移桩页（如 word-count / ip-query）中文产物本身不输出 FAQPage，英文侧保持一致
      const zhFile = path.join(ROOT, out);
      const zhHasFaqLd = fs.existsSync(zhFile) &&
        /<script type="application\/ld\+json">[\s\S]*?"FAQPage"/.test(fs.readFileSync(zhFile, 'utf8'));
      if (zhHasFaqLd) {
        const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/i.exec(html);
        let faqNode = null;
        try {
          const doc = JSON.parse(ld[1]);
          faqNode = (doc['@graph'] || []).find((n) => n['@type'] === 'FAQPage');
        } catch (e) { /* 解析失败计入下方错误 */ }
        if (!faqNode || faqNode.inLanguage !== 'en') errors.push('英文版缺少 en FAQPage JSON-LD：en/' + out);
        else if (!Array.isArray(faqNode.mainEntity) || faqNode.mainEntity.length !== zhFaq.length) {
          errors.push('英文版 FAQPage 条目数不一致：en/' + out);
        } else {
          faqNode.mainEntity.forEach((item, i) => {
            // 与英文 FAQ 单一事实源逐字一致，杜绝中英混杂或过期文案
            if (map && (item.name !== map[i].q || item.acceptedAnswer.text !== map[i].a)) {
              errors.push('英文版 FAQPage 与 en-faq 源不一致：en/' + out + '#' + i);
            }
            if (CJK.test(item.name) || (r.path !== 'tool/polyphone' && CJK.test(item.acceptedAnswer.text))) {
              errors.push('英文版 FAQPage 残留中文：en/' + out + '#' + i);
            }
          });
        }
      }
    } else if (map) {
      errors.push('英文 FAQ 映射多余于 pages.json：' + r.path);
    }
    // 英文 JSON-LD 全量无中文（仅 tool/polyphone 的汉字读音示例例外）
    const ldAll = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/i.exec(html);
    if (ldAll) {
      try {
        const doc = JSON.parse(ldAll[1]);
        (function visit(o) {
          if (typeof o === 'string') {
            if (CJK.test(o) && r.path !== 'tool/polyphone') errors.push('英文版 JSON-LD 残留中文：en/' + out);
          } else if (o && typeof o === 'object') Object.values(o).forEach(visit);
        })(doc);
      } catch (e) { errors.push('英文版 JSON-LD 解析失败：en/' + out); }
    }
    // 英文内嵌脚本数据（工具内置语料与政策快照）不得残留中文；
    // 仅放行汉字/成语查询类工具里作为「被查询对象」的汉字本体，界面与释义须全英文。
    const allowed = {
      'tool/polyphone': '行重长乐朝差着薄',
      'tool/idiom': '一心一意画蛇添足守株待兔亡羊补牢掩耳盗铃刻舟求剑胸有成竹水滴石穿',
      'calculator/baby-name': '睿浩宇辰泽博恒昊霖轩煜铭远翔瑞晨朗逸鸿哲婉瑶萱晴悦溪语涵萌颖芷妍若诗彤瑾昕琳悠汐',
      'fortune/ziwei': '紫微天机太阳武曲天同廉贞天府太阴贪狼巨门天相天梁七杀破军'
    }[r.path] || '';
    for (const sm of html.matchAll(/(<script(?:\s[^>]*)?>)([\s\S]*?)(<\/script>)/gi)) {
      if (/application\/ld\+json/i.test(sm[1])) continue;
      let body = sm[2];
      if (allowed) body = body.split('').filter((ch) => !allowed.includes(ch)).join('');
      const hit = CJK.exec(body);
      if (hit) errors.push('英文脚本数据残留中文：en/' + out + '（' + body.slice(Math.max(0, hit.index - 24), hit.index + 24).replace(/\s+/g, ' ') + '）');
    }
    enCount++;
  });

  if (errors.length) {
    console.error('[check-tools-sync] 失败（' + errors.length + ' 处不一致）：\n  ' + errors.join('\n  '));
    process.exit(1);
  }
  console.log('[check-tools-sync] 通过：' + toolUrls.size + ' 个独立工具 + 1 个汇总页全部在侧栏可见，侧栏无死链；英文镜像 ' + enCount + ' 页完整，英文 FAQ ' + enFaqCount + ' 条与源一致');
}

module.exports = { run };
if (require.main === module) run();
