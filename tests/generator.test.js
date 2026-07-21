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

console.log('\nrole presets & network normalization');

const tgNet = Sig.NETWORKS.find(n => n.key === 'telegram');
const dcNet = Sig.NETWORKS.find(n => n.key === 'discord');
const ssNet = Sig.NETWORKS.find(n => n.key === 'substack');

ok('telegram handles normalize', () => {
  assert.strictEqual(Sig.networkHref(tgNet, '@builder'), 'https://t.me/builder');
  assert.strictEqual(Sig.networkHref(tgNet, 't.me/builder'), 'https://t.me/builder');
  assert.strictEqual(Sig.networkHref(tgNet, 'https://t.me/builder'), 'https://t.me/builder');
});

ok('discord invites normalize', () => {
  assert.strictEqual(Sig.networkHref(dcNet, 'myserver'), 'https://discord.gg/myserver');
  assert.strictEqual(Sig.networkHref(dcNet, 'discord.gg/myserver'), 'https://discord.gg/myserver');
});

ok('substack bare names expand', () => {
  assert.strictEqual(Sig.networkHref(ssNet, 'dealflow'), 'https://dealflow.substack.com');
  assert.strictEqual(Sig.networkHref(ssNet, 'dealflow.substack.com'), 'https://dealflow.substack.com');
});

for (const p of Sig.ROLE_PRESETS.filter(x => x.data)) {
  ok('preset builds: ' + p.id, () => {
    const data = Object.assign(Sig.sampleData(3, p.template), p.data, { name: 'Test Person', email: 't@x.io' });
    data.socials = Object.assign({}, Sig.DEFAULT_DATA.socials, p.data.socials);
    const html = Sig.buildSignature(data, Sig.DEFAULT_DESIGN);
    assert.ok(!html.includes('undefined'), 'no "undefined" in ' + p.id);
    assertBalanced(html, 'preset ' + p.id);
    assert.ok(html.includes(Sig.esc(p.data.title)), 'title present in ' + p.id);
    if (p.data.cta && p.data.cta.label) assert.ok(html.includes(p.data.cta.label), 'CTA rendered in ' + p.id);
  });
}

ok('vc-ir preset carries confidentiality disclaimer', () => {
  const p = Sig.rolePreset('vc-ir');
  assert.ok(p && p.data.disclaimer.length > 40);
  const html = Sig.buildSignature({ name: 'A', template: p.template, ...p.data,
    socials: Object.assign({}, Sig.DEFAULT_DATA.socials, p.data.socials) }, null);
  assert.ok(html.includes('confidential'), 'disclaimer rendered');
});

ok('plain text includes telegram/calendly lines', () => {
  const txt = Sig.buildPlainText({ name: 'A', socials: { telegram: '@a', calendly: 'https://calendly.com/a' } });
  assert.ok(txt.includes('Telegram: https://t.me/a'));
  assert.ok(txt.includes('Calendly: https://calendly.com/a'));
});

console.log('\n' + passed + ' tests passed');
