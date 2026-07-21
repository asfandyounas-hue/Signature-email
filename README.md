# Signet — Email Signature Generator

A complete, self-contained email-signature product: a marketing site plus a fully working
visual signature studio. Everything runs **100% client-side** — no build step, no
dependencies, no server, no account.

## Run it

```bash
# any static server works; for example:
python3 -m http.server 8000
# then open http://localhost:8000
```

Or simply open `index.html` in a browser.

## What's inside

| Path | Purpose |
| --- | --- |
| `index.html` | Landing page — hero with a **live-rendered signature**, stats, template gallery (live), how-it-works, before/after comparison, deliverability, features, compatibility, FAQ, CTA |
| `editor.html` | The product: visual signature editor with live preview, 6 templates, design controls, one-click export |
| `assets/js/signatures.js` | Signature engine — generates email-safe HTML (tables + inline CSS only). Runs in browser and Node |
| `assets/js/gif.js` | Dependency-free GIF89a encoder (LZW) + canvas animator: photo → subtle animated loop |
| `assets/js/hosting.js` | One-click anonymous image hosting (with provider fallback) + company-logo discovery from any website |
| `assets/js/editor.js` | Editor app: state, live preview, clipboard export, install guides, CSV bulk generator |
| `assets/js/landing.js` | Landing interactivity: live demos, counters, before/after toggle, reveal animations |
| `tests/*.test.js` | Dependency-free tests (engine, GIF encoder — decode-verified with ImageMagick, logo discovery) |

## Image hosting, animation & logo discovery

- **Upload & host**: photos and logos upload anonymously to a free image host
  (automatic fallback between providers) and come back as a public `https://` URL —
  the format Gmail keeps after you paste. If the hosts are unreachable, the editor
  keeps your image inline and tells you exactly what Gmail will do with it.
- **✦ Animate**: renders your photo (or monogram) into a gentle 12-frame loop as a
  real animated GIF — encoded from scratch in the browser (GIF89a + LZW, no
  libraries). GIFs play in Gmail/Apple Mail/Yahoo; Outlook desktop shows frame one.
- **Get logo from website**: scans the company homepage for `apple-touch-icon`,
  `og:logo`, JSON-LD `logo` and logo-y `<img>`s, verifies each candidate actually
  loads, and picks the best. GIF logos supported everywhere by the same flow.

## Templates

Classic · Centered · Minimal (image-free) · Modern · Promoter (CTA banner) · Corporate (logo + disclaimer)

## Role presets

One-click personas that fill title, company, socials and CTA — without touching your
name, email or photo. Deep-linkable via `editor.html?preset=<id>`:

- `web3-founder` — Web3 Founder / Protocol (X, Telegram, Discord · docs CTA)
- `web3-growth` — Web3 Growth & Community (Discord-invite banner)
- `vc-ir` — VC Investor Relations (Calendly + confidentiality disclaimer)
- `vc-scout` — VC Scout ("Pitch us" button)
- `deal-flow` — VC Deal Flow Manager ("Submit your deck" banner)

Networks supported: Website, LinkedIn, X, Telegram, Discord, Instagram, Facebook,
YouTube, GitHub, TikTok, Substack, Calendly, WhatsApp — with forgiving link
normalization (`@handle` → `t.me/…`, invite code → `discord.gg/…`, bare name →
`….substack.com`).

## Export options

- **Copy signature** — rich `text/html` clipboard copy; paste straight into Gmail / Outlook / Apple Mail / Yahoo
- **Copy HTML** — raw source
- **Download .html** — file install for clients like Thunderbird
- **Team / bulk** — paste CSV rows (`name, title, company, email, phone, website`) → consistent signatures for everyone
- Per-client, step-by-step **install guides** built into the editor

## Deliverability by design

Table layout, inline CSS, no scripts, no tracking pixels, no external stylesheets.
Hosted images land at public URLs — Gmail strips base64-embedded images when pasting,
which is exactly what the one-click hosting flow avoids.

## Tests

```bash
for f in tests/*.test.js; do node "$f"; done
```

