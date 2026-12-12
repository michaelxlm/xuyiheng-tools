(function (global) {
'use strict';
var CONFIG = {
base: 'https://api.xuyiheng.com',
path: '/api/v1/front/coupon/jd/random',
limit: 3,
moreUrl: 'https://coupon.zangeng.com/',
mainUrl: '', // 空则取 location.hostname
title: '全网优惠券 · 限时领取',
moreText: '更多 →',
debug: false,
viewRatio: 0.5,
viewDuration: 1000,
showActivity: false,
activityPath: '/api/v1/front/coupon/activity/list',
activityLimit: 2,
};
var lastCoupons = null;
var lastFetchAt = 0;
var lastActivities = null; // WO-90 官方活动缓存（null=尚未拉取；[]=拉过但空池，不再重拉）
if (global.CouponSlotConfig && typeof global.CouponSlotConfig === 'object') {
for (var key in global.CouponSlotConfig) {
if (Object.prototype.hasOwnProperty.call(global.CouponSlotConfig, key)) {
CONFIG[key] = global.CouponSlotConfig[key];
}
}
}
function log() {
if (CONFIG.debug && global.console && global.console.log) {
global.console.log.apply(global.console, [ '[CouponSlot]' ].concat(Array.prototype.slice.call(arguments)));
}
}
function pickImage(value) {
if (!value) return '';
if (typeof value === 'string') return value.trim();
if (typeof value === 'object') return String(value.url || value.path || value.src || '').trim();
return '';
}
function imageList(value) {
if (!value) return [];
if (Object.prototype.toString.call(value) === '[object Array]') {
return value.map(pickImage).filter(Boolean);
}
if (typeof value === 'object') {
var one = pickImage(value);
return one ? [ one ] : [];
}
if (typeof value !== 'string') return [];
var s = value.trim();
if (!s) return [];
if (s.charAt(0) === '[' || s.charAt(0) === '{') {
var parsed;
try {
parsed = JSON.parse(s);
} catch (_e) {
return [];
}
if (Object.prototype.toString.call(parsed) === '[object Array]') {
return parsed.map(pickImage).filter(Boolean);
}
var single = pickImage(parsed);
return single ? [ single ] : [];
}
if (/[,，]\s*((https?:)?\/\/|\/)/i.test(s)) {
return s.split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean);
}
return [ s ];
}
function firstImage(value) {
var list = imageList(value);
return list.length ? list[0] : '';
}
function safeUrl(url) {
url = firstImage(url) || url;
if (typeof url !== 'string') return '';
var v = url.trim();
if (!v) return '';
if (/^https?:\/\//i.test(v)) return v;
if (/^\/\//.test(v)) return 'https:' + v;
return '';
}
var STYLE = [
'.csl{box-sizing:border-box;display:flex;flex-direction:column;gap:10px;width:100%;margin:22px 0;padding:12px 14px;',
'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",Arial,sans-serif;',
'font-size:14px;font-weight:400;line-height:1.45;color:#1f2328;text-align:left;letter-spacing:normal;',
'border:1px solid rgba(220,38,38,.22);border-radius:14px;background:linear-gradient(180deg,rgba(220,38,38,.06),rgba(220,38,38,.02));}',
'.csl *{box-sizing:border-box;}',
'.csl-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
'.csl-title{display:flex;align-items:center;gap:6px;margin:0;font-size:14px;font-weight:700;color:#dc2626;line-height:1.2;}',
'.csl-ico{font-size:15px;line-height:1;}',
'.csl-more{flex:0 0 auto;font-size:13px;font-weight:600;color:#dc2626;text-decoration:none;white-space:nowrap;}',
'.csl-more:hover{text-decoration:underline;}',
'.csl-list{display:flex;gap:10px;flex-wrap:wrap;}',
'.csl-card{flex:1 1 220px;min-width:0;display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;',
'border:1px solid rgba(220,38,38,.16);background:#fff;color:#1f2328;text-decoration:none;transition:border-color .15s,box-shadow .15s,transform .15s;}',
'.csl-card:hover{border-color:rgba(220,38,38,.42);box-shadow:0 6px 18px rgba(220,38,38,.10);transform:translateY(-1px);}',
'.csl-card img{width:46px;height:46px;object-fit:cover;border-radius:8px;flex:0 0 auto;background:#f3f4f6;}',
'.csl-body{display:flex;flex-direction:column;min-width:0;gap:3px;}',
'.csl-name{font-size:13px;line-height:1.3;color:#1f2328;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
'.csl-price{font-size:12px;color:#dc2626;font-weight:600;line-height:1.2;}',
'.csl-badge{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:8px;font-size:10px;font-weight:700;line-height:1.5;color:#fff;background:#f97316;vertical-align:middle;}',
'.csl-badge.csl-badge-hot{background:#dc2626;}',
'.csl-act .csl-tag{display:inline-block;margin-top:1px;font-size:11px;color:#2563eb;font-weight:600;}',
'.csl-skel{pointer-events:none;}',
'.csl-skel .csl-body{flex:1 1 auto;}',
'.csl-skel .csl-name{display:block;width:82%;background:#f1eef0;border-radius:6px;}',
'.csl-skel .csl-price{display:block;width:52%;background:#fbeaea;border-radius:6px;}',
'.csl-skel-img{width:46px;height:46px;border-radius:8px;flex:0 0 auto;background:#f3f4f6;}',
'.csl.csl-dark{color:#e6ebf5;border-color:rgba(248,113,113,.30);background:linear-gradient(180deg,rgba(248,113,113,.09),rgba(248,113,113,.03));}',
'.csl-dark .csl-title,.csl-dark .csl-more,.csl-dark .csl-price{color:#f87171;}',
'.csl-dark .csl-card{background:#1a212e;color:#e6ebf5;border-color:rgba(248,113,113,.24);}',
'.csl-dark .csl-card:hover{border-color:rgba(248,113,113,.45);box-shadow:0 6px 18px rgba(0,0,0,.35);}',
'.csl-dark .csl-card img{background:#242e40;}',
'.csl-dark .csl-name{color:#e6ebf5;}',
'.csl-dark .csl-act .csl-tag{color:#6ea8fe;}',
'.csl-dark .csl-skel .csl-name{background:#2a3346;}',
'.csl-dark .csl-skel .csl-price{background:rgba(248,113,113,.20);}',
'.csl-dark .csl-skel-img{background:#242e40;}',
'.csl-img-ph{width:46px;height:46px;object-fit:cover;border-radius:8px;flex:0 0 auto;background:#f3f4f6;}',
'.csl-dark .csl-img-ph{background:#242e40;}',
].join('');
function isHostDark() {
try {
var doc = global.document;
return (doc.documentElement.getAttribute('data-theme') || doc.body && doc.body.getAttribute('data-theme')) === 'dark';
} catch (e) { return false; }
}
var themeWatcherOn = false;
function watchTheme() {
if (themeWatcherOn || !global.MutationObserver) return;
themeWatcherOn = true;
var apply = function () {
var hosts = global.document.querySelectorAll('[data-coupon-slot]');
var dark = isHostDark();
for (var i = 0; i < hosts.length; i++) {
var root = hosts[i].shadowRoot || hosts[i];
var wrap = root.querySelector && root.querySelector('.csl');
if (wrap && wrap.classList) wrap.classList.toggle('csl-dark', dark);
}
};
new global.MutationObserver(apply).observe(global.document.documentElement, { attributes: true, attributeFilter: [ 'data-theme' ] });
}
function injectStyle(doc) {
if (!doc || doc.getElementById('coupon-slot-style')) return;
var s = doc.createElement('style');
s.id = 'coupon-slot-style';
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
try {
if (global.Tracker && typeof global.Tracker.track === 'function') {
global.Tracker.track(name, props);
var host = '';
try { host = el.href ? new URL(el.href, global.location.href).host : ''; } catch (e) { /* 非法 href 不补报 */ }
if (host && global.location.host && host !== global.location.host) {
global.Tracker.track('outbound_click', { target: host, via: name, page: props.page || '' });
}
}
} catch (e) { /* 静默降级 */ }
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
function fetchCoupons(done) {
var mainUrl = CONFIG.mainUrl || (global.location && global.location.hostname) || '';
var url = CONFIG.base + CONFIG.path + '?limit=' + encodeURIComponent(CONFIG.limit) +
'&mainUrl=' + encodeURIComponent(mainUrl);
try {
if (!global.fetch) return done(null);
global.fetch(url, { cache: 'default' }).then(function (res) {
if (!res.ok) throw new Error('HTTP ' + res.status);
return res.json();
}).then(function (json) {
var d = json && json.data;
var arr = Array.isArray(d && d.data) ? d.data : (Array.isArray(d && d.list) ? d.list : (Array.isArray(d) ? d : null));
done(arr || null);
}).catch(function (err) { log('fetch failed:', err && err.message); done(null); });
} catch (e) { done(null); }
}
function fetchActivities(done) {
var mainUrl = CONFIG.mainUrl || (global.location && global.location.hostname) || '';
var url = CONFIG.base + CONFIG.activityPath + '?limit=' + encodeURIComponent(CONFIG.activityLimit) +
'&mainUrl=' + encodeURIComponent(mainUrl);
try {
if (!global.fetch) return done(null);
global.fetch(url, { cache: 'default' }).then(function (res) {
if (!res.ok) throw new Error('HTTP ' + res.status);
return res.json();
}).then(function (json) {
var d = json && json.data;
var arr = Array.isArray(d && d.list) ? d.list : (Array.isArray(d && d.data) ? d.data : (Array.isArray(d) ? d : null));
done(arr && arr.length ? arr : null);
}).catch(function (err) { log('activity fetch failed:', err && err.message); done(null); });
} catch (e) { done(null); }
}
function imgFallback(doc, img) {
img.onerror = function () {
img.style.display = 'none';
if (img.parentNode && !img.parentNode.querySelector('.csl-img-ph')) {
var ph = doc.createElement('span');
ph.className = 'csl-img-ph';
ph.setAttribute('aria-hidden', 'true');
img.parentNode.insertBefore(ph, img);
}
};
}
function couponBadge(coupon) {
var off = Number(coupon.couponDiscount) || 0;
var end = coupon.couponEndTime;
if (end) {
var t = new Date(end).getTime();
if (Number.isFinite(t) && t > Date.now() && t - Date.now() < 3 * 86400000) return { text: '即将失效', hot: false };
}
if (off >= 20) return { text: '大额券', hot: true };
return null;
}
function buildCard(coupon) {
var doc = global.document;
var a = doc.createElement('a');
a.className = 'csl-card';
var link = safeUrl(coupon.clickURL) || safeUrl(coupon.couponUrl) || safeUrl(coupon.item_url) || CONFIG.moreUrl;
a.href = link;
a.target = '_blank';
a.setAttribute('rel', 'sponsored noopener');
bindTrack(a, 'coupon_click', {
coupon_id: coupon.tao_id || coupon._id || '', title: coupon.title || '', page: currentPage(),
});
var imgSrc = safeUrl(coupon.pict_url);
if (imgSrc) {
var img = doc.createElement('img');
img.alt = coupon.title || '';
img.width = 46;
img.height = 46;
img.setAttribute('loading', 'eager');
img.setAttribute('fetchpriority', 'high');
img.setAttribute('referrerpolicy', 'no-referrer');
imgFallback(doc, img);
img.src = imgSrc;
a.appendChild(img);
}
var body = doc.createElement('div');
body.className = 'csl-body';
var name = doc.createElement('span');
name.className = 'csl-name';
name.textContent = coupon.title || '优惠券';
body.appendChild(name);
var price = doc.createElement('span');
price.className = 'csl-price';
var off = Number(coupon.couponDiscount) || 0;
var rawPrice = Number(coupon.price) || 0;
var finalPrice = off > 0 && rawPrice > off ? Math.round((rawPrice - off) * 100) / 100 : rawPrice;
price.appendChild(doc.createTextNode(off > 0 ? ('券 ¥' + off + ' · 到手 ¥' + finalPrice) : ('到手 ¥' + finalPrice)));
var badge = couponBadge(coupon);
if (badge) {
var bg = doc.createElement('span');
bg.className = 'csl-badge' + (badge.hot ? ' csl-badge-hot' : '');
bg.textContent = badge.text;
price.appendChild(bg);
}
body.appendChild(price);
a.appendChild(body);
return a;
}
function buildSkeletonCard(doc) {
var a = doc.createElement('div');
a.className = 'csl-card csl-skel';
a.setAttribute('aria-hidden', 'true');
var im = doc.createElement('div');
im.className = 'csl-skel-img';
a.appendChild(im);
var body = doc.createElement('div');
body.className = 'csl-body';
var name = doc.createElement('span');
name.className = 'csl-name';
name.textContent = '\u00a0';
body.appendChild(name);
var price = doc.createElement('span');
price.className = 'csl-price';
price.textContent = '\u00a0';
body.appendChild(price);
a.appendChild(body);
return a;
}
function buildActivityCard(act) {
var doc = global.document;
var a = doc.createElement('a');
a.className = 'csl-card csl-act';
var link = safeUrl(act.url) || CONFIG.moreUrl;
a.href = link;
a.target = '_blank';
a.setAttribute('rel', 'sponsored noopener');
bindTrack(a, 'coupon_activity', {
activity_id: act._id || '', title: act.title || '', platform: act.platform || '', page: currentPage(),
});
var imgSrc = safeUrl(act.cover);
if (imgSrc) {
var img = doc.createElement('img');
img.alt = act.title || '';
img.setAttribute('loading', 'lazy');
img.setAttribute('referrerpolicy', 'no-referrer');
imgFallback(doc, img);
img.src = imgSrc;
a.appendChild(img);
}
var body = doc.createElement('div');
body.className = 'csl-body';
var name = doc.createElement('span');
name.className = 'csl-name';
name.textContent = act.title || '官方活动';
body.appendChild(name);
var tag = doc.createElement('span');
tag.className = 'csl-tag';
tag.textContent = act.tag || (act.platform === 'taobao' ? '淘宝' : (act.platform === 'pdd' ? '拼多多' : (act.platform === 'jd' ? '京东' : '领券')));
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
var tag = String(els[i].tagName).toLowerCase();
if (tag === 'script' || tag === 'style') continue;
if (tag !== 'div' && tag !== 'section') return false;
}
return true;
}
function hideHost(host) {
if (host.shadowRoot) host.shadowRoot.innerHTML = '';
host.innerHTML = '';
host.style.display = 'none';
var sec = sectionOf(host);
if (isSlotOnlySection(sec)) sec.style.display = 'none';
}
function showHost(host) {
clearMuted(host);
host.style.display = '';
var sec = sectionOf(host);
if (sec && sec.style.display === 'none') sec.style.display = '';
}
function clearMuted(host) {
try {
var node = host;
for (var i = 0; i < 3 && node && node.nodeType === 1 && node !== global.document.body; i++) {
if (node.getAttribute('data-shell-muted') === 'promo') node.removeAttribute('data-shell-muted');
node = node.parentElement;
}
} catch (e) { /* 静默降级 */ }
}
function snapshotStaticMuted() {
var out = [];
try {
var nodes = global.document.querySelectorAll('[data-coupon-slot][data-shell-muted="promo"]');
for (var i = 0; i < nodes.length; i++) out.push(nodes[i]);
} catch (e) { /* 静默降级 */ }
return out;
}
var STATIC_MUTED = snapshotStaticMuted();
function staticMuted(host) { return STATIC_MUTED.indexOf(host) !== -1; }
function render(host, coupons, skeleton) {
var doc = global.document;
var root = ensureRoot(host);
host.style.display = 'block';
var light = !root;
if (root) {
root.innerHTML = '';
} else {
host.innerHTML = '';
injectStyle(doc); // 回退：不支持 Shadow DOM 时把样式注入文档头部（.csl 前缀自带隔离）
root = host;
}
var wrap = doc.createElement('div');
wrap.className = 'csl' + (isHostDark() ? ' csl-dark' : '');
var head = doc.createElement('div');
head.className = 'csl-head';
var title = doc.createElement('span');
title.className = 'csl-title';
var ico = doc.createElement('span');
ico.className = 'csl-ico';
ico.setAttribute('aria-hidden', 'true');
ico.textContent = '🎫';
title.appendChild(ico);
var titleText = doc.createElement('span');
titleText.textContent = CONFIG.title;
title.appendChild(titleText);
head.appendChild(title);
var more = doc.createElement('a');
more.className = 'csl-more';
more.href = CONFIG.moreUrl;
more.target = '_blank';
more.setAttribute('rel', 'noopener');
bindTrack(more, 'coupon_more', { page: currentPage() });
more.textContent = CONFIG.moreText;
head.appendChild(more);
wrap.appendChild(head);
var list = doc.createElement('div');
list.className = 'csl-list';
if (skeleton) {
for (var i = 0; i < CONFIG.limit; i++) list.appendChild(buildSkeletonCard(doc));
} else {
coupons.slice(0, CONFIG.limit).forEach(function (c) { list.appendChild(buildCard(c)); });
if (CONFIG.showActivity && lastActivities && lastActivities.length) {
lastActivities.slice(0, CONFIG.activityLimit).forEach(function (act) { list.appendChild(buildActivityCard(act)); });
}
}
wrap.appendChild(list);
if (!light) {
var st = doc.createElement('style');
st.textContent = STYLE;
root.appendChild(st);
}
root.appendChild(wrap);
if (!skeleton) host.setAttribute('data-coupon-filled', '1');
}
var SLOT_SELECTOR = '[data-ad-slot],[data-coupon-slot],[data-img-slot]';
function isTextful(el) { return !!(el.textContent || '').trim(); }
function containsSlot(el) {
if (el.hasAttribute && (el.hasAttribute('data-ad-slot') || el.hasAttribute('data-coupon-slot') || el.hasAttribute('data-img-slot'))) return true;
return !!(el.querySelector && el.querySelector(SLOT_SELECTOR));
}
function insideOf(node, el) {
try {
return el === node || (el.compareDocumentPosition(node) & 16) === 16;
} catch (e) { return false; }
}
function hasContentBetween(doc, ad, host) {
try {
var walker = doc.createTreeWalker(doc.documentElement, 4, null, false); // SHOW_TEXT
var len = 0,
n;
while ((n = walker.nextNode())) {
if (!n.data || !n.data.trim()) continue;
if (insideOf(n, ad) || insideOf(n, host)) continue;
if ((ad.compareDocumentPosition(n) & 4) && (host.compareDocumentPosition(n) & 2)) {
len += n.data.trim().length;
if (len >= 20) return true;
}
}
return len >= 20;
} catch (e) { return true; }
}
function relocate(doc, host) {
if (host.getAttribute('data-coupon-moved') === '1') return;
host.setAttribute('data-coupon-moved', '1'); // 幂等：同一宿主只处理一次
var ads = doc.querySelectorAll('[data-ad-slot="inline"]');
if (!ads.length) return;
var ad = ads[0];
if (hasContentBetween(doc, ad, host)) return; // 已被正文隔开，不重复移动
var block = ad;
while (block.parentElement) {
var p = block.parentElement;
var ptag = String(p.tagName).toLowerCase();
if (ptag === 'body' || ptag === 'html' || ptag === 'main') break;
var hasOther = false,
kids = p.children;
for (var i = 0; i < kids.length; i++) {
var c = kids[i];
if (c === block || c === host) continue;
if (!isTextful(c) || containsSlot(c)) continue; // 空壳与其它位容器不阻断上爬
hasOther = true; break;
}
if (hasOther) break;
block = p;
}
var n = block.nextElementSibling;
while (n && (containsSlot(n) || !isTextful(n))) {
n = n.nextElementSibling; // 位容器（含券宿主自身）/空壳：跳过但不删除
}
if (!n || n === host || insideOf(host, n)) return; // 无合适落点：保持原位（host 全程未被移动）
var inner = null;
try { inner = n.querySelector('.wrap') || n.querySelector('.container'); } catch (e) { /* 站点容器类名差异，降级到块尾 */ }
var target = inner || n;
if (target === host || containsSlot(target) || insideOf(host, target)) return; // 落点不得是位容器
var oldParent = host.parentElement; // 移动前捕获原父，供后续清理遗留空壳
target.appendChild(host); // appendChild 对已入树节点即「移动」（自动脱离旧父）
log('coupon relocated after', String(n.tagName).toLowerCase(), n.id || n.className || '');
while (oldParent && oldParent !== doc.body && oldParent.parentElement &&
!isTextful(oldParent) && !containsSlot(oldParent)) {
var up = oldParent.parentElement;
oldParent.parentNode.removeChild(oldParent);
oldParent = up;
}
}
function alreadyViewed(key) { try { return global.sessionStorage.getItem(key) === '1'; } catch (e) { return false; } }
function markViewed(key) { try { global.sessionStorage.setItem(key, '1'); } catch (e) { /* 隐私模式忽略 */ } }
function trackCouponView(host) {
if (!host || host.getAttribute('data-coupon-viewed') === '1') return;
host.setAttribute('data-coupon-viewed', '1'); // 同一宿主实例只挂一次观察器（showActivity 重渲染不重复挂）
var key = '__coupon_view_' + currentPage();
var props = { page: currentPage(), via: 'coupon-slot' };
var report = function () {
if (alreadyViewed(key)) return;
markViewed(key);
try {
if (global.Tracker && typeof global.Tracker.track === 'function') global.Tracker.track('coupon_view', props);
} catch (e) { /* 埋点失败绝不影响页面 */ }
};
if (!global.IntersectionObserver) { report(); return; }
var timer = null;
var io = new global.IntersectionObserver(function (entries) {
for (var i = 0; i < entries.length; i++) {
if (entries[i].intersectionRatio >= CONFIG.viewRatio) {
if (!timer) timer = global.setTimeout(function () { report(); io.disconnect(); }, CONFIG.viewDuration);
} else if (timer) { global.clearTimeout(timer); timer = null; }
}
}, { threshold: [ 0, CONFIG.viewRatio, 1 ] });
io.observe(host);
}
function renderAll(doc, hosts, coupons) {
for (var i = 0; i < hosts.length; i++) {
try { relocate(doc, hosts[i]); } catch (e) { log('relocate skipped:', e && e.message); }
showHost(hosts[i]);
render(hosts[i], coupons);
try { trackCouponView(hosts[i]); } catch (e) { log('exposure skipped:', e && e.message); }
}
}
function boot() {
var doc = global.document;
if (!doc) return;
watchTheme();
var hosts = collectHosts(doc);
if (!hosts.length) return;
function paint(coupons) {
if (!coupons || !coupons.length) {
lastCoupons = null;
for (var k = 0; k < hosts.length; k++) { hideHost(hosts[k]); }
log('no coupon data');
return;
}
lastCoupons = coupons;
renderAll(doc, hosts, coupons);
}
if (lastCoupons && lastCoupons.length && Date.now() - lastFetchAt < 30000) {
paint(lastCoupons);
} else {
for (var i = 0; i < hosts.length; i++) {
try { relocate(doc, hosts[i]); } catch (e) { log('relocate skipped:', e && e.message); }
render(hosts[i], null, true);
}
lastFetchAt = Date.now();
fetchCoupons(paint);
}
if (CONFIG.showActivity && lastActivities === null) {
fetchActivities(function (acts) {
lastActivities = acts || [];
if (lastCoupons && lastCoupons.length) renderAll(doc, hosts, lastCoupons);
});
}
}
function collectHosts(doc) {
var all = doc.querySelectorAll('[data-coupon-slot]');
var out = [];
for (var i = 0; i < all.length; i++) {
if (all[i].getAttribute('data-coupon-scanned') === '1') continue;
all[i].setAttribute('data-coupon-scanned', '1');
if (staticMuted(all[i])) continue;
out.push(all[i]);
}
return out;
}
if (global.document && global.document.readyState === 'loading') {
global.document.addEventListener('DOMContentLoaded', boot);
} else {
boot();
}
global.CouponSlot = { config: CONFIG, scan: boot };
})(window);
