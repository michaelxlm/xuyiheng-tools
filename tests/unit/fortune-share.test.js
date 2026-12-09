'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function loadFortuneApi() {
  const win = { location: { pathname: '/fortune/bazi.html' }, addEventListener() {} };
  global.window = win;
  global.document = { readyState: 'complete', getElementById() { return null; }, addEventListener() {} };
  const file = path.join(ROOT, 'assets/js/fortune-api.js');
  const code = fs.readFileSync(file, 'utf8');
  new Function('window', 'document', code)(win, global.document);
  return win.FortuneAPI;
}

test('WO-383 · 五款工具与塔罗均可生成只读分享链接与 SVG OG 卡地址', () => {
  const api = loadFortuneApi();
  const id = 'A'.repeat(43);
  assert.deepStrictEqual(api.SHARE_TOOLS, [ 'bazi', 'ziwei', 'natal', 'horoscope', 'zodiacMatch', 'tarot' ]);
  api.SHARE_TOOLS.forEach(tool => {
    assert.equal(api.shareUrl(tool, id), '/fortune/share.html?tool=' + tool + '&id=' + id);
    assert.match(api.shareCardUrl(tool, id), new RegExp('/api/v1/public/fortune/share/' + id + '\\.svg$'));
  });
  assert.equal(api.shareUrl('unknown', id), '');
  assert.equal(api.shareUrl('bazi', 'bad'), '');
  assert.equal(api.shareCardUrl('bazi', 'bad'), '');
});

test('WO-383 · 分享落地页存在且为 noindex、不回显输入字段', () => {
  const pages = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pages.json'), 'utf8'));
  const route = pages.routes.find(r => r.path === 'fortune/share');
  assert.ok(route, '分享路由必须在 pages.json 注册');
  assert.equal(route.indexable, false);
  const html = fs.readFileSync(path.join(ROOT, 'templates/pages/fortune-share.html'), 'utf8');
  for (const field of [ 'type="date"', 'type="number"', 'id="input"', '出生地', '问题' ]) {
    assert.ok(!html.includes(field), `分享页不得含输入字段 ${field}`);
  }
  for (const tool of [ 'bazi', 'ziwei', 'natal', 'horoscope', 'zodiac-match' ]) {
    const source = fs.readFileSync(path.join(ROOT, `templates/pages/fortune-${tool}.html`), 'utf8');
    assert.ok(source.includes('id="fortune-share"'), `${tool} 页面必须挂接分享容器`);
  }
});
