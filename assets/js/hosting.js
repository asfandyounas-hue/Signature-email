/*!
 * Signet — asset hosting & discovery.
 *
 * Hosting.uploadImage: one-click anonymous upload to free image hosts with
 * automatic fallback (no account, no API key). The returned public https URL
 * is what makes images stick after pasting into Gmail.
 *
 * Hosting.fetchCompanyLogo: fetch a company's homepage, sniff the likeliest
 * logo candidates (apple-touch-icon, og:logo, JSON-LD, <img> with "logo"),
 * verify they load, and return the first good one.
 *
 * Pure helpers are exported for Node tests; network calls are browser-only.
 */
(function (root, factory) {
  var lib = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = lib;
  } else {
    root.Hosting = lib;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CORS_RAW = function (url) {
    return 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url);
  };

  /* ---------------- shared tiny utils ---------------- */

  function normalizeUrl(input) {
    var s = (input || '').toString().trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    return 'https://' + s.replace(/^\/+/, '');
  }

  function fetchWithTimeout(url, opts, timeoutMs) {
    opts = opts || {};
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, timeoutMs || 20000);
    if (controller) opts.signal = controller.signal;
    return fetch(url, opts).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status + ' from ' + url);
      return res;
    }, function (err) {
      clearTimeout(timer);
      if (err && err.name === 'AbortError') throw new Error('Timed out: ' + url);
      throw err;
    });
  }

  /* ---------------- upload providers ---------------- */

  var PROVIDERS = [
    {
      name: 'catbox.moe',
      upload: function (blob, filename) {
        var fd = new FormData();
        fd.append('reqtype', 'fileupload');
        fd.append('fileToUpload', blob, filename);
        return fetchWithTimeout('https://catbox.moe/user/api.php', { method: 'POST', body: fd }, 30000)
          .then(function (res) { return res.text(); })
          .then(function (text) {
            var url = (text || '').trim();
            if (!/^https:\/\/files\.catbox\.moe\//.test(url)) throw new Error('Unexpected catbox response');
            return url;
          });
      }
    },
    {
      name: '0x0.st',
      upload: function (blob, filename) {
        var fd = new FormData();
        fd.append('file', blob, filename);
        return fetchWithTimeout('https://0x0.st', { method: 'POST', body: fd }, 30000)
          .then(function (res) { return res.text(); })
          .then(function (text) {
            var url = (text || '').trim().split('\n').pop();
            if (!/^https:\/\/0x0\.st\//.test(url)) throw new Error('Unexpected 0x0.st response');
            return url;
          });
      }
    }
  ];

  // Tries each host in order; resolves with the first public URL.
  function uploadImage(blob, filename) {
    if (typeof fetch === 'undefined' || typeof FormData === 'undefined') {
      return Promise.reject(new Error('Uploads are not supported in this environment'));
    }
    var errors = [];
    var attempt = function (i) {
      if (i >= PROVIDERS.length) {
        throw new Error('All image hosts failed (' + errors.join('; ') + ')');
      }
      return PROVIDERS[i].upload(blob, filename).catch(function (err) {
        errors.push(PROVIDERS[i].name + ': ' + err.message);
        return attempt(i + 1);
      });
    };
    return attempt(0);
  }

  /* ---------------- logo discovery ---------------- */

  // Parse raw homepage HTML (string) and rank logo candidates. Pure & testable.
  function logoCandidates(html, pageUrl) {
    var base = pageUrl || '';
    var found = []; // {url, score}

    function add(rawUrl, score) {
      if (!rawUrl) return;
      rawUrl = rawUrl.trim();
      if (!rawUrl || /^data:|^javascript:/i.test(rawUrl)) return;
      var abs;
      try { abs = new URL(rawUrl, base).href; } catch (e) { return; }
      if (!/^https?:\/\//i.test(abs)) return;
      for (var i = 0; i < found.length; i++) {
        if (found[i].url === abs) { found[i].score = Math.max(found[i].score, score); return; }
      }
      found.push({ url: abs, score: score });
    }

    function attr(tag, name) {
      var m = tag.match(new RegExp(name + '\\s*=\\s*["\']([^"\']+)["\']', 'i'));
      return m ? m[1] : null;
    }

    // 1) <link rel> icons — apple-touch-icon usually largest & square
    var links = html.match(/<link[^>]*>/gi) || [];
    links.forEach(function (tag) {
      var rel = (attr(tag, 'rel') || '').toLowerCase();
      var href = attr(tag, 'href');
      if (!href) return;
      if (/apple-touch-icon/.test(rel)) add(href, 90);
      else if (/mask-icon/.test(rel)) return; // svg safari pin — not usable as <img>
      else if (/(^|\s)(shortcut\s+)?icon(\s|$)/.test(rel)) {
        var sizes = attr(tag, 'sizes');
        var score = 40;
        if (sizes) {
          var max = 0;
          sizes.split(/\s+/).forEach(function (s) {
            var n = parseInt(s.split('x')[0], 10);
            if (n > max) max = n;
          });
          score = 42 + Math.min(max, 512) / 16; // 192px → 54
          if (/svg/i.test(href)) score = 55;   // crisp svg favicons are great
        }
        add(href, score);
      }
    });

    // 2) meta og:logo / twitter:logo
    (html.match(/<meta[^>]*>/gi) || []).forEach(function (tag) {
      var key = (attr(tag, 'property') || attr(tag, 'name') || '').toLowerCase();
      var content = attr(tag, 'content');
      if (!content) return;
      if (key === 'og:logo' || key === 'twitter:logo' || key === 'logo') add(content, 88);
    });

    // 3) JSON-LD "logo": "…"
    (html.match(/"logo"\s*:\s*"([^"]{4,300})"/gi) || []).forEach(function (m) {
      add(m.replace(/^"logo"\s*:\s*"/i, '').replace(/"$/, ''), 80);
    });

    // 4) <img> that smells like a logo (class/id/alt/src contains "logo")
    (html.match(/<img[^>]*>/gi) || []).forEach(function (tag) {
      var src = attr(tag, 'src');
      if (!src) return;
      if (/logo/i.test(tag)) add(src, /logo/i.test(src) ? 70 : 58);
    });

    return found
      .sort(function (a, b) { return b.score - a.score; })
      .map(function (f) { return f.url; });
  }

  // Google favicon service — decent-res, always-on last resort.
  function faviconFallback(siteUrl) {
    var host;
    try { host = new URL(normalizeUrl(siteUrl)).hostname; } catch (e) { return null; }
    return 'https://www.google.com/s2/favicons?sz=128&domain=' + encodeURIComponent(host);
  }

  // Browser-only: does this image URL actually load decently?
  function testImage(url, minSize, timeoutMs) {
    return new Promise(function (resolve) {
      var img = new Image();
      var done = function (ok) { clearTimeout(timer); resolve(ok ? url : null); };
      var timer = setTimeout(function () { done(false); }, timeoutMs || 6000);
      img.onload = function () {
        var big = Math.max(img.naturalWidth || 0, img.naturalHeight || 0);
        done(big >= (minSize || 32));
      };
      img.onerror = function () { done(false); };
      img.src = url;
    });
  }

  // Full flow: fetch homepage → rank candidates → first one that loads wins.
  function fetchCompanyLogo(siteUrl, onProgress) {
    if (typeof fetch === 'undefined' || typeof Image === 'undefined') {
      return Promise.reject(new Error('Logo fetch is not supported in this environment'));
    }
    var page = normalizeUrl(siteUrl);
    if (!page) return Promise.reject(new Error('Enter a company website first'));

    var candidatesFromHtml = fetchWithTimeout(CORS_RAW(page), {}, 18000)
      .then(function (res) { return res.text(); })
      .then(function (html) { return logoCandidates(html, page); })
      .catch(function () { return []; }); // proxy down → head straight to fallback

    return candidatesFromHtml.then(function (candidates) {
      var fb = faviconFallback(page);
      if (fb) candidates.push(fb);
      var tryNext = function (i) {
        if (i >= candidates.length) throw new Error('No usable logo found on ' + page);
        if (onProgress) onProgress(i, candidates.length);
        return testImage(candidates[i], 32, 6000).then(function (ok) {
          return ok ? ok : tryNext(i + 1);
        });
      };
      return tryNext(0);
    });
  }

  return {
    uploadImage: uploadImage,
    fetchCompanyLogo: fetchCompanyLogo,
    logoCandidates: logoCandidates,
    faviconFallback: faviconFallback,
    normalizeUrl: normalizeUrl,
    PROVIDERS: PROVIDERS
  };
});
