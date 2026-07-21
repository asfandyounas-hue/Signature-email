/* Signet editor — state, live preview, exports, install guides, bulk tool. */
(function () {
  'use strict';

  var S = window.Signatures;
  var LS_KEY = 'signet.state.v1';

  /* ---------------- state ---------------- */

  function freshState() {
    return {
      data: JSON.parse(JSON.stringify(S.DEFAULT_DATA)),
      design: JSON.parse(JSON.stringify(S.DEFAULT_DESIGN)),
      ui: { tab: 'details' }
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.data) return null;
      return parsed;
    } catch (e) { return null; }
  }

  var state = loadState() || freshState();
  // deep-fill anything missing (old saves, partial data)
  var base = freshState();
  state.data = Object.assign({}, base.data, state.data);
  state.data.socials = Object.assign({}, base.data.socials, state.data.socials || {});
  state.data.cta = Object.assign({}, base.data.cta, state.data.cta || {});
  state.design = Object.assign({}, base.design, state.design || {});
  if (!S.TEMPLATES.some(function (t) { return t.id === state.data.template; })) state.data.template = 'classic';

  // ?template=modern → preselect a template; ?preset=vc-scout → apply a role preset
  var params = null;
  try {
    params = new URLSearchParams(location.search);
    var q = params.get('template');
    if (q && S.TEMPLATES.some(function (t) { return t.id === q; })) {
      state.data.template = q;
      if (!loadState()) state.data = templateAwareDefaults(S.sampleData(0, q));
    }
  } catch (e) { /* ignore */ }

  function templateAwareDefaults(d) {
    var clean = JSON.parse(JSON.stringify(S.DEFAULT_DATA));
    return Object.assign(clean, d);
  }

  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ data: state.data, design: state.design })); } catch (e) { /* full/blocked */ }
  }

  /* ---------------- dom helpers ---------------- */

  function $(sel, rootEl) { return (rootEl || document).querySelector(sel); }
  function $all(sel, rootEl) { return Array.prototype.slice.call((rootEl || document).querySelectorAll(sel)); }

  function escAttr(s) { return S.esc(s); }

  function toast(msg, kind) {
    var el = $('#toast');
    el.textContent = msg;
    el.className = 'toast show ' + (kind || 'ok');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.className = 'toast'; }, 2600);
  }

  // Disable a button while an async job runs; job receives a restore callback.
  function busy(btn, label, job) {
    var old = btn.textContent;
    btn.disabled = true;
    btn.classList.add('busy');
    btn.textContent = label;
    var restored = false;
    var restore = function () {
      if (restored) return;
      restored = true;
      btn.disabled = false;
      btn.classList.remove('busy');
      btn.textContent = old;
    };
    try { job(restore); } catch (e) { restore(); toast('Something went wrong', 'warn'); }
  }

  /* ---------------- preview rendering ---------------- */

  function currentHtml() {
    return S.buildSignature(state.data, state.design);
  }

  var renderPending = false;
  function render() {
    if (renderPending) return;
    renderPending = true;
    requestAnimationFrame(function () {
      renderPending = false;
      var html = currentHtml();
      $('#sigPreview').innerHTML = html;
      $('#htmlSource').value = beautify(html);
      $('#charCount').textContent = html.length.toLocaleString() + ' chars';
      var logoWrap = $('#logoPreviewWrap');
      if (logoWrap) {
        var hasLogo = !!(state.data.logo && String(state.data.logo).trim());
        logoWrap.hidden = !hasLogo;
        if (hasLogo && $('#logoPreview').src !== state.data.logo) $('#logoPreview').src = state.data.logo;
      }
      renderTemplateCards();
      save();
    });
  }

  function beautify(html) {
    // light, safe formatting for the source view only (export stays untouched)
    return html
      .replace(/></g, '>\n<')
      .replace(/\n\s*\n/g, '\n');
  }

  /* ---------------- form binding ---------------- */

  var DETAIL_FIELDS = ['name', 'title', 'company', 'email', 'phone', 'mobile', 'website', 'address', 'photo', 'logo'];

  // Social inputs are generated from the NETWORKS list so they never desync.
  function buildSocialFields() {
    var wrap = $('#socialFields');
    wrap.innerHTML = '';
    S.NETWORKS.forEach(function (n) {
      var field = document.createElement('div');
      field.className = 'field';
      field.innerHTML = '<label for="s_' + n.key + '">' + S.esc(n.label) + '</label>' +
        '<input id="s_' + n.key + '" type="text" autocomplete="off" spellcheck="false">';
      wrap.appendChild(field);
      field.querySelector('input').placeholder = n.placeholder;
    });
  }

  function bindSocialFields() {
    S.NETWORKS.forEach(function (n) {
      var input = $('#s_' + n.key);
      input.value = state.data.socials[n.key] || '';
      input.addEventListener('input', function () {
        state.data.socials[n.key] = input.value;
        render();
      });
    });
  }

  /* -------- role presets -------- */

  function buildPresetSelect() {
    var sel = $('#rolePreset');
    S.ROLE_PRESETS.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.label;
      sel.appendChild(o);
    });
    sel.value = 'custom';
    sel.addEventListener('change', function () {
      applyRolePreset(sel.value);
      sel.blur();
    });
  }

  function applyRolePreset(id) {
    var preset = S.rolePreset(id);
    if (!preset || !preset.data) return;
    var p = preset.data;
    var keep = {
      name: state.data.name, email: state.data.email,
      phone: state.data.phone, mobile: state.data.mobile,
      address: state.data.address, photo: state.data.photo, logo: state.data.logo
    };
    var blankSocials = {};
    S.NETWORKS.forEach(function (n) { blankSocials[n.key] = ''; });

    state.data.title = p.title || '';
    state.data.company = p.company || '';
    state.data.website = p.website || '';
    state.data.socials = Object.assign(blankSocials, p.socials || {});
    state.data.cta = Object.assign({ enabled: true, text: '', label: '', url: '' }, p.cta || {});
    state.data.disclaimer = p.disclaimer || '';
    if (preset.template) state.data.template = preset.template;
    Object.keys(keep).forEach(function (k) {
      if (keep[k] !== undefined) state.data[k] = keep[k];
    });

    refillForm();
    toast('Preset applied: ' + preset.label.replace(/\s*—\s*/g, ' — '), 'ok');
  }

  function bindInputs() {
    DETAIL_FIELDS.forEach(function (f) {
      var input = $('#f_' + f);
      if (!input) return;
      input.value = state.data[f] || '';
      input.addEventListener('input', function () {
        state.data[f] = input.value;
        render();
      });
    });

    bindSocialFields();

    // design controls
    var accent = $('#d_accent');
    accent.value = state.design.accent;
    accent.addEventListener('input', function () { state.design.accent = accent.value; syncSwatches(); render(); });

    var acctText = $('#d_accentHex');
    acctText.value = state.design.accent;
    acctText.addEventListener('input', function () {
      if (/^#[0-9a-fA-F]{6}$/.test(acctText.value.trim())) {
        state.design.accent = acctText.value.trim();
        accent.value = state.design.accent;
        syncSwatches(); render();
      }
    });

    buildSwatches();

    var font = $('#d_font');
    S.FONTS.forEach(function (f) {
      var o = document.createElement('option');
      o.value = f.id; o.textContent = f.label;
      font.appendChild(o);
    });
    font.value = state.design.font;
    font.addEventListener('change', function () { state.design.font = font.value; render(); });

    var size = $('#d_size');
    S.SIZES.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s.id; o.textContent = s.label;
      size.appendChild(o);
    });
    size.value = state.design.size;
    size.addEventListener('change', function () { state.design.size = size.value; render(); });

    bindSegment('#seg_shape', function (v) { state.design.photoShape = v; render(); }, state.design.photoShape);
    bindSegment('#seg_social', function (v) { state.design.socialStyle = v; render(); }, state.design.socialStyle);

    bindToggle('#t_photo', state.design.showPhoto, function (v) { state.design.showPhoto = v; render(); });
    bindToggle('#t_verified', state.design.verified, function (v) { state.design.verified = v; render(); });
    bindToggle('#t_cta', !!state.data.cta.enabled, function (v) { state.data.cta.enabled = v; render(); });

    var photoSize = $('#d_photoSize');
    photoSize.value = state.design.photoSize;
    $('#photoSizeVal').textContent = state.design.photoSize + 'px';
    photoSize.addEventListener('input', function () {
      state.design.photoSize = parseInt(photoSize.value, 10);
      $('#photoSizeVal').textContent = photoSize.value + 'px';
      render();
    });

    ['f_ctaText', 'f_ctaLabel', 'f_ctaUrl'].forEach(function (id) {
      var el = $('#' + id);
      var key = id.replace('f_', '').toLowerCase(); // ctatext, ctalabel, ctaurl
      var map = { ctatext: 'text', ctalabel: 'label', ctaurl: 'url' };
      el.value = state.data.cta[map[key]] || '';
      el.addEventListener('input', function () { state.data.cta[map[key]] = el.value; render(); });
    });

    var disc = $('#f_disclaimer');
    disc.value = state.data.disclaimer || '';
    disc.addEventListener('input', function () { state.data.disclaimer = disc.value; render(); });

    // -------- photo: upload & host, animate, monogram --------

    $('#photoUpload').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      e.target.value = '';
      var status = $('#photoStatus');
      status.className = 'status-line working';
      status.textContent = 'Hosting ' + file.name + '…';
      Hosting.uploadImage(file, file.name || 'photo.png').then(function (url) {
        state.data.photo = url;
        $('#f_photo').value = url;
        status.className = 'status-line ok';
        status.textContent = 'Hosted publicly — Gmail keeps this image after pasting ✓';
        toast('Photo hosted at a Gmail-safe URL', 'ok');
        render();
      }).catch(function () {
        // hosts unreachable (offline?) → keep the image inline and say so
        var reader = new FileReader();
        reader.onload = function () {
          state.data.photo = reader.result;
          $('#f_photo').value = reader.result.slice(0, 117) + '…';
          status.className = 'status-line warn';
          status.textContent = 'Image hosts unreachable — photo kept inline. Gmail may strip it on paste; re-try “Upload & host” when online.';
          toast('Host upload failed — photo kept inline', 'warn');
          render();
        };
        reader.readAsDataURL(file);
      });
    });

    $('#btnAnimate').addEventListener('click', function () {
      if (!window.GifTools || !GifTools.GifPhoto) {
        toast('Animation is unavailable in this browser', 'warn');
        return;
      }
      var btn = this;
      var status = $('#photoStatus');
      busy(btn, 'Rendering…', function (restore) {
        status.className = 'status-line working';
        status.textContent = 'Rendering animation frames…';
        var finish = function (photoUrl, hosted) {
          state.data.photo = photoUrl;
          $('#f_photo').value = photoUrl.length > 120 ? photoUrl.slice(0, 117) + '…' : photoUrl;
          status.className = 'status-line' + (hosted ? ' ok' : ' warn');
          status.textContent = hosted
            ? 'Animated GIF hosted — it plays in Gmail; Outlook desktop shows the first frame ✓'
            : 'Animated, but kept inline (hosts unreachable). Gmail may strip it — re-try with “Upload & host”.';
          toast(hosted ? 'Animated GIF applied ✓' : 'Animated (inline fallback)', hosted ? 'ok' : 'warn');
          render();
          restore();
        };
        GifTools.GifPhoto.animate(state.data.photo || S.monogramDataURL(state.data.name, state.design.accent, 240))
          .then(function (gifBlob) {
            status.textContent = 'Hosting animated GIF…';
            return Hosting.uploadImage(gifBlob, 'animated-photo.gif')
              .then(function (url) { finish(url, true); })
              .catch(function () {
                var fr = new FileReader();
                fr.onload = function () { finish(fr.result, false); };
                fr.readAsDataURL(gifBlob);
              });
          })
          .catch(function () {
            status.className = 'status-line warn';
            status.textContent = 'Could not animate this image (host blocks canvas access). Re-add it via “Upload & host”, then animate.';
            toast('Animation blocked — re-upload the photo, then animate', 'warn');
            restore();
          });
      });
    });

    $('#btnMonogram').addEventListener('click', function () {
      var url = S.monogramDataURL(state.data.name, state.design.accent, 240);
      state.data.photo = url;
      $('#f_photo').value = url.slice(0, 117) + '…';
      var status = $('#photoStatus');
      status.className = 'status-line';
      status.textContent = 'Monogram avatar — inline. Use “Animate” to bring it to life, or host it for Gmail.';
      toast('Monogram avatar generated', 'ok');
      render();
    });

    // -------- logo: fetch from website, upload gif --------

    $('#btnFetchLogo').addEventListener('click', function () {
      var btn = this;
      var status = $('#logoStatus');
      busy(btn, 'Scanning…', function (restore) {
        status.className = 'status-line working';
        status.textContent = 'Scanning ' + (state.data.website || 'your website') + ' for a logo…';
        Hosting.fetchCompanyLogo(state.data.website).then(function (url) {
          state.data.logo = url;
          $('#f_logo').value = url;
          status.className = 'status-line ok';
          status.textContent = 'Logo found ✓ — switch to the Corporate template to feature it.';
          toast('Logo pulled from your website ✓', 'ok');
          render();
          restore();
        }).catch(function (err) {
          status.className = 'status-line warn';
          status.textContent = err.message + '. Try pasting a logo URL or uploading one instead.';
          toast('Couldn’t sniff out a logo on that site', 'warn');
          restore();
        });
      });
    });

    $('#logoUpload').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      e.target.value = '';
      var status = $('#logoStatus');
      status.className = 'status-line working';
      status.textContent = 'Hosting ' + file.name + '…';
      Hosting.uploadImage(file, file.name || 'logo.png').then(function (url) {
        state.data.logo = url;
        $('#f_logo').value = url;
        status.className = 'status-line ok';
        status.textContent = (/\.gif(\?|#|$)/i.test(url) || file.type === 'image/gif')
          ? 'GIF logo hosted — it animates in Gmail ✓'
          : 'Logo hosted — Gmail keeps this image after pasting ✓';
        toast('Logo hosted ✓', 'ok');
        render();
      }).catch(function (err) {
        status.className = 'status-line warn';
        status.textContent = err.message + ' — paste a hosted URL instead.';
        toast('Logo upload failed', 'warn');
      });
    });
  }

  function buildSwatches() {
    var wrap = $('#swatches');
    wrap.innerHTML = '';
    S.ACCENT_PRESETS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch' + (state.design.accent.toLowerCase() === c.toLowerCase() ? ' active' : '');
      b.style.background = c;
      b.title = c;
      b.addEventListener('click', function () {
        state.design.accent = c;
        $('#d_accent').value = c;
        $('#d_accentHex').value = c;
        syncSwatches();
        render();
      });
      wrap.appendChild(b);
    });
  }

  function syncSwatches() {
    $all('.swatch').forEach(function (b) {
      b.classList.toggle('active', b.title.toLowerCase() === state.design.accent.toLowerCase());
    });
  }

  function bindSegment(sel, cb, current) {
    var seg = $(sel);
    $all('button', seg).forEach(function (b) {
      b.classList.toggle('active', b.dataset.value === current);
      b.addEventListener('click', function () {
        $all('button', seg).forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        cb(b.dataset.value);
      });
    });
  }

  function bindToggle(sel, current, cb) {
    var el = $(sel);
    el.setAttribute('aria-pressed', current ? 'true' : 'false');
    el.classList.toggle('on', current);
    el.addEventListener('click', function () {
      var on = el.getAttribute('aria-pressed') !== 'true';
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
      el.classList.toggle('on', on);
      cb(on);
    });
  }

  /* ---------------- tabs ---------------- */

  function initTabs() {
    $all('.panel-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        $all('.panel-tab').forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        $all('.tab-page').forEach(function (p) { p.classList.remove('active'); });
        $('#tab_' + tab.dataset.tab).classList.add('active');
      });
    });
  }

  /* ---------------- template picker ---------------- */

  function templatePreviewHtml(t) {
    var d = S.sampleData(t.id === 'banner' ? 1 : 0, t.id);
    if (!trimStatePhoto(d)) d.photo = S.monogramDataURL(d.name, state.design.accent, 200);
    var g = Object.assign({}, state.design, { photoSize: 56 });
    return S.buildSignature(d, g);
  }

  function trimStatePhoto(d) { return d.photo && d.photo.length; }

  function renderTemplateCards() {
    var wrap = $('#templateGrid');
    var thumbnails = {};
    S.TEMPLATES.forEach(function (t) { thumbnails[t.id] = templatePreviewHtml(t); });
    $all('.tpl-card', wrap).forEach(function (card) {
      var t = card.dataset.template;
      var target = $('.tpl-preview', card);
      var key = t + '|' + state.design.accent + '|' + state.design.photoShape;
      if (target && target.dataset.filled !== key) {
        target.innerHTML = thumbnails[t];
        target.dataset.filled = key;
      }
      card.classList.toggle('active', state.data.template === t);
    });
  }

  function initTemplateGrid() {
    var wrap = $('#templateGrid');
    wrap.innerHTML = '';
    S.TEMPLATES.forEach(function (t) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'tpl-card';
      card.dataset.template = t.id;
      card.innerHTML =
        '<span class="tpl-preview-frame"><span class="tpl-preview"></span></span>' +
        '<span class="tpl-meta"><strong>' + S.esc(t.name) + '</strong><small>' + S.esc(t.blurb) + '</small></span>';
      card.addEventListener('click', function () {
        state.data.template = t.id;
        toast('Template: ' + t.name, 'ok');
        render();
      });
      wrap.appendChild(card);
    });
  }

  /* ---------------- exports ---------------- */

  function plainText() { return S.buildPlainText(state.data); }

  function copyRich() {
    var html = currentHtml();
    var done = function () { toast('Signature copied — paste it into your email client', 'ok'); };
    if (navigator.clipboard && window.ClipboardItem) {
      var item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plainText()], { type: 'text/plain' })
      });
      navigator.clipboard.write([item]).then(done, function () { fallbackRichCopy(html, done); });
    } else {
      fallbackRichCopy(html, done);
    }
  }

  function fallbackRichCopy(html, done) {
    var holder = document.createElement('div');
    holder.contentEditable = 'true';
    holder.style.position = 'fixed';
    holder.style.left = '-9999px';
    holder.innerHTML = html;
    document.body.appendChild(holder);
    var range = document.createRange();
    range.selectNodeContents(holder);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    try {
      document.execCommand('copy');
      done();
    } catch (e) {
      toast('Copy failed — use “Copy HTML” instead', 'warn');
    }
    sel.removeAllRanges();
    document.body.removeChild(holder);
  }

  function copyHtml() {
    var html = currentHtml();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(html).then(function () { toast('HTML source copied', 'ok'); });
    } else {
      var ta = $('#htmlSource');
      ta.select();
      document.execCommand('copy');
      toast('HTML source copied', 'ok');
    }
  }

  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/html' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 150);
  }

  function downloadSignature() {
    var safe = (state.data.name || 'signature').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    download('signet-' + (safe || 'signature') + '.html', wrapAsDocument(currentHtml()));
    toast('HTML file downloaded', 'ok');
  }

  function wrapAsDocument(inner) {
    return '<!doctype html>\n<html><head><meta charset="utf-8"><title>Signet signature</title></head>\n' +
      '<body style="margin:0;padding:24px;background:#ffffff;">\n' + inner + '\n</body></html>';
  }

  function sendTest() {
    var subject = encodeURIComponent('Signature test — ' + (state.data.name || ''));
    var body = encodeURIComponent('Hi,\n\nTesting my new signature below.\n\n' + plainText());
    location.href = 'mailto:?subject=' + subject + '&body=' + body;
  }

  /* ---------------- guides modal ---------------- */

  function initGuides() {
    var modal = $('#guidesModal');
    $('#btnGuides').addEventListener('click', function () { modal.classList.add('open'); });
    $all('[data-close]', modal).forEach(function (el) {
      el.addEventListener('click', function () { modal.classList.remove('open'); });
    });
    $all('.guide-tab', modal).forEach(function (tab) {
      tab.addEventListener('click', function () {
        $all('.guide-tab', modal).forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        $all('.guide-page', modal).forEach(function (p) { p.classList.remove('active'); });
        $('#guide_' + tab.dataset.guide).classList.add('active');
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        modal.classList.remove('open');
        $('#bulkModal').classList.remove('open');
      }
    });
  }

  /* ---------------- bulk / team tool ---------------- */

  function parseCsv(text) {
    var rows = [];
    var lines = text.split(/\r?\n/);
    lines.forEach(function (line) {
      if (!line.trim()) return;
      var cells = [];
      var cur = '', inQ = false;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = !inQ;
        } else if (ch === ',' && !inQ) {
          cells.push(cur); cur = '';
        } else cur += ch;
      }
      cells.push(cur);
      rows.push(cells.map(function (c) { return c.trim(); }));
    });
    return rows;
  }

  function bulkRowsToData(rows) {
    // expected: name,title,company,email,phone,website
    return rows.map(function (r) {
      var d = JSON.parse(JSON.stringify(state.data));
      d.name = r[0] || '';
      d.title = r[1] || '';
      d.company = r[2] !== undefined && r[2] !== '' ? r[2] : state.data.company;
      d.email = r[3] || '';
      d.phone = r[4] !== undefined && r[4] !== '' ? r[4] : '';
      d.website = r[5] !== undefined && r[5] !== '' ? r[5] : state.data.website;
      d.photo = ''; // per-person photos must be hosted; leave initials
      return d;
    }).filter(function (d) { return d.name; });
  }

  function initBulk() {
    var modal = $('#bulkModal');
    $('#btnBulk').addEventListener('click', function () { modal.classList.add('open'); });
    $all('[data-close]', modal).forEach(function (el) {
      el.addEventListener('click', function () { modal.classList.remove('open'); });
    });

    $('#btnBulkSample').addEventListener('click', function () {
      $('#bulkCsv').value = [
        'Jordan Blake,Account Executive,Northbeam Studio,jordan@northbeam.io,+1 415 555 0110,https://northbeam.io',
        'Rita Kapoor,Customer Success Lead,Northbeam Studio,rita@northbeam.io,+1 415 555 0177,https://northbeam.io',
        'Leo Martins,Sales Director,Northbeam Studio,leo@northbeam.io,+1 415 555 0193,https://northbeam.io'
      ].join('\n');
    });

    $('#btnBulkRun').addEventListener('click', function () {
      var rows = parseCsv($('#bulkCsv').value);
      var people = bulkRowsToData(rows);
      var list = $('#bulkResults');
      list.innerHTML = '';
      if (!people.length) {
        list.innerHTML = '<p class="muted">No valid rows. Need at least a name in column 1.</p>';
        return;
      }
      var allHtml = people.map(function (d) {
        return S.buildSignature(d, state.design);
      });

      people.forEach(function (d, i) {
        var row = document.createElement('div');
        row.className = 'bulk-row';
        row.innerHTML = '<span><strong>' + S.esc(d.name) + '</strong> <small class="muted">' + S.esc(d.email || d.title || '') + '</small></span>';
        var copyBtn = document.createElement('button');
        copyBtn.className = 'btn ghost sm';
        copyBtn.textContent = 'Copy';
        copyBtn.addEventListener('click', function () {
          copyHtmlString(allHtml[i], S.buildPlainText(d));
        });
        var dlBtn = document.createElement('button');
        dlBtn.className = 'btn ghost sm';
        dlBtn.textContent = '.html';
        dlBtn.addEventListener('click', function () {
          var safe = d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          download('signet-' + safe + '.html', wrapAsDocument(allHtml[i]));
        });
        var actions = document.createElement('span');
        actions.className = 'bulk-actions';
        actions.appendChild(copyBtn);
        actions.appendChild(dlBtn);
        row.appendChild(actions);
        list.appendChild(row);
      });

      $('#btnBulkDownload').style.display = '';
      $('#btnBulkDownload').onclick = function () {
        download('signet-team-signatures.html', wrapAsDocument(allHtml.join('\n<hr style="margin:28px 0;border:none;border-top:1px solid #e5e7eb;">\n')));
        toast(people.length + ' signatures downloaded as one file', 'ok');
      };
      toast(people.length + ' signatures generated', 'ok');
    });
  }

  function copyHtmlString(html, plain) {
    if (navigator.clipboard && window.ClipboardItem) {
      navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain || html], { type: 'text/plain' })
      })]).then(function () { toast('Copied', 'ok'); });
    } else {
      fallbackRichCopy(html, function () { toast('Copied', 'ok'); });
    }
  }

  /* ---------------- misc controls ---------------- */

  function initToolbar() {
    $('#btnCopyRich').addEventListener('click', copyRich);
    $('#btnCopyHtml').addEventListener('click', copyHtml);
    $('#btnDownload').addEventListener('click', downloadSignature);
    $('#btnTest').addEventListener('click', sendTest);

    $('#btnLoadSample').addEventListener('click', function () {
      state.data = templateAwareDefaults(S.sampleData(0, state.data.template));
      state.data.photo = S.monogramDataURL(state.data.name, state.design.accent, 240);
      refillForm();
      toast('Sample persona loaded', 'ok');
    });

    $('#btnReset').addEventListener('click', function () {
      state = freshState();
      state.data.photo = S.monogramDataURL(state.data.name, state.design.accent, 240);
      refillForm();
      toast('Editor reset', 'ok');
    });

    var pv = $('#previewWrap');
    $('#btnDarkPreview').addEventListener('click', function () {
      pv.classList.toggle('dark');
      this.classList.toggle('on');
    });
  }

  function refillForm() {
    DETAIL_FIELDS.forEach(function (f) {
      var el = $('#f_' + f);
      if (el) el.value = state.data[f] && state.data[f].indexOf('data:') === 0 ? state.data[f].slice(0, 117) + '…' : (state.data[f] || '');
    });
    S.NETWORKS.forEach(function (n) { $('#s_' + n.key).value = state.data.socials[n.key] || ''; });
    $('#d_accent').value = state.design.accent;
    $('#d_accentHex').value = state.design.accent;
    $('#d_font').value = state.design.font;
    $('#d_size').value = state.design.size;
    setToggle('#t_photo', state.design.showPhoto);
    setToggle('#t_verified', state.design.verified);
    setToggle('#t_cta', !!state.data.cta.enabled);
    $('#f_ctaText').value = state.data.cta.text || '';
    $('#f_ctaLabel').value = state.data.cta.label || '';
    $('#f_ctaUrl').value = state.data.cta.url || '';
    $('#f_disclaimer').value = state.data.disclaimer || '';
    $('#d_photoSize').value = state.design.photoSize;
    $('#photoSizeVal').textContent = state.design.photoSize + 'px';
    syncSwatches();
    render();
  }

  function setToggle(sel, on) {
    var el = $(sel);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
    el.classList.toggle('on', on);
  }

  /* ---------------- boot ---------------- */

  function boot() {
    if (!state.data.photo) {
      state.data.photo = S.monogramDataURL(state.data.name, state.design.accent, 240);
    }
    buildSocialFields();
    buildPresetSelect();
    bindInputs();
    initTabs();
    initTemplateGrid();
    initToolbar();
    initGuides();
    initBulk();

    // deep link from the landing "who it's for" cards
    var pendingPreset = params && params.get('preset');
    if (pendingPreset && S.rolePreset(pendingPreset) && S.rolePreset(pendingPreset).data) {
      applyRolePreset(pendingPreset);
      $('#rolePreset').value = pendingPreset;
    }

    refillForm(); // triggers first render
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
