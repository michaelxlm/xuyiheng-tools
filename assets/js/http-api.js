/* ==========================================================================
   http-api.js · 中台接口 fetch 封装（零依赖，替代 uni.request）
   --------------------------------------------------------------------------
   直连 main 中台：https://api.xuyiheng.com
   antucao 专属前缀：/api/v1/front/antucao（tianapi/jisuapi/exchange/ip/notice）
   优惠券：/api/v1/front/coupon/**
   CORS 已在 main 侧放开，同域/跨域均可直接 fetch，无需 token（无登录态）。

   使用：
     API.get(API.endpoints.ip, { ip: '8.8.8.8' }).then(...)
     API.post(API.endpoints.tianapi, { ... }, { signal: controller.signal })
   容错：默认 10s 超时；GET 遇网络异常/超时/HTTP 5xx 或业务 code 50003（限流）
   指数退避重试（最多 2 次）；POST 非幂等不自动重试。统一 reject 友好 ApiError，
   保留 code / status / cause 供调用方判别，调用方自行 catch 降级。
   ========================================================================== */

(function (global) {
  'use strict';

  var BASE_URL = 'https://api.xuyiheng.com';
  var P = '/api/v1/front/antucao';
  var DEFAULT_TIMEOUT = 10000;
  var MAX_ATTEMPTS = 3;          // 首次 + 最多 2 次重试（仅 GET）
  var RETRY_BASE_DELAY = 600;    // 首次退避 600ms，其后 1200ms（覆盖天行 ≥500ms 间隔要求）
  var RATE_LIMIT_CODE = 50003;

  var endpoints = {
    init: P + '/init',
    tianapi: P + '/tianapi',   // 农历/节假日/星座
    jisuapi: P + '/jisuapi',   // 运势/每日一签
    exchange: P + '/exchange', // 汇率
    ip: P + '/ip',             // IP 归属地
    noticeList: P + '/notice/list',
    fortuneCalculate: '/api/v1/front/fortune/calculate', // 命理测算：默认不留痕
    fortuneDelete: '/api/v1/front/fortune/delete',     // 凭本次删除令牌物理删除留痕
    fortuneSharedTarot: '/api/v1/front/fortune/shared/', // 仅读取已存分享快照
    couponPaging: '/api/v1/front/coupon/jd/paging',
    couponHotwords: '/api/v1/front/coupon/jd/hotwords'
  };

  function ApiError(message, info) {
    var err = new Error(message);
    err.name = 'ApiError';
    info = info || {};
    if (info.code !== undefined) err.code = info.code;
    if (info.status !== undefined) err.status = info.status;
    if (info.cause) err.cause = info.cause;
    err.retryable = Boolean(info.retryable);
    return err;
  }

  /** 拼完整 URL，params 转 query string（GET 用） */
  function buildUrl(path, params) {
    var url = /^https?:\/\//.test(path) ? path : BASE_URL + path;
    if (params && typeof params === 'object') {
      var qs = Object.keys(params)
        .filter(function (k) {
          var v = params[k];
          return v !== undefined && v !== null && v !== '';
        })
        .map(function (k) {
          var v = params[k];
          var encoded = (typeof v === 'object') ? JSON.stringify(v) : v;
          return encodeURIComponent(k) + '=' + encodeURIComponent(encoded);
        })
        .join('&');
      if (qs) url += (url.indexOf('?') >= 0 ? '&' : '?') + qs;
    }
    return url;
  }

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  /** 合并外部 signal 与内部超时控制器；外部取消始终优先 */
  function withTimeout(options) {
    var opts = options || {};
    var timeout = opts.timeout === undefined ? DEFAULT_TIMEOUT : Number(opts.timeout);
    var signal = opts.signal || null;
    if (!timeout || timeout <= 0) return { signal: signal, isTimeout: function () { return false; }, cleanup: function () {} };
    var AC = global.AbortController || (typeof AbortController !== 'undefined' ? AbortController : null);
    if (!AC) return { signal: signal, isTimeout: function () { return false; }, cleanup: function () {} };
    var controller = new AC();
    var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; controller.abort(); }, timeout);
    var onAbort = function () { controller.abort(); };
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
    return {
      signal: controller.signal,
      isTimeout: function () { return timedOut; },
      cleanup: function () {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
      }
    };
  }

  function requestOnce(method, url, init, timeoutState) {
    return fetch(url, init).then(function (res) {
      if (!res.ok) {
        throw ApiError('服务暂时不可用（HTTP ' + res.status + '），请稍后重试', {
          status: res.status, retryable: res.status >= 500
        });
      }
      return res.json().then(function (data) {
        if (data && Number(data.code) === RATE_LIMIT_CODE) {
          throw ApiError('请求过于频繁，请稍后重试', { code: RATE_LIMIT_CODE, retryable: true });
        }
        if (data && data.code !== undefined && Number(data.code) !== 0) {
          throw ApiError(data.msg || '接口返回异常（code ' + data.code + '）', {
            code: data.code, retryable: false
          });
        }
        return data;
      });
    }).catch(function (err) {
      // 外部主动取消：直接透出 AbortError，不包装成超时
      if (err && err.name === 'AbortError' && !timeoutState.isTimeout()) {
        if (init.signal && init.signal.aborted) throw err;
      }
      if (err && err.name === 'ApiError') throw err;
      if (err && err.name === 'AbortError' && timeoutState.isTimeout()) {
        throw ApiError('请求超时，请稍后重试', { retryable: true, cause: err });
      }
      throw ApiError('网络连接失败，请检查网络后重试', { retryable: true, cause: err });
    });
  }

  function request(method, url, init, options) {
    var opts = options || {};
    if (opts.signal && opts.signal.aborted) {
      var aborted = new Error('The operation was aborted');
      aborted.name = 'AbortError';
      return Promise.reject(aborted);
    }
    var canRetry = method === 'GET' && opts.retry !== false;
    var attempts = canRetry ? Math.min(MAX_ATTEMPTS, Math.max(1, Number(opts.attempts) || MAX_ATTEMPTS)) : 1;
    var attempt = 0;
    function next() {
      var state = withTimeout(opts);
      var merged = Object.assign({}, init, { signal: state.signal });
      return requestOnce(method, url, merged, state).then(function (data) {
        state.cleanup();
        return data;
      }, function (err) {
        state.cleanup();
        attempt++;
        if (attempt < attempts && err.retryable) {
          return delay(RETRY_BASE_DELAY * attempt).then(next);
        }
        throw err;
      });
    }
    return next();
  }

  function sourceHeaders(json) {
    var headers = { 'X-Source-Guard': global.location ? global.location.hostname : '' };
    if (json) headers['Content-Type'] = 'application/json';
    return headers;
  }

  /**
   * GET 请求，返回解析后的 JSON（约定 { code, data, msg }，直接透出整体）
   * @param {String} path - 接口相对路径或完整地址
   * @param {Object} [params] - 查询参数
   * @param {Object} [options] - { timeout, signal, retry, attempts }
   * @return {Promise<Object>}
   */
  function get(path, params, options) {
    return request('GET', buildUrl(path, params), {
      method: 'GET',
      headers: sourceHeaders(false)
    }, options);
  }

  /**
   * POST 请求（JSON body，非幂等不自动重试）
   * @param {String} path
   * @param {Object} [body]
   * @param {Object} [options] - fetch 选项，如 signal / timeout
   * @return {Promise<Object>}
   */
  function post(path, body, options) {
    var opts = options || {};
    return request('POST', buildUrl(path), {
      method: 'POST',
      headers: sourceHeaders(true),
      body: JSON.stringify(body || {})
    }, opts);
  }

  global.API = {
    baseURL: BASE_URL,
    endpoints: endpoints,
    buildUrl: buildUrl,
    get: get,
    post: post,
    ApiError: ApiError,
    DEFAULT_TIMEOUT: DEFAULT_TIMEOUT,
    RATE_LIMIT_CODE: RATE_LIMIT_CODE
  };
})(typeof window !== 'undefined' ? window : globalThis);
