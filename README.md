# TrendRadar · Signal Intelligence

TrendRadar helps researchers, strategists and product teams spot a change in conversation, check how much evidence supports it and decide what to investigate next. It combines social monitoring, explainable momentum scores and source-linked research briefs in a single SQLite workspace.

![TrendRadar landing page with an illustrative signal scan and simulated scores](portfolio/00-landing.png)

**Try it locally** with Node.js 22.13+ and npm 10+. The demo runs without API keys.

```sh
git clone https://github.com/gmaanx/trendradar.git
cd trendradar
npm ci
npm run dev
```

Open [the landing page](http://localhost:3000) or [go straight to Overview](http://localhost:3000/overview). For a production build, run `npm run build` followed by `npm start`. The first workspace request initializes `data/trendradar.db`.

**All portfolio data is SIMULATED.** The baseline contains 336 unique posts across 36 days and eight topics. The demo uses rule-based summaries. The animated landscape illustrates the idea of signal detection. Its two labels quote baseline scores. The preview switcher uses actual captures from the application.

![Market overview with daily mentions, seven-day average, executive brief and ranked signals](portfolio/01-overview.png)

## Walk through a research decision

The baseline has 94 posts about smart ring recovery metrics and 67 about local-first AI coding agents. The smaller topic leads with a score of 83.6. Open it to inspect recent volume, growth against baseline and the confidence adjustment. Then compare it with acoustic glass keyboards, where a jump in volume rests on just three posts.

| View | What to try |
| --- | --- |
| [Overview](http://localhost:3000/overview) | Switch between volume, leading topics, platforms and origin. The chart tracks daily posts. The blue line in Volume is a trailing seven-day average. |
| [Trend discovery](http://localhost:3000/trends) | Search by name, category or keyword. Select two to four topics to compare trajectories and metrics. Expand a row for additional factors or switch to cards. |
| Trend details at `/trends/[id]` | Follow a topic to inspect confidence, history, the six score contributions, statistical safeguards and supporting posts. |
| [Social monitoring](http://localhost:3000/monitoring) | Check source readiness, sync configured adapters, import CSV and inspect collected records and run history. |
| [AI intelligence](http://localhost:3000/ai-intelligence) | Switch between the executive brief and topic memos. Read opportunities, risks and citations. Check the provider before sharing. |
| [Alerts](http://localhost:3000/alerts) | Save and evaluate a score, growth or keyword rule. Filter the queue, acknowledge an alert or reopen it. |
| [Reports](http://localhost:3000/reports) | Select a period for activity, ranked active topics and evidence. Print to PDF or download a CSV of all topics. The executive summary covers the workspace. |
| [Settings](http://localhost:3000/settings) | Adjust weights, time windows, provider preference and source queries. Saving recalculates rankings. |

Use **Ctrl/Command + K** to find a topic from any workspace page. The Replay menu advances the simulated dataset by one day, up to three times. **Reset demo** replaces simulated posts and clears all alert history and cached briefs before reevaluating rules. It keeps live and imported posts, saved settings and rules.

## Portfolio

Captured with Playwright in Chromium against a local production build. The main gallery uses 1440 × 900 screenshots.

| Discovery | Detail dossier |
| --- | --- |
| ![Ranked topics](portfolio/02-trend-discovery.png) | ![Momentum and confidence](portfolio/03-trend-details.png) |
| **Social monitoring** | **AI intelligence** |
| ![Sources and collected posts](portfolio/04-social-monitoring.png) | ![Executive brief](portfolio/05-ai-intelligence.png) |
| **Alert triage** | **Reports** |
| ![Rules and alert history](portfolio/06-alerts.png) | ![Printable research report](portfolio/07-reports.png) |
| **Settings** | **Design comparison** |
| ![Scoring and provider settings](portfolio/08-settings.png) | [![Overview and Discovery in v2 and v3](portfolio/before-after.png)](portfolio/before-after.png) |

[Full landing page](portfolio/landing-full.png) · [Mobile landing](portfolio/landing-mobile.png) · [Mobile overview](portfolio/overview-mobile.png) · [v2 archive](portfolio/v2/) · [v1 archive](portfolio/before/)

## Design system

The workspace uses Geist with tabular figures and Geist Mono for technical details. Instrument Serif gives the landing page a different reading rhythm. Graphite surfaces (`#0c0e12` and `#15181e`) keep the chart prominent. Mint (`#70dfc2`) identifies primary actions and momentum. Blue (`#92adff`) separates comparison series. Text accompanies color for lifecycle, origin and severity.

Shared tokens live in [globals.css](src/app/globals.css) and map onto the local [UIArc](https://github.com/kuratlielia/uiarc) foundation. Nine installed controls cover buttons, segments, tabs, dialogs, tooltips, switches, selects, dropdowns and sliders. Keep the existing registry whitespace repairs and the Select component’s optional hidden label when updating them. Radix handles focus in dialogs and the navigation drawer. The scan can be paused, and reduced motion keeps the terrain static. Mobile rankings reflow into labeled rows. The report uses a light print stylesheet.

## How the application works

Next.js App Router serves React 19 views and Node.js route handlers. TypeScript, Zod, Tailwind CSS, CSS modules, Recharts, Lucide, Motion and UIArc support the interface. SQLite uses the built-in `node:sqlite` driver with WAL and foreign keys.

1. [Collectors](src/lib/collectors) normalize records, sanitize text and URLs and preserve missing metrics. SQLite checks the platform and post ID plus a normalized content hash.
2. [Clustering](src/lib/engine/clustering.ts) groups tagged posts by topic hints and matches untagged posts using TF-IDF and cosine similarity. Unmatched posts can form new clusters.
3. [Scoring](src/lib/engine/scoring.ts) computes lifecycle, daily series, confidence, flags and effective points. [The pipeline](src/lib/services/pipeline.ts) persists results and evaluates alert rules.
4. [Intelligence](src/lib/ai/service.ts) assembles a brief from computed metrics and stored evidence. [Reports](src/lib/services/reports.ts) combine rankings, evidence and methodology. The [repository](src/lib/db/repository.ts) persists settings, ingestion history, alerts and cached briefs.
5. [API routes](src/app/api) expose health, overview, trends and individual dossiers, posts, sources, sync, CSV upload and template, replay and reset, AI insights, alerts, rules, reports and settings. Existing paths remain available.

## Scoring and interpretation

The latest publication timestamp anchors the default seven-day observation window and preceding 23-day baseline. Acceleration compares two adjacent three-day windows. The six factors each have a normalized score from 0 to 100.

| Factor | Default weight | Evidence |
| --- | ---: | --- |
| Growth velocity | 28% | Change in daily post rate against a smoothed baseline |
| Acceleration | 22% | Change in growth between short windows |
| Engagement velocity | 16% | Change in daily engagement after capping outliers |
| Novelty | 14% | Recent share of mentions and topic age |
| Platform spread | 10% | Source count and balance across platforms |
| Volume support | 10% | Recent sample size with diminishing returns |

```text
score = clamp(weighted sum × (0.28 + 0.72 × confidence / 100) × spike multiplier, 0, 100)
```

A three-post prior smooths empty baselines. Confidence uses sample size, completeness, platform support, history, dispersion and outlier penalties. A detected spike followed by rapid decay applies a 0.62 multiplier. Confidence measures evidence strength. The score cannot predict future demand.

Charts show recorded posts and engagement. Only the current score is stored per topic. Overview origin filters narrow the chart and matching topics. Discovery source filters select matching topics. Scores retain all evidence for those topics. Daily history spans up to 39 days. Reports use UTC calendar days for period counts, while the scoring engine uses configured rolling windows.

## Data sources and setup

Copy `.env.example` to `.env.local` only when configuring services. Restart the server after changing environment variables.

| Origin or service | Configuration |
| --- | --- |
| **SIMULATED** | Deterministic seed and replay. Example URLs and records carry no claim of real activity. |
| **IMPORTED** | Upload or paste up to 2 MB in Monitoring. [Download the CSV template](http://localhost:3000/api/collect/csv/template). A platform name in a CSV does not make a record live. |
| **LIVE** | YouTube uses `YOUTUBE_API_KEY`. Reddit uses `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` and a descriptive `REDDIT_USER_AGENT`. Use manual sync after configuring queries. |
| Gemini and OpenAI | Set `GEMINI_API_KEY` or `OPENAI_API_KEY`, optionally overriding `GEMINI_MODEL` or `OPENAI_MODEL`. A configured provider can receive metrics and representative post content. Missing credentials or provider failures fall back to labeled rule-based analysis. |
| Database | Set `TRENDRADAR_DB_PATH` to a writable file on persistent storage. The serverless fallback in `/tmp` is ephemeral. |

The workspace can contain multiple origins. Adding a live source retains the demo records. X, TikTok and Instagram are unsupported stubs. Alerts are in-app only, and collection is manual. The app has no authentication or tenant isolation. Use a private single-instance deployment with persistent storage. Lexical clustering can miss synonyms and multilingual matches.

## Verification

Tested on Windows with Node.js 22.14.0, npm 10.9.2 and Next.js 16.5.2.

| Check | Result |
| --- | --- |
| `npm test` | 19 passed in 3 suites, including report period coverage and unchanged scoring windows |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm run build` | Passed. Node emitted its experimental SQLite notice. |
| Playwright · Chromium 159 | Inspected 9 views at 1920 × 1080, 1440 × 900, 1280 × 800, 768 × 1024 and 390 × 844. No page-level horizontal overflow in 45 combinations. Chromium logged CSS preload warnings during the viewport sweep. |
| Interaction checks | Passed navigation, keyboard search, chart modes and tooltip, injected HTTP 500 and retry, empty results, comparison, rule creation, pause and deletion, acknowledgement and reopening, settings save and reload, replay and reset, CSV import and duplicate detection, rule-based regeneration, CSV download and PDF creation. |
| Accessibility | Automated axe-core checks of the nine initial desktop views reported no violations for the selected WCAG 2 A, AA and 2.1 AA rules. This is a limited automated check. |

Browser tests used separate SQLite files. Replay advanced the simulated count from 336 to 354 and reset restored 336. Importing the template added three records, and importing it again detected three duplicates. No credentialed requests to YouTube, Reddit, Gemini or OpenAI were verified.
