/* Pure-function tests for logo discovery + url normalization. Run: node tests/hosting.test.js */
'use strict';
const assert = require('node:assert');
const H = require('../assets/js/hosting.js');

let passed = 0;
function ok(name, fn) {
  fn();
  passed++;
  console.log('  ok -', name);
}

console.log('hosting / logo discovery tests');

ok('normalizeUrl adds protocol and trims', () => {
  assert.strictEqual(H.normalizeUrl('  example.com  '), 'https://example.com');
  assert.strictEqual(H.normalizeUrl('https://example.com/x'), 'https://example.com/x');
  assert.strictEqual(H.normalizeUrl('//cdn.example.com/a.png'), 'https://cdn.example.com/a.png');
  assert.strictEqual(H.normalizeUrl(''), '');
});

const SAMPLE_HTML = `
<html><head>
<link rel="shortcut icon" href="/favicon.ico">
<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<meta property="og:logo" content="https://cdn.example.com/logo-square.png">
<script type="application/ld+json">{"@type":"Organization","logo":"https://example.com/static/logo.svg"}</script>
</head><body>
<header><img class="site-logo" src="/assets/header-logo.svg" alt="Example"></header>
<img src="/assets/banner.jpg" alt="Hero">
</body></html>`;

const BASE = 'https://example.com/about?x=1';

ok('candidates resolve against page URL and are ranked', () => {
  const c = H.logoCandidates(SAMPLE_HTML, BASE);
  assert.ok(c.length >= 4, 'found several candidates: ' + c.join(', '));
  assert.strictEqual(c[0], 'https://example.com/apple-touch-icon.png', 'apple-touch-icon outranks the rest');
  assert.ok(c.includes('https://cdn.example.com/logo-square.png'), 'og:logo captured');
  assert.ok(c.includes('https://example.com/static/logo.svg'), 'JSON-LD logo captured');
  assert.ok(c.includes('https://example.com/assets/header-logo.svg'), 'img[logo] captured');
  assert.ok(c.includes('https://example.com/favicon.ico'), 'favicon captured');
});

ok('dedupe keeps absolute duplicates once', () => {
  const html = '<link rel="icon" href="/f.png"><img class="logo" src="https://example.com/f.png">';
  const c = H.logoCandidates(html, 'https://example.com/');
  assert.strictEqual(c.filter(u => u === 'https://example.com/f.png').length, 1);
});

ok('data: and javascript: urls are ignored', () => {
  const html = '<link rel="icon" href="data:image/png;base64,AAAA"><img class="logo" src="javascript:alert(1)">';
  const c = H.logoCandidates(html, 'https://example.com/');
  assert.deepStrictEqual(c, []);
});

ok('faviconFallback builds a google s2 url from host only', () => {
  const u = H.faviconFallback('example.com/some/page?x=2');
  assert.ok(u.startsWith('https://www.google.com/s2/favicons?'));
  assert.ok(u.includes('domain=example.com'));
  assert.strictEqual(H.faviconFallback('not a url'), null);
});

console.log('\n' + passed + ' tests passed');
