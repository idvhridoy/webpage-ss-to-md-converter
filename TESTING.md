# TESTING.md — manual verification matrix

Manual test plan for the RegionClip/SnipMD extension. Every test is a
checkbox; a release candidate must pass **all** P0 items. Fixtures live in
`test/fixtures/` and are fully self-contained (inline CSS/JS, no network).

## 0. Setup (do once per browser profile)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode** (top-right toggle).
3. **Load unpacked** → select the `extension/` directory of this repo.
4. Pin the extension to the toolbar.
5. **File-URL access (required for fixtures):** on the extension card click
   **Details** → enable **"Allow access to file URLs"**. Without this toggle
   Chrome silently refuses to run content scripts on `file://` pages and every
   fixture test below will look like a total failure — check this first.
6. Open the fixture directly, e.g.
   `file:///Users/macpro2015/Desktop/projects/webpage-ss-to-md-converter/test/fixtures/whois-report.html`
7. Activation methods under test (use a different one per fixture so all get
   covered): toolbar button click · `Alt+Shift+E` keyboard command ·
   right-click → "Clip region as Markdown" · popup "Pick a region" button.
8. Unless stated otherwise, leave the default mode at **LLM-lean** and
   frontmatter **on** (options page defaults).

General sanity for every clip:

- [ ] The picker overlay never triggers page links/buttons while clicking.
- [ ] After `Esc` or completion the page is byte-identical: no leftover
      overlay divs in devtools, cursor restored, no lingering listeners
      (scroll/resize performance unchanged).
- [ ] The preview panel shows token stats and the savings line
      ("clip: N tokens · full page: M — saved X%").
- [ ] Mode toggle (llm/reference/archive) recomputes markdown live.
- [ ] Copy button puts markdown on clipboard; Download produces a `.md` file.

---

## 1. `whois-report.html` — flagship key-value grid case (P0)

**What it tests:** the custom key-value-grid Turndown rule — the report rows
are `<div class="kv-row"><span class="kv-label">…</span><span class="kv-value">…</span></div>`
with **no `<table>` element**. Also: visibility filtering, input serialization,
details expansion, noise stripping.

### Steps

1. Open the fixture. Activate the picker with the **toolbar button**.
2. Hover the "Domain Information" section — verify hover highlight tracks and
   the floating label shows a sensible `tag#id.class` with a live token count.
3. Click the `#registry-info` section to pin it.
4. Click "Add another region" and pin the `#contact-info` section too.
5. Press `Enter` to finish. Inspect the panel markdown for both regions.

### Expected output characteristics

- [ ] **P0** — The kv-rows render as a GFM table with `| Key | Value |` style
      headers (or equivalent two-column table), NOT as a run-on paragraph and
      NOT as a flat list of colon-lines.
- [ ] **P0** — `Domain` → `besteducationpage.com` present.
- [ ] **P0** — `Expires On` → `2027-03-22` present and correct.
- [ ] **P0** — All **three** name servers appear: `ns1.netizenhost.net`,
      `ns2.netizenhost.net`, `ns3.netizenhost.net` (multi-value cell survives).
- [ ] **P0** — `Registrant Organization` → `Best Education Page Network Ltd.`
- [ ] Both status badges (`clientTransferProhibited`, `autoRenewPeriod`)
      survive in the Status row.
- [ ] The two regions are separated by a `---` horizontal rule in one document.
- [ ] **P0** — No nav-bar text ("Whois Lookup / DNS / Reverse IP / Premium")
      appears in the output.
- [ ] **P0** — The hidden SEO-stuffing block text ("cheap domain whois lookup
      free", "bulk whois api cheap price") is **absent** — display:none filter works.
- [ ] The `visibility:hidden` "screen-scraper misdirection" sentence is absent.
- [ ] The `opacity:0` "zero-opacity tracking text" is absent.
- [ ] No ad-box placeholder text ("ADVERTISEMENT — 970×90") unless the ad box
      was inside the picked region (it isn't — control: should be absent).

### Second pass — full-section clip

6. Undo/restart picker with `Esc`, then clip the entire `<main>` column
   (hover low, expand upward with `↑`/`[` until the layout container is captured).
- [ ] **P0** — The "Historical Records" **real `<table>`** renders as a proper
      GFM table: header row `Date / Event / Registrar / Name Servers`, 4 data rows,
      2019 GoDaddy row intact.
- [ ] The `<details>` "View raw whois output" is **expanded** in the output even
      if never opened in the browser — bold summary line plus the raw whois text
      (or the `<pre>` block as fenced code) follows it.
- [ ] The search-box input value `besteducationpage.com` — if inside the clip —
      renders as inline code text rather than vanishing. (The nav search box is
      outside `<main>`; verify input serialization instead with the newsletter
      field or skip — see fixture `inputs` note below.)
- [ ] No sidebar content ("Popular TLDs", "Recently Looked Up") leaks into the clip.
- [ ] Token savings line shows the clip is a small fraction of full page
      (expected: well under 50% even for the whole `<main>` column).

### Keyboard traversal check

- [ ] Hovering a `.kv-value` span then pressing `↑` twice reaches `.kv-grid`
      and `.whois-section` in order; `↓` shrinks back. No stuck states,
      no selecting `<body>` past the top.

---

## 2. `article.html` — Readability-class content (P0)

**What it tests:** standard article fidelity — headings, lists, code, links,
images, blockquote — plus the 3 output modes.

### Steps

1. Open the fixture. Activate with **`Alt+Shift+E`**.
2. Hover the article body and pin `article#main-article` (one click).
3. `Enter` → inspect markdown in all three modes (toggle in panel).

### Expected output characteristics

- [ ] **P0** — `#`/`##`/`###` heading hierarchy matches h1/h2/h3 exactly
      (1×h1, 2×h2… verify count: h1 ×1, h2 ×3, h3 ×2).
- [ ] Bulleted list (3 items, "Read the error message twice…") and numbered
      list (4 items, "Sketch the data flow…") survive with correct markers.
- [ ] **P0** — The Python `<pre><code>` block renders as a fenced code block
      with content intact (`import requests` … `print(link…`). No HTML entity
      garbage — `->` readable, quotes correct.
- [ ] Inline code `` `curl -s URL | grep …` `` survives as inline code.
- [ ] Pullquote renders as a `>` blockquote containing "The expert at anything…".
- [ ] Image with alt → in **llm mode** becomes `[img: Line chart showing skill
      compounding…]`; image with empty alt is dropped entirely.
- [ ] **Mode differences verified:**
      - llm: link text present, URLs stripped (`this meta-analysis` without href).
      - reference: URLs present (`https://example.com/studies/…`), images stripped.
      - archive: both URLs and full image syntax present.
- [ ] Sidebar content ("Popular posts", newsletter input) and footer absent.
- [ ] No nav text ("Essays / Notes / Book Notes") in output.
- [ ] Tag pill links at article bottom appear as plain-ish text/links — they
      are inside the article element, so presence is correct, absence is a fail.

---

## 3. `card-grid.html` — card layouts + colspan/rowspan table (P0)

**What it tests:** non-tabular repeated card structure, comparison-table
normalization with colspan/rowspan expansion, mixed currency text.

### Steps

1. Open the fixture. Use **right-click → "Clip region as Markdown"**.
2. Pin just the featured middle "Growth" card. Finish. Check output.
3. Re-pick: pin the whole `#pricing-cards` grid. Finish. Check output.
4. Re-pick: pin the comparison `<table class="cmp">`. Finish. Check output.

### Expected output characteristics

Single card clip:

- [ ] Plan name "Growth", price `$7.95/mo`, and all 6 feature list items
      present — including the struck-through "Priority support" item
      (ideally rendered with `~~strikethrough~~` or marked as unavailable;
      must not silently vanish).
- [ ] Ribbon text "Most popular" — presence acceptable, absence acceptable
      (it's decorative); note actual behavior here: ______.

Full grid clip:

- [ ] **P0** — All three plans (Starter/Growth/Scale) distinguishable in output,
      each with its own price: `$3.95`, `$7.95`, `$19.95`.
- [ ] Mixed currency alt-prices survive as text: `€3.60`, `৳470`, `£6.30`,
      `৳2,370` (Bengali taka sign must not be mangled).
- [ ] CTA link text "Choose Starter/Growth/Scale" — in llm mode URLs stripped.

Comparison table clip:

- [ ] **P0** — GFM table produced despite `colspan`/`rowspan`:
      the two-column row-header structure is flattened sanely (either merged
      into one column or repeated — both acceptable; **garbled/missing rows
      are a fail**).
- [ ] The "Bandwidth / Metered / Overage price" rowspan pair both appear.
- [ ] Group header rows ("Core resources", "Support & SLA") appear as rows
      or section separators — not silently dropped.
- [ ] Overage prices correct: `$0.10/GB`, `$0.08/GB`, `$0.05/GB`.

---

## 4. `shadow-dom.html` — shadow piercing (P0)

**What it tests:** extractor's shadow-DOM piercing. The entire report widget
lives inside `<health-report>`'s open shadow root.

### Steps

1. Open the fixture. Confirm in devtools that
   `document.querySelector('.kv-row')` returns `null` in the light DOM.
2. Activate picker via the **popup button** ("Pick a region").
3. Hover the rendered health-report widget. Note whether hover highlight
   lands on the `<health-report>` host or can reach inner shadow content.
4. Pin the widget, `Enter`, inspect output.

### Expected output characteristics

- [ ] **P0** — The markdown contains `Scan date` → `2025-11-14 08:30 UTC`.
- [ ] **P0** — Key-value rows present: Server (nginx/1.24.0), CDN (Cloudflare,
      91%), SSL expires `2026-01-09`, Uptime `99.97%`.
- [ ] **P0** — The checks table survives: at minimum the FAIL row
      ("Mixed content … 2 images loaded over http on /about") and the two
      WARN rows are present. An LLM reading the output must be able to say
      which checks failed.
- [ ] Score `87 / 100` appears.
- [ ] The `<uptime-badge>` shadow content ("12 months incident-free streak")
      appears when the `.below` panel is clipped.
- [ ] The light-DOM control paragraph ("This ordinary paragraph…") coexists
      correctly with shadow content in a combined multi-select clip.
- [ ] KNOWN LIMITATION? If the picker cannot hover *inside* the shadow root
      but extraction still pierces correctly from the host element, record
      that as acceptable for v1 (extraction fidelity is the P0, hover depth
      is P2). Actual behavior: ______.

---

## 5. `data-table.html` — dense/adversarial tables (P0)

**What it tests:** table normalization under stress — nested table inside a
cell, colspans, rowspans, `th[scope]`, `<caption>`, `<tfoot>`, and a table
hidden inside closed `<details>`.

### Steps

1. Open the fixture. **Do not open the `<details>`** — leave it collapsed.
2. Pin the main "Table 1" panel (`.panel` containing consolidated revenue).
   `Enter`, inspect.
3. Separately pin the `<details class="panel">` element. `Enter`, inspect.

### Expected output characteristics

Main table clip:

- [ ] **P0** — GFM table produced with product-line columns
      Hardware/Software/Services/Total/YoY.
- [ ] The two-row `<thead>` (merged "Product line" colspan) is flattened into
      a single usable header row.
- [ ] North America row correct: `1,240.5 | 2,118.9 | 764.2 | 4,123.6 | +8.4%`
      (order and values).
- [ ] **P0** — The nested APAC country table (Bangladesh/India/Singapore rows)
      either renders as its own flattened table or inline rows — its **data
      must not be lost** (`120.4`, `210.8`, `310.7`, … present somewhere).
      Fully garbled nesting is a fail; imperfect-but-readable is a pass. Note
      actual rendering: ______.
- [ ] `th scope="row"` row headers (North America, Europe…) act as first
      column cells, not dropped.
- [ ] `<tfoot>` grand-total row present: `10,112.4` and `+6.8%`.
- [ ] The `<caption>` text appears as a heading or bold line.

Details clip:

- [ ] **P0** — Even though the `<details>` was never opened in the browser,
      Table 2's quarterly rows are present in the markdown (extractor force-expands).
      `Q4 2024` column values like `1,802.2` / `791.5` must appear.
- [ ] Summary line ("Quarterly trend detail…") renders as bold text or heading.

---

## 6. Acceptance criteria (PLAN.md §10) — the LLM comprehension test (P0, release gate)

This is the product-defining test. Perform it after fixture 1 passes:

1. Clip the whois `#registry-info` + `#contact-info` regions (LLM-lean mode).
2. Paste the markdown verbatim into a fresh Claude/ChatGPT/Gemini session with
   no other context, then ask:
   - **"What is the registrant organization?"**
     → must answer `Best Education Page Network Ltd.`
   - **"When does the domain expire?"**
     → must answer `2027-03-22` (or March 22, 2027).
   - **"List the name servers."**
     → must list all three: ns1/ns2/ns3.netizenhost.net.
   - **"Who is the registrar?"** → NameCheap, Inc.
   - **"When was it originally registered?"** → 2019-03-22.
- [ ] **P0** — 100% of the five questions answered correctly with no
      clarification needed.
- [ ] Token cost of the whois clip ≤ 5% of the full-page equivalent (read the
      panel savings line — target ≈97%+ saved for a tight region clip).
      Actual: clip ___ tokens · full page ___ tokens · saved ___%.
- [ ] Selection-to-clipboard achieved in ≤ 3 clicks/keys for the repeat case
      (activate → click region → Enter/copy).
- [ ] Zero network calls: devtools Network tab open during the whole fixture
      session shows no requests beyond the initial `file://` load (no
      analytics, no CDN, nothing).

---

## 7. Real-world test targets (live-site matrix)

Run after fixtures pass. These are the PLAN.md §7 test-matrix sites. Live
sites change — record the date and note layout drift rather than treating
cosmetic differences as failures.

| # | Target | What it exercises | Key checks | Result |
|---|--------|-------------------|------------|--------|
| R1 | **who.is** — look up a real domain you control (e.g. `campusmaster.digital` or any cheap test domain) | THE flagship case on the real site | kv-grid rule fires on real markup; registrar/expiry/nameservers correct; rerun §6 LLM test with real data | ☐ |
| R2 | **GitHub repo page** (e.g. `github.com/hridoythebest/Claude-OSINT`) | dense mixed UI, tables in README, React-ish partial DOM | clip README rendered region: headings/code/tables survive; no nav chrome leaks; stars/forks noise excluded when only README clipped | ☐ |
| R3 | **Wikipedia article** (any long article, e.g. `en.wikipedia.org/wiki/Web_scraping`) | canonical article conversion baseline | headings/refs/infobox behavior sane; reference-mode keeps citation links; compare against Readability auto-detect mode | ☐ |
| R4 | **msn.com** | production shadow-DOM heavy site | picker doesn't crash; clipping a card or module yields real content, not empty output; document any region that yields nothing (shadow piercing depth) | ☐ |
| R5 | **A docs page heavy in `<details>`/`<summary>`** — e.g. MDN HTML reference pages or a GitHub docs page using collapsibles | details expansion on live markup | collapsed sections appear expanded in markdown; summary lines preserved | ☐ |

Notes/observations per target (record date, browser, extension commit):

```
R1 who.is:                 date ____  ______________________________
R2 github:                 date ____  ______________________________
R3 wikipedia:              date ____  ______________________________
R4 msn.com:                date ____  ______________________________
R5 docs page:              date ____  ______________________________
```

---

## 8. Cross-cutting regression checks (run once per pass, any fixture)

- [ ] Multi-select ordering: pin regions in non-visual order (bottom first,
      top second) — output order follows click order, badges numbered correctly.
- [ ] `Esc` with zero picks exits silently; no panel appears, no errors in
      the page console (`chrome-extension` errors) — check devtools console.
- [ ] Reload the page mid-pick — overlays gone, no zombie state.
- [ ] Options page: change default mode to `reference`, reload fixture,
      new clip respects it.
- [ ] Frontmatter toggle on: YAML block present with title/url/date/selection
      mode; toggle off: absent.
- [ ] Test in a second browser (Firefox MV3 or Edge) — at minimum fixture 1
      and fixture 4 pass identically.
- [ ] Performance: hover highlighting a dense page (data-table.html) shows no
      visible lag/jank while moving the mouse quickly.

## Pass/fail legend

- **P0** = release-blocking. Any P0 fail → do not ship, file issue.
- Non-P0 fails → record in the notes line for the fixture and triage.
- `______` blanks are for recording actual behavior when spec allows variance.
