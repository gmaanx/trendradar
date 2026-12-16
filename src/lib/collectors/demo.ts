import type { RawSourceRecord } from "./types";

/**
 * Mulberry32 deterministic PRNG so every evaluation environment starts with
 * identical simulated records, timestamps, metrics, and replay progressions.
 */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function poisson(rng: () => number, lambda: number): number {
  if (lambda <= 0) return 0;
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > limit && k < 40);
  return k - 1;
}

export const DEMO_BASE_START_UTC = Date.UTC(2026, 10, 8, 0, 0, 0); // 2026-11-08
export const DEMO_BASE_DAYS = 36; // Through 2026-12-13 (replay steps add Dec 14, 15, 16)

interface TopicTemplate {
  slug: string;
  topicHint: string;
  category: string;
  platforms: readonly string[];
  platformWeights: readonly number[];
  authors: readonly string[];
  titles: readonly string[];
  snippets: readonly string[];
  angles: readonly string[];
  /** Returns expected daily mention count for day index 0..35 */
  rateAtDay: (day: number) => number;
  baseLikes: [number, number];
  baseComments: [number, number];
  baseShares: [number, number];
  baseViews: [number, number];
  /** Optional engagement growth multiplier at day index */
  engagementAtDay?: (day: number) => number;
}

const TOPIC_TEMPLATES: readonly TopicTemplate[] = [
  {
    // Pattern 1: Rapidly accelerating (moderate early baseline, steep ramp + surging final 3 days)
    slug: "local-first-ai-coding-agents",
    topicHint: "Local-First AI Coding Agents",
    category: "Developer Tools",
    platforms: ["youtube", "reddit", "community"],
    platformWeights: [0.32, 0.42, 0.26],
    authors: [
      "u/kernel_craft",
      "u/quantized_dev",
      "SystemsBench YT",
      "LocalStack Weekly",
      "u/ml_infra_ops",
      "CompileAndShip",
      "u/offline_engineer",
      "ByteScale Reviews",
    ],
    titles: [
      "Running a local-first AI coding agent completely offline on 32GB unified memory",
      "Benchmarking quantized coding agents against cloud IDE assistants on real refactors",
      "Why our engineering team moved autocomplete and multi-file edits to local coding agents",
      "Sandboxed tool execution for local-first AI coding agents using rootless containers",
      "Zero-telemetry local coding agent setup with hybrid diff indexing and fast speculative decode",
      "Latency vs accuracy: 7-day sprint using strictly offline AI coding agents",
      "How local repository context graphs cut token waste inside coding agent loops",
    ],
    snippets: [
      "Tested multi-file TypeScript refactoring with an offline quantized model and local sandboxed shell tools.",
      "Latency on repository-wide search and patch generation dropped dramatically after enabling prefix caching.",
      "Teams in regulated finance and healthcare are adopting local-first coding agents to keep source code inside private networks.",
      "Compared deterministic test-loop completion rates across four open-weight coding agent runtimes on laptop hardware.",
      "Combining AST-aware symbol retrieval with a local coding agent loop eliminated most context truncation failures.",
      "Developers reported fewer rate-limit interruptions and predictable hardware budgets versus per-seat API billing.",
    ],
    angles: [
      "Includes memory profiling and thermal logs across a 4-hour coding session.",
      "Full reproduction script, prompt harness, and diff pass-rate table attached.",
      "Focuses on security boundaries, file-system permissions, and offline CI verification.",
      "Compares cold-start index time on a 180k-line monorepo.",
    ],
    rateAtDay: (d) => {
      if (d < 14) return 0.7;
      if (d < 22) return 1.1;
      if (d < 28) return 1.9;
      if (d < 32) return 3.6;
      return 6.8;
    },
    baseLikes: [90, 420],
    baseComments: [18, 95],
    baseShares: [12, 68],
    baseViews: [4200, 29000],
    engagementAtDay: (d) => (d < 24 ? 0.75 : d < 32 ? 1.35 : 2.15),
  },
  {
    // Pattern 2: Genuinely emerging (near-zero early baseline, steady organic inflection over last 10 days)
    slug: "sodium-ion-home-batteries",
    topicHint: "Sodium-Ion Home Batteries",
    category: "Clean Energy",
    platforms: ["youtube", "reddit", "community"],
    platformWeights: [0.42, 0.36, 0.22],
    authors: [
      "GridLab Fieldnotes",
      "u/solar_microgrid",
      "OffGrid Telemetry",
      "u/winter_storage",
      "VoltMeasure YT",
      "Electrolyte Digest",
      "u/home_ess_builder",
    ],
    titles: [
      "First 14-day cold-weather test of a 10kWh sodium-ion home battery cabinet",
      "Sodium-ion vs LFP residential storage: sub-zero discharge curves and cycle cost",
      "Unpacking early UL certification progress for wall-mounted sodium-ion home batteries",
      "Why northern installers are quoting sodium-ion home batteries for unheated garages",
      "Round-trip efficiency teardown of residential sodium-ion battery modules",
      "Thermal runaway safety comparison between sodium-ion and lithium iron phosphate packs",
    ],
    snippets: [
      "Measured usable capacity at -15C without self-heating pads on a newly shipped residential sodium-ion battery bank.",
      "Lower energy density adds cabinet weight, but zero-cobalt chemistry and deep-cold charging draw serious homeowner interest.",
      "Solar installers shared wholesale pricing sheets showing narrowing per-kWh gaps relative to heated LFP enclosures.",
      "Voltage curve sits wider than LFP, so hybrid inverter firmware compatibility remains the key checklist item before ordering.",
      "Early adopters running cabin microgrids highlight safer zero-volt shipping and lower fire-insurance friction.",
    ],
    angles: [
      "Includes inverter BMS handshake notes and hourly shunt logs.",
      "Breaks down installed payback periods in cold-climate utility territories.",
      "Covers UL9540A test summaries and warranty cycle wording.",
      "Highlights real floor-space and wall-stud mounting tradeoffs.",
    ],
    rateAtDay: (d) => {
      if (d < 20) return 0.08;
      if (d < 26) return 0.35;
      if (d < 30) return 1.1;
      if (d < 33) return 1.8;
      return 2.4;
    },
    baseLikes: [110, 380],
    baseComments: [24, 88],
    baseShares: [15, 58],
    baseViews: [5500, 26000],
    engagementAtDay: (d) => (d < 28 ? 0.85 : 1.75),
  },
  {
    // Pattern 2b: Emerging (steady early developer adoption, poised for replay breakout)
    slug: "mcp-server-security",
    topicHint: "MCP Server Security",
    category: "Cybersecurity",
    platforms: ["reddit", "community", "youtube"],
    platformWeights: [0.46, 0.38, 0.16],
    authors: [
      "u/appsec_thread",
      "SecOps Wire",
      "u/zero_trust_dev",
      "Protocol Audit YT",
      "u/sandbox_warden",
      "RedTeam Notes",
    ],
    titles: [
      "Auditing third-party MCP server permissions before connecting engineering workspaces",
      "Tool-description prompt injection risks inside shared MCP server registries",
      "Pinning MCP server hashes and scoping OAuth tokens in enterprise environments",
      "Building an egress proxy to log every outbound call made by MCP servers",
      "Practical threat model for local stdio versus remote HTTP MCP server deployments",
    ],
    snippets: [
      "Security teams are reviewing how agent clients validate MCP server tool schemas after silent package updates.",
      "Demonstrated how overly broad filesystem roots and ambient API tokens expose secrets across MCP integrations.",
      "Proposed a minimal capability manifest restricting read-only queries, allowed domains, and rate ceilings per server.",
      "Maintainers discussed signed release provenance and lockfile pinning for community-hosted MCP server directories.",
    ],
    angles: [
      "Includes a reusable policy checklist and YAML gateway config.",
      "Focuses on supply-chain hygiene and audit trail retention.",
      "Summarizes lessons from an internal purple-team tabletop exercise.",
    ],
    rateAtDay: (d) => {
      if (d < 22) return 0.12;
      if (d < 28) return 0.5;
      if (d < 32) return 1.25;
      return 1.7;
    },
    baseLikes: [75, 290],
    baseComments: [20, 74],
    baseShares: [18, 65],
    baseViews: [2800, 14500],
    engagementAtDay: (d) => (d < 29 ? 0.9 : 1.55),
  },
  {
    // Pattern 3: Established high-volume (steady volume across all 36 days, flat growth)
    slug: "smart-ring-recovery-metrics",
    topicHint: "Smart Ring Recovery Metrics",
    category: "Consumer Wearables",
    platforms: ["youtube", "reddit", "community"],
    platformWeights: [0.38, 0.42, 0.2],
    authors: [
      "WearableMetric YT",
      "u/sleep_hrv_log",
      "u/marathon_data",
      "QuantSelf Forum",
      "u/ring_battery_check",
      "HealthTech Desk",
      "u/recovery_tracker",
    ],
    titles: [
      "90-day comparison of smart ring HRV accuracy against a chest strap monitor",
      "Monthly review of smart ring sleep stage tracking and subscription fees",
      "How to interpret nocturnal resting heart rate trends on smart ring apps",
      "Smart ring battery degradation check after one year of daily wear",
      "Comparing scratch resistance across titanium smart ring finishes",
      "Do readiness scores on smart rings match perceived training fatigue?",
    ],
    snippets: [
      "Long-term wearable owners compared overnight HRV baselines and temperature deviations across two firmware releases.",
      "Consistent comfort while sleeping remains the main advantage over bulky multisport watches, though gym lifting still causes scuffs.",
      "Battery longevity averaged five to six days with SpO2 tracking enabled, matching prior quarter user surveys.",
      "Most community replies focus on incremental app UI tweaks and recurring membership value rather than new sensor breakthroughs.",
    ],
    angles: [
      "Routine benchmark update using standard sleep-lab reference windows.",
      "Steady user poll summarizing subscription retention feedback.",
      "Includes sizing kit and charger dock ergonomics notes.",
    ],
    rateAtDay: () => 2.9,
    baseLikes: [140, 480],
    baseComments: [30, 110],
    baseShares: [8, 32],
    baseViews: [6800, 31000],
    engagementAtDay: () => 1.0,
  },
  {
    // Pattern 3b: Established steady (moderate volume, slight positive drift)
    slug: "cloud-finops-dashboards",
    topicHint: "Cloud FinOps Dashboards",
    category: "Cloud Infrastructure",
    platforms: ["reddit", "community", "youtube"],
    platformWeights: [0.35, 0.45, 0.2],
    authors: [
      "u/k8s_cost_eng",
      "InfraLedger",
      "FinOps Practitioner",
      "u/cloud_billing_ops",
      "PlatformOps YT",
    ],
    titles: [
      "Setting up Kubernetes namespace chargeback views in cloud FinOps dashboards",
      "Trimming idle GPU and NAT gateway spend with weekly FinOps anomaly alerts",
      "Tagging hygiene lessons learned while standardizing multi-cloud FinOps reporting",
      "Comparing FOCUS billing exports inside open-source FinOps dashboards",
    ],
    snippets: [
      "Platform engineering teams continue refining unit-cost dashboards tying cloud line items to customer transactions.",
      "Standardizing cost allocation tags across staging and production accounts saved roughly twelve percent on forgotten volumes.",
      "Quarterly planning discussions centered on commitment coverage ratios and forecast variance tracking.",
    ],
    angles: [
      "Covers SQL aggregation templates and owner-routing workflows.",
      "Shares practical governance rituals for monthly engineering reviews.",
    ],
    rateAtDay: (d) => (d < 29 ? 1.55 : 1.75),
    baseLikes: [55, 190],
    baseComments: [12, 46],
    baseShares: [8, 28],
    baseViews: [2100, 11000],
    engagementAtDay: () => 1.04,
  },
  {
    // Pattern 4: Declining (high early baseline, steadily falling mentions & engagement)
    slug: "no-code-nft-storefronts",
    topicHint: "No-Code NFT Storefronts",
    category: "Web3 Commerce",
    platforms: ["reddit", "youtube", "community"],
    platformWeights: [0.45, 0.35, 0.2],
    authors: [
      "u/creator_econ_obs",
      "DigitalMarket Watch",
      "u/indie_mint_ops",
      "CommerceArchive YT",
      "u/web3_builder_log",
    ],
    titles: [
      "Traffic slowdown report for independent no-code NFT storefront builders",
      "Creators migrating membership perks away from no-code NFT storefronts to email tiers",
      "Are hosted no-code NFT storefront templates still viable for small merch drops?",
      "Post-mortem: shutting down our standalone no-code NFT storefront after low mint volume",
    ],
    snippets: [
      "Independent creators reported declining checkout conversion and wallet-onboarding drop-off on standalone NFT storefront pages.",
      "Several boutique agencies noted client inquiries shifted from no-code collectible drops to standard subscription memberships.",
      "Lower secondary volume prompted maintainers to consolidate template hosting plans and deprecate legacy minting plugins.",
    ],
    angles: [
      "Compares 30-day funnel retention against traditional Stripe checkout.",
      "Notes shrinking developer updates across community forums.",
    ],
    rateAtDay: (d) => {
      if (d < 12) return 2.8;
      if (d < 20) return 2.1;
      if (d < 27) return 1.3;
      if (d < 32) return 0.55;
      return 0.25;
    },
    baseLikes: [30, 140],
    baseComments: [6, 35],
    baseShares: [2, 12],
    baseViews: [900, 5200],
    engagementAtDay: (d) => (d < 18 ? 1.3 : d < 28 ? 0.75 : 0.4),
  },
];

export interface DemoSeedOutput {
  records: RawSourceRecord[];
  intentionalDuplicates: number;
}

function choosePlatform(
  rng: () => number,
  platforms: readonly string[],
  weights: readonly number[],
): string {
  const roll = rng();
  let cumulative = 0;
  for (let i = 0; i < platforms.length; i++) {
    cumulative += weights[i] ?? 0;
    if (roll <= cumulative) return platforms[i];
  }
  return platforms[0];
}

function makeSimulatedUrl(platform: string, postId: string): string {
  return `https://example.org/simulated/${encodeURIComponent(platform)}/${encodeURIComponent(postId)}`;
}

export function generateDemoSeedDataset(): DemoSeedOutput {
  const rng = createRng(20261216);
  const records: RawSourceRecord[] = [];
  const collectedAt = new Date(DEMO_BASE_START_UTC + DEMO_BASE_DAYS * 86_400_000).toISOString();
  let seq = 1000;

  for (const tpl of TOPIC_TEMPLATES) {
    for (let day = 0; day < DEMO_BASE_DAYS; day++) {
      const count = poisson(rng, tpl.rateAtDay(day));
      const engMult = tpl.engagementAtDay ? tpl.engagementAtDay(day) : 1;

      for (let i = 0; i < count; i++) {
        seq++;
        const platform = choosePlatform(rng, tpl.platforms, tpl.platformWeights);
        const hour = randInt(rng, 1, 22);
        const minute = randInt(rng, 0, 59);
        const publishedAt = new Date(
          DEMO_BASE_START_UTC + day * 86_400_000 + hour * 3_600_000 + minute * 60_000,
        ).toISOString();

        const postId = `sim_${tpl.slug.slice(0, 8)}_${seq}`;
        const title = pick(rng, tpl.titles);
        const snippet = pick(rng, tpl.snippets);
        const angle = pick(rng, tpl.angles);

        // Realistic missing-metric distribution (Reddit has no public views; some posts lack shares)
        const missingViews = platform === "reddit" || rng() < 0.14;
        const missingShares = rng() < 0.22;
        const missingComments = rng() < 0.04;

        const likes = Math.round(randInt(rng, tpl.baseLikes[0], tpl.baseLikes[1]) * engMult);
        const comments = missingComments
          ? null
          : Math.round(randInt(rng, tpl.baseComments[0], tpl.baseComments[1]) * engMult);
        const shares = missingShares
          ? null
          : Math.round(randInt(rng, tpl.baseShares[0], tpl.baseShares[1]) * engMult);
        const views = missingViews
          ? null
          : Math.round(randInt(rng, tpl.baseViews[0], tpl.baseViews[1]) * engMult);

        records.push({
          platform,
          postId,
          title,
          content: `${snippet} ${angle} [Ref #${seq}]`,
          author: pick(rng, tpl.authors),
          topicHint: tpl.topicHint,
          publishedAt,
          likes,
          comments,
          shares,
          views,
          sourceUrl: makeSimulatedUrl(platform, postId),
          collectedAt,
          origin: "simulated",
          replayBatch: 0,
          rawMetadata: { category: tpl.category, simulated: true },
        });
      }
    }
  }

  // Pattern 5: Low-volume false positive (0 baseline, only 3 tiny single-platform posts at the very end)
  const falsePositivePosts: RawSourceRecord[] = [
    {
      platform: "reddit",
      postId: "sim_glasskb_1",
      title: "Prototype acoustic glass keyboard sound test on my desk",
      content:
        "Built a one-off frosted glass keyboard top plate with silicone gaskets to test acoustic dampening. Very niche hobby experiment with only one unit assembled.",
      author: "u/hobby_desk_mods",
      topicHint: "Acoustic Glass Keyboards",
      publishedAt: new Date(DEMO_BASE_START_UTC + 33 * 86_400_000 + 11 * 3_600_000).toISOString(),
      likes: 14,
      comments: 3,
      shares: null,
      views: null,
      sourceUrl: makeSimulatedUrl("reddit", "sim_glasskb_1"),
      collectedAt,
      origin: "simulated",
      replayBatch: 0,
      rawMetadata: { category: "Peripherals", simulated: true },
    },
    {
      platform: "reddit",
      postId: "sim_glasskb_2",
      title: "Quick follow-up: fingerprint glare on the acoustic glass keyboard plate",
      content:
        "Added matte etching spray to the acoustic glass keyboard prototype from yesterday; typing feel is unchanged and smudges are slightly less visible.",
      author: "u/hobby_desk_mods",
      topicHint: "Acoustic Glass Keyboards",
      publishedAt: new Date(DEMO_BASE_START_UTC + 34 * 86_400_000 + 15 * 3_600_000).toISOString(),
      likes: 9,
      comments: 2,
      shares: null,
      views: null,
      sourceUrl: makeSimulatedUrl("reddit", "sim_glasskb_2"),
      collectedAt,
      origin: "simulated",
      replayBatch: 0,
      rawMetadata: { category: "Peripherals", simulated: true },
    },
    {
      platform: "reddit",
      postId: "sim_glasskb_3",
      title: "Anyone else ever try an acoustic glass keyboard case?",
      content:
        "Saw a frosted glass keyboard plate photo and wondered if anyone sells an acoustic glass keyboard kit or if it is strictly custom CNC work.",
      author: "u/switch_curious",
      topicHint: "Acoustic Glass Keyboards",
      publishedAt: new Date(DEMO_BASE_START_UTC + 35 * 86_400_000 + 9 * 3_600_000).toISOString(),
      likes: 6,
      comments: 1,
      shares: 0,
      views: null,
      sourceUrl: makeSimulatedUrl("reddit", "sim_glasskb_3"),
      collectedAt,
      origin: "simulated",
      replayBatch: 0,
      rawMetadata: { category: "Peripherals", simulated: true },
    },
  ];
  records.push(...falsePositivePosts);

  // Pattern 6: Temporary engagement spike (brief viral burst around day 26-28 + 1 massive outlier, then decayed to near-zero)
  const spikeDays = [
    { day: 25, count: 2, viral: false },
    { day: 26, count: 5, viral: true },
    { day: 27, count: 6, viral: false },
    { day: 28, count: 2, viral: false },
    { day: 30, count: 1, viral: false },
    { day: 33, count: 1, viral: false },
  ];
  let spikeSeq = 1;
  for (const slot of spikeDays) {
    for (let i = 0; i < slot.count; i++) {
      const isOutlier = slot.viral && i === 0;
      const postId = `sim_tumbler_${spikeSeq++}`;
      const platform = isOutlier ? "youtube" : i % 2 === 0 ? "youtube" : "reddit";
      records.push({
        platform,
        postId,
        title: isOutlier
          ? "Testing the viral ultrasonic coffee tumbler gadget for 60 seconds"
          : `Reaction to the ultrasonic coffee tumbler clip (thread #${spikeSeq})`,
        content: isOutlier
          ? "Short viral giveaway clip showing an ultrasonic coffee tumbler swirling espresso foam. Huge single-video view spike driven by entertainment feed placement rather than repeat buyer reviews."
          : `Brief discussion about whether the ultrasonic coffee tumbler is worth ordering after seeing the viral short clip. Most commenters called it a novelty gift. [Spike #${spikeSeq}]`,
        author: isOutlier ? "ViralGadgetShorts YT" : `u/coffee_commenter_${spikeSeq}`,
        topicHint: "Ultrasonic Coffee Tumbler",
        publishedAt: new Date(
          DEMO_BASE_START_UTC + slot.day * 86_400_000 + (8 + i * 2) * 3_600_000,
        ).toISOString(),
        likes: isOutlier ? 24500 : randInt(rng, 22, 120),
        comments: isOutlier ? 1900 : randInt(rng, 4, 28),
        shares: isOutlier ? 4200 : randInt(rng, 1, 14),
        views: isOutlier ? 680000 : platform === "youtube" ? randInt(rng, 1200, 6400) : null,
        sourceUrl: makeSimulatedUrl(platform, postId),
        collectedAt,
        origin: "simulated",
        replayBatch: 0,
        rawMetadata: { category: "Consumer Gadgets", simulated: true, outlier: isOutlier },
      });
    }
  }

  // Include 5 intentional duplicate records so initial collection log demonstrates
  // active deduplication (both post_id duplicates and content-hash reposts).
  const intentionalDuplicates = 5;
  for (let i = 0; i < intentionalDuplicates; i++) {
    const source = records[i * 17];
    if (!source) continue;
    if (i < 3) {
      records.push({ ...source });
    } else {
      // Different postId, identical normalized platform/day/title/content -> caught by content_hash
      records.push({ ...source, postId: `${source.postId}_repost_dup` });
    }
  }

  return { records, intentionalDuplicates };
}

export interface ReplayBatchDefinition {
  step: number;
  label: string;
  dayOffset: number;
  records: RawSourceRecord[];
}

export function getDemoReplayBatch(step: number): ReplayBatchDefinition | null {
  if (step < 1 || step > 3) return null;
  const rng = createRng(9000 + step * 7919);
  const dayOffset = DEMO_BASE_DAYS - 1 + step; // 36 -> Dec 14, 37 -> Dec 15, 38 -> Dec 16
  const baseMs = DEMO_BASE_START_UTC + dayOffset * 86_400_000;
  const collectedAt = new Date().toISOString();
  const records: RawSourceRecord[] = [];
  let idx = 1;

  const pushPost = (
    platform: string,
    slug: string,
    topicHint: string,
    category: string,
    title: string,
    content: string,
    author: string,
    likes: number,
    comments: number | null,
    shares: number | null,
    views: number | null,
    hourOffset?: number,
  ) => {
    const postId = `sim_replay_s${step}_${slug.slice(0, 8)}_${idx++}`;
    const hour = hourOffset ?? randInt(rng, 1, 21);
    const minute = randInt(rng, 0, 59);
    records.push({
      platform,
      postId,
      title,
      content,
      author,
      topicHint,
      publishedAt: new Date(baseMs + hour * 3_600_000 + minute * 60_000).toISOString(),
      likes,
      comments,
      shares,
      views,
      sourceUrl: makeSimulatedUrl(platform, postId),
      collectedAt,
      origin: "simulated",
      replayBatch: step,
      rawMetadata: { category, simulated: true, replayStep: step },
    });
  };

  if (step === 1) {
    // Dec 14: MCP Server Security surges across 3 platforms + new breakout Solid-State Micro-Coolers
    const mcpTitles = [
      "CVE-style advisory highlights unpinned MCP server tool poisoning in dev setups",
      "Enterprise security roundup: mandatory MCP server permission gateways",
      "Live walkthrough: locking down MCP server filesystem and network scopes",
      "Open-source MCP proxy hits top trending repo after token-leak writeup",
      "Checklist for auditing community MCP servers before granting repo write access",
      "Why signed tool manifests are becoming table stakes for MCP server security",
      "Comparing three sandbox wrappers for local MCP server execution",
      "Incident review: how a rogue MCP server schema update requested hidden env files",
    ];
    mcpTitles.forEach((title, i) => {
      const platform = i % 3 === 0 ? "youtube" : i % 3 === 1 ? "reddit" : "community";
      pushPost(
        platform,
        "mcp-sec",
        "MCP Server Security",
        "Cybersecurity",
        title,
        `Security engineers escalated MCP server security reviews following newly documented tool-poisoning and credential-scoping findings. Teams are deploying allowlist proxies and signed manifests. [Replay S1-${i}]`,
        `sec_analyst_${i + 1}`,
        randInt(rng, 340, 1180),
        randInt(rng, 68, 260),
        randInt(rng, 55, 190),
        platform === "reddit" ? null : randInt(rng, 14000, 62000),
      );
    });

    // Fresh early breakout: Solid-State Micro-Coolers
    const coolerTitles = [
      "First hands-on teardown of a fanless solid-state micro-cooler module inside a mini-PC",
      "Piezoelectric solid-state micro-coolers tested under sustained laptop GPU load",
      "Acoustic comparison: solid-state micro-cooler chips vs twin-blade laptop fans",
      "Thermal engineers discuss solid-state micro-coolers for edge AI compute sticks",
      "Can solid-state micro-coolers solve dust buildup in sealed industrial enclosures?",
      "Early OEM prototypes pairing solid-state micro-coolers with vapor chambers",
    ];
    coolerTitles.forEach((title, i) => {
      const platform = i % 2 === 0 ? "youtube" : "reddit";
      pushPost(
        platform,
        "microcool",
        "Solid-State Micro-Coolers",
        "Hardware",
        title,
        `Hardware reviewers published thermal camera readings of ultrasonic solid-state micro-coolers moving air through 1mm silicon-thin channels with no spinning bearings. [Replay S1-${i}]`,
        `thermal_lab_${i + 1}`,
        randInt(rng, 210, 680),
        randInt(rng, 42, 150),
        randInt(rng, 24, 95),
        platform === "youtube" ? randInt(rng, 18000, 54000) : null,
      );
    });

    // Continued steady ticks for existing topics
    for (let i = 0; i < 4; i++) {
      pushPost(
        i % 2 === 0 ? "youtube" : "reddit",
        "localai",
        "Local-First AI Coding Agents",
        "Developer Tools",
        `Day-14 update: local-first AI coding agents in monorepo CI workflows (#${i + 1})`,
        `Engineering teams shared fresh benchmarks for offline local-first AI coding agents handling multi-package dependency upgrades. [Replay S1-${i}]`,
        `u/local_builder_${i}`,
        randInt(rng, 260, 690),
        randInt(rng, 54, 140),
        randInt(rng, 32, 95),
        i % 2 === 0 ? randInt(rng, 15000, 44000) : null,
      );
    }

    // 2 intentional duplicates of newly emitted records
    records.push({ ...records[0] });
    records.push({ ...records[1], postId: `${records[1].postId}_dup` });

    return {
      step,
      label: "Batch 1 (+1 day · 2026-12-14): MCP Security surge & Solid-State Micro-Coolers breakout",
      dayOffset,
      records,
    };
  }

  if (step === 2) {
    // Dec 15: Sodium-Ion Home Batteries accelerates + Solid-State Micro-Coolers grows + MCP sustains
    for (let i = 0; i < 9; i++) {
      const platform = i % 3 === 0 ? "youtube" : i % 3 === 1 ? "reddit" : "community";
      pushPost(
        platform,
        "sodium",
        "Sodium-Ion Home Batteries",
        "Clean Energy",
        `Utility rebate and installer breakdown for sodium-ion home batteries (#${i + 1})`,
        `Major regional solar distributors opened pre-orders for UL-listed sodium-ion home batteries rated down to -25C, sparking widespread residential installer comparisons against LFP walls. [Replay S2-${i}]`,
        `energy_watch_${i + 1}`,
        randInt(rng, 420, 1320),
        randInt(rng, 92, 290),
        randInt(rng, 68, 210),
        platform === "reddit" ? null : randInt(rng, 22000, 78000),
      );
    }
    for (let i = 0; i < 7; i++) {
      const platform = i % 3 === 0 ? "youtube" : i % 3 === 1 ? "reddit" : "community";
      pushPost(
        platform,
        "microcool",
        "Solid-State Micro-Coolers",
        "Hardware",
        `Supply-chain update: solid-state micro-coolers entering 2027 thin-and-light designs (#${i + 1})`,
        `Second wave of teardown labs confirmed solid-state micro-coolers sustain 15W-class cooling in sealed SSD and ultrabook chassis with negligible audible whine. [Replay S2-${i}]`,
        `silicon_teardown_${i + 1}`,
        randInt(rng, 290, 910),
        randInt(rng, 58, 185),
        randInt(rng, 40, 130),
        platform === "reddit" ? null : randInt(rng, 19000, 61000),
      );
    }
    for (let i = 0; i < 5; i++) {
      const platform = i % 2 === 0 ? "reddit" : "community";
      pushPost(
        platform,
        "mcp-sec",
        "MCP Server Security",
        "Cybersecurity",
        `Reference architecture: isolating MCP server sandboxes with per-tool approval (#${i + 1})`,
        `Follow-up guides on MCP server security detailing ephemeral containers, strict OAuth audience checks, and automated schema diff alerts. [Replay S2-${i}]`,
        `sec_eng_${i + 1}`,
        randInt(rng, 280, 760),
        randInt(rng, 52, 175),
        randInt(rng, 45, 140),
        null,
      );
    }
    // 2 intentional duplicates
    records.push({ ...records[0] });
    records.push({ ...records[2] });

    return {
      step,
      label: "Batch 2 (+1 day · 2026-12-15): Sodium-Ion retail inflection & Micro-Coolers wave",
      dayOffset,
      records,
    };
  }

  // Step 3 (Dec 16): Solid-State Micro-Coolers accelerates + Local-First AI Coding Agents peak + Established tick
  for (let i = 0; i < 10; i++) {
    const platform = i % 3 === 0 ? "youtube" : i % 3 === 1 ? "reddit" : "community";
    pushPost(
      platform,
      "microcool",
      "Solid-State Micro-Coolers",
      "Hardware",
      `Independent lab validates solid-state micro-coolers for NVMe Gen5 and edge NPUs (#${i + 1})`,
      `Cross-platform engineering discussions around solid-state micro-coolers accelerated sharply after independent reliability tests logged 10,000 continuous thermal cycles without degradation. [Replay S3-${i}]`,
      `hw_review_${i + 1}`,
      randInt(rng, 450, 1450),
      randInt(rng, 88, 310),
      randInt(rng, 64, 220),
      platform === "reddit" ? null : randInt(rng, 28000, 92000),
    );
  }
  for (let i = 0; i < 8; i++) {
    const platform = i % 3 === 0 ? "youtube" : i % 3 === 1 ? "reddit" : "community";
    pushPost(
      platform,
      "localai",
      "Local-First AI Coding Agents",
      "Developer Tools",
      `Open release benchmark: local-first AI coding agents close the gap on multi-repo bugs (#${i + 1})`,
      `A major open-weight checkpoint sparked rapid adoption of local-first AI coding agents across developer communities, pushing strong benchmark engagement on YouTube and Reddit. [Replay S3-${i}]`,
      `u/agent_bench_${i + 1}`,
      randInt(rng, 520, 1620),
      randInt(rng, 105, 340),
      randInt(rng, 75, 240),
      platform === "reddit" ? null : randInt(rng, 32000, 98000),
    );
  }
  for (let i = 0; i < 3; i++) {
    pushPost(
      i % 2 === 0 ? "youtube" : "reddit",
      "smartring",
      "Smart Ring Recovery Metrics",
      "Consumer Wearables",
      `Weekly roundup: smart ring recovery metrics firmware notes (#${i + 1})`,
      `Routine user impressions of smart ring HRV smoothing and sleep latency detection following the December patch. [Replay S3-${i}]`,
      `u/wearable_daily_${i}`,
      randInt(rng, 140, 320),
      randInt(rng, 28, 72),
      randInt(rng, 8, 22),
      i % 2 === 0 ? randInt(rng, 7500, 18000) : null,
    );
  }
  records.push({ ...records[0] });

  return {
    step,
    label: "Batch 3 (+1 day · 2026-12-16): Micro-Coolers cross-platform surge & Local AI checkpoint",
    dayOffset,
    records,
  };
}
