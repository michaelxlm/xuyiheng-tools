(function (global) {
'use strict';
var CONFIG = {
src: 'https://antucao.oss-cn-beijing.aliyuncs.com/json/ad-slots.json',
fallbackSrc: 'data/ad-slots.json',
localFirst: true,
site: 'aiweb',
debug: false,
viewRatio: 0.5,
viewDuration: 1000,
maxPerSlot: 3,
carouselMax: 6,
rotateInterval: 4000,
};
var PARTNER_PLACEMENTS = [ 'tool-list-featured', 'home-textlink', 'banner120x60' ];
if (global.AdSlotsConfig && typeof global.AdSlotsConfig === 'object') {
for (var key in global.AdSlotsConfig) {
if (Object.prototype.hasOwnProperty.call(global.AdSlotsConfig, key)) {
CONFIG[key] = global.AdSlotsConfig[key];
}
}
}
var AD_BADGE_TEXT = '广告';
function log() {
if (CONFIG.debug && global.console && global.console.log) {
global.console.log.apply(global.console, [ '[AdSlots]' ].concat(Array.prototype.slice.call(arguments)));
}
}
var STYLE = [
'.adsl-host{display:block;box-sizing:border-box;margin:24px 0;max-width:none;width:100%;}',
'.adsl-stack{position:relative;width:100%;}',
'.adsl-stack .adsl-card{position:absolute;inset:0;opacity:0;transition:opacity .6s ease;pointer-events:none;}',
'.adsl-stack .adsl-card.is-active{position:relative;opacity:1;pointer-events:auto;}',
'.adsl-list{display:flex;flex-wrap:wrap;gap:12px;}',
'.adsl-card{position:relative;display:flex;flex-direction:column;justify-content:center;gap:3px;box-sizing:border-box;',
'height:88px;padding:10px 56px 10px 16px;border:1px solid rgba(128,128,128,.28);border-radius:12px;text-decoration:none;',
'color:inherit;background:rgba(128,128,128,.05);box-shadow:0 1px 2px rgba(0,0,0,.04);overflow:hidden;}',
'.adsl-card:hover{border-color:rgba(128,128,128,.5);}',
'.adsl-badge{position:absolute;top:8px;right:10px;font-size:11px;line-height:1;padding:3px 7px;border-radius:999px;',
'background:rgba(128,128,128,.16);color:inherit;opacity:.7;}',
'.adsl-eyebrow{font-size:12px;opacity:.72;}',
'.adsl-title{font-size:15px;font-weight:600;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
'.adsl-desc{font-size:13px;opacity:.78;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
'.adsl-cta{font-size:13px;font-weight:600;margin-top:2px;}',
'.adsl-image{width:100%;height:auto;border-radius:8px;margin:2px 0;}',
'.adsl-carousel{position:relative;overflow:hidden;border-radius:14px;}',
'.adsl-track{display:flex;transition:transform .6s ease;}',
'.adsl-slide{flex:0 0 100%;}',
'.adsl-slide .adsl-card{border:0;background:transparent;padding:0;border-radius:14px;}',
'.adsl-slide img{width:100%;height:clamp(160px,32vw,260px);object-fit:cover;border-radius:14px;display:block;}',
'.adsl-cap{padding:10px 14px;}',
'.adsl-dots{position:absolute;bottom:10px;left:0;right:0;display:flex;gap:6px;justify-content:center;}',
'.adsl-dots i{width:7px;height:7px;border-radius:50%;background:rgba(255,255,255,.5);cursor:pointer;}',
'.adsl-dots i.on{background:#fff;}',
'.adsl-partner{display:inline-flex;align-items:center;gap:10px;box-sizing:border-box;max-width:var(--maxw,var(--ss-maxw,1140px));',
'text-decoration:none;color:inherit;border:1px solid rgba(128,128,128,.28);border-radius:12px;padding:8px 12px;background:rgba(128,128,128,.05);}',
'.adsl-partner-badge{font-size:11px;line-height:1;padding:3px 7px;border-radius:999px;background:rgba(128,128,128,.16);opacity:.78;white-space:nowrap;}',
'.adsl-partner-body{display:flex;flex-direction:column;gap:2px;min-width:0;}',
'.adsl-partner-title{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
'.adsl-partner-desc{font-size:12px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
'.adsl-partner-banner{height:60px;padding:8px;border-radius:12px;}',
'.adsl-partner-banner img{width:120px;height:44px;object-fit:contain;display:block;border-radius:6px;background:#fff;}',
'.partner-articles--standalone{box-sizing:border-box;width:calc(100% - 40px);max-width:calc(var(--ss-maxw,1140px) - 40px);margin:24px auto;padding:0;}',
'.partner-articles-inner{box-sizing:border-box;border:1px solid rgba(128,128,128,.24);border-radius:14px;padding:16px;background:rgba(128,128,128,.04);}',
'.partner-articles-head{display:flex;align-items:center;gap:8px;margin-bottom:10px;font-weight:600;}',
'.partner-articles-list{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));}',
'.partner-articles-item{box-sizing:border-box;border:1px solid rgba(128,128,128,.2);border-radius:10px;padding:10px;background:rgba(255,255,255,.35);}',
'.partner-articles-title{font-size:14px;font-weight:600;line-height:1.4;}',
'.partner-articles-summary{font-size:12px;opacity:.78;line-height:1.5;margin-top:4px;}',
'.partner-articles-open{margin-top:8px;font-size:12px;color:var(--ss-brand,#2563eb);background:none;border:0;padding:0;cursor:pointer;}',
'.partner-articles-detail{margin-top:10px;padding-top:10px;border-top:1px solid rgba(128,128,128,.18);display:none;}',
'.partner-articles-detail.is-open{display:block;}',
'.partner-articles-content{white-space:pre-line;font-size:13px;line-height:1.75;}',
'.partner-articles-shot{max-width:100%;height:auto;border-radius:8px;margin-top:8px;display:block;}',
'@media(max-width:720px){.partner-articles--standalone{width:calc(100% - 32px);max-width:calc(100% - 32px);}}',
].join('');
function injectStyle(doc) {
if (!doc || doc.getElementById('ad-slots-style')) return;
var s = doc.createElement('style');
s.id = 'ad-slots-style';
s.textContent = STYLE;
(doc.head || doc.documentElement).appendChild(s);
}
function pageId() {
var body = global.document && global.document.body;
if (body) {
var id = body.getAttribute('data-page-id') || body.getAttribute('data-page');
if (id) return id;
}
var path = '';
try { path = global.location.pathname || '/'; } catch (e) { path = '/'; }
var file = path.split('/').pop() || '';
if (!file || file === '/' || file.indexOf('index') === 0) return 'home';
return file.replace(/\.html?$/i, '') || 'home';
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
var value = url.trim();
return /^https?:\/\//i.test(value) ? value : '';
}
function applyAffiliate(url, ad) {
if (!url || !(ad.tag || ad.append)) return url;
var extra = [];
if (ad.tag) extra.push('tag=' + encodeURIComponent(ad.tag));
if (ad.append) extra.push(String(ad.append).replace(/^&+/, ''));
if (!extra.length) return url;
return url + (url.indexOf('?') >= 0 ? '&' : '?') + extra.join('&');
}
function matchPage(ad, page) {
var exclude = ad.excludePages;
if (exclude && exclude.length) {
for (var i = 0; i < exclude.length; i++) {
if (exclude[i] === '*' || exclude[i] === page) return false;
}
}
var pages = ad.pages;
if (!pages || !pages.length) return true;
for (var j = 0; j < pages.length; j++) {
if (pages[j] === '*' || pages[j] === page) return true;
}
return false;
}
function matchPlacement(ad, placement) {
if (ad.placement) return String(ad.placement) === placement;
var list = ad.placements;
if (!list || !list.length) return true;
for (var i = 0; i < list.length; i++) {
if (list[i] === placement) return true;
}
return false;
}
function millis(value) {
if (value === null || value === undefined || value === '') return 0;
if (typeof value === 'number') return isFinite(value) && value > 0 ? value : 0;
if (typeof value === 'string' && /^\d+$/.test(value)) {
var numeric = Number(value);
return isFinite(numeric) && numeric > 0 ? numeric : 0;
}
return 0;
}
function inPeriod(ad, nowMs) {
var now = nowMs === undefined ? Date.now() : nowMs;
var start = millis(ad.startAt);
var end = millis(ad.endAt);
if (start && now < start) return false;
if (end && now >= end) return false;
var date = new Date(now);
var today = date.getFullYear() + '-' +
('0' + (date.getMonth() + 1)).slice(-2) + '-' +
('0' + date.getDate()).slice(-2);
if (!start && ad.startAt && typeof ad.startAt === 'string' && today < ad.startAt) return false;
if (!end && ad.endAt && typeof ad.endAt === 'string' && today > ad.endAt) return false;
return true;
}
function weightOf(ad) {
return (typeof ad.weight === 'number' && ad.weight > 0) ? ad.weight : 1;
}
function pickOne(list) {
var total = 0;
var i;
for (i = 0; i < list.length; i++) total += weightOf(list[i]);
var hit = Math.random() * total;
for (i = 0; i < list.length; i++) {
hit -= weightOf(list[i]);
if (hit <= 0) return list[i];
}
return list[0];
}
function pickMany(list, n) {
var pool = list.slice();
var out = [];
while (out.length < n && pool.length) {
var picked = pickOne(pool);
out.push(picked);
var at = pool.indexOf(picked);
if (at !== -1) pool.splice(at, 1);
}
return out;
}
function sectionOf(el) {
var p = el;
while (p && p.parentElement) {
p = p.parentElement;
if (!p) break;
if (String(p.tagName).toLowerCase() === 'section') return p;
if (String(p.tagName).toLowerCase() === 'body') break;
}
return null;
}
function isAdOnlySection(sec) {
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
host.style.display = 'none';
host.setAttribute('data-ad-empty', '1');
var sec = sectionOf(host);
if (isAdOnlySection(sec)) sec.style.display = 'none';
}
function showHost(host) {
host.style.display = '';
host.removeAttribute('data-ad-empty');
var sec = sectionOf(host);
if (sec && sec.style.display === 'none') sec.style.display = '';
}
function track(event, props) {
try {
if (global.Tracker && typeof global.Tracker.track === 'function') {
global.Tracker.track(event, props);
log(event, props);
}
} catch (e) { /* 埋点失败绝不影响页面 */ }
}
function viewKey(ad, placement) { return '__ad_view_' + (ad.id || 'unknown') + '_' + placement; }
function alreadyViewed(key) { try { return global.sessionStorage.getItem(key) === '1'; } catch (e) { return false; } }
function markViewed(key) { try { global.sessionStorage.setItem(key, '1'); } catch (e) { /* 隐私模式忽略 */ } }
function observeView(el, ad, placement) {
var isNext = placement === 'next';
var props = { ad_id: ad.id || '', slot: placement, type: ad.type || (isNext ? 'next' : 'self'), page: pageId() };
var report = function () {
var key = viewKey(ad, placement);
if (alreadyViewed(key)) return;
markViewed(key);
track(isNext ? 'next_step_view' : 'ad_view', props);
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
io.observe(el);
}
function appendText(parent, className, text) {
if (!text) return;
var span = global.document.createElement('span');
span.className = className;
span.textContent = text; // 一律 textContent，杜绝 HTML 注入
parent.appendChild(span);
}
function cleanCta(cta) {
return (typeof cta === 'string' && cta.indexOf('返利') !== -1) ? '去看看 →' : cta;
}
function buildCard(ad, placement) {
var doc = global.document;
var a = doc.createElement('a');
a.className = 'adsl-card';
a.href = applyAffiliate(safeUrl(ad.url), ad) || '#';
a.target = ad.target || '_blank';
var isNext = placement === 'next';
a.setAttribute('rel', ad.kind === 'fixed' ? 'sponsored noopener' : (ad.rel || (isNext ? 'noopener' : 'sponsored noopener')));
a.setAttribute('data-track', isNext ? 'next_step_click' : 'ad_click');
a.setAttribute('data-track-props', JSON.stringify({
ad_id: ad.id || '', slot: placement, type: ad.type || (isNext ? 'next' : 'self'), card: ad.cardType || '', page: pageId(),
}));
if (ad.title) a.setAttribute('aria-label', ad.title);
appendText(a, 'adsl-badge', AD_BADGE_TEXT);
appendText(a, 'adsl-title', ad.title);
appendText(a, 'adsl-desc', ad.desc);
appendText(a, 'adsl-cta', cleanCta(ad.cta));
return a;
}
function clearHostTimers(host) {
var timers = host.__adslTimers || [];
for (var i = 0; i < timers.length; i++) global.clearTimeout(timers[i]);
host.__adslTimers = [];
}
function renderCards(host, ads, placement) {
clearHostTimers(host);
var doc = global.document;
if (ads.length === 1) {
var single = ads[0];
host.appendChild(buildCard(single, placement, true));
observeView(host.firstChild, single, placement);
return;
}
var stack = doc.createElement('div');
stack.className = 'adsl-stack';
ads.forEach(function (ad) {
var card = buildCard(ad, placement, true);
stack.appendChild(card);
});
host.appendChild(stack);
var idx = 0;
var cards = stack.children;
if (cards[0]) cards[0].classList.add('is-active');
observeView(cards[0], ads[0], placement);
var timer = global.setInterval(function () {
if (cards[idx]) cards[idx].classList.remove('is-active');
idx = (idx + 1) % cards.length;
if (cards[idx]) {
cards[idx].classList.add('is-active');
observeView(cards[idx], ads[idx], placement);
}
}, CONFIG.rotateInterval);
(host.__adslTimers || (host.__adslTimers = [])).push(timer);
}
function renderCarousel(host, ads, placement) {
var doc = global.document;
var wrap = doc.createElement('div');
wrap.className = 'adsl-carousel';
var track = doc.createElement('div');
track.className = 'adsl-track';
var dots = doc.createElement('div');
dots.className = 'adsl-dots';
ads.forEach(function (ad, i) {
var slide = doc.createElement('div');
slide.className = 'adsl-slide';
var a = buildCard(ad, placement, false);
a.className = 'adsl-card adsl-card--image';
if (safeUrl(ad.image)) {
var img = doc.createElement('img');
img.alt = ad.title || '';
img.setAttribute('loading', i === 0 ? 'eager' : 'lazy');
img.setAttribute('decoding', 'async');
img.setAttribute('referrerpolicy', 'no-referrer');
img.onerror = function () { img.parentNode && (img.parentNode.style.display = 'none'); };
img.src = ad.image;
a.appendChild(img);
}
var cap = doc.createElement('div');
cap.className = 'adsl-cap';
appendText(cap, 'adsl-title', ad.title);
appendText(cap, 'adsl-desc', ad.desc);
a.appendChild(cap);
slide.appendChild(a);
track.appendChild(slide);
var dot = doc.createElement('i');
if (i === 0) dot.className = 'on';
dot.addEventListener('click', function () { go(i); });
dots.appendChild(dot);
observeView(a, ad, placement);
});
wrap.appendChild(track);
if (ads.length > 1) wrap.appendChild(dots);
host.appendChild(wrap);
if (ads.length <= 1) return;
var cur = 0;
function go(i) {
cur = (i + ads.length) % ads.length;
track.style.transform = 'translateX(' + (-cur * 100) + '%)';
var ds = dots.children;
for (var k = 0; k < ds.length; k++) ds[k].className = (k === cur) ? 'on' : '';
}
global.setInterval(function () { go(cur + 1); }, CONFIG.rotateInterval);
}
function fail(err) { log('load failed:', err && err.message ? err.message : err); }
function loadJson(src, done) {
var settled = false;
var finish = function (data) { if (settled) return; settled = true; done(data); };
if (global.__AdSlotsData && typeof global.__AdSlotsData === 'object' && src === (CONFIG.fallbackSrc || CONFIG.src)) {
finish(global.__AdSlotsData);
return;
}
try {
if (global.fetch) {
global.fetch(src, { cache: 'no-cache' }).then(function (res) {
if (!res.ok) throw new Error('HTTP ' + res.status);
return res.json();
}).then(finish).catch(function (err) { fail(err); finish(null); });
return;
}
} catch (e) { /* 走 XHR 兜底 */ }
try {
var xhr = new XMLHttpRequest();
xhr.open('GET', src, true);
xhr.onreadystatechange = function () {
if (xhr.readyState !== 4) return;
if (xhr.status >= 200 && xhr.status < 300) {
try { finish(JSON.parse(xhr.responseText)); } catch (e) { fail(e); }
} else { fail(new Error('HTTP ' + xhr.status)); finish(null); }
};
xhr.onerror = function () { fail(new Error('network error')); finish(null); };
xhr.send(null);
} catch (e) { fail(e); finish(null); }
}
function pickSite(data) {
if (!data || !data.sites || typeof data.sites !== 'object') return null;
var hit = data.sites[CONFIG.site];
return (hit && Array.isArray(hit.slots)) ? hit : null;
}
function slotsOf(data) {
if (!data) return [];
var site = pickSite(data);
return (site && site.slots) || data.slots || [];
}
function version(data) {
var site = pickSite(data);
var slots = (site && site.slots) || (data && data.slots) || [];
var stamp = data && (data.updatedAt || data.updated || data.generatedAt || '');
return String(stamp) + '#' + slots.length;
}
function sameVersion(a, b) {
if (!a || !b) return false;
var sa = a.updatedAt || a.updated || a.generatedAt;
var sb = b.updatedAt || b.updated || b.generatedAt;
if (!sa || !sb) return false;
return version(a) === version(b);
}
var lastData = null;
var expiredFixed = {};
function fixedKey(ad) {
return String(ad.mediaId || ad.id || '') + '@' + String(millis(ad.endAt) || ad.endAt || '');
}
function scheduleBoundary(host, ad, data, hosts) {
if (ad.kind !== 'fixed' || !safeUrl(ad.url)) return;
var boundaries = [ millis(ad.startAt), millis(ad.endAt) ].filter(Boolean);
var now = Date.now();
boundaries.forEach(function (boundary) {
if (boundary <= now) return;
var delay = boundary - now;
var wait = Math.min(delay, 2147483647);
var timer = global.setTimeout(function () {
if (wait < delay) { scheduleBoundary(host, ad, data, hosts); return; }
if (boundary === millis(ad.endAt)) expiredFixed[fixedKey(ad)] = true;
apply(data, hosts, boundary === millis(ad.endAt) ? fixedKey(ad) : '');
loadJson(CONFIG.src, function (remote) {
if (!remote) return;
lastData = remote;
apply(remote, docHosts(global.document));
});
}, wait);
(host.__adslTimers || (host.__adslTimers = [])).push(timer);
});
}
function docHosts(doc) {
return doc ? Array.prototype.slice.call(doc.querySelectorAll('[data-ad-slot]')) : [];
}
function candidateMatches(ad, placement, page) {
if (!ad || ad.enabled === false || ad.type === 'next') return false;
if (!matchPage(ad, page) || !matchPlacement(ad, placement) || !safeUrl(ad.url)) return false;
return !(ad.kind === 'fixed' && expiredFixed[fixedKey(ad)]);
}
function apply(data, hosts, expiringFixedKey) {
var site = pickSite(data);
var settings = (site && site.settings) || (data && data.settings) || {};
if (settings.enabled === false) { log('disabled by settings'); return; }
var all = (site && site.slots) || (data && data.slots) || [];
var page = pageId();
if (typeof settings.rotateInterval === 'number' && settings.rotateInterval > 0) CONFIG.rotateInterval = settings.rotateInterval;
var target = null;
var targetIdx = -1;
var i;
for (i = 0; i < hosts.length; i++) {
var p = hosts[i].getAttribute('data-ad-slot') || '';
if (p === 'inline') { target = hosts[i]; targetIdx = i; break; } // 正文中间
}
var nextIdx = [];
for (i = 0; i < hosts.length; i++) {
if (hosts[i].getAttribute('data-ad-slot') === 'next') nextIdx.push(i);
}
var partnerIdx = [];
for (i = 0; i < hosts.length; i++) {
if (PARTNER_PLACEMENTS.indexOf(hosts[i].getAttribute('data-ad-slot') || '') !== -1) partnerIdx.push(i);
}
if (!target) { // 兜底：无 inline 时取首个非顶部、非页脚、非 next、非合作位容器
for (i = 0; i < hosts.length; i++) {
var pb = hosts[i].getAttribute('data-ad-slot') || '';
if (pb !== 'carousel' && pb !== 'footer' && pb !== 'next' && PARTNER_PLACEMENTS.indexOf(pb) === -1) {
target = hosts[i]; targetIdx = i; break;
}
}
}
for (i = 0; i < hosts.length; i++) {
var host = hosts[i];
clearHostTimers(host);
host.innerHTML = '';
if (host.className.indexOf('adsl-host') === -1) host.className = (host.className ? host.className + ' ' : '') + 'adsl-host';
host.removeAttribute('data-ad-filled');
host.removeAttribute('data-ad-empty');
if (i !== targetIdx && nextIdx.indexOf(i) === -1 && partnerIdx.indexOf(i) === -1) {
hideHost(host); // 外层 section 一并隐藏，避免 padding 留白
}
}
if (target) {
var placement = target.getAttribute('data-ad-slot') || 'inline';
showHost(target);
var candidates = [];
var upcomingFixed = null;
var nowMs = Date.now();
for (var j = 0; j < all.length; j++) {
var ad = all[j];
if (!candidateMatches(ad, placement, page) || !inPeriod(ad, nowMs)) continue;
candidates.push(ad);
}
var fixed = candidates.filter(function (ad) { return ad.kind === 'fixed'; });
if (!fixed.length) {
for (var n = 0; n < all.length; n++) {
var future = all[n];
if (!candidateMatches(future, placement, page) || future.kind !== 'fixed') continue;
var startAt = millis(future.startAt);
var endAt = millis(future.endAt);
if (startAt > nowMs && (!endAt || endAt > startAt)) { upcomingFixed = future; break; }
}
}
var chosen = fixed.length ? [ fixed[0] ] : (expiringFixedKey ? [] : pickMany(candidates, 1));
if (!chosen.length) {
hideHost(target);
log('empty: single ad @', page);
} else {
renderCards(target, chosen, placement); // 付费固定位独占，否则每页一条普通广告
scheduleBoundary(target, chosen[0], data, hosts);
target.setAttribute('data-ad-filled', '1');
}
if (upcomingFixed) scheduleBoundary(target, upcomingFixed, data, hosts);
} else {
log('no in-article ad host');
}
for (var k = 0; k < nextIdx.length; k++) {
renderNext(hosts[nextIdx[k]], all, page);
}
for (var m = 0; m < partnerIdx.length; m++) {
renderPartnerHost(hosts[partnerIdx[m]], all, page);
}
var articleHost = global.document && typeof global.document.querySelector === 'function'
? global.document.querySelector('[data-partner-articles]')
: null;
if (articleHost) renderPartnerArticles(articleHost, site, page);
}
function nextCandidates(all, page) {
var out = [];
for (var j = 0; j < all.length; j++) {
var ad = all[j];
if (!ad || ad.enabled === false || ad.type !== 'next') continue;
if (!safeUrl(ad.url)) continue;
if (!inPeriod(ad)) continue;
var trig = ad.trigger && ad.trigger.pages;
if (trig && trig.length) {
var hit = false;
for (var t = 0; t < trig.length; t++) { if (trig[t] === '*' || trig[t] === page) { hit = true; break; } }
if (!hit) continue;
} else if (!matchPage(ad, page)) {
continue;
}
out.push(ad);
}
return out;
}
function renderNext(host, all, page) {
var cands = nextCandidates(all, page);
if (!cands.length) { hideHost(host); log('empty: next @', page); return; }
showHost(host);
var ad = pickOne(cands);
var card = buildCard(ad, 'next');
host.appendChild(card);
observeView(card, ad, 'next');
host.setAttribute('data-ad-filled', '1');
}
function ensurePartnerHosts(doc) {
if (!doc || typeof doc.querySelector !== 'function') return;
PARTNER_PLACEMENTS.forEach(function (placement) {
if (doc.querySelector('[data-ad-slot="' + placement + '"]')) return;
var parent = null;
var before = null;
if (placement === 'tool-list-featured') {
var grid = doc.querySelector('#toolbox .tool-showcase-grid');
var firstCard = grid ? null : doc.querySelector('.tool-card');
parent = grid ? grid.parentNode : (firstCard ? firstCard.parentNode : null);
before = grid || firstCard;
} else if (placement === 'home-textlink') {
var box = doc.querySelector('#toolbox .wrap');
parent = box;
before = box && (box.querySelector('.tool-showcase-grid') || box.querySelector('h3'));
} else if (placement === 'banner120x60') {
var main = doc.querySelector('main');
parent = main;
before = main && main.firstChild;
}
if (!parent) return;
var host = doc.createElement('div');
host.className = 'ad-slot';
host.setAttribute('data-ad-slot', placement);
host.setAttribute('data-ad-partner-auto', '1');
parent.insertBefore(host, before || null);
});
if (!doc.querySelector('[data-partner-articles]')) {
var articleHost = doc.createElement('section');
articleHost.className = 'partner-articles partner-articles--standalone';
articleHost.setAttribute('data-partner-articles', '1');
var articleParent = doc.querySelector('main') || doc.body;
if (articleParent) articleParent.appendChild(articleHost);
}
}
function renderPartnerHost(host, all, page) {
var placement = host.getAttribute('data-ad-slot') || '';
var nowMs = Date.now();
var cands = [];
for (var i = 0; i < all.length; i++) {
var ad = all[i];
if (!ad || ad.enabled === false || ad.type === 'next') continue;
if (!matchPage(ad, page) || !matchPlacement(ad, placement) || !inPeriod(ad, nowMs)) continue;
if (!safeUrl(ad.url)) continue;
cands.push(ad);
}
if (!cands.length) { hideHost(host); log('empty: partner @', placement); return; }
var doc = global.document;
var chosen = pickOne(cands);
host.innerHTML = '';
showHost(host);
var a = doc.createElement('a');
a.className = 'adsl-partner' + (placement === 'banner120x60' ? ' adsl-partner-banner' : '');
a.href = safeUrl(chosen.url);
a.target = '_blank';
a.setAttribute('rel', chosen.rel || 'sponsored noopener');
a.setAttribute('data-track', 'ad_click');
a.setAttribute('data-track-props', JSON.stringify({
ad_id: chosen.id || '', slot: placement, type: chosen.type || 'partner', page: page,
}));
if (chosen.title) a.setAttribute('aria-label', chosen.title);
if (placement === 'banner120x60') {
var image = safeUrl(firstImage(chosen.image));
if (image) {
var img = doc.createElement('img');
img.alt = chosen.title || '';
img.loading = 'lazy';
img.decoding = 'async';
img.referrerPolicy = 'no-referrer';
img.onerror = function () { if (img.parentNode) img.parentNode.style.display = 'none'; };
img.src = image;
a.appendChild(img);
}
}
var body = doc.createElement('span');
body.className = 'adsl-partner-body';
appendText(body, 'adsl-partner-badge', chosen.badge || '合作/推广');
appendText(body, 'adsl-partner-title', chosen.title);
appendText(body, 'adsl-partner-desc', chosen.desc);
a.appendChild(body);
host.appendChild(a);
observeView(a, chosen, placement);
host.setAttribute('data-ad-filled', '1');
}
function renderPartnerArticles(host, siteData, page) {
var doc = global.document;
var articles = (siteData && siteData.articles) || [];
var nowMs = Date.now();
var visible = [];
for (var i = 0; i < articles.length; i++) {
var item = articles[i];
if (!item || item.enabled === false) continue;
if (!matchPage(item, page) || !inPeriod(item, nowMs)) continue;
visible.push(item);
}
if (!visible.length) { hideHost(host); return; }
showHost(host);
host.innerHTML = '';
var inner = doc.createElement('div');
inner.className = 'partner-articles-inner';
var head = doc.createElement('div');
head.className = 'partner-articles-head';
appendText(head, 'adsl-partner-badge', '合作/推广');
appendText(head, '', '合作专题');
inner.appendChild(head);
var list = doc.createElement('div');
list.className = 'partner-articles-list';
visible.forEach(function (article) {
var box = doc.createElement('article');
box.className = 'partner-articles-item';
appendText(box, 'partner-articles-title', article.title);
appendText(box, 'partner-articles-summary', article.summary || '');
var open = doc.createElement('button');
open.type = 'button';
open.className = 'partner-articles-open';
open.textContent = '查看专题 →';
box.appendChild(open);
var detail = doc.createElement('div');
detail.className = 'partner-articles-detail';
appendText(detail, 'partner-articles-content', article.content || '');
var screenshots = Array.isArray(article.screenshots) ? article.screenshots : [];
screenshots.forEach(function (src) {
var image = safeUrl(src);
if (!image) return;
var img = doc.createElement('img');
img.className = 'partner-articles-shot';
img.alt = article.title || '';
img.loading = 'lazy';
img.decoding = 'async';
img.referrerPolicy = 'no-referrer';
img.onerror = function () { if (img.parentNode) img.parentNode.removeChild(img); };
img.src = image;
detail.appendChild(img);
});
if (safeUrl(article.url)) {
var link = doc.createElement('a');
link.href = safeUrl(article.url);
link.target = '_blank';
link.rel = article.rel || 'sponsored noopener';
link.textContent = '访问合作方官网 →';
detail.appendChild(link);
}
open.addEventListener('click', function () {
detail.classList.toggle('is-open');
open.textContent = detail.classList.contains('is-open') ? '收起专题 ↑' : '查看专题 →';
});
box.appendChild(detail);
list.appendChild(box);
observeView(box, { id: article.id, type: 'partner_article' }, 'partner-article');
});
inner.appendChild(list);
host.appendChild(inner);
host.setAttribute('data-partner-articles-filled', '1');
}
function boot() {
var doc = global.document;
if (!doc) return;
ensurePartnerHosts(doc);
var hosts = collectHosts(doc);
if (!hosts.length) return;
injectStyle(doc);
if (lastData) { apply(lastData, hosts); return; }
var hasFallback = CONFIG.fallbackSrc && CONFIG.fallbackSrc !== CONFIG.src;
if (CONFIG.localFirst && hasFallback) {
loadJson(CONFIG.fallbackSrc, function (local) {
if (local) { lastData = local; apply(local, hosts); }
loadJson(CONFIG.src, function (remote) {
if (!remote) { if (!local) log('no ad data at all'); return; }
if (sameVersion(local, remote)) { log('remote same version, keep local'); return; }
if (!slotsOf(remote).length && slotsOf(local).length) { log('remote shard empty for this site, keep local fallback'); return; }
lastData = remote;
apply(remote, hosts);
});
});
return;
}
loadJson(CONFIG.src, function (data) {
if (data) { lastData = data; apply(data, hosts); return; }
if (hasFallback) {
log('fallback to local:', CONFIG.fallbackSrc);
loadJson(CONFIG.fallbackSrc, function (local) { if (local) { lastData = local; apply(local, hosts); } });
}
});
}
function snapshotStaticMuted(selector) {
var out = [];
try {
var nodes = (global.document || {}).querySelectorAll ? global.document.querySelectorAll(selector) : [];
for (var i = 0; i < nodes.length; i++) out.push(nodes[i]);
} catch (e) { /* 静默降级 */ }
return out;
}
var STATIC_MUTED_AD = snapshotStaticMuted('[data-ad-slot][data-shell-muted="promo"]');
function collectHosts(doc) {
var all = doc.querySelectorAll('[data-ad-slot]');
var out = [];
for (var i = 0; i < all.length; i++) {
if (all[i].getAttribute('data-ad-scanned') === '1') continue;
all[i].setAttribute('data-ad-scanned', '1');
if (STATIC_MUTED_AD.indexOf(all[i]) !== -1) continue;
out.push(all[i]);
}
return out;
}
if (global.document && global.document.readyState === 'loading') {
global.document.addEventListener('DOMContentLoaded', boot);
} else {
boot();
}
global.AdSlots = {
render: buildCard, pageId: pageId, config: CONFIG, scan: boot,
destroy: function () {
docHosts(global.document).forEach(clearHostTimers);
expiredFixed = {};
},
};
})(window);
