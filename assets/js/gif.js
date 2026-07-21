/*!
 * Signet — animated GIF toolkit.
 *
 * GifEncoder: a dependency-free GIF89a encoder (256-color + LZW) that works
 * in the browser and in Node. GifPhoto: browser-only canvas animator that
 * renders a gentle zoom loop of a profile photo into an animated GIF —
 * the format email clients like Gmail actually animate.
 */
(function (root, factory) {
  var lib = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = lib;
  } else {
    root.GifTools = lib;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Palette: uniform 3-3-2 RGB quantization → 256 colors, stable across */
  /* frames, zero dependencies, fast enough for 160px frames.            */
  /* ------------------------------------------------------------------ */

  function buildPalette() {
    var pal = new Uint8Array(256 * 3);
    for (var i = 0; i < 256; i++) {
      pal[i * 3] = Math.round(((i >> 5) & 7) * 255 / 7);       // R: 3 bits
      pal[i * 3 + 1] = Math.round(((i >> 2) & 7) * 255 / 7);   // G: 3 bits
      pal[i * 3 + 2] = Math.round((i & 3) * 255 / 3);          // B: 2 bits
    }
    return pal;
  }

  function pixelIndex(r, g, b) {
    return ((r >> 5) << 5) | ((g >> 5) << 2) | (b >> 6);
  }

  // rgba: Uint8ClampedArray (ImageData.data). Returns Uint8Array of palette indices.
  function quantizeFrame(rgba) {
    var out = new Uint8Array(rgba.length / 4);
    for (var i = 0, j = 0; i < rgba.length; i += 4, j++) {
      out[j] = pixelIndex(rgba[i], rgba[i + 1], rgba[i + 2]);
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* LZW compression (GIF variant). Follows the canonical encoder        */
  /* structure: 256-color stream, clear-code restarts, code width grows  */
  /* as the dictionary fills, hard-capped at 12 bits per the spec.       */
  /* ------------------------------------------------------------------ */

  function lzwEncode(indices, minCodeSize, out) {
    var CUR_CAPACITY = function (cs) { return 1 << cs; };
    var CLEAR = 1 << minCodeSize;
    var EOI = CLEAR + 1;

    var dict = new Map();
    var nextCode = EOI + 1;
    var codeSize = minCodeSize + 1;

    var cur = 0, curBits = 0;
    function emit(code, size) {
      cur |= code << curBits;
      curBits += size;
      while (curBits >= 8) {
        out.push(cur & 0xff);
        cur >>= 8;
        curBits -= 8;
      }
    }
    function clearDict() {
      dict.clear();
      nextCode = EOI + 1;
      codeSize = minCodeSize + 1;
    }

    emit(CLEAR, codeSize);
    if (!indices.length) { emit(EOI, codeSize); flush(); return; }

    var prefix = String.fromCharCode(indices[0]);
    for (var i = 1; i < indices.length; i++) {
      var k = String.fromCharCode(indices[i]);
      var joined = prefix + k;
      if (dict.has(joined)) {
        prefix = joined;
      } else {
        // prefix is either a single input symbol (code = its value)
        // or a string previously added to the dictionary.
        emit(prefix.length === 1 ? prefix.charCodeAt(0) : dict.get(prefix), codeSize);
        if (nextCode === 4096) {
          emit(CLEAR, codeSize);
          clearDict();
        } else {
          if (nextCode >= CUR_CAPACITY(codeSize)) codeSize++;
          dict.set(joined, nextCode++);
        }
        prefix = k;
      }
    }
    emit(prefix.length === 1 ? prefix.charCodeAt(0) : dict.get(prefix), codeSize);
    emit(EOI, codeSize);
    flush();

    function flush() {
      if (curBits > 0) { out.push(cur & 0xff); cur = 0; curBits = 0; }
    }
  }

  /* ------------------------------------------------------------------ */
  /* GIF89a encoder                                                      */
  /* frames: [{ indices: Uint8Array(w*h), delayCs: number }]             */
  /* ------------------------------------------------------------------ */

  function encodeGIF(width, height, frames, opts) {
    opts = opts || {};
    var palette = opts.palette || buildPalette();
    var loop = opts.loop === undefined ? 0 : opts.loop; // 0 = forever
    var bytes = [];

    function byte(b) { bytes.push(b & 0xff); }
    function word(w) { bytes.push(w & 0xff, (w >> 8) & 0xff); }
    function text(s) { for (var i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i) & 0xff); }

    // Header + Logical Screen Descriptor (global 256-color table)
    text('GIF89a');
    word(width); word(height);
    byte(0xf7); // GCT present, 8-bit color depth, GCT size 256
    byte(0);    // background color index
    byte(0);    // aspect ratio
    for (var p = 0; p < 256 * 3; p++) byte(palette[p]);

    // NETSCAPE looping extension
    byte(0x21); byte(0xff); byte(0x0b);
    text('NETSCAPE2.0');
    byte(0x03); byte(0x01); word(loop); byte(0x00);

    frames.forEach(function (frame) {
      var delay = frame.delayCs === undefined ? 10 : frame.delayCs;
      // Graphic Control Extension: disposal 1 (do not dispose), no transparency
      byte(0x21); byte(0xf9); byte(0x04);
      byte(0x04); // disposal method 1 << 2
      word(delay);
      byte(0x00);
      byte(0x00);
      // Image Descriptor
      byte(0x2c);
      word(0); word(0); word(width); word(height);
      byte(0x00); // no local table, not interlaced
      // Compressed data: min code size 8, sub-blocks of <=255 bytes
      byte(8);
      var compressed = [];
      lzwEncode(frame.indices, 8, compressed);
      for (var i = 0; i < compressed.length; i += 255) {
        var chunk = compressed.slice(i, Math.min(i + 255, compressed.length));
        byte(chunk.length);
        for (var c = 0; c < chunk.length; c++) byte(chunk[c]);
      }
      byte(0x00); // block terminator
    });

    byte(0x3b); // trailer
    return new Uint8Array(bytes);
  }

  var GifEncoder = {
    encode: encodeGIF,
    buildPalette: buildPalette,
    quantizeFrame: quantizeFrame,
    pixelIndex: pixelIndex
  };

  /* ------------------------------------------------------------------ */
  /* GifPhoto (browser only): source image → animated loop               */
  /* ------------------------------------------------------------------ */

  function loadDrawable(src, crossOrigin) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      if (crossOrigin) img.crossOrigin = 'anonymous';
      var timer = setTimeout(function () { reject(new Error('Image load timed out')); }, 12000);
      img.onload = function () {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = function () {
        clearTimeout(timer);
        reject(new Error('Could not load image'));
      };
      img.src = src;
    });
  }

  // Renders one frame of the zoom loop into a square canvas.
  function drawFrame(ctx, img, size, phase) {
    var zoom = 1.04 + 0.075 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2)); // 1.04 → 1.115 → 1.04
    ctx.save();
    ctx.clearRect(0, 0, size, size);
    // white background → transparent pixels composite to white (GIF-safe)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    // circular window
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();
    // center-square crop of the source
    var sw = Math.min(img.naturalWidth, img.naturalHeight);
    var sx = (img.naturalWidth - sw) / 2;
    var sy = (img.naturalHeight - sw) / 2;
    var dw = size * zoom;
    ctx.drawImage(img, sx, sy, sw, sw, (size - dw) / 2, (size - dw) / 2, dw, dw);
    ctx.restore();
  }

  // sourceImg: HTMLImageElement (fully loaded, untainted) or data URL.
  // Returns a Promise<Blob: image/gif>.
  function animatePhoto(source, opts) {
    opts = opts || {};
    var size = opts.size || 144;
    var frameCount = opts.frames || 12;
    var delayCs = Math.round((opts.frameMs || 80) / 10);

    var prep = typeof source === 'string'
      ? loadDrawable(source, source.indexOf('data:') !== 0)
      : Promise.resolve(source);

    return prep.then(function (img) {
      var canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      var palette = buildPalette();
      var frames = [];
      for (var f = 0; f < frameCount; f++) {
        drawFrame(ctx, img, size, f / frameCount);
        var data = ctx.getImageData(0, 0, size, size).data;
        frames.push({ indices: quantizeFrame(data), delayCs: delayCs });
      }
      var bytes = encodeGIF(size, size, frames, { palette: palette, loop: 0 });
      return new Blob([bytes], { type: 'image/gif' });
    });
  }

  var GifPhoto = typeof document === 'undefined'
    ? null
    : { animate: animatePhoto, loadDrawable: loadDrawable };

  return { GifEncoder: GifEncoder, GifPhoto: GifPhoto };
});
