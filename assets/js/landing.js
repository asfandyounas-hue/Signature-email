/* Signet landing — live-rendered demos, counters, toggles, nav. */
(function () {
  'use strict';

  var S = window.Signatures;

  function $(sel) { return document.querySelector(sel); }
  function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  var ACCENT = '#6d5cff';
  var previewDesign = Object.assign({}, S.DEFAULT_DESIGN, {
    accent: ACCENT,
    photoSize: 64
  });

  function sampleWithAvatar(i, template) {
    var d = S.sampleData(i, template);
    d.photo = S.monogramDataURL(d.name, ACCENT, 200);
    return d;
  }

  /* ------------ hero: real signature inside the mail mock ------------ */
  function renderHeroSig() {
    var slot = $('#heroSignature');
    if (!slot) return;
    slot.innerHTML = S.buildSignature(sampleWithAvatar(0, 'classic'), previewDesign);
  }

  /* ------------ template gallery ------------ */
  function renderGallery() {
    var wrap = $('#gallery');
    if (!wrap) return;
    wrap.innerHTML = '';
    S.TEMPLATES.forEach(function (t, i) {
      var d = sampleWithAvatar(i % S.SAMPLES.length, t.id);
      var html = S.buildSignature(d, previewDesign);
      var card = document.createElement('article');
      card.className = 'g-card reveal';
      card.innerHTML =
        '<div class="g-frame"><div class="g-frame-inner">' + html + '</div></div>' +
        '<div class="g-body">' +
          '<span><strong>' + S.esc(t.name) + '</strong><small>' + S.esc(t.blurb) + '</small></span>' +
          '<a class="g-use" href="editor.html?template=' + t.id + '">Use this template →</a>' +
        '</div>';
      wrap.appendChild(card);
    });
  }

  /* ------------ before / after toggle ------------ */
  function initCompare() {
    var toggle = $('#compareToggle');
    if (!toggle) return;
    var rich = $('#compareRich');
    rich.innerHTML = S.buildSignature(sampleWithAvatar(0, 'modern'), previewDesign);

    function apply(on) {
      toggle.setAttribute('aria-checked', on ? 'true' : 'false');
      $('#comparePlain').classList.toggle('hidden', on);
      $('#compareRich').classList.toggle('hidden', !on);
      $('#lblPlain').classList.toggle('on', !on);
      $('#lblRich').classList.toggle('on', on);
    }
    var on = true; // start enhanced — it is the whole point
    apply(on);
    toggle.addEventListener('click', function () { on = !on; apply(on); });
  }

  /* ------------ animated counters ------------ */
  function initCounters() {
    var nums = $all('.stat-num');
    if (!nums.length) return;
    if (!('IntersectionObserver' in window)) {
      nums.forEach(function (n) { n.textContent = n.dataset.count + (n.dataset.suffix || ''); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        animateCount(e.target);
      });
    }, { threshold: 0.5 });
    nums.forEach(function (n) { io.observe(n); });
  }

  function animateCount(el) {
    var target = parseInt(el.dataset.count, 10) || 0;
    var suffix = el.dataset.suffix || '';
    var start = null;
    var dur = 1100;
    function tick(ts) {
      if (!start) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* ------------ reveal on scroll ------------ */
  function initReveal() {
    var cards = $all('.stat-card, .step, .deliv-card, .feat-card, .g-card');
    cards.forEach(function (c) { c.classList.add('reveal'); });
    if (!('IntersectionObserver' in window)) {
      cards.forEach(function (c) { c.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e, idx) {
        if (e.isIntersecting) {
          setTimeout(function () { e.target.classList.add('in'); }, (idx % 4) * 70);
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });
    cards.forEach(function (c) { io.observe(c); });
  }

  /* ------------ mobile nav ------------ */
  function initNav() {
    var burger = $('#navBurger');
    if (!burger) return;
    var nav = burger.closest('.nav');
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    $all('.nav-links a').forEach(function (a) {
      a.addEventListener('click', function () { nav.classList.remove('open'); });
    });
  }

  function boot() {
    renderHeroSig();
    renderGallery();
    initCompare();
    initCounters();
    initReveal();
    initNav();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
