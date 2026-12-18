<div align="center">

<img src="public/img/icon-192.png" alt="BakaitiWrapped Logo" width="88" height="88" />

# BakaitiWrapped

**Your WhatsApp group chat, wrapped — 100% in your browser, zero uploads.**

Turn any WhatsApp `.zip` or `.txt` export into **9 viral deck formats**, **50 interactive crayon SVG stickers**, and **beat-synced 720×1280 H.264 Reels** — completely offline on your device.

[![Website](https://img.shields.io/badge/Live-bakaitiwrapped.lol-ffd84d?style=for-the-badge&labelColor=16130d)](https://bakaitiwrapped.lol)
[![Privacy](https://img.shields.io/badge/Uploads-0_KB-22c55e?style=for-the-badge&labelColor=16130d)](#privacy--security)
[![Formats](https://img.shields.io/badge/Export_Formats-9_Decks-2340ff?style=for-the-badge&labelColor=16130d)](#9-export-formats)
[![License](https://img.shields.io/badge/License-MIT-ff4a1c?style=for-the-badge&labelColor=16130d)](LICENSE)

<br />

<img src="public/img/og.png" alt="BakaitiWrapped Preview" width="760" />

</div>

---

## Highlights

- **100% Client-Side & Private** — Zero servers, zero AI clouds, zero logins. Drop your export, turn on Airplane Mode, and it still works.
- **9 Built-In Viral Deck Formats** — Switch instantly between Story cards, Player cards, Movie poster, Report card, Till receipt, Nutrition label, Front page newspaper, Mixtape LP, and First-class Boarding pass.
- **Beat-Synced Video Reels** — Generates crisp `720×1280` H.264 MP4 Reels (with WebM fallback) scored by **4 procedural Web Audio beats**: *Party Beat*, *Dhol Groove*, *Arcade 8-Bit*, and *Comedy*.
- **50 Interactive Crayon SVG Stickers** — Hand-crafted gouache/crayon-style SVGs you can tap, bounce, peel, drag, copy, or download right from the sticker pack.
- **Auto Regional & Hinglish Adaptation** — Automatically adapts demo chats, names, slang, and Hinglish banter across **7 global regions** (India/South Asia, US, Europe, LatAm, Middle East, Africa, Asia).
- **Phone Number Masking & Privacy Blur** — Unsaved contacts are automatically masked (`+91 •••• 3210`) and never printed in full; one toggle blurs all member names (`A•••`).
- **Offline-First PWA** — Installable on Android/iOS/Desktop with a service worker cache and Android share-target support (`WhatsApp → Export chat → BakaitiWrapped`).

---

## 9 Export Formats

| # | Format | Style | What It Generates |
| :-: | :--- | :--- | :--- |
| **01** | **Story Cards** | `stories` | **13+ swipeable cards** — Intro, Your Spotlight, Talker Leaderboard, Legend, 24h Peak Hour, Reply Speed, Top Emoji, Catchphrases, Heatmap, Evidence, Vibe Check, Most Likely To & Awards |
| **02** | **Player Cards** | `players` | **FIFA-style trading cards** with holographic sheen, `OVR 40–99` rating, rarity tier (`LEGENDARY` / `EPIC` / `RARE` / `COMMON`), 6 chat stats, special move, roast & superpower |
| **03** | **Movie Poster** | `poster` | **Full-cast cinema poster** with festival laurel ribbon, spotlight stage, tagline, billed cast roles, `Rated R for Roasting` & `IMAX` badge |
| **04** | **Report Card** | `report` | **Annual school transcript** on ruled paper grading everyone `A+` to `C` across Talking, Replies, Night, Memes & Laughs, with GPA badge, handwritten teacher remarks & stamp |
| **05** | **Till Receipt** | `receipt` | **Thermal supermarket receipt** (`BAKAITI SUPERMART`) with zig-zag edges, itemized crew counts, `3 AM TAX`, `100% LOCAL` privacy discount, QR grid & barcode |
| **06** | **Nutrition Label** | `label` | **Bakaiti Facts label** with `BATCH 2026` ribbon, daily message serving, `% Daily Chaos*`, late-night share, media stats, drama/sleep breakdown & chat ingredients |
| **07** | **Front Page** | `news` | **The Daily Bakaiti** tabloid front page with breaking banner, lead headline, mascot file photo, `LIVE WIRE` briefs, quote of the year & weather strip |
| **08** | **Mixtape LP** | `mixtape` | **Collector vinyl & tracklist** turning top members, peak hours, catchphrases & biggest day into numbered tracks with a vinyl sleeve & playback bar |
| **09** | **Boarding Pass** | `boarding` | **Bakaiti Airways** first-class crew pass with flight number, `JAN → 2026` route arc, gate hour, seat rank, media baggage, edits turbulence & tear-off stub |

<div align="center">

| Story Card | Player Card | Movie Poster | Report Card |
| :---: | :---: | :---: | :---: |
| <img src="public/img/showcase/in/hostel-talker.webp" width="170" alt="Story card" /> | <img src="public/img/showcase/in/hostel-player-1.webp" width="170" alt="Player card" /> | <img src="public/img/showcase/in/goa-poster.webp" width="170" alt="Movie poster" /> | <img src="public/img/showcase/in/goa-report.webp" width="170" alt="Report card" /> |

| Till Receipt | Bakaiti Facts | Front Page | Mixtape LP | Boarding Pass |
| :---: | :---: | :---: | :---: | :---: |
| <img src="public/img/showcase/in/goa-receipt.webp" width="136" alt="Till receipt" /> | <img src="public/img/showcase/in/family-label.webp" width="136" alt="Nutrition label" /> | <img src="public/img/showcase/in/goa-news.webp" width="136" alt="Front page" /> | <img src="public/img/showcase/in/hostel-mixtape.webp" width="136" alt="Mixtape LP" /> | <img src="public/img/showcase/in/goa-boarding.webp" width="136" alt="Boarding pass" /> |

</div>

---

## Project Structure

Clean, minimal **3-folder architecture** designed for zero clutter and instant Cloudflare Pages deployment:

```text
BakaitiWrapped/
├── public/                   # Deployable static web app & offline PWA
│   ├── css/                  # Design system, Notch Navbar & all 9 export card themes
│   ├── fonts/                # Self-hosted WOFF2 (Unbounded, Figtree, Space Mono, Caveat)
│   ├── img/
│   │   ├── og/               # Regional OpenGraph link previews (1200×630)
│   │   ├── showcase/         # 29 rendered showcase WebPs × 7 regions
│   │   └── stickers/         # 50 custom crayon-gouache SVG stickers
│   ├── js/                   # Modular ES app engine (zero bundler needed)
│   │   ├── parser.js         # iPhone & Android WhatsApp export parser (multi-language)
│   │   ├── analyze.js        # Stats, roles, OVR ratings, heatmaps & timezone correction
│   │   ├── cards.js          # All 9 export deck builders (hex-safe for html2canvas)
│   │   ├── video.js          # In-browser 720×1280 H.264 MP4 / WebM reel renderer
│   │   ├── music.js          # 4 procedural Web Audio beat generators
│   │   ├── stickers.js       # Interactive peel/drag/stamp/download sticker engine
│   │   ├── globe.js          # Interactive 3D canvas globe (35 demo groups)
│   │   └── app.js            # UI state, player, exports & PWA integration
│   ├── vendor/               # html2canvas, fflate, mp4-muxer, qrcode
│   ├── index.html            # Main app
│   ├── privacy.html          # Zero-upload privacy breakdown
│   ├── terms.html            # Terms of use
│   └── sw.js                 # Service worker & Android share target
│
├── functions/                # Cloudflare Pages edge functions
│   ├── api/                  # Optional anonymous event counter (count.js, stats.js)
│   └── _middleware.js        # Regional OpenGraph HTML edge injection
│
├── dev/                      # Everything for development, QA & asset pipelines
│   ├── docs/media/           # README screenshots & banner assets
│   ├── tests/                # 14 unit test suites + Playwright E2E + journeys
│   └── tools/                # Local dev server, release check, asset & sticker builders
│
├── .github/                  # CI workflow (tests + E2E) & issue templates
├── site.config.json          # Brand, URL, author & social config
├── package.json              # Scripts & dev dependencies
├── LICENSE                   # MIT License
└── README.md                 # You are here
```

---

## Quick Start

**Requirements:** Node.js `>= 20` (for dev server, tests & asset generation). Zero build step required.

```bash
# 1. Clone the repository
git clone https://github.com/codewithevilxd/BakaitiWrapped.git
cd BakaitiWrapped

# 2. Install dev dependencies (Playwright for E2E & asset rendering)
npm install

# 3. Start local server
npm run dev
```

Open **`http://localhost:8080`** in your browser. It also prints your local Wi-Fi URL so you can test directly on your phone.

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Serves `public/` locally with CSP headers on port `8080` |
| `npm test` | Runs all 14 Node unit test suites (`dev/tests/*.test.mjs`) |
| `npm run e2e` | Runs Playwright end-to-end tests across desktop, mobile, all 9 styles, video export & 7 regions |
| `npm run assets` | Regenerates icons, `og.png`, regional showcase WebPs & `1080×1920` story PNGs |
| `npm run release` | Checks all offline service worker files, bumps SW version & syncs FAQ JSON-LD |
| `npm run configure` | Applies `site.config.json` values across HTML/JS/manifests |
| `npm run deploy` | Runs tests + release check and deploys `public/` to Cloudflare Pages |

---

## Privacy & Security

BakaitiWrapped is engineered so your chat **physically cannot leave your device**:

- **No backend parsing** — Parsing (`parser.js`), analytics (`analyze.js`), card rendering (`cards.js` + `html2canvas`), and video encoding (`video.js` + `mp4-muxer`) all execute inside your browser tab.
- **Strict Content Security Policy** — Declared in `public/_headers` to block third-party trackers, external scripts, and data exfiltration.
- **Automatic phone-number masking** — Unsaved numbers in exports are masked to country code + last 4 digits (`+91 •••• 3210`) across every card format and recap, enforced by automated tests (`dev/tests/privacy.test.mjs`).
- **One-tap Blur Names mode** — Hide everyone's names before posting screenshots or Reels.
- **Open, auditable usage counter** — Optional Cloudflare Pages endpoint (`functions/api/count.js`) stores only an event word + coarse device/browser label + country code. Zero chat text, names, or file sizes are ever transmitted.

---

## Testing & Quality

Every push and PR runs through `.github/workflows/tests.yml`:

- **Unit Tests (`dev/tests/*.test.mjs`)** — Parser (iPhone/Android/multi-language), phone-number privacy guard, wholesome tone guard, duo wording, timezone offset correction, 7-region isolation, highlight video selection, procedural audio loudness/clipping, offline SW integrity, SEO structured data & counter API.
- **End-to-End (`dev/tests/e2e.mjs`)** — Verifies responsive layouts (`0px` horizontal overflow), all 9 card formats, `Hide names`, personal card selection, PNG/ZIP downloads, `MP4`/`WebM` reel rendering with audio verification, and all 7 global regions with zero console errors.

---

## Author & License

Built and maintained by **[@codewithevilxd](https://github.com/codewithevilxd)**.

- **GitHub:** [github.com/codewithevilxd/BakaitiWrapped](https://github.com/codewithevilxd/BakaitiWrapped)
- **Website:** [bakaitiwrapped.lol](https://bakaitiwrapped.lol)
- **Contact:** `hello@bakaitiwrapped.lol`

Released under the [MIT License](LICENSE).

<div align="center">
  <sub>Made with pure bakaiti — zero uploads, zero sign-ups, 100% browser-side.</sub>
</div>
