#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REQUIRED_DISALLOW = [ '/scripts/', '/data/', '/reports/', '/package.json' ];

function parseGroups(text) {
  const groups = [];
  let current = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const match = line.match(/^([^:]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1].trim().toLowerCase();
    const value = match[2].trim();
    if (key === 'user-agent') {
      if (!current || current.rules.length) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      if (!current) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.rules.push({ type: key, value });
    }
  }
  return groups;
}

function ruleMatches(rule, url) {
  if (!rule) return false;
  const endAnchored = rule.endsWith('$');
  let pattern = endAnchored ? rule.slice(0, -1) : rule;
  pattern = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  return new RegExp('^' + pattern + (endAnchored ? '$' : '')).test(url);
}

function urlOf(route) {
  if (!route.path || route.path === 'index') return '/';
  return '/' + String(route.path).replace(/^\/+|\/+$/g, '') + '.html';
}

function run() {
  const errors = [];
  const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site.json'), 'utf8'));
  const pages = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pages.json'), 'utf8'));
  const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
  const expectedSitemap = 'Sitemap: ' + new URL('/sitemap.xml', site.url).href;
  if (!new RegExp('^' + expectedSitemap.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'im').test(robots)) {
    errors.push('robots.txt 缺少或写错 Sitemap：' + expectedSitemap);
  }

  const groups = parseGroups(robots);
  if (!groups.some(group => group.agents.includes('*'))) errors.push('robots.txt 缺少 User-agent: * 分组');
  for (const group of groups) {
    const label = group.agents.join(', ') || '(未命名分组)';
    for (const required of REQUIRED_DISALLOW) {
      if (!group.rules.some(rule => rule.type === 'disallow' && rule.value === required)) {
        errors.push(label + ' 缺少必要策略：Disallow: ' + required);
      }
    }
  }

  const publicUrls = (pages.routes || [])
    .filter(route => route.indexable !== false)
    .map(urlOf);
  publicUrls.push('/assets/css/site-shell.css', '/assets/js/site-shell.js');
  for (const group of groups) {
    for (const rule of group.rules) {
      if (rule.type !== 'disallow') continue;
      for (const url of publicUrls) {
        if (ruleMatches(rule.value, url)) errors.push('Disallow: ' + rule.value + ' 会屏蔽可索引页面或资产：' + url);
      }
    }
  }

  if (errors.length) {
    console.error('[check-robots] 失败：');
    for (const error of errors) console.error('  - ' + error);
    process.exitCode = 1;
  } else {
    console.log('[check-robots] 通过：Sitemap 正确；私有路径已屏蔽；可索引工具页与 /assets/ 未被屏蔽');
  }
  return errors;
}

if (require.main === module) run();
module.exports = { run };
