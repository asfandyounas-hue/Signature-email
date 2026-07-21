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
| `assets/js/editor.js` | Editor app: state, live preview, clipboard export, install guides, CSV bulk generator |
| `assets/js/landing.js` | Landing interactivity: live demos, counters, before/after toggle, reveal animations |
| `tests/generator.test.js` | Dependency-free smoke tests for the engine |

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
Images should be hosted (`https://…`) — clients like Gmail strip embedded data-URI images
when pasting; the editor warns about this and offers a monogram fallback.

## Tests

```bash
node tests/generator.test.js
```
