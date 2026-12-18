"use client";

import Image from "next/image";
import { useState } from "react";
import SegmentedControl from "./arc/segmented-control/segmented-control";

const previews = [
  {
    value: "overview",
    label: "Overview",
    alt: "Market overview with daily mention volume, rolling average and executive brief",
    copy: "Track daily mentions alongside their seven-day average. See which topics are accelerating and what to investigate next.",
  },
  {
    value: "trends",
    label: "Discovery",
    alt: "Sortable trend rankings with individual trajectories, growth and confidence",
    copy: "Compare up to four topics. Filter by platform, origin or lifecycle to see whether the fastest mover has enough evidence.",
  },
  {
    value: "dossier",
    label: "Trend details",
    alt: "Trend dossier with a history chart, confidence measure and factor breakdown",
    copy: "Inspect six score contributions, see how much confidence changed the result and read the posts behind a ranking.",
  },
];

export function ProductPreview() {
  const [active, setActive] = useState("overview");
  const preview = previews.find((p) => p.value === active)!;
  return (
    <section aria-label="Product preview" id="product" className="preview">
      <a
        href={"/previews/" + active + ".webp"}
        target="_blank"
        rel="noopener"
        aria-label="Enlarge screenshot in a new tab"
      >
        <Image
          src={"/previews/" + active + ".webp"}
          alt={preview.alt}
          width={1440}
          height={900}
          unoptimized
          loading="eager"
        />
      </a>
      <div className="preview-options">
        <SegmentedControl
          options={previews}
          label="Preview a workspace view"
          value={active}
          onValueChange={setActive}
        />
        <p aria-live="polite">{preview.copy}</p>
      </div>
    </section>
  );
}
