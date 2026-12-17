(function (global) {
'use strict';
var SDK_VERSION = '2.5.1'; // 2.5.1 WO-336：补捕获阶段资源加载错误（window.onerror 收不到）；2.5.0 JS 错误 + 限流
var CONFIG = {
endpoint: 'https://api.xuyiheng.com/api/v1/public/track',
project: 'unknown',
terminal: 'web',
debug: false,
visitorKey: '__tk_vid',
sessionKey: '__tk_sid',
srcKey: '__tk_src',
sessionTTL: 30 * 60 * 1000,
flushInterval: 1000,
maxBatch: 20,
webVitals: true,
};
if (global.TrackerConfig && typeof global.TrackerConfig === 'object') {
for (var k in global.TrackerConfig) {
if (Object.prototype.hasOwnProperty.call(global.TrackerConfig, k)) {
CONFIG[k] = global.TrackerConfig[k];
}
}
}
var queue = [];
var flushTimer = null;
var lastPath = null;
var SRC_ALLOWED = [
'gg', 'baidu', 'bing', 'gzh', 'xcx',
'wx-mp', 'dy-mp', 'ks-mp',
'juejin', 'zhihu', 'v2ex', 'sspai', 'smzdm', 'sheji', 'shequ', 'mcp-landing',
'wx-menu', 'wx-reply', 'wx-qrcode', 'hub',
'wx-topic',
'embed',
];
var EMBED_SRC_RE = /^embed[_-][a-z0-9_-]{1,26}$/;
function normalizeSrc(value) {
var raw = String(value || '').trim();
var v = raw.toLowerCase().slice(0, 32);
if (!/^[a-z0-9_-]+$/.test(v)) return '';
for (var i = 0; i < SRC_ALLOWED.length; i++) {
if (SRC_ALLOWED[i] === v) return v;
}
if (EMBED_SRC_RE.test(v)) return 'embed';
return '';
}
function persistSrcFromUrl() {
if (readStore(global.sessionStorage, CONFIG.srcKey) !== null) return; // 本会话已归因，不覆盖
try {
var qs = global.location && global.location.search;
if (!qs) return;
var sp = new URLSearchParams(qs);
var src = normalizeSrc(sp.get('src'));
if (src) writeStore(global.sessionStorage, CONFIG.srcKey, src);
} catch (e) { /* URLSearchParams / 存储不可用时忽略归因 */ }
}
function getSrc() {
return normalizeSrc(readStore(global.sessionStorage, CONFIG.srcKey));
}
function readStore(store, key) {
try { return store.getItem(key); } catch (e) { return null; }
}
function writeStore(store, key, value) {
try { store.setItem(key, value); return true; } catch (e) { return false; }
}
function randomId() {
return 'v_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 12);
}
function getVisitorId() {
var id = readStore(global.localStorage, CONFIG.visitorKey);
if (!id) {
id = randomId();
if (!writeStore(global.localStorage, CONFIG.visitorKey, id)) {
id = id + '_mem';
}
}
return id;
}
function getSessionId() {
var store = global.sessionStorage;
var raw = readStore(store, CONFIG.sessionKey);
var now = Date.now();
if (raw) {
var parts = String(raw).split('|');
if (parts.length === 2 && now - parseInt(parts[1], 10) < CONFIG.sessionTTL) {
writeStore(store, CONFIG.sessionKey, parts[0] + '|' + now); // 续期
return parts[0];
}
}
var sid = 's_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 8);
writeStore(store, CONFIG.sessionKey, sid + '|' + now);
return sid;
}
function pageType() {
var body = global.document && global.document.body;
if (!body) return 'unknown';
return body.getAttribute('data-page-id')
|| body.getAttribute('data-page')
|| 'unknown';
}
function currentPath() {
try {
return global.location.pathname + global.location.search;
} catch (e) {
return '';
}
}
function send(events) {
if (!events || !events.length) return;
var body;
try {
body = JSON.stringify(events.length === 1 ? events[0] : { events: events });
} catch (e) {
return; // 序列化失败（循环引用等）直接放弃，绝不影响页面
}
if (CONFIG.debug && global.console) {
global.console.log('[Tracker] send:', body);
}
try {
if (global.navigator && global.navigator.sendBeacon) {
var blob = new global.Blob([ body ], { type: 'text/plain' });
if (global.navigator.sendBeacon(CONFIG.endpoint, blob)) return;
}
if (global.fetch) {
global.fetch(CONFIG.endpoint, {
method: 'POST',
mode: 'no-cors',
keepalive: true,
headers: { 'Content-Type': 'text/plain' },
body: body,
}).catch(function () { /* 统计失败不影响页面 */ });
}
} catch (e) { /* 同上 */ }
}
function flush() {
if (flushTimer) {
global.clearTimeout(flushTimer);
flushTimer = null;
}
if (!queue.length) return;
var events = queue.splice(0, CONFIG.maxBatch);
send(events);
if (queue.length) flushTimer = global.setTimeout(flush, CONFIG.flushInterval);
}
function enqueue(event) {
if (queue.length >= CONFIG.maxBatch * 5) queue.shift(); // 极端情况下丢弃最旧，防内存膨胀
queue.push(event);
if (!flushTimer) {
flushTimer = global.setTimeout(flush, CONFIG.flushInterval);
}
}
function buildEvent(event, props) {
var payload = {
project: CONFIG.project,
terminal: CONFIG.terminal,
event: event || 'custom',
page: pageType(),
path: currentPath(),
src: getSrc(),
visitorId: getVisitorId(),
sessionId: getSessionId(),
ts: Date.now(),
};
var doc = global.document;
if (doc) {
payload.title = doc.title || '';
payload.referrer = doc.referrer || '';
}
if (global.screen) {
payload.screen = { w: global.screen.width || 0, h: global.screen.height || 0 };
}
if (props && typeof props === 'object') payload.props = props;
return payload;
}
function track(event, props, immediate) {
var payload = buildEvent(event, props);
if (immediate) {
send([ payload ]);
} else {
enqueue(payload);
}
return payload;
}
function trackPv() {
var path = currentPath();
if (path === lastPath) return;
lastPath = path;
var props = null;
try {
var qs = global.location && global.location.search;
if (qs) {
var sp = new URLSearchParams(qs);
var src = sp.get('src');
if (src) props = { src: String(src).slice(0, 32) };
}
} catch (e) { /* URLSearchParams 不可用时忽略来源归因 */ }
track('pv', props, true); // PV 立即上报，避免用户快速跳走丢数
}
function refreshPv() {
lastPath = null;
trackPv();
}
function patchHistory() {
if (!global.history) return;
[ 'pushState', 'replaceState' ].forEach(function (name) {
var orig = global.history[name];
if (typeof orig !== 'function') return;
global.history[name] = function () {
var ret = orig.apply(this, arguments);
trackPv();
return ret;
};
});
global.addEventListener('popstate', trackPv);
}
function bindDataTrack() {
if (!global.document || !global.document.addEventListener) return;
global.document.addEventListener('click', function (e) {
var el = e.target;
for (var i = 0; el && i < 5; i++) {
if (el.getAttribute && el.getAttribute('data-track')) break;
el = el.parentNode;
}
if (!el || !el.getAttribute) return;
var name = el.getAttribute('data-track');
if (!name) return;
var props = null;
var rawProps = el.getAttribute('data-track-props');
if (rawProps) {
try { props = JSON.parse(rawProps); } catch (_) { props = null; }
}
track(name, props);
}, false);
}
function bindFlushOnLeave() {
if (!global.addEventListener) return;
var handler = function () { flush(); };
global.addEventListener('pagehide', handler);
global.addEventListener('beforeunload', handler);
if (global.document && global.document.addEventListener) {
global.document.addEventListener('visibilitychange', function () {
if (global.document.visibilityState === 'hidden') flush();
});
}
}
var errorFingerprints = Object.create(null);
var ERROR_WINDOW_MS = 5 * 60 * 1000;
var ERROR_MAX_PER_FINGERPRINT = 5;
function fingerprintError(type, msg) {
var raw = (type || '') + '|' + (msg || '');
var h = 5381;
for (var i = 0; i < Math.min(raw.length, 128); i++) {
h = (h * 33 + raw.charCodeAt(i)) % 4294967296;
}
return h.toString(36);
}
function shouldReportError(fp) {
var now = Date.now();
var entry = errorFingerprints[fp];
if (!entry) { errorFingerprints[fp] = { count: 1, firstSeen: now }; return true; }
if (now - entry.firstSeen > ERROR_WINDOW_MS) { errorFingerprints[fp] = { count: 1, firstSeen: now }; return true; }
if (entry.count >= ERROR_MAX_PER_FINGERPRINT) return false;
entry.count++;
return true;
}
function reportJsError(props) {
try {
track('fe-error', props, true); // 错误立即上报（用户可能瞬间离开）
} catch (e) { /* 错误捕获与上报失败均不能影响页面 */ }
}
function reportResourceError(source, message) {
var src = String(source || '').slice(0, 256);
if (!shouldReportError(fingerprintError('resource', src))) return;
reportJsError({
type: 'resource',
message: String(message || 'Failed to load resource').slice(0, 512),
source: src,
lineno: 0,
colno: 0,
});
}
function initJsError() {
try {
var previousOnError = global.onerror;
global.onerror = function (message, source, lineno, colno, error) {
var delegated;
if (typeof previousOnError === 'function') {
try { delegated = previousOnError.apply(global, arguments); } catch (e) { /* 旧 handler 不影响本 SDK */ }
}
var suppressDefault = delegated === true;
try {
var isResource = !error && typeof source === 'string'
&& /\.(?:js|css|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|eot)(?:[?#]|$)/i.test(source);
if (isResource) {
reportResourceError(source, message);
} else {
var msg = typeof message === 'string' ? message : (error && error.message) ? error.message : String(message);
var fp = fingerprintError('script', msg);
if (shouldReportError(fp)) {
var props = {
type: 'script',
message: String(msg).slice(0, 512),
source: (source || '').toString().slice(0, 256),
lineno: lineno || 0,
colno: colno || 0,
};
if (error && error.stack) props.stack = String(error.stack).slice(0, 8192);
reportJsError(props);
}
}
} catch (e) { /* 错误消息 / 来源 / stack 读取失败也不能影响页面 */ }
return suppressDefault ? true : undefined;
};
try {
global.addEventListener('error', function (e) {
try {
var target = e && e.target;
if (!target || target === global || target === global.document) return;
var src = target.src || target.href || target.currentSrc || '';
if (!src) return;
reportResourceError(src, 'Failed to load resource: ' + String(src));
} catch (err) { /* 资源错误信息读取失败不影响页面 */ }
}, true);
} catch (e) { /* 环境不支持捕获阶段监听时跳过，不阻断 onerror 路径 */ }
global.addEventListener('unhandledrejection', function (e) {
try {
var reason = e && e.reason;
var msg = (reason && reason.message) || (typeof reason === 'string' ? reason : String(reason));
var fp = fingerprintError('promise', msg);
if (!shouldReportError(fp)) return;
var props = {
type: 'promise',
message: String(msg).slice(0, 512),
};
if (reason && reason.stack) props.stack = String(reason.stack).slice(0, 8192);
reportJsError(props);
} catch (err) { /* 拒绝原因读取失败不能再次抛出 */ }
});
} catch (e) { /* 错误捕获器自身不能抛错 */ }
}
var CWV_THRESHOLD = {
LCP: { good: 2500, poor: 4000 },
INP: { good: 200, poor: 500 },
CLS: { good: 0.1, poor: 0.25 },
};
function cwvRating(name, value) {
var t = CWV_THRESHOLD[name];
if (!t) return '';
if (value <= t.good) return 'good';
if (value > t.poor) return 'po';
return 'ni';
}
function initWebVitals() {
try {
if (!global.PerformanceObserver || !global.performance) return;
var supported = global.PerformanceObserver.supportedEntryTypes || [];
var current = {};
var sent = {};
var supports = function(type) { return supported.indexOf(type) !== -1; };
var report = function(name) {
if (sent[name] || current[name] === undefined || current[name] === null) return;
sent[name] = true;
var v = name === 'CLS' ? Math.round(current[name] * 1000) / 1000 : Math.round(current[name]);
track('cwv', { name: name, value: v, rating: cwvRating(name, v) }, true);
};
var reportAll = function() { report('LCP'); report('INP'); report('CLS'); };
if (supports('largest-contentful-paint')) {
try {
var lcpPo = new global.PerformanceObserver(function (list) {
var entries = list.getEntries();
var last = entries[entries.length - 1];
if (last) current.LCP = last.startTime;
});
lcpPo.observe({ type: 'largest-contentful-paint', buffered: true });
} catch (e) { /* ignore */ }
}
if (supports('layout-shift')) {
try {
var clsValue = 0;
var clsPo = new global.PerformanceObserver(function (list) {
list.getEntries().forEach(function (entry) {
if (!entry.hadRecentChange) clsValue += entry.value;
});
current.CLS = clsValue;
});
clsPo.observe({ type: 'layout-shift', buffered: true });
} catch (e) { /* ignore */ }
}
if (supports('event')) {
try {
var inpValue = 0;
var inpPo = new global.PerformanceObserver(function (list) {
list.getEntries().forEach(function (entry) {
if (entry.duration > inpValue) inpValue = entry.duration;
});
current.INP = inpValue;
});
inpPo.observe({ type: 'event', durationThreshold: 16, buffered: true });
} catch (e) { /* ignore */ }
}
var flushed = false;
var onLeave = function() {
if (flushed) return;
flushed = true;
reportAll();
};
if (global.document && global.document.addEventListener) {
global.document.addEventListener('visibilitychange', function () {
if (global.document.visibilityState === 'hidden') onLeave();
});
}
if (global.addEventListener) {
global.addEventListener('pagehide', onLeave);
global.addEventListener('load', function () { global.setTimeout(function () { report('LCP'); }, 100); });
}
global.setTimeout(reportAll, 10000);
} catch (e) { /* CWV 采集失败绝不影响页面 */ }
}
function boot() {
try {
if (global.location && global.location.protocol === 'file:') return; // 本地双击打开不上报
} catch (e) { return; }
initJsError(); // WO-336：错误捕获最先注册（boot 自身的同步错误也能抓到）
patchHistory();
bindDataTrack();
bindFlushOnLeave();
persistSrcFromUrl(); // 渠道归因先于首次 PV，保证落地页那一条就带上 src
trackPv();
if (CONFIG.webVitals) initWebVitals();
}
if (global.document && global.document.readyState === 'loading') {
global.document.addEventListener('DOMContentLoaded', boot);
} else {
boot();
}
var api = {
track: track,
trackPv: trackPv,
refreshPv: refreshPv,
flush: flush,
config: CONFIG,
visitorId: getVisitorId,
src: getSrc, // 当前会话渠道（WO-138，供接入方自查）
sdkVersion: SDK_VERSION,
};
global.Tracker = api;
global.PVTrack = { track: trackPv, endpoint: CONFIG.endpoint };
})(window);
