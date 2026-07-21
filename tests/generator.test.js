/* Dependency-free smoke tests for the signature engine. Run: node tests/generator.test.js */
'use strict';
const assert = require('node:assert');
const Sig = require('../assets/js/signatures.js');

let passed = 0;
function ok(name, fn) {
  fn();
  passed++;
  console.log('  ok -', name);
}

function assertBalanced(html, name) {
  for (const tag of ['table', 'tr', 'td', 'div', 'span', 'a']) {
    const open = (html.match(new RegExp('<' + tag + '(\\s|>)', 'g')) || []).length;
    const close = (html.match(new RegExp('</' + tag + '>', 'g')) || []).length;
    assert.strictEqual(open, close, name + ': <' + tag + '> unbalanced (' + open + ' open vs ' + close + ' close)');
  }
}

console.log('signature engine tests');

for (const t of Sig.TEMPLATES) {
  ok('template builds: ' + t.id, () => {
    const data = Sig.sampleData(0, t.id);
    const html = Sig.buildSignature(data, Sig.DEFAULT_DESIGN);
    assert.ok(html.length > 200, 'html too short for ' + t.id);
    assertBalanced(html, t.id);
    assert.ok(!html.includes('undefined'), 'no "undefined" leakage in ' + t.id);
    assert.ok(html.includes(data.name), 'name rendered in ' + t.id);
    assert.ok(!/<script/i.test(html), 'no scripts');
    assert.ok(!/<link|<style/i.test(html), 'no external stylesheets');
    assert.ok(!/class="/i.test(html), 'no class attributes — everything is inline styled');
  });
}

ok('html escaping works', () => {
  const html = Sig.buildSignature({ name: '<b>" hacked', template: 'minimal' }, null);
  assert.ok(!html.includes('<b>"'), 'raw markup escaped');
  assert.ok(html.includes('&lt;b&gt;'), 'entity present');
});

ok('fallbacks with empty data', () => {
  const html = Sig.buildSignature({ name: 'Sam Lee', email: 'sam@x.io', template: 'classic' }, null);
  assertBalanced(html, 'empty-data classic');
  assert.ok(html.includes('mailto:sam@x.io'));
});

ok('plain text export', () => {
  const txt = Sig.buildPlainText(Sig.sampleData(1));
  assert.ok(txt.includes('Marcus Vale'));
  assert.ok(txt.includes('https://halcyonlabs.com'));
});

ok('protocol enforcement', () => {
  const html = Sig.buildSignature({ name: 'A', website: 'example.com', template: 'minimal' }, null);
  assert.ok(html.includes('https://example.com'), 'https added to bare domain');
});

ok('whatsapp link normalization', () => {
  const html = Sig.buildSignature(
    { name: 'A', socials: { whatsapp: '+1 (555) 000-1234' }, template: 'stacked' }, null);
  assert.ok(html.includes('https://wa.me/15550001234'), html.match(/wa\.me[^"]*/) ? '' : 'wa.me link missing');
});

ok('empty template id falls back to classic', () => {
  const html = Sig.buildSignature({ name: 'A', template: 'nope' }, null);
  assert.ok(html.length > 100);
});

console.log('\n' + passed + ' tests passed');
