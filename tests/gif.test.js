/* Structural + decode tests for the GIF89a encoder. Run: node tests/gif.test.js */
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { GifEncoder } = require('../assets/js/gif.js');

let passed = 0;
function ok(name, fn) {
  fn();
  passed++;
  console.log('  ok -', name);
}

console.log('gif encoder tests');

function makeFrame(size, seed) {
  const idx = new Uint8Array(size * size);
  for (let i = 0; i < idx.length; i++) idx[i] = (i * 7 + seed * 13) % 256;
  return { indices: idx, delayCs: 8 };
}

const W = 48, H = 48;
const frames = [makeFrame(W, 1), makeFrame(W, 2), makeFrame(W, 3), makeFrame(W, 4)];
const bytes = GifEncoder.encode(W, H, frames);

ok('header + dimensions', () => {
  assert.strictEqual(Buffer.from(bytes.slice(0, 6)).toString('ascii'), 'GIF89a');
  assert.strictEqual(bytes[6] | (bytes[7] << 8), W);
  assert.strictEqual(bytes[8] | (bytes[9] << 8), H);
  assert.strictEqual(bytes[10], 0xf7, 'global 256-color table flag');
});

ok('loop extension present (NETSCAPE2.0)', () => {
  const s = Buffer.from(bytes).toString('latin1');
  assert.ok(s.includes('NETSCAPE2.0'));
});

ok('one image block + one GCE per frame', () => {
  const imgSep = bytes.filter(b => b === 0x2c).length; // also matches data bytes — count via byte-pair scan instead
  let gce = 0, idesc = 0;
  for (let i = 0; i < bytes.length - 1; i++) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9) gce++;
    if (bytes[i] === 0x2c && bytes[i + 1] === 0 && bytes[i + 2] === 0) idesc++;
  }
  assert.strictEqual(gce, 4);
  assert.ok(idesc >= 4, 'image descriptors found');
});

ok('trailer byte', () => {
  assert.strictEqual(bytes[bytes.length - 1], 0x3b);
});

ok('palette quantization round-trips', () => {
  const pal = GifEncoder.buildPalette();
  const idx = GifEncoder.pixelIndex(200, 100, 50);
  const r = pal[idx * 3], g = pal[idx * 3 + 1], b = pal[idx * 3 + 2];
  assert.ok(Math.abs(r - 200) < 40 && Math.abs(g - 100) < 40 && Math.abs(b - 50) < 70,
    'quantized color reasonably close');
});

// Ground truth: have ImageMagick actually decode our file.
let identify = null;
try { identify = execFileSync('which', ['identify']).toString().trim(); } catch (e) { /* not present */ }

if (identify) {
  ok('decodes as a valid 4-frame animated gif (ImageMagick)', () => {
    const file = path.join(os.tmpdir(), 'signet-encoder-test.gif');
    try {
      fs.writeFileSync(file, Buffer.from(bytes));
      const out = execFileSync('identify', [file]).toString();
      assert.strictEqual(out.trim().split('\n').length, 4, 'expected 4 frames, got: ' + out);
      assert.ok(out.includes(` GIF ${W}x${H} `), 'dimensions decoded');
    } finally { try { fs.unlinkSync(file); } catch (e) { /* ignore */ } }
  });
} else {
  console.log('  skip - ImageMagick not installed, decode test skipped');
}

ok('handles large frames without code-size overflow', () => {
  const big = [];
  for (let f = 0; f < 2; f++) big.push(makeFrame(160, f));
  const out = GifEncoder.encode(160, 160, big);
  assert.strictEqual(out[0], 0x47); // G
  assert.strictEqual(out[out.length - 1], 0x3b);
});

console.log('\n' + passed + ' tests passed');
