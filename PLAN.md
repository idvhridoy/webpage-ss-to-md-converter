# MEGA PLAN — webpage-ss-to-md-converter

Working title ideas: **RegionClip**, **SnipMD**, **ClipScope** (pick later)

## 1. Product definition

A browser extension (Chrome/Edge/Firefox, Manifest V3) that lets the user
**visually pick any region of any webpage** — a whois report, a table, a
dashboard panel, an article, one card in a grid — and converts exactly that
region into **clean, structure-preserving, token-lean Markdown** ready to paste
into any LLM. One click → copy or download `.md`.

### The three pillars (differentiators)

1. **Visual region picker, first-class** — not an afterthought. Hover-highlight,
   click-to-select, keyboard traversal up/down the DOM tree (`↑`/`↓` or `[`/`]`),
   multi-region accumulation.
2. **Structure fidelity for non-article content** — tables, key-value grids,
   definition lists, card layouts, code blocks survive conversion. This is the
   who.is use-case no existing tool handles well (all competitors are
   Readability/article-centric).
3. **Token economics built-in** — live token count of the selected region,
   comparison vs full page ("this clip: 1,240 tokens · full page: 48,000 — you
   saved 97%"), strip-modes (no images / no links / text-only) with instant
   cost preview.

## 2. User stories

- **US-1 (the who.is case)**: I open who.is, search a domain, hover over the
  report block, click once, get a `.md` with every table and key-value row
  intact. Paste into ChatGPT/Claude — the LLM fully understands it.
- **US-2**: I select 3 separate sections on a page (spec table + pricing +
  review summary) → they append into one MD with `---` separators.
- **US-3**: Before copying, I see "≈850 tokens (GPT-4) / ≈700 (Claude)" and can
  toggle "strip links" to watch it drop to 600.
- **US-4**: A site renders content in shadow DOM or inside an iframe — the
  picker still works.
- **US-5**: On a normal article I can still one-click "Auto-detect main
  content" (Readability) without picking manually.

## 3. Architecture

```
┌─────────────────────────────────────────────────────┐
│ Browser Extension (Manifest V3, vanilla TS or       │
│ lightweight — no framework needed for content script)│
├─────────────────────────────────────────────────────┤
│ content-script.js                                   │
│  ├─ picker.js      hover highlight, click capture,  │
│  │                 DOM-tree traversal, multi-select │
│  ├─ extractor.js   clone region → normalize DOM:    │
│  │                 • drop hidden/invisible nodes    │
│  │                 • expand <details>, capture      │
│  │                   input/textarea values          │
│  │                 • absolutize URLs                │
│  │                 • shadow-DOM piercing            │
│  ├─ converter.js   Turndown + turndown-plugin-gfm   │
│  │                 + custom rules (see §5)          │
│  └─ tokens.js      heuristic chars/4 + optional     │
│                    tiktoken cl100k for accuracy     │
├─────────────────────────────────────────────────────┤
│ popup.html/js   preview (raw/rendered), token meter,│
│                 strip toggles, copy/download, modes │
│ background.js   context menus, keyboard shortcuts,  │
│                 downloads                           │
│ options page    default mode, hotkeys, frontmatter  │
│                 template, per-domain selectors      │
└─────────────────────────────────────────────────────┘
```

**Permissions:** `activeTab`, `scripting`, `storage`, `contextMenus`,
`downloads` — no `<all_urls>`, no background tracking. 100% local, zero
network. (Matches the privacy posture users expect in this category.)

## 4. Picker UX spec (the heart of the product)

- Activate via toolbar button, `Alt+Shift+E`, or right-click → "Clip region as Markdown"
- Hover: dashed outline + floating label showing `tag#id.class` and live token estimate of that subtree
- Click: pin the region (numbered badge), opens mini-popover: [Copy MD] [Add another region] [Expand ↑] [Done]
- `↑`/`[`: expand selection to parent; `↓`/`]`: shrink to first child — solves the "can't hover the right div" problem (proven pattern in tegakari/CleanClip)
- `Esc`: cancel; `Enter` or `Alt+C`: finish & copy all regions
- Multi-select accumulates regions in click order, joined with `\n\n---\n\n`
- Highlighter runs inside an isolated shadow root so page CSS can't break it
- Same-origin iframe support (opt-in), shadow DOM piercing on extraction

## 5. Conversion engine — custom Turndown rules

Beyond stock Turndown+GFM:

1. **Key-value grid rule** — detect repeated label/value patterns
   (`<dl>`, `.row > .label + .value`, table-less report rows) → emit MD table
   `| Key | Value |`. This is what makes who.is reports readable to an LLM.
2. **Table normalization** — flatten nested tables, expand `colspan/rowspan`
   cells by repetition, keep header row alignment.
3. **Visibility filter** — drop nodes with `display:none`, `visibility:hidden`,
   `aria-hidden`, zero-size, or `opacity:0`; keep only what a human sees.
4. **Control serialization** — `<input>`/`<textarea>`/`<select>` render as
   `` `value` `` inline so form state isn't lost.
5. **Semantic fallback** — `<details>`/`<summary>` → bold summary + indented
   content; `<svg>` → `[diagram]` placeholder (or omit); canvas → `[canvas]`.
6. **Absolutize** all `href`/`src` against page URL (or strip per mode).
7. **Noise strip** — remove `<script>/<style>/<noscript>`, hidden SEO divs,
   `data-*` junk obviously (Turndown ignores attrs anyway), inline event attrs.
8. **Frontmatter option** — YAML: title, url, clipped date, selection mode.

### Output modes

| Mode | Images | Links | Use |
|---|---|---|---|
| LLM-lean (default) | stripped → `[img: alt]` only if alt exists | inline text only, URLs stripped | cheapest tokens |
| Reference | alt text kept | URLs kept | citations needed |
| Archive | full | full | notes/Obsidian |

## 6. Token meter

- Default heuristic: `tokens ≈ chars / 4` (fast, no deps, good enough for budgeting)
- Optional precise mode: `@dqbd/tiktoken` cl100k WASM (~1MB, lazy-loaded)
- Popup shows: tokens for clip, tokens for full-page equivalent, **% saved** — the money metric, this is the marketing screenshot
- Context-window bar: what % of Claude 200k / GPT-4 128k / Gemini 1M the clip consumes

## 7. Phased roadmap

### Phase 0 — Spike (validate hardest risk first)
- [ ] Manual-test who.is/besteducationpage.com report page: can a region clone
      + Turndown + key-value rule produce LLM-perfect MD? Build a throwaway
      console script first. **If yes, everything else is just packaging.**

### Phase 1 — MVP (single-region picker → clipboard)
- [ ] MV3 scaffold, content-script picker (hover/click/expand/shrink/Esc)
- [ ] extractor: visibility filter, clone, absolutize
- [ ] converter: Turndown + GFM + key-value rule
- [ ] popup: raw preview, copy + download `.md`, token heuristic
- [ ] Test matrix: who.is, a table-heavy page, a card-grid page, an article,
      a shadow-DOM site (msn.com), a `<details>`-heavy docs page

### Phase 2 — Quality of life
- [ ] Multi-region accumulation, `---` separators
- [ ] Strip-mode toggles + live token recompute
- [ ] YAML frontmatter, rendered/raw preview toggle
- [ ] Keyboard shortcuts configurable, context-menu entry
- [ ] Readability fallback mode ("auto-detect article")

### Phase 3 — Power features
- [ ] Per-domain CSS selector memory (auto-pick same region on repeat visits)
- [ ] Local clip history (last 20, re-copy/re-download)
- [ ] Optional cropped screenshot of region embedded/referenced in MD
- [ ] Precise tiktoken counting, model context bars
- [ ] Batch: all open tabs → zip of .md files

### Phase 4 — Distribution
- [ ] Chrome Web Store listing (privacy-first is the selling point)
- [ ] Firefox AMO (MV3-compatible subset)
- [ ] Landing page + demo GIF of the who.is case
- [ ] Open-source on GitHub (hridoythebest) — free; optional $5-7 "Pro" for
      templates/batch like Lark Clipper's proven model

## 8. Tech decisions

| Decision | Choice | Why |
|---|---|---|
| Language | TypeScript, no framework | content scripts must be tiny/fast; popup is simple DOM |
| Build | Vite + `@crxjs/vite-plugin` or plain esbuild | standard MV3 DX |
| Converter | Turndown + turndown-plugin-gfm | every successful competitor uses it; battle-tested, extensible |
| Article mode | Mozilla Readability.js | industry standard; optional, not default |
| Token count | chars/4 default, tiktoken optional | zero-cost default, accuracy on demand |
| Storage | `chrome.storage.local` only | privacy-first, no account/server ever |

## 9. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Key-value grid detection is heuristic and will misfire | Conservative: only apply when pattern confidence is high; fallback to generic conversion; Phase-0 spike validates on real targets |
| Shadow DOM / iframe edge cases | Piercing built into extractor from day one; test matrix includes msn.com and iframe sites |
| React/virtualized content (Twitter-style) renders partial DOM | Document limitation; picker captures what's rendered — still correct for "what human sees" |
| Crowded market | Differentiate on the two pillars nobody does well: data-report fidelity + token-savings-first UX |
| Sites block content scripts (chrome://, stores, PDF viewer) | Browser restriction, affects all competitors equally — document it |

## 10. Success metrics

- who.is report → paste into LLM → LLM can answer "what is the registrant
  organization / expiry date / nameservers" correctly, 100% of fields
- Token cost of region clip ≤ 5% of full-page source cost
- Selection-to-clipboard in ≤ 3 clicks/keys
- Zero network calls (verifiable in devtools)
