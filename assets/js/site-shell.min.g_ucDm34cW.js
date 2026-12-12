(function (global) {
'use strict';
var doc = global.document;
if (!doc) return;
var THEME_KEY = 'mrx_theme';
var THEME_MODES = ['auto', 'light', 'dark'];
var THEME_ICON = { auto: '🌗', light: '☀', dark: '🌙' };
var THEME_LABEL = { auto: '自动', light: '亮色', dark: '暗色' };
function storedTheme() {
try { return global.localStorage.getItem(THEME_KEY); } catch (e) { return null; }
}
function saveTheme(v) {
try { global.localStorage.setItem(THEME_KEY, v); } catch (e) {}
}
function resolveActual(mode) {
if (mode === 'light' || mode === 'dark') return mode;
try {
if (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
if (global.matchMedia && global.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
} catch (e) {}
var def = doc.documentElement.getAttribute('data-theme-default');
return def === 'dark' ? 'dark' : 'light';
}
function applyThemeSiteShellOnly(actual, mode) {
doc.documentElement.setAttribute('data-theme', actual);
var btns = doc.querySelectorAll('#themeToggle, .theme-toggle');
for (var bi = 0; bi < btns.length; bi++) {
var btn = btns[bi];
if (!btn) continue;
var m = THEME_MODES.indexOf(mode) >= 0 ? mode : 'auto';
var next = THEME_MODES[(THEME_MODES.indexOf(m) + 1) % THEME_MODES.length];
btn.textContent = THEME_ICON[m];
btn.setAttribute('data-theme-mode', m);
btn.setAttribute('data-theme-next', next);
var tip = '当前主题：' + THEME_LABEL[m] + '（点击切换为' + THEME_LABEL[next] + '）';
btn.setAttribute('aria-label', tip);
btn.setAttribute('title', tip);
}
}
function initTheme() {
var pref = storedTheme();
var btns = doc.querySelectorAll('#themeToggle, .theme-toggle');
for (var bi = 0; bi < btns.length; bi++) {
var btn = btns[bi];
if (!btn || btn.getAttribute('data-theme-mode')) continue; // 站运行时已处理，跳过
applyThemeSiteShellOnly(resolveActual(pref), pref);
btn.setAttribute('data-theme-bound', 'site-shell');
btn.addEventListener('click', function () {
var cur = storedTheme();
var idx = THEME_MODES.indexOf(cur);
var next = idx >= 0 ? THEME_MODES[(idx + 1) % 3] : 'auto';
saveTheme(next);
applyThemeSiteShellOnly(resolveActual(next), next);
});
}
}
var cfg = null;
var cfgNode = doc.getElementById('site-shell-config');
if (cfgNode) {
try { cfg = JSON.parse(cfgNode.textContent || cfgNode.innerText || '{}'); } catch (e) { cfg = null; }
}
if (!cfg || !cfg.key) return;
var Q = cfg.quota || { total: 2, aboveFold: 1, aux: 1, next: 1 };
var HOST_SEL = '[data-ad-slot],[data-coupon-slot],[data-img-slot]';
try { doc.documentElement.style.setProperty('--ss-brand', cfg.brand || '#3b6cff'); } catch (e) {}
doc.documentElement.setAttribute('data-site-shell', 'ready');
function attr(el, name) { return el.getAttribute(name) || ''; }
function placement(el) {
return attr(el, 'data-ad-slot') || attr(el, 'data-coupon-slot') ||
attr(el, 'data-img-slot') || 'other';
}
function isAux(el) {
return el.hasAttribute('data-coupon-slot') || el.hasAttribute('data-img-slot');
}
function isNext(el) { return attr(el, 'data-ad-slot') === 'next'; }
function priority(el) {
var p = attr(el, 'data-ad-slot');
if (p === 'inline') return 100;
if (p === 'next') return 80;
if (el.hasAttribute('data-coupon-slot')) return 60;
if (el.hasAttribute('data-img-slot')) return 50;
if (p === 'carousel') return 10;
if (p === 'footer') return 5;
return 20;
}
function docTop(el) {
try { return el.getBoundingClientRect().top + (global.pageYOffset || doc.documentElement.scrollTop || 0); }
catch (e) { return 99999; }
}
function setMuted(el, on) {
if (!el || el.nodeType !== 1) return;
if (on) {
if (el.getAttribute('data-shell-muted') === 'promo') return;
el.setAttribute('data-shell-muted', 'promo');
} else {
if (el.getAttribute('data-shell-muted') === 'promo') el.removeAttribute('data-shell-muted');
}
var parent = el.parentElement;
for (var i = 0; i < 2 && parent && parent !== doc.body; i++) {
var text = (parent.textContent || '').replace(/\s/g, '');
if (text.length < 3 && parent.children.length <= 1) {
if (on) parent.setAttribute('data-shell-muted', 'promo');
else if (parent.getAttribute('data-shell-muted') === 'promo') parent.removeAttribute('data-shell-muted');
parent = parent.parentElement;
} else break;
}
}
function isSlotUnresolved(el) {
if (el.hasAttribute('data-ad-slot'))
return !el.hasAttribute('data-ad-filled') && !el.hasAttribute('data-ad-empty');
if (el.hasAttribute('data-coupon-slot'))
return !el.hasAttribute('data-coupon-filled');
if (el.hasAttribute('data-img-slot'))
return !el.hasAttribute('data-img-filled');
return false;
}
function govern() {
var nodes = doc.querySelectorAll(HOST_SEL);
var list = [];
for (var i = 0; i < nodes.length; i++) {
var el = nodes[i];
if (el.closest && el.closest('.ss-slots')) continue;
if (el.getClientRects && el.getClientRects().length === 0) continue;
if (isSlotUnresolved(el)) continue;
list.push({ el: el, i: i, p: priority(el), top: docTop(el) });
}
list.sort(function (a, b) { return b.p - a.p || a.i - b.i; });
var kept = 0, above = 0, aux = 0, next = 0;
var fold = (global.innerHeight || 800) * 0.9;
for (var j = 0; j < list.length; j++) {
var it = list[j];
var el2 = it.el;
var pl = placement(el2);
var isAux2 = isAux(el2);
var isNext2 = isNext(el2);
var firstScreen = it.top >= -50 && it.top < fold;
var mute = false;
if (pl === 'carousel' || pl === 'footer') mute = true;
if (isNext2 && next >= (Q.next || 1)) mute = true;
if (isAux2 && aux >= (Q.aux || 1)) mute = true;
if (kept >= (Q.total || 2)) mute = true;
if (!mute && firstScreen && above >= (Q.aboveFold || 1)) mute = true;
setMuted(el2, mute);
if (!mute) {
kept++;
if (firstScreen) above++;
if (isAux2) aux++;
if (isNext2) next++;
}
}
}
function markShortContent() {
if (cfg.type !== 'content') return;
var main = doc.querySelector('main') || doc.getElementById('main');
if (!main) return;
var text = (main.textContent || '').replace(/\s/g, '');
if (text.length < 400) doc.body.setAttribute('data-site-shell-short', '1');
}
function backToTop() {
if (doc.getElementById('site-shell-top')) return;
var legacy = doc.querySelectorAll('.back-to-top, #backToTop, #back-to-top, [data-back-to-top]');
for (var li = 0; li < legacy.length; li++) {
legacy[li].setAttribute('data-shell-hidden', '1');
legacy[li].style.display = 'none';
}
var btn = doc.createElement('button');
btn.id = 'site-shell-top';
btn.type = 'button';
btn.setAttribute('aria-label', '回到顶部');
btn.textContent = '↑';
btn.onclick = function () {
try { global.scrollTo({ top: 0, behavior: 'smooth' }); }
catch (e) { global.scrollTo(0, 0); }
};
doc.body.appendChild(btn);
function place() {
var hit = false;
var els = doc.querySelectorAll('.aiw-b, .fab-share');
for (var i = 0; i < els.length; i++) {
if (els[i].getClientRects && els[i].getClientRects().length) { hit = true; break; }
}
if (hit) btn.classList.add('has-corner-float');
else btn.classList.remove('has-corner-float');
}
place();
global.setTimeout(place, 1200);
global.setTimeout(place, 2600);
var ticking = false;
try {
global.addEventListener('scroll', function () {
if (ticking) return;
ticking = true;
global.setTimeout(function () {
ticking = false;
if ((global.pageYOffset || 0) > 600) btn.classList.add('is-visible');
else btn.classList.remove('is-visible');
}, 120);
}, { passive: true });
} catch (e) {
global.addEventListener('scroll', function () {
btn.classList.toggle('is-visible', (global.pageYOffset || 0) > 600);
});
}
doc.addEventListener('click', function (e) {
var a = e.target;
while (a && a !== doc.body && a.tagName !== 'A') a = a.parentElement;
if (a && a.getAttribute && a.getAttribute('href') === '#top') {
e.preventDefault();
btn.onclick();
}
});
}
function boot() {
govern();
markShortContent();
backToTop();
initTheme();
global.setTimeout(govern, 800);
global.setTimeout(govern, 2000);
if (global.MutationObserver) {
var runs = 0, timer = null;
var mo = new global.MutationObserver(function () {
if (timer) global.clearTimeout(timer);
timer = global.setTimeout(function () {
runs++;
govern();
if (runs >= 12) mo.disconnect();
}, 400);
});
mo.observe(doc.body, { childList: true, subtree: true });
}
}
if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
else boot();
})(typeof window !== 'undefined' ? window : this);
