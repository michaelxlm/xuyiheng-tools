'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const CODE = fs.readFileSync(path.join(ROOT, 'assets/js/http-api.js'), 'utf8');

function loadApi() {
  const win = { location: { hostname: 'xuyiheng.com' } };
  new Function('window', CODE)(win);
  return win.API;
}

async function withFetch(stub, fn) {
  const original = global.fetch;
  global.fetch = stub;
  try { return await fn(); } finally { global.fetch = original; }
}

test('http-api · GET 透出 {code:0,data} 并带来源守卫头', async () => {
  const api = loadApi();
  await withFetch(async (url, init) => {
    assert.equal(url, 'https://api.xuyiheng.com/api/v1/front/antucao/ip?ip=8.8.8.8');
    assert.equal(init.headers['X-Source-Guard'], 'xuyiheng.com');
    return { ok: true, json: async () => ({ code: 0, data: { city: 'Beijing' } }) };
  }, async () => {
    const res = await api.get(api.endpoints.ip, { ip: '8.8.8.8' });
    assert.equal(res.data.city, 'Beijing');
  });
});

test('http-api · GET 遇 50003 限流退避重试后成功', async () => {
  const api = loadApi();
  let calls = 0;
  await withFetch(async () => {
    calls++;
    return { ok: true, json: async () => calls === 1 ? { code: 50003, msg: '请求过于频繁' } : { code: 0, data: { ok: true } } };
  }, async () => {
    const res = await api.get(api.endpoints.tianapi, { type: 'jieqi' });
    assert.equal(calls, 2);
    assert.equal(res.data.ok, true);
  });
});

test('http-api · 超时归一化为友好 ApiError 且可重试', async () => {
  const api = loadApi();
  await withFetch((_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      reject(err);
    });
  }), async () => {
    await assert.rejects(
      () => api.get(api.endpoints.exchange, {}, { timeout: 30, retry: false }),
      (err) => err.name === 'ApiError' && err.retryable && err.message.includes('请求超时')
    );
  });
});

test('http-api · POST 非幂等不自动重试，外部取消优先于超时', async () => {
  const api = loadApi();
  let calls = 0;
  await withFetch(async () => {
    calls++;
    return { ok: true, json: async () => ({ code: 50003, msg: '请求过于频繁' }) };
  }, async () => {
    await assert.rejects(
      () => api.post(api.endpoints.fortuneCalculate, { tool: 'bazi' }, { timeout: 200 }),
      (err) => err.code === 50003 && err.message.includes('请求过于频繁')
    );
    assert.equal(calls, 1);
  });

  const controller = new AbortController();
  controller.abort();
  await withFetch(() => { throw new Error('不应发起请求'); }, async () => {
    await assert.rejects(
      () => api.post(api.endpoints.fortuneCalculate, {}, { signal: controller.signal }),
      (err) => err.name === 'AbortError'
    );
  });
});
