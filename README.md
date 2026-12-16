# TrendRadar

**TrendRadar** is a full-stack social listening and emerging trend discovery platform prototype built with Next.js (App Router), TypeScript, Tailwind CSS, Recharts, and SQLite.

Unlike traditional social listening dashboards that highlight whatever already has the highest raw mention volume, TrendRadar focuses on **momentum before peak saturation** — combining velocity, acceleration, winsorized engagement shift, novelty, cross-platform corroboration, and Bayesian sample-size confidence damping to separate genuine emerging trends from mature incumbents, low-volume false positives, and short-lived viral spikes.

> **Evaluation & Transparency Note:** Out of the box (with no API keys configured), TrendRadar boots directly into the dashboard using a **deterministic 36-day simulated dataset** and a clearly labeled **rule-based intelligence mode**. Every record, alert, citation, and chart explicitly tags whether data is `LIVE`, `IMPORTED`, or `SIMULATED`. Unsupported social platforms are exposed strictly as non-functional interface stubs and never fabricate records.

---

## Portfolio Screenshots

Captured directly from the running production build (`next start`) in Chromium via Playwright with **0 console errors and 0 warnings**.

| Overview (`1440×900`) | Trend Discovery (`1440×900`) |
| --- | --- |
| ![Overview](portfolio/01-overview.png) | ![Trend Discovery](portfolio/02-trend-discovery.png) |

| Trend Details (`1440×900`) | Social Monitoring (`1440×900`) |
| --- | --- |
| ![Trend Details](portfolio/03-trend-details.png) | ![Social Monitoring](portfolio/04-social-monitoring.png) |

| AI Intelligence (`1440×900`) | Alerts & Reports (`1920×1080` side-by-side) |
| --- | --- |
| ![AI Intelligence](portfolio/05-ai-intelligence.png) | ![Alerts and Reports](portfolio/06-alerts-and-reports.png) |

| Settings (`1440×900`) |
| --- |
| ![Settings](portfolio/07-settings.png) |

<details>
<summary>Before &amp; after UI redesign comparison (v1 baselines archived in <code>portfolio/before/</code>)</summary>

| View | Before (v1) | After (v2) |
| --- | --- | --- |
| Overview (`1440×900`) | ![Overview before](portfolio/before/01-overview.png) | ![Overview after](portfolio/01-overview.png) |
| Trend Discovery (`1440×900`) | ![Discovery before](portfolio/before/02-trend-discovery.png) | ![Discovery after](portfolio/02-trend-discovery.png) |
| Trend Details (`1440×900`) | ![Details before](portfolio/before/03-trend-details.png) | ![Details after](portfolio/03-trend-details.png) |
| Social Monitoring (`1440×900`) | ![Monitoring before](portfolio/before/04-social-monitoring.png) | ![Monitoring after](portfolio/04-social-monitoring.png) |
| AI Intelligence (`1440×900`) | ![AI before](portfolio/before/05-ai-intelligence.png) | ![AI after](portfolio/05-ai-intelligence.png) |
| Alerts &amp; Reports (`1920×1080`) | ![Alerts & Reports before](portfolio/before/06-alerts-and-reports.png) | ![Alerts & Reports after](portfolio/06-alerts-and-reports.png) |
| Settings (`1440×900`) | ![Settings before](portfolio/before/before-07-settings.png) | ![Settings after](portfolio/07-settings.png) |

</details>

---

## End-to-End Architecture

```text
┌───────────────────────────┐
│  Modular Source Adapters  │  YouTube Data API v3 · Reddit OAuth2 · CSV Import
│  src/lib/collectors/      │  Deterministic Demo + Replay · X/TikTok/IG Stubs
└─────────────┬─────────────┘
              ▼
┌───────────────────────────┐
│  Normalization & Dedup    │  Common post schema · HTML/URL sanitization
│  normalize.ts + SQLite    │  UNIQUE(platform:post_id) + SHA-256 content_hash
└─────────────┬─────────────┘
              ▼
┌───────────────────────────┐
│  Topic Clustering         │  Stopword filter · Unigram/bigram TF-IDF
│  engine/clustering.ts     │  Anchored hints + cosine similarity centroiding
└─────────────┬─────────────┘
              ▼
┌───────────────────────────┐
│  Trend Scoring Engine     │  6 normalized factors · Laplace baseline smoothing
│  engine/scoring.ts        │  IQR outlier winsorization · Confidence damping
└─────────────┬─────────────┘
              ▼
┌───────────────────────────┐
│  Alerts & AI Synthesis    │  Persistent score/growth/keyword rules
│  engine/alerts.ts + ai/   │  Gemini / OpenAI (optional) or Rule-Based mode
└─────────────┬─────────────┘
              ▼
┌───────────────────────────┐
│  Dashboard & Exports      │  Overview · Discovery · Details · Monitoring
│  Next.js App Router       │  AI Studio · Alerts · CSV & Print/PDF Reports
└───────────────────────────┘
```

### Repository Structure

```text
trendradar/
├── components.json              # shadcn registry config pointing @uiarc to uiarc.dev
├── portfolio/                   # Actual Playwright screenshots (1440×900 & 1920×1080)
│   └── before/                  # Archived v1 baseline screenshots for before/after comparison
├── src/
│   ├── app/
│   │   ├── api/                 # 17 Node.js runtime REST endpoints (health, overview, trends,
│   │   │                        #   posts, sources, collect/sync, collect/csv, demo/replay,
│   │   │                        #   demo/reset, ai/insights, alerts, alerts/rules, reports, settings)
│   │   ├── ai-intelligence/     # Two-pane research desk for grounded executive & topic memos
│   │   ├── alerts/              # Split triage console, rules ledger, New Rule dialog, alert history
│   │   ├── monitoring/          # Adapter health ledger, CSV import dialog, run rail, post feed
│   │   ├── reports/             # Editorial briefing sheet, CSV export, @media print layout
│   │   ├── settings/            # Two-column grouped scoring weights, windows, AI & collector config
│   │   ├── trends/              # Ranking-table-first Trend Discovery (+ Cards) & [id] dossier
│   │   ├── globals.css          # Obsidian-slate tokens, UIArc overrides, @media print rules
│   │   ├── icon.svg             # Flat obsidian-slate & mineral teal radar SVG favicon
│   │   ├── layout.tsx           # Root layout (IBM Plex Sans/Mono, MotionProvider, AppShell)
│   │   └── page.tsx             # Overview dashboard (no marketing landing page)
│   ├── components/
│   │   ├── arc/                 # 9 selective free/MIT UIArc components + foundation/motion tokens
│   │   └── *.tsx                # AppShell, Indicators, Charts (Recharts), InsightPanel,
│   │                            #   MotionProvider, Sparkline, States
│   └── lib/
│       ├── ai/service.ts        # Grounded Gemini / OpenAI / deterministic Rule-Based synthesis
│       ├── collectors/          # Adapter interface, HTTP retry/rate-limit, normalize, YouTube,
│       │                        #   Reddit, RFC-4180 CSV, deterministic demo/replay, stubs
│       ├── db/                  # node:sqlite connection/schema + typed repository layer
│       ├── engine/              # TF-IDF keywords, hybrid clustering, trend scoring, alert eval
│       ├── services/            # Ingestion pipeline & intelligence report / CSV builder
│       ├── format.ts            # Shared number, typographic-minus, date & platform formatters
│       └── types.ts             # Shared TypeScript interfaces and weight normalization
├── tests/                       # Vitest unit & integration suites
├── .env.example                 # Documented environment variable template
└── package.json
```

### Technology Stack

- **Framework:** Next.js 16.5 (App Router, Turbopack), React 19, TypeScript (`strict: true`)
- **Styling & UI Primitives:** Tailwind CSS v4 (obsidian-slate `#0b0d0f` / `#13171b` surfaces, hairline dividers, restrained mineral teal `#52bfb2` signal accent, print stylesheet), `IBM Plex Sans` + `IBM Plex Mono`, selective free/MIT [UIArc](https://uiarc.dev) components (`motion` + Radix primitives)
- **Charts & Icons:** Recharts (area, multi-line, stacked bar, composed bar+line), inline SVG sparklines, Lucide React
- **Persistence:** SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`, WAL mode, foreign keys) — zero native C++ build toolchain required
- **Validation & Testing:** Zod, Vitest
- **Optional AI:** `@google/genai` (Gemini Interactions API, default `gemini-4-hydrogen`) or OpenAI Chat Completions REST API (default `gpt-4o-mini`), falling back to deterministic rule-based analysis

### UI Design System & UIArc Integration

The interface follows a **quiet institutional intelligence** aesthetic without marketing chrome, glowing gradients, nested card stacks, or indiscriminate badge clutter:

- **Palette & Typography:** Obsidian-slate neutral ramp (`#0b0d0f` canvas, `#0f1215` rail, `#13171b` surface, `#1a2027` raised), hairline separators, chalk-ivory primary CTA buttons, restrained mineral teal (`#52bfb2`) signal accent, and `IBM Plex Sans` paired with `IBM Plex Mono` (`tabular-nums` and typographic minus `−`).
- **Non-Judgmental Semantic Encoding:** Lifecycle and directional states avoid blanket green/red polarity — `Accelerating` (`#52bfb2`), `Emerging` (`#7ba8d4`), `Established` (`#8d97a2`), and `Declining` (`#c89a64` warm ochre). Crimson (`#d46b6b`) is reserved strictly for actual errors and critical alerts.
- **Purpose-Built Layouts:** Each route uses a structure suited to its workflow — Overview opens with a hairline 4-column metric strip, asymmetric `8/4` momentum chart + executive summary/platform mix, and full-width ranked table; Trend Discovery defaults to a sortable comparison table (with optional Cards view); Trend Details reads as an analytical dossier; Social Monitoring presents a compact adapter health ledger with dimmed `Planned` stubs and an `8/4` feed/runs split; AI Intelligence is a two-pane sticky-index research desk; Alerts pairs a switch-controlled rules ledger with a triage feed and `New rule` dialog; Reports renders a centered editorial briefing sheet with a white-paper `@media print` stylesheet; Settings uses a 2-column hairline configuration form.
- **Motion & Accessibility:** Built around dark-mode, responsive-table, and keyboard accessibility practices informed by **Modern Web Guidance** — `MotionProvider` enforces `<MotionConfig reducedMotion="user">`, loading skeletons stop shimmering under `prefers-reduced-motion`, a skip-to-content link and `:focus-visible` outlines support keyboard traversal, sortable headers expose `aria-sort`, and wide tables scroll inside focusable regions without page overflow.
- **Selective UIArc Components (0 Pro items):** Installed via the official shadcn `@uiarc` registry (`https://uiarc.dev/r/{name}.json`) into `src/components/arc/`: `arc-foundation`, `arc-motion-tokens`, `button`, `segmented-control`, `tabs`, `dialog`, `tooltip`, `switch`, `select`, `dropdown-menu`, and `slider`. Default UIArc consumer radii and heights are overridden in `globals.css` (imported after `foundation.css`), and an optional `hideLabel` prop was added to `select.tsx`.
  - *Upstream registry patch note:* Payloads fetched from the live `@uiarc` registry had `.filter(Boolean).join(" ")` minified to `.filter(Boolean).join("")` across 7 TSX files (`button`, `dialog`, `dropdown-menu`, `select`, `slider`, `switch`, `tabs`) and `event.key === " "` minified to `""` in `switch.tsx`. Both whitespace bugs were restored locally (while preserving intentional `node.map(labelKey).join("")` in `button.tsx`).

---

## Setup Instructions

### Prerequisites

- **Node.js `>= 22.13.0`** (verified on `v22.14.0` — required for built-in `node:sqlite`)
- **npm `>= 10`**

### Local Quick Start

```bash
git clone https://github.com/gmaanx/trendradar.git
cd trendradar
npm install
npm run dev
```

Open **http://localhost:3000**. On first request, TrendRadar automatically creates `data/trendradar.db`, seeds the deterministic 36-day simulated baseline (336 unique records + 5 intentional duplicates caught by deduplication), creates 4 default alert rules, computes clusters/scores, and opens straight into the Overview dashboard.

### Production Build & Run

```bash
npm run build
npm run start
```

### Optional Environment Variables

Copy `.env.example` to `.env.local` and configure only the services you want to enable:

```bash
cp .env.example .env.local
```

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `TRENDRADAR_DB_PATH` | No | `./data/trendradar.db` (`/tmp/trendradar.db` on Vercel) | SQLite database file path |
| `YOUTUBE_API_KEY` | No | — | Enables live YouTube Data API v3 adapter |
| `REDDIT_CLIENT_ID` | No | — | Enables live Reddit OAuth2 adapter |
| `REDDIT_CLIENT_SECRET` | No | — | Enables live Reddit OAuth2 adapter |
| `REDDIT_USER_AGENT` | No | `TrendRadar/1.0 (social-listening-prototype)` | Required User-Agent header for Reddit API |
| `GEMINI_API_KEY` | No | — | Enables grounded Gemini insights (`@google/genai`) |
| `GEMINI_MODEL` | No | `gemini-4-hydrogen` | Gemini model ID |
| `OPENAI_API_KEY` | No | — | Enables grounded OpenAI insights |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | OpenAI model ID |

Never commit `.env` or `.env.local` (both are excluded in `.gitignore`).

---

## Data Schema

### Normalized Record Schema (`posts`)

All source adapters map incoming records through `src/lib/collectors/normalize.ts` into a common structure:

| Column | Type | Notes |
| --- | --- | --- |
| `dedup_key` | `TEXT UNIQUE` | `${platform}:${post_id}` (primary deduplication layer) |
| `content_hash` | `TEXT` (indexed) | SHA-256 of normalized `platform \| UTC_day \| title \| content` (catches repost duplicates with new IDs) |
| `platform` | `TEXT` | Normalized platform identifier (`youtube`, `reddit`, `community`, `csv`, etc.) |
| `post_id` | `TEXT` | External ID (or deterministic hash-derived ID if omitted in CSV) |
| `title` / `content` | `TEXT` | HTML-stripped, whitespace-normalized text |
| `topic_hint` / `topic_id` | `TEXT` | Optional source hint and final assigned cluster slug |
| `published_at` | `TEXT` | ISO 8601 UTC timestamp |
| `likes`, `comments`, `shares`, `views` | `INTEGER` (nullable) | Missing or invalid values stay `NULL` (never coerced to fake data) so completeness is tracked |
| `engagement_score` | `REAL` | `likes×1 + comments×3 + shares×5 + views×0.02` over non-null fields |
| `source_url` | `TEXT` | Sanitized `http:` / `https:` URL only |
| `collected_at` | `TEXT` | ISO 8601 UTC ingestion timestamp |
| `origin` | `TEXT` | Strictly `live`, `imported`, or `simulated` |
| `replay_batch` | `INTEGER` | `0` for base/non-replay; `1..3` for demo replay batches |

### Supporting Tables

- **`topics`** — Materialized cluster summaries, lifecycle stage, score, confidence, weighted breakdown JSON, daily timeseries JSON, keywords JSON, and origin counts.
- **`collection_runs`** — Audit log of every ingestion run (`source`, `origin`, `status`, `records_fetched`, `records_inserted`, `records_deduplicated`, `records_rejected`, `message`, timestamps).
- **`alert_rules`** — Persistent user-configured rules (`score_threshold`, `growth_threshold`, `keyword_watch`, `min_confidence`, `severity`, `enabled`).
- **`alerts`** — Triggered alert history with unique deduplication `fingerprint`, metric snapshot, origin summary, and `acknowledged` state.
- **`ai_insights`** — Cached executive and topic briefs keyed by `(scope, topic_id, data_fingerprint)` with `provider` and `model` recorded.
- **`settings`** — Key-value JSON persistence for scoring weights, observation windows, AI provider preference, live adapter queries, and demo replay state.

---

## Trend Scoring Methodology

Scoring runs inside `src/lib/engine/scoring.ts` (pure TypeScript, zero DB dependency, fully configurable from `/settings`).

1. **Observation Windows:** Anchored to the latest `published_at` timestamp in the dataset so results remain reproducible regardless of wall-clock time. Defaults: **7-day recent window**, **23-day prior baseline**, and **3-day acceleration sub-windows** (latest 3d vs preceding 3d).
2. **Six Normalized Factors (0–100 each):**
   - **Growth Velocity (default 28%):** Percentage change between recent daily rate and Laplace-smoothed baseline daily rate, mapped through a bounded smooth curve (`0% → 20`, `+150% → ~76`, negative declines → `0–20`).
   - **Growth Acceleration (default 22%):** Percentage-point difference between the latest sub-window growth and preceding sub-window growth, mapped via a logistic curve.
   - **Engagement Velocity (default 16%):** Percentage change in winsorized daily engagement rate versus smoothed baseline engagement rate.
   - **Topic Novelty (default 14%):** Damped recency share `recent / (total + 2)` plus a small youth bonus for newly appearing clusters.
   - **Cross-Platform Presence (default 10%):** Distinct active platforms in the recent window weighted by Shannon entropy balance (1 platform → `26`, 2 → `58–78`, 3+ → `82–100`).
   - **Volume Support (default 10%):** Diminishing-returns curve `100 × (1 − e^(−recent / 11))` so tiny 2–3 post clusters stay muted without handing incumbents an automatic win on raw size alone.
3. **Statistical Safeguards:**
   - **Zero-baseline smoothing:** Adds a Laplace prior (`α = 3.0` posts over the baseline window) so `0 → 3` mentions never yields `Infinity%`.
   - **Outlier winsorization:** Caps single-post engagement above Tukey's upper fence `max(Q3 + 1.5 × IQR, Q3 × 2.5, 500)` before velocity aggregation.
   - **Confidence score (5–99%) & damping:** Combines Bayesian sample size `n / (n + 8)` (42%), metric completeness (16%), platform corroboration (16%), lifetime history (14%), and daily dispersion (12%), minus outlier penalties. Multiplies the raw weighted score by `0.28 + 0.72 × (confidence / 100)`.
   - **Spike-decay guard:** If a mid-window burst surged above the earlier baseline (`> 1.8×`) and then collapsed sharply (`< 1/2.2×` in the recent window and `≤ 1` mention in the final sub-window), a `×0.62` multiplier is applied and flagged.
4. **Final Score:**

   ```text
   Trend Score = clamp(0, 100, (Σ normalized_factor_i × weight_i) × confidence_damping × spike_decay_multiplier)
   ```

   Every factor's raw value, normalized score, weight, and effective points are persisted in `breakdown_json` and rendered on `/trends/[id]`.
5. **Lifecycle Classification:**
   - **Accelerating:** `growthVelocity ≥ 65%`, `growthAcceleration > 5`, `recentMentions ≥ 12`, `baselineMentions ≥ 6`, `confidence ≥ 52%`, and no spike decay.
   - **Emerging:** `(growthVelocity ≥ 22% OR topicNovelty ≥ 54)`, `baselineMentions < 42`, and not declining/accelerating/spike-decay.
   - **Declining:** `growthVelocity ≤ -15%`, or spike decay collapsed velocity below `5%`.
   - **Established:** Steady topics with moderate/high historical baseline and lower breakout growth.

### Hybrid Topic Clustering

`src/lib/engine/clustering.ts` assigns tagged records (carrying a `topic_hint` from CSV exports or structured feeds) to canonical anchored clusters, then embeds untagged records (such as live YouTube/Reddit API hits or unlabeled CSV imports) using unigram/bigram TF-IDF and attaches them to existing centroids via cosine similarity (`threshold = 0.20`). Novel untagged records form new single-pass clusters named from their highest-scoring distinctive bigrams.

---

## API Integration Instructions

- **YouTube Data API v3 (`src/lib/collectors/youtube.ts`):** Set `YOUTUBE_API_KEY`. Uses `search` (`order=date`) + `videos` (`part=statistics`) with exponential backoff, jitter, timeout, and `Retry-After` handling for `429`/`5xx`. Trigger from **Social Monitoring → Manual Sync (Live APIs)** or `POST /api/collect/sync`.
- **Reddit OAuth2 API (`src/lib/collectors/reddit.ts`):** Set `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, and `REDDIT_USER_AGENT`. Authenticates via `client_credentials` and queries `oauth.reddit.com/r/{subreddits}/search` (or `/new`). Customize subreddits and queries in **Settings**.
- **CSV Historical Import (`src/lib/collectors/csv.ts`):** Open **Social Monitoring → Import CSV** (or `POST /api/collect/csv`) to upload a `.csv` file (up to 2 MB) or paste rows. Download the sample template via `GET /api/collect/csv/template`.
- **Unsupported Platform Stubs (`src/lib/collectors/stubs.ts`):** `X (Twitter) API v2`, `TikTok Research API`, and `Instagram Graph API` implement the same `SourceAdapter` interface with `supported: false` and return `status: "unsupported"` with zero fabricated records.
- **Optional AI (`src/lib/ai/service.ts`):** Set `GEMINI_API_KEY` or `OPENAI_API_KEY`. LLM calls receive a strict JSON grounding packet containing only computed metrics and representative stored records, validated with Zod; citations are attached directly from SQLite rows. Any API failure automatically falls back to clearly labeled rule-based mode with the fallback reason displayed.

---

## Demo Mode & Replay Instructions

The deterministic baseline (`src/lib/collectors/demo.ts`, Mulberry32 PRNG seed `20261216`) generates **36 days** of simulated records (2026-11-08 through 2026-12-13) spanning all 6 required behavioral archetypes plus 2 supporting topics. All simulated URLs point to `https://example.org/simulated/...` so they are unmistakably non-live.

### Actual Computed Step 0 Baseline Rankings

| Rank | Topic | Pattern Demonstrated | Lifecycle | Score | Velocity | Confidence | Rec / Total | Flags |
| ---: | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| 1 | Local-First AI Coding Agents | Rapidly accelerating | Accelerating | `83.6` | `+341.9%` | `89.7%` | `39 / 67` | — |
| 2 | Sodium-Ion Home Batteries | Genuinely emerging | Emerging | `70.3` | `+201.2%` | `79.6%` | `11 / 22` | — |
| 3 | MCP Server Security | Genuinely emerging (replay breakout) | Emerging | `68.5` | `+198.7%` | `77.5%` | `10 / 18` | — |
| 4 | Smart Ring Recovery Metrics | Established high-volume | Established | `48.5` | `+50.4%` | `87.4%` | `27 / 94` | — |
| 5 | Cloud FinOps Dashboards | Established steady | Established | `34.8` | `-3.8%` | `80.5%` | `12 / 59` | — |
| 6 | Acoustic Glass Keyboards | Low-volume false positive | Emerging | `34.1` | `+228.6%` | `40.2%` | `3 / 3` | Low sample, zero baseline |
| 7 | No-Code NFT Storefronts | Declining | Declining | `8.0` | `-92.4%` | `41.7%` | `1 / 56` | — |
| 8 | Ultrasonic Coffee Tumbler | Temporary engagement spike | Declining | `6.4` | `-63.5%` | `37.4%` | `2 / 17` | Spike decay, 1 outlier capped |

### Demo Replay Controls

Open the **Replay · 0/3** dropdown menu in the sticky top bar (or use **Settings**) and select **Advance demo +1 day** to sequentially step through 3 deterministic daily batches (the same menu also offers **Sync live API sources** and **Reset demo to baseline**):

1. **Batch 1 (`2026-12-14`):** *MCP Server Security* surges across 3 platforms; a brand-new cluster (*Solid-State Micro-Coolers*) breaks out; 2 intentional duplicates are rejected; new alerts trigger.
2. **Batch 2 (`2026-12-15`):** *Sodium-Ion Home Batteries* inflects further; *Solid-State Micro-Coolers* expands across YouTube, Reddit, and Community; 2 intentional duplicates rejected.
3. **Batch 3 (`2026-12-16`):** *Solid-State Micro-Coolers* and *Local-First AI Coding Agents* climb further; 1 intentional duplicate rejected.

Select **Reset demo to baseline** in the top-bar **Replay** menu (or **Reset demo** in **Settings**) to wipe simulated records and restore Step 0 cleanly while preserving imported CSV data and alert rules.

---

## Actual Verified Test Results

All checks below were executed directly against this repository after the final code edit (no live external API credentials configured during verification):

| Check | Command | Result |
| --- | --- | --- |
| Automated unit & integration tests | `npm test` (`vitest run`) | **Pass** — 3 test files, **18 / 18 tests passed** (`2.20s`) |
| TypeScript strict check | `npm run typecheck` (`tsc --noEmit`) | **Pass** — 0 errors |
| ESLint (Next.js core-web-vitals + TS) | `npm run lint` (`eslint .`) | **Pass** — 0 errors, 0 warnings |
| Production build | `npm run build` (`next build`) | **Pass** — compiled in `1.2s` (`1230ms`), TypeScript `6.0s`, 27 routes generated |
| Live API smoke test | Node fetch suite vs `http://localhost:3000` | **Pass** — verified all 8 page routes (`HTTP 200`), sorting/filtering, missing-credential sync (`skipped`, 0 crash), CSV import (`3 inserted`, re-import `3 deduplicated`), Replay Step 1 (`18 inserted`, `2 deduplicated`, `9 new alerts`, *Solid-State Micro-Coolers* added), alert rule create/delete, settings save/restore, CSV report export (`10` lines), and rule-based AI synthesis |
| Browser, responsive & interaction QA | Playwright Chromium against production server | **Pass** — visited all 8 views at `1440×900` (and `960×1080` for composite); **0 horizontal overflows** across all 8 routes × 5 viewports (`1440`, `1280`, `1024`, `768`, `390` px); verified chart hover tooltip, `Top topics` (4 lines) switch, keyboard controls (`Tab` skip link + mineral teal outline, `SegmentedControl` & `Tabs` `ArrowRight`, `Dialog` `Escape`, `Switch` `Space`), mobile nav drawer at `390px`, empty state & filter reset, `aria-sort`, `Table`/`Cards` toggle, Replay advance (`336 → 354 simulated`) & reset, Settings `recentDays=5` persistence across reload (restored to `7`), simulated HTTP `500` error banner + retry skeleton (`9` `.tr-skeleton` blocks) + recovery, and all 7 updated screenshots; **0 console errors, 0 warnings** during normal flows |

> **Honest verification caveat:** Live external calls to YouTube Data API v3, Reddit OAuth2, Gemini API, and OpenAI API were **not** exercised against remote third-party servers because no external API credentials were supplied. Their adapter error/missing-credential paths and fallback behavior were verified instead.

---

## Deployment Notes

- **Node.js Runtime:** Ensure your host uses **Node.js 22.13+** (for `node:sqlite`).
- **Vercel / Serverless:** The app builds cleanly for Vercel and automatically stores SQLite at `/tmp/trendradar.db` when `VERCEL=1` or `AWS_LAMBDA_FUNCTION_NAME` is set. Because serverless `/tmp` storage is **ephemeral** across cold starts and concurrent instances, demo replay, CSV imports, and settings changes will reset on cold starts.
- **Persistent Hosting (Recommended for SQLite):** Deploy to a single-instance container/VM with a persistent volume (e.g., Railway, Fly.io, Render, or a VPS) and point `TRENDRADAR_DB_PATH` to the mounted volume (e.g., `/data/trendradar.db`).
- **Scheduled Collection:** In this prototype, live sync is triggered manually via the UI or `POST /api/collect/sync`. In production, attach a cron scheduler (GitHub Actions, Vercel Cron, or a dedicated worker) calling the collection pipeline on an interval with authentication/secret header protection.

---

## Known Limitations

- **SQLite concurrency & serverless persistence:** Single-file SQLite works well for a prototype and small single-node deployments, but should be replaced by Postgres / LibSQL (Turso) for multi-instance serverless deployments.
- **Lightweight lexical clustering:** TF-IDF cosine similarity works offline without API keys, but does not capture deep synonymy or cross-lingual semantics as accurately as dense vector embeddings.
- **No sentiment or sarcasm model:** Scoring intentionally focuses on structural momentum, engagement velocity, novelty, and data quality rather than claiming unverified sentiment accuracy.
- **No authentication / multi-tenancy:** Designed as a single-workspace evaluation prototype; all API endpoints are unauthenticated locally.
- **Unsupported platform stubs:** X, TikTok, and Instagram are documented stubs pending paid/approved API credentials.
- **In-app alert delivery only:** Alerts persist in SQLite and appear in the dashboard; email, Slack, and webhook dispatch are not wired yet.

## Production Expansion Roadmap

1. **Managed database & vector search:** Migrate SQLite to PostgreSQL + `pgvector` (or Turso/LibSQL) and pair TF-IDF clustering with dense embedding clustering (`gemini-embedding-2` or equivalent) plus scheduled re-clustering.
2. **Background ingestion workers & queues:** Offload collector fetches, retries, rate-limit budgets, and LLM digest generation to a queue/worker (BullMQ, Trigger.dev, or Cloud Run Jobs) with per-tenant quota tracking.
3. **Authentication, RBAC & audit security:** Add workspace auth, API route protection, encrypted per-workspace connector credentials, and rate limiting.
4. **Outbound alert channels:** Dispatch triggered alerts to Slack, Microsoft Teams, webhooks, and scheduled email digests with snooze/escalation policies.
5. **Additional live connectors:** Activate X API v2, TikTok Research API, Hacker News, GitHub Releases, RSS/news feeds, and Substack/newsletter monitoring via the existing `SourceAdapter` contract.
6. **Observability & evaluation harness:** Add structured logging, ingestion freshness SLOs, clustering drift metrics, and backtesting against known historical breakout trends to calibrate scoring weights empirically.
