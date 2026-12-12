(function (global) {
'use strict';
var CONFIG = {
base: 'https://api.xuyiheng.com',
path: '/api/v1/front/antucao/image/sample',
limit: 4,
moreUrl: 'https://img.fangkelianmeng.com/',
mainUrl: '', // 空则取 location.hostname
title: '小满美图 · 高清壁纸',
moreText: '更多 →',
debug: false,
scheme: 'auto', // auto | light | dark：图条是自带配色的独立卡片，宿主开深色时必须换色板
};
var OSS_BASE = 'https://antucao.oss-cn-beijing.aliyuncs.com/';
var lastImages = null;
var lastFetchAt = 0;
if (global.ImgSlotConfig && typeof global.ImgSlotConfig === 'object') {
for (var key in global.ImgSlotConfig) {
if (Object.prototype.hasOwnProperty.call(global.ImgSlotConfig, key)) {
CONFIG[key] = global.ImgSlotConfig[key];
}
}
}
function log() {
if (CONFIG.debug && global.console && global.console.log) {
global.console.log.apply(global.console, [ '[ImgSlot]' ].concat(Array.prototype.slice.call(arguments)));
}
}
function toHttps(u) {
return u && u.indexOf('http://') === 0 ? 'https://' + u.slice(7) : u;
}
function absUrl(u) {
var v = toHttps(u || '');
if (!v) return '';
if (v.indexOf('http') === 0) return v;
return OSS_BASE + v.replace(/^\/+/, '');
}
function imgUrl(item) {
if (!item) return '';
return absUrl(item.ali_url || item.url || '');
}
function thumbUrl(item) {
var main = imgUrl(item);
if (!item || !main) return '';
var others = Array.isArray(item.otherUrls) ? item.otherUrls : [];
for (var i = 0; i < others.length; i++) {
var o = others[i];
var u = typeof o === 'string' ? o : (o && o.url) || '';
u = absUrl(u);
if (u) return u;
}
return main;
}
var webpSupport = null;
function supportsWebp() {
if (webpSupport !== null) return webpSupport;
try {
var c = global.document && global.document.createElement('canvas');
webpSupport = !!(c && c.toDataURL && c.toDataURL('image/webp').indexOf('data:image/webp') === 0);
} catch (e) { webpSupport = false; }
return webpSupport;
}
function webpUrl(item) {
if (!item) return '';
return absUrl(item.webpUrl || item.webpPath || '');
}
function cardThumbUrl(item) {
var thumb = thumbUrl(item);
var main = imgUrl(item);
var webp = webpUrl(item);
if (webp && main && thumb === main && supportsWebp()) return webp;
return thumb;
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
} catch (e) { /* 取不到就当判不出，继续下一个 */ }
}
return false;
}
var renderedHosts = [];
var schemeWatched = false;
function rememberHost(host) {
if (renderedHosts.indexOf(host) < 0) renderedHosts.push(host);
}
function applyScheme() {
var dark = hostIsDark();
for (var i = 0; i < renderedHosts.length; i++) {
var host = renderedHosts[i];
var root = host.shadowRoot || host;
var wrap = root.querySelector ? root.querySelector('.isl') : null;
if (!wrap) continue;
if (dark) wrap.classList.add('isl--dark');
else wrap.classList.remove('isl--dark');
}
}
function watchScheme() {
if (schemeWatched || !global.MutationObserver || !global.document) return;
schemeWatched = true;
var mo = new global.MutationObserver(function () { applyScheme(); });
var opts = { attributes: true, attributeFilter: [ 'data-theme', 'class', 'style' ] };
if (global.document.documentElement) mo.observe(global.document.documentElement, opts);
if (global.document.body) mo.observe(global.document.body, opts);
}
var STYLE = [
'.isl{box-sizing:border-box;display:flex;flex-direction:column;gap:10px;width:100%;margin:22px 0;padding:12px 14px;',
'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",Arial,sans-serif;',
'font-size:14px;font-weight:400;line-height:1.45;color:#1f2328;text-align:left;letter-spacing:normal;',
'border:1px solid rgba(93,93,214,.22);border-radius:14px;background:linear-gradient(180deg,rgba(93,93,214,.06),rgba(109,40,217,.02));}',
'.isl *{box-sizing:border-box;}',
'.isl-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
'.isl-title{display:flex;align-items:center;gap:6px;margin:0;font-size:14px;font-weight:700;color:#4f46e5;line-height:1.2;}',
'.isl-ico{font-size:15px;line-height:1;}',
'.isl-more{flex:0 0 auto;font-size:13px;font-weight:600;color:#4f46e5;text-decoration:none;white-space:nowrap;}',
'.isl-more:hover{text-decoration:underline;}',
'.isl-list{display:flex;gap:10px;flex-wrap:wrap;}',
'.isl-card{flex:1 1 150px;min-width:0;display:flex;flex-direction:column;gap:5px;text-decoration:none;color:#1f2328;',
'transition:border-color .15s,box-shadow .15s,transform .15s;}',
'.isl-thumb{display:block;width:100%;height:96px;border-radius:12px;overflow:hidden;border:1px solid rgba(93,93,214,.16);background:#f3f4f6;}',
'.isl-card:hover .isl-thumb{border-color:rgba(93,93,214,.42);box-shadow:0 6px 18px rgba(93,93,214,.14);}',
'.isl-card:hover{transform:translateY(-1px);}',
'.isl-thumb img{width:100%;height:100%;object-fit:cover;display:block;background:#f3f4f6;}',
'.isl-name{font-size:12px;line-height:1.3;color:#1f2328;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
'.isl-tag{font-size:11px;color:#6d28d9;font-weight:600;line-height:1.2;}',
'.isl-skel{pointer-events:none;}',
'.isl-skel .isl-name{display:block;width:78%;background:#eef1f4;border-radius:6px;}',
'.isl-skel .isl-tag{display:block;width:46%;background:#f1eafd;border-radius:6px;}',
'.isl--dark{color:#e6edf3;border-color:rgba(165,180,252,.28);',
'background:linear-gradient(180deg,rgba(129,140,248,.10),rgba(167,139,250,.04)),#111827;}',
'.isl--dark .isl-title,.isl--dark .isl-more{color:#a5b4fc;}',
'.isl--dark .isl-card,.isl--dark .isl-name{color:#e6edf3;}',
'.isl--dark .isl-tag{color:#c4b5fd;}',
'.isl--dark .isl-thumb{border-color:rgba(165,180,252,.22);background:#1f2937;}',
'.isl--dark .isl-thumb img{background:#1f2937;}',
'.isl--dark .isl-card:hover .isl-thumb{border-color:rgba(165,180,252,.5);box-shadow:0 6px 18px rgba(0,0,0,.4);}',
'.isl--dark .isl-skel .isl-name{background:#1f2937;}',
'.isl--dark .isl-skel .isl-tag{background:#2b2440;}',
].join('');
function injectStyle(doc) {
if (!doc || doc.getElementById('img-slot-style')) return;
var s = doc.createElement('style');
s.id = 'img-slot-style';
s.textContent = STYLE;
(doc.head || doc.documentElement).appendChild(s);
}
function ensureRoot(host) {
if (host.shadowRoot) return host.shadowRoot;
if (typeof host.attachShadow === 'function') {
try { return host.attachShadow({ mode: 'open' }); } catch (e) { return null; }
}
return null;
}
function bindTrack(el, name, props) {
el.setAttribute('data-track', name);
el.setAttribute('data-track-props', JSON.stringify(props));
el.addEventListener('click', function () {
try { if (global.Tracker && typeof global.Tracker.track === 'function') global.Tracker.track(name, props); } catch (e) { /* 静默降级 */ }
});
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
function fetchImages(done) {
var mainUrl = CONFIG.mainUrl || (global.location && global.location.hostname) || '';
var url = CONFIG.base + CONFIG.path + '?pageSize=' + encodeURIComponent(CONFIG.limit) +
'&mainUrl=' + encodeURIComponent(mainUrl);
try {
if (!global.fetch) return done(null);
global.fetch(url, { cache: 'no-cache' }).then(function (res) {
if (!res.ok) throw new Error('HTTP ' + res.status);
return res.json();
}).then(function (json) {
var d = json && json.data;
var arr = Array.isArray(d && d.list) ? d.list : (Array.isArray(d && d.data) ? d.data : (Array.isArray(d) ? d : null));
done(arr || null);
}).catch(function (err) { log('fetch failed:', err && err.message); done(null); });
} catch (e) { done(null); }
}
function buildCard(img) {
var doc = global.document;
var a = doc.createElement('a');
a.className = 'isl-card';
var types = Array.isArray(img.type) ? img.type : (img.type ? [ img.type ] : []);
var code = types.filter(Boolean)[0] || '';
var link = code ? (CONFIG.moreUrl + 'browse.html?type=' + encodeURIComponent(code)) : CONFIG.moreUrl;
a.href = link;
a.target = '_blank';
a.setAttribute('rel', 'noopener');
bindTrack(a, 'img_slot_click', {
img_id: img._id || '', title: img.title || '', type: code, page: currentPage(),
});
var imgSrc = cardThumbUrl(img);
var mainSrc = imgUrl(img);
if (imgSrc) {
var thumb = doc.createElement('div');
thumb.className = 'isl-thumb';
var im = doc.createElement('img');
im.alt = img.alt || img.title || '';
im.setAttribute('loading', 'lazy');
im.setAttribute('decoding', 'async');
im.setAttribute('referrerpolicy', 'no-referrer');
im.onerror = function () {
if (mainSrc && im.getAttribute('src') !== mainSrc) im.setAttribute('src', mainSrc);
else im.style.display = 'none';
};
im.src = imgSrc;
thumb.appendChild(im);
a.appendChild(thumb);
}
var body = doc.createElement('div');
var name = doc.createElement('span');
name.className = 'isl-name';
name.textContent = img.title || '高清壁纸';
body.appendChild(name);
var tag = doc.createElement('span');
tag.className = 'isl-tag';
var typeList = Array.isArray(img.typeList) && img.typeList.length ? img.typeList : null;
tag.textContent = typeList ? (typeList[0].name || typeList[0].code) : '壁纸';
body.appendChild(tag);
a.appendChild(body);
return a;
}
function buildSkeletonCard(doc) {
var a = doc.createElement('div');
a.className = 'isl-card isl-skel';
a.setAttribute('aria-hidden', 'true');
var thumb = doc.createElement('div');
thumb.className = 'isl-thumb';
a.appendChild(thumb);
var body = doc.createElement('div');
var name = doc.createElement('span');
name.className = 'isl-name';
name.textContent = '\u00a0';
body.appendChild(name);
var tag = doc.createElement('span');
tag.className = 'isl-tag';
tag.textContent = '\u00a0';
body.appendChild(tag);
a.appendChild(body);
return a;
}
function sectionOf(el) {
var p = el;
while (p && p.parentElement) {
p = p.parentElement;
if (!p) break;
var tag = String(p.tagName).toLowerCase();
if (tag === 'section') return p;
if (tag === 'body') break;
}
return null;
}
function isSlotOnlySection(sec) {
if (!sec) return false;
if ((sec.textContent || '').trim()) return false;
var els = sec.querySelectorAll('*');
for (var i = 0; i < els.length; i++) {
var t = String(els[i].tagName).toLowerCase();
if (t === 'script' || t === 'style') continue;
if (t !== 'div' && t !== 'section') return false;
}
return true;
}
function hideHost(host) {
if (host.shadowRoot) host.shadowRoot.innerHTML = '';
host.innerHTML = '';
host.style.display = 'none';
var idx = renderedHosts.indexOf(host);
if (idx !== -1) renderedHosts.splice(idx, 1);
var sec = sectionOf(host);
if (isSlotOnlySection(sec)) sec.style.display = 'none';
}
function showHost(host) {
host.style.display = '';
var sec = sectionOf(host);
if (sec && sec.style.display === 'none') sec.style.display = '';
}
function render(host, images, skeleton) {
var doc = global.document;
var root = ensureRoot(host);
host.style.display = 'block';
var light = !root;
if (root) {
root.innerHTML = '';
} else {
host.innerHTML = '';
injectStyle(doc); // 回退：不支持 Shadow DOM 时把样式注入文档头部（.isl 前缀自带隔离）
root = host;
}
var wrap = doc.createElement('div');
wrap.className = 'isl';
if (hostIsDark()) wrap.classList.add('isl--dark'); // 宿已是深色：色板必须在首帧就对上，不能等切换事件
var head = doc.createElement('div');
head.className = 'isl-head';
var title = doc.createElement('span');
title.className = 'isl-title';
var ico = doc.createElement('span');
ico.className = 'isl-ico';
ico.setAttribute('aria-hidden', 'true');
ico.textContent = '🖼';
title.appendChild(ico);
var titleText = doc.createElement('span');
titleText.textContent = CONFIG.title;
title.appendChild(titleText);
head.appendChild(title);
var more = doc.createElement('a');
more.className = 'isl-more';
more.href = CONFIG.moreUrl;
more.target = '_blank';
more.setAttribute('rel', 'noopener');
bindTrack(more, 'img_slot_more', { page: currentPage() });
more.textContent = CONFIG.moreText;
head.appendChild(more);
wrap.appendChild(head);
var list = doc.createElement('div');
list.className = 'isl-list';
if (skeleton) {
for (var i = 0; i < CONFIG.limit; i++) list.appendChild(buildSkeletonCard(doc));
} else {
images.slice(0, CONFIG.limit).forEach(function (img) {
if (imgUrl(img)) list.appendChild(buildCard(img));
});
}
wrap.appendChild(list);
if (!light) {
var st = doc.createElement('style');
st.textContent = STYLE;
root.appendChild(st);
}
root.appendChild(wrap);
if (!skeleton) host.setAttribute('data-img-filled', '1');
rememberHost(host);
}
function renderAll(hosts, images) {
for (var i = 0; i < hosts.length; i++) {
showHost(hosts[i]);
render(hosts[i], images);
}
}
function boot() {
var doc = global.document;
if (!doc) return;
var hosts = collectHosts(doc);
if (!hosts.length) return;
watchScheme(); // 主题切换（手动或跟随系统）后只换类名，不重拉接口
function paint(images) {
if (!images || !images.length) {
lastImages = null;
for (var k = 0; k < hosts.length; k++) { hideHost(hosts[k]); }
log('no image data');
return;
}
lastImages = images;
renderAll(hosts, images);
}
if (lastImages && lastImages.length && Date.now() - lastFetchAt < 30000) {
paint(lastImages);
} else {
for (var i = 0; i < hosts.length; i++) render(hosts[i], null, true);
lastFetchAt = Date.now();
fetchImages(paint);
}
}
function snapshotStaticMuted() {
var out = [];
try {
var nodes = (global.document || {}).querySelectorAll ? global.document.querySelectorAll('[data-img-slot][data-shell-muted="promo"]') : [];
for (var i = 0; i < nodes.length; i++) out.push(nodes[i]);
} catch (e) { /* 静默降级 */ }
return out;
}
var STATIC_MUTED = snapshotStaticMuted();
function collectHosts(doc) {
var all = doc.querySelectorAll('[data-img-slot]');
var out = [];
for (var i = 0; i < all.length; i++) {
if (all[i].getAttribute('data-img-scanned') === '1') continue;
all[i].setAttribute('data-img-scanned', '1');
if (STATIC_MUTED.indexOf(all[i]) !== -1) continue;
out.push(all[i]);
}
return out;
}
if (global.document && global.document.readyState === 'loading') {
global.document.addEventListener('DOMContentLoaded', boot);
} else {
boot();
}
global.ImgSlot = { config: CONFIG, scan: boot };
})(window);
