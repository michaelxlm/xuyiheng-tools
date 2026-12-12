(function (global) {
'use strict';
var CONFIG = {
src: 'https://antucao.oss-cn-beijing.aliyuncs.com/json/mp-codes.json',
site: '',
autoFooter: true,
autoTopic: true,
size: 112,
debug: false,
scheme: 'auto', // auto | light | dark
langSkip: true, // 英文页不展示（WO-140 拍板口径）
};
if (global.MpSlotConfig && typeof global.MpSlotConfig === 'object') {
for (var key in global.MpSlotConfig) {
if (Object.prototype.hasOwnProperty.call(global.MpSlotConfig, key)) {
CONFIG[key] = global.MpSlotConfig[key];
}
}
}
function log() {
if (CONFIG.debug && global.console && global.console.log) {
global.console.log.apply(global.console, [ '[MpSlot]' ].concat(Array.prototype.slice.call(arguments)));
}
}
function isEnglishPage() {
if (CONFIG.langSkip === false) return false;
var doc = global.document;
if (!doc) return false;
var html = doc.documentElement;
var lang = String((html && html.getAttribute('lang')) || (doc.body && doc.body.getAttribute('lang')) || '').toLowerCase();
if (/^en(-|$)/.test(lang)) return true;
try {
var p = String(global.location && global.location.pathname || '');
if (/(^|\/)en\//.test(p) || /-en\.html?$/i.test(p)) return true;
} catch (e) { /* location 读不到就当中文 */ }
return false;
}
function parseRgb(str) {
var m = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?\s*\)/.exec(String(str || ''));
if (!m) return null;
return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : parseFloat(m[4]) };
}
function relLuminance(c) {
var f = function (v) {
v /= 255;
return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};
return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function hostIsDark() {
var doc = global.document;
if (!doc) return false;
if (CONFIG.scheme === 'dark') return true;
if (CONFIG.scheme === 'light') return false;
var nodes = [ doc.documentElement, doc.body ];
for (var i = 0; i < nodes.length; i++) {
var el = nodes[i];
if (!el || typeof el.getAttribute !== 'function') continue;
var t = el.getAttribute('data-theme');
if (t === 'dark') return true;
if (t === 'light') return false;
}
for (var j = 0; j < nodes.length; j++) {
var n = nodes[j];
if (!n || !global.getComputedStyle) continue;
try {
var c = parseRgb(global.getComputedStyle(n).backgroundColor);
if (c && c.a > 0.01) return relLuminance(c) < 0.35;
} catch (e) { /* 判不出继续下一个 */ }
}
return false;
}
var STYLE = [
'.mps{box-sizing:border-box;display:flex;align-items:center;gap:14px;width:100%;margin:24px 0;padding:12px 16px;',
'font-family:inherit;font-size:14px;line-height:1.45;color:inherit;text-align:left;',
'border:1px solid rgba(128,128,128,.28);border-radius:12px;background:rgba(128,128,128,.05);box-shadow:0 1px 2px rgba(0,0,0,.04);}',
'.mps *{box-sizing:border-box;}',
'.mps-body{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:4px;}',
'.mps-badge{align-self:flex-start;font-size:11px;line-height:1;padding:3px 7px;border-radius:999px;',
'background:rgba(128,128,128,.16);opacity:.72;}',
'.mps-title{font-size:15px;font-weight:600;line-height:1.3;}',
'.mps-tip{font-size:13px;opacity:.78;line-height:1.4;}',
'.mps-qr{flex:0 0 auto;display:block;width:' + CONFIG.size + 'px;height:' + CONFIG.size + 'px;',
'border-radius:10px;background:#fff;border:1px solid rgba(128,128,128,.28);padding:4px;}',
'.mps-qr img{display:block;width:100%;height:100%;object-fit:contain;border-radius:6px;background:#fff;}',
].join('');
var cache = null; // 全站共用一份清单，SPA 多次 scan 不重复请求
var inflight = null;
function hostname() {
try { return String(global.location && global.location.hostname || '').toLowerCase(); } catch (e) { return ''; }
}
function resolveSite(manifest) {
if (CONFIG.site) return String(CONFIG.site);
var host = hostname();
var sites = (manifest && manifest.sites) || {};
var keys = Object.keys(sites);
var best = '';
var bestLen = -1;
for (var i = 0; i < keys.length; i++) {
var entry = sites[keys[i]] || {};
var d = String(entry.domain || '').toLowerCase();
var name = d.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
if (name && (host === name || host.endsWith('.' + name)) && name.length > bestLen) {
bestLen = name.length;
best = String(entry.key || keys[i]);
}
}
return best;
}
function loadManifest(done) {
if (cache) return done(cache);
if (inflight) { inflight.then(function (m) { done(m); }, function () { done(null); }); return; }
if (!global.fetch) { done(null); return; }
inflight = global.fetch(CONFIG.src, { cache: 'no-store' }).then(function (res) {
if (!res.ok) throw new Error('HTTP ' + res.status);
return res.json();
}).then(function (json) {
cache = json && typeof json === 'object' ? json : null;
return cache;
}).catch(function (err) {
log('manifest 读取失败:', err && err.message);
inflight = null; // 失败不锁死：下次 scan 允许重试（OSS 抖动一次不该把物料位永久藏掉）
return null;
});
inflight.then(function (m) { done(m); }, function () { done(null); });
}
function pickItem(manifest, site, host) {
var want = String(host.getAttribute('data-mp-slot') || '').trim();
var code = String(host.getAttribute('data-mp-code') || '').trim();
var items = (manifest && manifest.items) || [];
for (var i = 0; i < items.length; i++) {
var it = items[i];
if (!it || !it.url || it.ok === false) continue;
if (code && String(it.scene || '') === code) return it;
}
if (want === 'topic') {
for (var t = 0; t < items.length; t++) {
var tk = items[t];
if (tk && tk.kind === 'topic' && tk.url && tk.ok !== false) return tk;
}
return null;
}
for (var j = 0; j < items.length; j++) {
var x = items[j];
if (!x || !x.url || x.ok === false) continue;
if (site && x.site !== site) continue;
if (want && String(x.position || '') !== want) continue;
return x;
}
return null;
}
var viewed = {}; // 本会话已计过曝光的 scene（与广告位 ad_view「同会话只报一次」同口径）
function ensureRoot(host) {
if (host.shadowRoot) return host.shadowRoot;
if (typeof host.attachShadow === 'function') {
try { return host.attachShadow({ mode: 'open' }); } catch (e) { return null; }
}
return null;
}
function injectStyle(doc) {
if (!doc || doc.getElementById('mp-slot-style')) return;
var s = doc.createElement('style');
s.id = 'mp-slot-style';
s.textContent = STYLE;
(doc.head || doc.documentElement).appendChild(s);
}
function currentPage() {
var body = global.document && global.document.body;
if (body) {
var id = body.getAttribute('data-page-id') || body.getAttribute('data-page');
if (id) return id;
}
try {
var file = (global.location.pathname || '/').split('/').pop() || '';
if (!file || file === '/' || file.indexOf('index') === 0) return 'home';
return file.replace(/\.html?$/i, '') || 'home';
} catch (e) { return 'home'; }
}
function track(name, props) {
try {
if (global.Tracker && typeof global.Tracker.track === 'function') global.Tracker.track(name, props);
} catch (e) { /* 无 SDK 静默降级 */ }
}
function channelSrc(item, manifest) {
if (item && item.kind === 'topic') return 'wx-topic';
return (manifest && manifest.src) || 'xcx';
}
function buildCard(doc, item, manifest) {
var wrap = doc.createElement('div');
wrap.className = 'mps' + (hostIsDark() ? ' mps--dark' : '');
var props = {
scene: item.scene || '', site: item.site || '', position: item.position || '', page: currentPage(),
};
var body = doc.createElement('div');
body.className = 'mps-body';
var badge = doc.createElement('span');
badge.className = 'mps-badge';
badge.textContent = '微信小程序';
body.appendChild(badge);
var title = doc.createElement('div');
title.className = 'mps-title';
title.textContent = item.title || item.appName || (manifest.mp && manifest.mp.name) || '微信小程序';
body.appendChild(title);
var tip = doc.createElement('div');
tip.className = 'mps-tip';
tip.textContent = item.tip || '微信扫码，直接在小程序里打开';
body.appendChild(tip);
wrap.appendChild(body);
var qr = doc.createElement('div');
qr.className = 'mps-qr';
var im = doc.createElement('img');
im.setAttribute('alt', (item.title || '小程序码') + '（微信扫码打开小程序）');
im.setAttribute('loading', 'lazy');
im.setAttribute('decoding', 'async');
im.setAttribute('referrerpolicy', 'no-referrer');
im.setAttribute('width', String(CONFIG.size));
im.setAttribute('height', String(CONFIG.size));
im.src = item.url;
qr.appendChild(im);
wrap.appendChild(qr);
wrap.addEventListener('click', function () {
track('mp_code_click', Object.assign({ src: channelSrc(item, manifest) }, props));
});
observeView(wrap, function () {
var sk = String(item.scene || '') + '|' + currentPage();
if (viewed[sk]) return;
viewed[sk] = 1;
track('mp_code_view', Object.assign({ src: channelSrc(item, manifest) }, props));
});
return wrap;
}
function observeView(el, fire) {
if (!global.IntersectionObserver) { fire(); return; }
try {
var io = new global.IntersectionObserver(function (entries) {
for (var i = 0; i < entries.length; i++) {
if (entries[i].intersectionRatio >= 0.5) {
io.disconnect();
setTimeout(fire, 1000); // 停留 1s 才算一次真曝光
return;
}
}
}, { threshold: [ 0.5 ] });
io.observe(el);
} catch (e) { fire(); }
}
function hide(host) {
if (host.shadowRoot) host.shadowRoot.innerHTML = '';
host.innerHTML = '';
host.style.display = 'none';
}
function render(host, item, manifest) {
var doc = global.document;
var root = ensureRoot(host);
var light = !root;
if (root) root.innerHTML = '';
else { host.innerHTML = ''; injectStyle(doc); root = host; }
if (!item) { hide(host); return; }
host.style.display = '';
var card = buildCard(doc, item, manifest);
if (!light) {
var st = doc.createElement('style');
st.textContent = STYLE;
root.appendChild(st);
}
root.appendChild(card);
host.setAttribute('data-mp-filled', '1');
log('rendered', item.site, item.position, item.scene);
}
function findHosts(doc) {
var all = doc.querySelectorAll('[data-mp-slot]');
var out = [];
for (var i = 0; i < all.length; i++) {
if (all[i].getAttribute('data-mp-scanned') === '1') continue;
all[i].setAttribute('data-mp-scanned', '1');
out.push(all[i]);
}
return out;
}
function footerColumn(footer) {
return footer.querySelector('.ss-wrap, .shell, .container') || null;
}
function autoInsertFooterHost(doc) {
if (CONFIG.autoFooter === false) return null;
var footer = doc.querySelector('.site-footer, footer.site-footer') || doc.querySelector('footer');
if (!footer) return null;
var host = doc.createElement('div');
host.className = 'mp-slot';
host.setAttribute('data-mp-slot', 'footer');
host.setAttribute('data-mp-auto', '1');
host.setAttribute('data-mp-scanned', '1');
var col = footerColumn(footer);
var grid = col && col.querySelector('.footer-grid, .ss-grid');
if (col && grid) col.insertBefore(host, grid);
else if (col) col.insertBefore(host, col.firstChild);
else footer.insertBefore(host, footer.firstChild);
return host;
}
function autoInsertTopicHost(doc) {
if (CONFIG.autoTopic === false) return null;
var footer = doc.querySelector('.site-footer, footer.site-footer') || doc.querySelector('footer');
if (!footer) return null;
var host = doc.createElement('div');
host.className = 'mp-slot mp-slot--topic';
host.setAttribute('data-mp-slot', 'topic');
host.setAttribute('data-mp-auto', '1');
host.setAttribute('data-mp-scanned', '1');
var col = footerColumn(footer);
var grid = col && col.querySelector('.footer-grid, .ss-grid');
if (col && grid) col.insertBefore(host, grid);
else if (col) col.insertBefore(host, col.firstChild);
else footer.insertBefore(host, footer.firstChild);
return host;
}
function normalizeFooterHost(host, doc) {
if (String(host.getAttribute('data-mp-slot') || '').trim() !== 'footer') return;
var footer = doc.querySelector('.site-footer, footer.site-footer') || doc.querySelector('footer');
if (!footer) return;
var col = footerColumn(footer);
if (!col) return;
var grid = col.querySelector('.footer-grid, .ss-grid');
if (grid) col.insertBefore(host, grid);
else col.insertBefore(host, col.firstChild);
}
function boot() {
var doc = global.document;
if (!doc) return;
if (isEnglishPage()) { log('英文页，跳过物料码'); return; }
var hosts = findHosts(doc);
if (!hosts.length) {
var auto = autoInsertFooterHost(doc);
if (!auto) { log('无容器且未找到页脚，跳过'); return; }
hosts = [ auto ];
}
var topicHost = null;
for (var ti = 0; ti < hosts.length; ti++) {
if (String(hosts[ti].getAttribute('data-mp-slot') || '').trim() === 'topic') { topicHost = hosts[ti]; break; }
}
if (!topicHost) topicHost = autoInsertTopicHost(doc);
if (topicHost) hosts.push(topicHost);
for (var h = 0; h < hosts.length; h++) normalizeFooterHost(hosts[h], doc);
loadManifest(function (manifest) {
var ok = manifest && manifest.enabled !== false;
if (!ok) {
for (var k = 0; k < hosts.length; k++) hide(hosts[k]);
log('manifest 不可用或 enabled=false，全部隐藏');
return;
}
var site = resolveSite(manifest);
var hasFooterItem = false;
var its = (manifest && manifest.items) || [];
for (var fi = 0; fi < its.length; fi++) {
var fit = its[fi];
if (fit && fit.url && fit.ok !== false && fit.site === site && fit.position === 'footer') {
hasFooterItem = true;
break;
}
}
var hasFooterHost = false;
for (var fh = 0; fh < hosts.length; fh++) {
if (String(hosts[fh].getAttribute('data-mp-slot') || '').trim() === 'footer') { hasFooterHost = true; break; }
}
if (hasFooterItem && !hasFooterHost) {
var added = autoInsertFooterHost(doc);
if (added) { normalizeFooterHost(added, doc); hosts.push(added); }
}
for (var i = 0; i < hosts.length; i++) {
var item = pickItem(manifest, site, hosts[i]);
render(hosts[i], item, manifest);
}
});
}
if (global.document && global.document.readyState === 'loading') {
global.document.addEventListener('DOMContentLoaded', boot);
} else {
boot();
}
global.MpSlot = { config: CONFIG, scan: boot };
})(window);
