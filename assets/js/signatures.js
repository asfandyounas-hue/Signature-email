/*!
 * Signet — signature engine
 * Generates email-client-safe signature HTML (table layout, inline CSS only).
 * Works in the browser (window.Signatures) and in Node (module.exports) for tests.
 */
(function (root, factory) {
  var lib = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = lib;
  } else {
    root.Signatures = lib;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Constants                                                           */
  /* ------------------------------------------------------------------ */

  var FONTS = [
    { id: 'arial',     label: 'Arial',        stack: 'Arial, Helvetica, sans-serif' },
    { id: 'georgia',   label: 'Georgia',      stack: "Georgia, 'Times New Roman', serif" },
    { id: 'tahoma',    label: 'Tahoma',       stack: 'Tahoma, Geneva, sans-serif' },
    { id: 'verdana',   label: 'Verdana',      stack: 'Verdana, Geneva, sans-serif' },
    { id: 'trebuchet', label: 'Trebuchet MS', stack: "'Trebuchet MS', 'Segoe UI', sans-serif" }
  ];

  var SIZES = [
    { id: 's', label: 'Small',  base: 13 },
    { id: 'm', label: 'Medium', base: 14 },
    { id: 'l', label: 'Large',  base: 15 }
  ];

  var NETWORKS = [
    { key: 'website',   label: 'Website',   badge: 'W',  brand: '#334155', placeholder: 'https://yourcompany.com' },
    { key: 'linkedin',  label: 'LinkedIn',  badge: 'in', brand: '#0a66c2', placeholder: 'https://linkedin.com/in/you' },
    { key: 'x',         label: 'X (Twitter)', badge: 'X', brand: '#0f1419', placeholder: 'https://x.com/you' },
    { key: 'telegram',  label: 'Telegram',  badge: 'TG', brand: '#2aabee', placeholder: '@handle or https://t.me/handle' },
    { key: 'discord',   label: 'Discord',   badge: 'DC', brand: '#5865f2', placeholder: 'https://discord.gg/your-server' },
    { key: 'instagram', label: 'Instagram', badge: 'IG', brand: '#c13584', placeholder: 'https://instagram.com/you' },
    { key: 'facebook',  label: 'Facebook',  badge: 'f',  brand: '#1877f2', placeholder: 'https://facebook.com/you' },
    { key: 'youtube',   label: 'YouTube',   badge: 'YT', brand: '#ff0000', placeholder: 'https://youtube.com/@you' },
    { key: 'github',    label: 'GitHub',    badge: 'GH', brand: '#24292e', placeholder: 'https://github.com/you' },
    { key: 'tiktok',    label: 'TikTok',    badge: 'TT', brand: '#111111', placeholder: 'https://tiktok.com/@you' },
    { key: 'substack',  label: 'Substack',  badge: 'ST', brand: '#ff6719', placeholder: 'you.substack.com' },
    { key: 'calendly',  label: 'Calendly',  badge: 'CL', brand: '#006bff', placeholder: 'https://calendly.com/you/intro' },
    { key: 'whatsapp',  label: 'WhatsApp',  badge: 'WA', brand: '#25d366', placeholder: '+1 555 000 1234' }
  ];

  var TEMPLATES = [
    { id: 'classic',   name: 'Classic',    blurb: 'Photo left, accent divider, contact stack. The all-rounder.' },
    { id: 'stacked',   name: 'Centered',   blurb: 'Center-aligned avatar and details. Friendly and modern.' },
    { id: 'minimal',   name: 'Minimal',    blurb: 'Text-only, zero images. Invisible to spam filters.' },
    { id: 'modern',    name: 'Modern',     blurb: 'Bold accent card, big type, chip socials. Made to be noticed.' },
    { id: 'banner',    name: 'Promoter',   blurb: 'Compact layout plus a call-to-action banner that converts.' },
    { id: 'corporate', name: 'Corporate',  blurb: 'Logo-first layout with legal disclaimer. Built for teams.' }
  ];

  var DEFAULT_DATA = {
    template: 'classic',
    name: 'Ava Chen',
    title: 'Head of Growth',
    company: 'Northbeam Studio',
    email: 'ava@northbeam.io',
    phone: '+1 415 555 0132',
    mobile: '',
    website: 'https://northbeam.io',
    address: 'San Francisco, CA',
    photo: '',
    logo: '',
    socials: {
      website: 'https://northbeam.io',
      linkedin: 'https://linkedin.com/in/avachen',
      x: 'https://x.com/avachen',
      telegram: '', discord: '', instagram: '', facebook: '', youtube: '',
      github: '', tiktok: '', substack: '', calendly: '', whatsapp: ''
    },
    cta: { enabled: true, text: 'See how we 3x reply rates', label: 'Book a demo', url: 'https://northbeam.io/demo' },
    disclaimer: ''
  };

  var DEFAULT_DESIGN = {
    accent: '#6d5cff',
    text: '#1f2430',
    muted: '#6a7280',
    font: 'arial',
    size: 'm',
    photoShape: 'circle',
    photoSize: 84,
    showPhoto: true,
    socialStyle: 'accent', // 'accent' | 'brand' | 'outline'
    verified: true
  };

  var ACCENT_PRESETS = [
    '#6d5cff', '#2563eb', '#0ea5e9', '#14b8a6', '#16a34a',
    '#f59e0b', '#ef4444', '#ec4899', '#111827', '#7c3aed'
  ];

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function trim(str) { return (str || '').toString().replace(/^\s+|\s+$/g, ''); }

  function ensureProtocol(url) {
    url = trim(url);
    if (!url) return '';
    if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
    return 'https://' + url;
  }

  function telHref(num) {
    var clean = trim(num).replace(/[^\d+]/g, '');
    return 'tel:' + clean;
  }

  // Per-network href normalization — be forgiving about what users paste.
  function networkHref(network, raw) {
    raw = trim(raw);
    if (!raw) return '';
    switch (network.key) {
      case 'whatsapp':
        return 'https://wa.me/' + raw.replace(/[^\d]/g, '');
      case 'telegram':
        if (/^https?:\/\//i.test(raw)) return raw;
        if (/^t\.me\//i.test(raw)) return 'https://' + raw;
        return 'https://t.me/' + raw.replace(/^@/, '');
      case 'discord':
        if (/^https?:\/\//i.test(raw)) return raw;
        if (/^discord\.gg\//i.test(raw)) return 'https://' + raw;
        if (/^discord\.com\/invite\//i.test(raw)) return 'https://' + raw;
        return 'https://discord.gg/' + raw.replace(/^\//, '');
      case 'substack':
        if (/^https?:\/\//i.test(raw)) return raw;
        if (/\./.test(raw)) return 'https://' + raw;
        return 'https://' + raw + '.substack.com';
      default:
        return ensureProtocol(raw);
    }
  }

  function fontStack(design) {
    for (var i = 0; i < FONTS.length; i++) {
      if (FONTS[i].id === design.font) return FONTS[i].stack;
    }
    return FONTS[0].stack;
  }

  function baseSize(design) {
    for (var i = 0; i < SIZES.length; i++) {
      if (SIZES[i].id === design.size) return SIZES[i].base;
    }
    return SIZES[1].base;
  }

  function websiteLabel(url) {
    return trim(url).replace(/^https?:\/\//i, '').replace(/\/$/, '') || url;
  }

  function merge(a, b) { // shallow-merge defaults b into a (1 level)
    var out = {}, k;
    for (k in b) out[k] = b[k];
    for (k in a) if (a[k] !== undefined) out[k] = a[k];
    return out;
  }

  function normalize(data, design) {
    var d = merge(data || {}, DEFAULT_DATA);
    d.socials = merge((data && data.socials) || {}, DEFAULT_DATA.socials);
    d.cta = merge((data && data.cta) || {}, DEFAULT_DATA.cta);
    var g = merge(design || {}, DEFAULT_DESIGN);
    g.photoSize = Math.max(48, Math.min(160, parseInt(g.photoSize, 10) || DEFAULT_DESIGN.photoSize));
    return { d: d, g: g };
  }

  /* ------------------------------------------------------------------ */
  /* Reusable email-safe fragments                                       */
  /* ------------------------------------------------------------------ */

  function photoRadius(shape) {
    if (shape === 'square') return '0';
    if (shape === 'rounded') return '14%';
    return '50%';
  }

  function photoImg(d, g) {
    if (!g.showPhoto || !trim(d.photo)) return '';
    var s = g.photoSize;
    return '<img src="' + esc(trim(d.photo)) + '" width="' + s + '" height="' + s + '" ' +
      'alt="' + esc(d.name || 'Profile photo') + '" ' +
      'style="width:' + s + 'px;height:' + s + 'px;border-radius:' + photoRadius(g.photoShape) +
      ';display:block;border:0;object-fit:cover;">';
  }

  // Initials block used when no photo is supplied (pure HTML, works everywhere).
  function initialsBlock(d, g, sizeOverride) {
    var initials = trim(d.name)
      .split(/\s+/).slice(0, 2)
      .map(function (w) { return (w.charAt(0) || '').toUpperCase(); })
      .join('') || 'S';
    var s = sizeOverride || g.photoSize;
    return '<table cellpadding="0" cellspacing="0" border="0" role="presentation" width="' + s + '" height="' + s + '">' +
      '<tr><td align="center" valign="middle" ' +
      'style="width:' + s + 'px;height:' + s + 'px;background-color:' + g.accent +
      ';border-radius:' + photoRadius(g.photoShape) +
      ';color:#ffffff;font-family:' + fontStack(g) + ';font-size:' + Math.round(s * 0.38) + 'px;font-weight:bold;">' +
      esc(initials) + '</td></tr></table>';
  }

  function photoCell(d, g) {
    return trim(d.photo) ? photoImg(d, g) : initialsBlock(d, g);
  }

  function verifiedBadge(g) {
    if (!g.verified) return '';
    return '&nbsp;<span style="display:inline-block;width:16px;height:16px;line-height:16px;border-radius:50%;' +
      'background-color:' + g.accent + ';color:#ffffff;font-size:10px;font-weight:bold;text-align:center;' +
      'font-family:Arial,sans-serif;vertical-align:middle;">&#10003;</span>';
  }

  function socialBadges(d, g, opts) {
    opts = opts || {};
    var size = opts.size || 24;
    var fontSize = opts.fontSize || 11;
    var items = [];
    NETWORKS.forEach(function (n) {
      var raw = trim(d.socials[n.key]);
      if (!raw) return;
      var href = networkHref(n, raw);
      if (!href) return;
      var bg, color, border;
      if (g.socialStyle === 'brand') {
        bg = n.brand; color = '#ffffff'; border = 'none';
      } else if (g.socialStyle === 'outline') {
        bg = 'transparent'; color = g.accent; border = '1px solid ' + g.accent;
      } else { // accent
        bg = g.accent; color = '#ffffff'; border = 'none';
      }
      items.push(
        '<a href="' + esc(href) + '" target="_blank" title="' + esc(n.label) + '" ' +
        'style="display:inline-block;width:' + size + 'px;height:' + size + 'px;line-height:' + size + 'px;' +
        'border-radius:' + (opts.square ? '6px' : '50%') + ';background-color:' + bg + ';color:' + color + ';' +
        (border === 'none' ? '' : 'border:' + border + ';') +
        'font-size:' + fontSize + 'px;font-weight:bold;text-align:center;text-decoration:none;' +
        'font-family:Arial,Helvetica,sans-serif;margin-right:6px;">' + n.badge + '</a>'
      );
    });
    return items.join('');
  }

  function socialTextLinks(d, g) {
    var items = [];
    NETWORKS.forEach(function (n) {
      var raw = trim(d.socials[n.key]);
      if (!raw || n.key === 'website') return;
      items.push('<a href="' + esc(networkHref(n, raw)) + '" target="_blank" ' +
        'style="color:' + g.accent + ';text-decoration:none;font-weight:bold;">' + esc(n.label) + '</a>');
    });
    return items.join('<span style="color:#c9ced8;"> &middot; </span>');
  }

  // Contact lines as [marker, displayValue, href|null]
  function contactRows(d) {
    var rows = [];
    if (trim(d.phone)) rows.push(['P', d.phone, telHref(d.phone)]);
    if (trim(d.mobile)) rows.push(['M', d.mobile, telHref(d.mobile)]);
    if (trim(d.email)) rows.push(['E', d.email, 'mailto:' + trim(d.email)]);
    if (trim(d.website)) rows.push(['W', websiteLabel(d.website), ensureProtocol(d.website)]);
    if (trim(d.address)) rows.push(['A', d.address, null]);
    return rows;
  }

  function contactStack(d, g) {
    var base = baseSize(g);
    var html = contactRows(d).map(function (r) {
      var value = r[2]
        ? '<a href="' + esc(r[2]) + '" target="_blank" style="color:' + g.text + ';text-decoration:none;">' + esc(r[1]) + '</a>'
        : esc(r[1]);
      return '<div style="padding:1px 0;font-size:' + (base - 1) + 'px;color:' + g.muted + ';">' +
        '<span style="display:inline-block;min-width:16px;color:' + g.accent + ';font-weight:bold;">' + r[0] + '</span>' +
        '<span style="color:' + g.text + ';">' + value + '</span></div>';
    }).join('');
    return html;
  }

  function contactInline(d, g) {
    var parts = contactRows(d).map(function (r) {
      return r[2]
        ? '<a href="' + esc(r[2]) + '" target="_blank" style="color:' + g.text + ';text-decoration:none;">' + esc(r[1]) + '</a>'
        : esc(r[1]);
    });
    return parts.join('<span style="color:#c9ced8;"> &nbsp;&middot;&nbsp; </span>');
  }

  function ctaBlock(d, g) {
    if (!d.cta || !d.cta.enabled || !trim(d.cta.label)) return '';
    var base = baseSize(g);
    var href = ensureProtocol(d.cta.url || d.website);
    return '<div style="padding-top:10px;">' +
      (trim(d.cta.text) ? '<span style="font-size:' + (base - 2) + 'px;color:' + g.muted + ';padding-right:8px;">' + esc(trim(d.cta.text)) + '</span>' : '') +
      '<a href="' + esc(href) + '" target="_blank" ' +
      'style="display:inline-block;background-color:' + g.accent + ';color:#ffffff;font-size:' + (base - 2) + 'px;' +
      'font-weight:bold;text-decoration:none;padding:7px 14px;border-radius:6px;">' + esc(trim(d.cta.label)) + '</a></div>';
  }

  function disclaimerBlock(d, g) {
    if (!trim(d.disclaimer)) return '';
    return '<div style="margin-top:12px;padding-top:8px;border-top:1px solid #e4e7ec;' +
      'font-size:9px;line-height:1.5;color:#9aa1ad;">' + esc(trim(d.disclaimer)) + '</div>';
  }

  function titleLine(d, accent) {
    var bits = [];
    if (trim(d.title)) bits.push(esc(trim(d.title)));
    if (trim(d.company)) bits.push(esc(trim(d.company)));
    return bits.join(accent ? ' <span style="color:' + accent + ';font-weight:bold;">&middot;</span> ' : ' &middot; ');
  }

  /* ------------------------------------------------------------------ */
  /* Templates                                                           */
  /* ------------------------------------------------------------------ */

  function rootOpen(g, maxWidth) {
    return '<table cellpadding="0" cellspacing="0" border="0" role="presentation" ' +
      'style="width:100%;max-width:' + (maxWidth || 420) + 'px;font-family:' + fontStack(g) + ';' +
      'font-size:' + baseSize(g) + 'px;line-height:1.45;color:' + g.text + ';">';
  }

  function tplClassic(d, g) {
    var base = baseSize(g);
    return rootOpen(g, 440) + '<tr>' +
      (g.showPhoto ? '<td style="vertical-align:middle;padding-right:14px;width:' + g.photoSize + 'px;">' + photoCell(d, g) + '</td>' : '') +
      '<td style="vertical-align:middle;' + (g.showPhoto ? 'border-left:3px solid ' + g.accent + ';padding-left:14px;' : '') + '">' +
        '<div style="font-size:' + (base + 3) + 'px;font-weight:bold;color:' + g.text + ';">' + esc(trim(d.name) || 'Your Name') + verifiedBadge(g) + '</div>' +
        '<div style="font-size:' + (base - 1) + 'px;color:' + g.accent + ';font-weight:bold;padding:2px 0 6px;">' + titleLine(d) + '</div>' +
        contactStack(d, g) +
        '<div style="padding-top:7px;">' + socialBadges(d, g) + '</div>' +
        ctaBlock(d, g) +
        disclaimerBlock(d, g) +
      '</td></tr></table>';
  }

  function tplStacked(d, g) {
    var base = baseSize(g);
    return rootOpen(g, 420) + '<tr><td align="center" style="text-align:center;">' +
      (g.showPhoto ? '<div style="display:inline-block;">' + photoCell(d, g) + '</div>' : '') +
      '<div style="font-size:' + (base + 3) + 'px;font-weight:bold;color:' + g.text + ';padding-top:6px;">' + esc(trim(d.name) || 'Your Name') + verifiedBadge(g) + '</div>' +
      '<div style="font-size:' + (base - 1) + 'px;color:' + g.accent + ';font-weight:bold;padding:2px 0 6px;">' + titleLine(d) + '</div>' +
      '<div style="width:56px;height:2px;background-color:' + g.accent + ';font-size:0;line-height:0;margin:0 auto;">&nbsp;</div>' +
      '<div style="padding-top:7px;font-size:' + (base - 1) + 'px;color:' + g.muted + ';">' + contactInline(d, g) + '</div>' +
      '<div style="padding-top:8px;">' + socialBadges(d, g) + '</div>' +
      ctaBlock(d, g) +
      disclaimerBlock(d, g) +
      '</td></tr></table>';
  }

  function tplMinimal(d, g) {
    var base = baseSize(g);
    var links = socialTextLinks(d, g);
    return rootOpen(g, 420) + '<tr><td>' +
      '<div style="font-size:' + (base + 2) + 'px;font-weight:bold;color:' + g.text + ';">' + esc(trim(d.name) || 'Your Name') + verifiedBadge(g) + '</div>' +
      '<div style="font-size:' + (base - 1) + 'px;color:' + g.muted + ';padding:1px 0 5px;">' + titleLine(d) + '</div>' +
      '<div style="font-size:' + (base - 1) + 'px;">' + contactInline(d, g) + '</div>' +
      (links ? '<div style="padding-top:5px;font-size:' + (base - 2) + 'px;">' + links + '</div>' : '') +
      ctaBlock(d, g) +
      disclaimerBlock(d, g) +
      '</td></tr></table>';
  }

  function tplModern(d, g) {
    var base = baseSize(g);
    return rootOpen(g, 460) + '<tr>' +
      '<td style="width:6px;background-color:' + g.accent + ';border-radius:3px;font-size:0;line-height:0;">&nbsp;</td>' +
      '<td style="width:12px;font-size:0;">&nbsp;</td>' +
      '<td style="vertical-align:middle;padding-right:14px;">' +
        '<div style="font-size:' + (base + 4) + 'px;font-weight:bold;color:' + g.text + ';">' + esc(trim(d.name) || 'Your Name') + verifiedBadge(g) + '</div>' +
        '<div style="font-size:' + (base - 1) + 'px;color:' + g.accent + ';font-weight:bold;padding:2px 0 7px;text-transform:uppercase;letter-spacing:0.5px;">' + titleLine(d) + '</div>' +
        contactStack(d, g) +
        '<div style="padding-top:8px;">' + socialBadges(d, g, { square: true }) + '</div>' +
        ctaBlock(d, g) +
      '</td>' +
      (g.showPhoto ? '<td style="vertical-align:middle;text-align:right;">' + photoCell(d, g) + '</td>' : '') +
      '</tr></table>' + disclaimerBlock(d, g);
  }

  function tplBanner(d, g) {
    var base = baseSize(g);
    var showCtaRow = d.cta && d.cta.enabled && trim(d.cta.label);
    var ctaHref = ensureProtocol((d.cta && d.cta.url) || d.website);
    return rootOpen(g, 480) + '<tr>' +
      (g.showPhoto ? '<td style="vertical-align:middle;padding-right:12px;width:' + g.photoSize * 0.8 + 'px;">' +
        (trim(d.photo) ? photoImg({ photo: d.photo, name: d.name }, merge({ photoSize: Math.round(g.photoSize * 0.8) }, g)) : initialsBlock(d, g, Math.round(g.photoSize * 0.8))) + '</td>' : '') +
      '<td style="vertical-align:middle;">' +
        '<div style="font-size:' + (base + 2) + 'px;font-weight:bold;color:' + g.text + ';">' + esc(trim(d.name) || 'Your Name') + verifiedBadge(g) + '</div>' +
        '<div style="font-size:' + (base - 2) + 'px;color:' + g.accent + ';font-weight:bold;padding:1px 0 5px;">' + titleLine(d) + '</div>' +
        '<div style="font-size:' + (base - 2) + 'px;color:' + g.muted + ';">' + contactInline(d, g) + '</div>' +
        '<div style="padding-top:6px;">' + socialBadges(d, g, { size: 20, fontSize: 10 }) + '</div>' +
      '</td></tr>' +
      (showCtaRow ?
        '<tr><td colspan="2" style="padding-top:12px;">' +
        '<table cellpadding="0" cellspacing="0" border="0" role="presentation" width="100%" ' +
          'style="background-color:' + g.accent + ';border-radius:8px;">' +
          '<tr><td style="padding:12px 14px;color:#ffffff;font-size:' + (base - 1) + 'px;font-weight:bold;line-height:1.4;">' +
            esc(trim(d.cta.text) || trim(d.cta.label)) +
          '</td><td align="right" style="padding:12px 14px 12px 6px;white-space:nowrap;">' +
            '<a href="' + esc(ctaHref) + '" target="_blank" ' +
            'style="display:inline-block;background-color:#ffffff;color:' + g.accent + ';font-size:' + (base - 2) + 'px;' +
            'font-weight:bold;text-decoration:none;padding:8px 12px;border-radius:6px;">' + esc(trim(d.cta.label)) + '</a>' +
          '</td></tr></table></td></tr>' : '') +
      '</table>' + disclaimerBlock(d, g);
  }

  function tplCorporate(d, g) {
    var base = baseSize(g);
    var logoCell = '';
    if (trim(d.logo)) {
      logoCell = '<td style="vertical-align:middle;text-align:right;padding-left:16px;border-left:1px solid #e4e7ec;">' +
        '<img src="' + esc(trim(d.logo)) + '" width="96" alt="' + esc(trim(d.company) || 'Company logo') + '" ' +
        'style="width:96px;max-height:72px;display:inline-block;border:0;object-fit:contain;"></td>';
    }
    var html = rootOpen(g, 480) +
      '<tr><td colspan="2" style="padding-bottom:10px;border-bottom:2px solid ' + g.accent + ';">' +
        '<span style="font-size:' + (base - 2) + 'px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:' + g.accent + ';">' +
          esc(trim(d.company) || 'Company') + '</span>' +
      '</td></tr><tr><td style="vertical-align:top;padding-top:12px;">' +
        '<div style="font-size:' + (base + 2) + 'px;font-weight:bold;color:' + g.text + ';">' + esc(trim(d.name) || 'Your Name') + verifiedBadge(g) + '</div>' +
        (trim(d.title) ? '<div style="font-size:' + (base - 1) + 'px;color:' + g.muted + ';padding:1px 0 6px;">' + esc(trim(d.title)) + '</div>' : '') +
        contactStack(d, g) +
        '<div style="padding-top:7px;">' + socialBadges(d, g) + '</div>' +
        ctaBlock(d, g) +
      '</td>' + logoCell + '</tr></table>';
    return html + disclaimerBlock(d, g);
  }

  var BUILDERS = {
    classic: tplClassic, stacked: tplStacked, minimal: tplMinimal,
    modern: tplModern, banner: tplBanner, corporate: tplCorporate
  };

  /* ------------------------------------------------------------------ */
  /* Public API                                                          */
  /* ------------------------------------------------------------------ */

  function buildSignature(data, design) {
    var nd = normalize(data, design);
    var builder = BUILDERS[nd.d.template] || tplClassic;
    return builder(nd.d, nd.g);
  }

  function buildPlainText(data) {
    var d = merge(data || {}, DEFAULT_DATA);
    var lines = ['--'];
    if (trim(d.name)) lines.push(trim(d.name));
    var tr = [trim(d.title), trim(d.company)].filter(Boolean).join(' \u2014 ');
    if (tr) lines.push(tr);
    if (trim(d.email)) lines.push('E ' + trim(d.email));
    if (trim(d.phone)) lines.push('P ' + trim(d.phone));
    if (trim(d.website)) lines.push('W ' + ensureProtocol(d.website));
    NETWORKS.forEach(function (n) {
      if (n.key === 'website') return;
      var v = trim((d.socials || {})[n.key]);
      if (v) lines.push(n.label + ': ' + networkHref(n, v));
    });
    if (trim(d.disclaimer)) { lines.push(''); lines.push(trim(d.disclaimer)); }
    return lines.join('\n');
  }

  // Sample personas for galleries / demos
  var SAMPLES = [
    {
      name: 'Ava Chen', title: 'Head of Growth', company: 'Northbeam Studio',
      email: 'ava@northbeam.io', phone: '+1 415 555 0132', website: 'https://northbeam.io',
      socials: { website: 'https://northbeam.io', linkedin: 'https://linkedin.com/in/avachen', x: 'https://x.com/avachen' }
    },
    {
      name: 'Marcus Vale', title: 'Founder & CEO', company: 'Halcyon Labs',
      email: 'marcus@halcyonlabs.com', phone: '+44 20 7946 0958', website: 'https://halcyonlabs.com',
      socials: { website: 'https://halcyonlabs.com', linkedin: 'https://linkedin.com/in/marcusvale', youtube: 'https://youtube.com/@halcyon' }
    },
    {
      name: 'Priya Raman', title: 'Senior Product Designer', company: 'Craftwork Co.',
      email: 'priya@craftwork.design', phone: '+1 206 555 0147', website: 'https://craftwork.design',
      socials: { website: 'https://craftwork.design', instagram: 'https://instagram.com/priya.makes', github: 'https://github.com/priyaraman' }
    },
    {
      name: 'Dana Whitfield', title: 'Investor Relations', company: 'Fernline Capital',
      email: 'dana@fernline.vc', phone: '+1 212 555 0166', website: 'https://fernline.vc',
      socials: { website: 'https://fernline.vc', linkedin: 'https://linkedin.com/in/danawhitfield', x: 'https://x.com/danawhitfield' }
    },
    {
      name: 'Ravi Osei', title: 'Co-Founder', company: 'Meridian Protocol',
      email: 'ravi@meridian.xyz', phone: '', website: 'https://meridian.xyz',
      socials: { website: 'https://meridian.xyz', x: 'https://x.com/ravibuilds', telegram: '@raviosei', discord: 'meridian' }
    }
  ];

  function sampleData(i, template) {
    var s = SAMPLES[i % SAMPLES.length];
    var d = JSON.parse(JSON.stringify(DEFAULT_DATA));
    Object.keys(s).forEach(function (k) {
      if (k === 'socials') d.socials = merge(s.socials, DEFAULT_DATA.socials);
      else d[k] = s[k];
    });
    d.template = template || d.template;
    if (template === 'banner') {
      d.cta = { enabled: true, text: 'Free shipping on every order this week', label: 'Shop the sale', url: s.website };
    }
    if (template === 'corporate') {
      d.disclaimer = 'This message and any attachments are confidential and may be legally privileged. If you received it in error, please notify the sender and delete it from your system.';
      d.logo = '';
    }
    return d;
  }

  /* ------------------------------------------------------------------ */
  /* Role presets — one-click personas that prefill role-specific fields  */
  /* (never touches name, email, phone or photo).                         */
  /* ------------------------------------------------------------------ */

  var VC_DISCLAIMER = 'This message and any attachments are confidential and intended solely for the addressee. ' +
    'Nothing herein constitutes an offer to sell, or a solicitation of an offer to buy, any security, token or investment product. ' +
    'If you received this in error, please notify the sender and delete all copies.';

  var ROLE_PRESETS = [
    {
      id: 'custom',
      label: 'Custom — keep my details',
      target: null
    },
    {
      id: 'web3-founder',
      label: 'Web3 — Founder / Protocol',
      template: 'modern',
      data: {
        title: 'Co-Founder & CEO',
        company: 'Meridian Protocol',
        website: 'https://meridian.xyz',
        cta: { enabled: true, text: 'Mainnet is live on 12 chains', label: 'Read the docs', url: 'https://docs.meridian.xyz' },
        socials: { website: 'https://meridian.xyz', x: 'https://x.com/meridian_xyz', telegram: '@meridian', discord: 'meridian' }
      }
    },
    {
      id: 'web3-growth',
      label: 'Web3 — Growth & Community',
      template: 'banner',
      data: {
        title: 'Head of Growth',
        company: 'Meridian Protocol',
        website: 'https://meridian.xyz',
        cta: { enabled: true, text: '30k builders already in the community', label: 'Join the Discord', url: 'https://discord.gg/meridian' },
        socials: { website: 'https://meridian.xyz', x: 'https://x.com/meridian_xyz', telegram: '@meridian', discord: 'meridian', youtube: 'https://youtube.com/@meridian' }
      }
    },
    {
      id: 'vc-ir',
      label: 'VC — Investor Relations',
      template: 'corporate',
      data: {
        title: 'Investor Relations',
        company: 'Fernline Capital',
        website: 'https://fernline.vc',
        cta: { enabled: true, text: 'Fund III materials available on request', label: 'Book a call', url: 'https://calendly.com/ir-fernline/intro' },
        socials: { website: 'https://fernline.vc', linkedin: 'https://linkedin.com/company/fernline-capital', calendly: 'https://calendly.com/ir-fernline/intro' },
        disclaimer: VC_DISCLAIMER
      }
    },
    {
      id: 'vc-scout',
      label: 'VC — Scout',
      template: 'modern',
      data: {
        title: 'Scout',
        company: 'Fernline Capital',
        website: 'https://fernline.vc',
        cta: { enabled: true, text: 'Writing pre-seed checks into web3 infra', label: 'Pitch us', url: 'https://fernline.vc/pitch' },
        socials: { website: 'https://fernline.vc', linkedin: 'https://linkedin.com/in/you', x: 'https://x.com/you', telegram: '@you' }
      }
    },
    {
      id: 'deal-flow',
      label: 'VC — Deal Flow Manager',
      template: 'banner',
      data: {
        title: 'Deal Flow Manager',
        company: 'Fernline Capital',
        website: 'https://fernline.vc',
        cta: { enabled: true, text: 'Reviewing pre-seed & seed decks weekly', label: 'Submit your deck', url: 'https://fernline.vc/submit-deck' },
        socials: { website: 'https://fernline.vc', linkedin: 'https://linkedin.com/in/you', x: 'https://x.com/you', calendly: 'https://calendly.com/dealflow/15min' }
      }
    }
  ];

  function rolePreset(id) {
    for (var i = 0; i < ROLE_PRESETS.length; i++) {
      if (ROLE_PRESETS[i].id === id) return ROLE_PRESETS[i];
    }
    return null;
  }

  // Canvas monogram (browser only) — generates a placeholder avatar as a data URL.
  function monogramDataURL(name, accent, size) {
    if (typeof document === 'undefined') return '';
    var s = size || 160;
    var canvas = document.createElement('canvas');
    canvas.width = s; canvas.height = s;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = accent || '#6d5cff';
    ctx.beginPath(); ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); ctx.fill();
    var initials = trim(name).split(/\s+/).slice(0, 2)
      .map(function (w) { return (w.charAt(0) || '').toUpperCase(); }).join('') || 'S';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + Math.round(s * 0.38) + 'px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(initials, s / 2, s / 2 + 1);
    return canvas.toDataURL('image/png');
  }

  return {
    FONTS: FONTS,
    SIZES: SIZES,
    NETWORKS: NETWORKS,
    TEMPLATES: TEMPLATES,
    ACCENT_PRESETS: ACCENT_PRESETS,
    DEFAULT_DATA: DEFAULT_DATA,
    DEFAULT_DESIGN: DEFAULT_DESIGN,
    SAMPLES: SAMPLES,
    ROLE_PRESETS: ROLE_PRESETS,
    esc: esc,
    networkHref: networkHref,
    buildSignature: buildSignature,
    buildPlainText: buildPlainText,
    sampleData: sampleData,
    rolePreset: rolePreset,
    monogramDataURL: monogramDataURL
  };
});
