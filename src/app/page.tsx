import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Instrument_Serif } from "next/font/google";
import { Brand } from "@/components/Brand";
import { ProductPreview } from "@/components/ProductPreview";
import { SignalField } from "@/components/SignalField";
import { DEFAULT_SCORING_WEIGHTS as weights } from "@/lib/types";
import "./landing.css";

const display = Instrument_Serif({ weight: "400", subsets: ["latin"], variable: "--display" });
const factors = [
  ["Growth velocity", weights.growthVelocity, "How fast are daily mentions rising?"],
  ["Acceleration", weights.growthAcceleration, "Is that growth picking up speed?"],
  ["Engagement", weights.engagementVelocity, "Are posts drawing more reactions?"],
  ["Novelty", weights.novelty, "How much of the activity is recent?"],
  ["Platform spread", weights.crossPlatform, "Do several sources show the same pattern?"],
  ["Volume support", weights.volumeSupport, "How many posts back up the signal?"],
] as const;

export default function LandingPage() {
  return (
    <div className={display.variable + " landing"}>
      <header>
        <Brand />
        <nav aria-label="Product navigation">
          <a href="#product">Product</a>
          <a href="#method">Scoring method</a>
          <a href="https://github.com/gmaanx/trendradar">
            GitHub <ArrowUpRight size={14} />
          </a>
        </nav>
        <Link className="open-workspace" href="/overview">
          Open workspace <ArrowUpRight size={16} />
        </Link>
      </header>
      <main>
        <section className="signal-hero">
          <div className="hero-copy">
            <h1>
              Spot emerging trends <br />
              before they peak.
            </h1>
            <p>
              Track what’s gaining momentum across social platforms. Compare trends, check the evidence and
              decide where to focus next.
            </p>
            <div className="hero-actions">
              <Link className="demo-link" href="/overview">
                Explore Demo <ArrowRight size={18} />
              </Link>
              <a href="#method">How scoring works</a>
            </div>
          </div>
          <SignalField />
        </section>
        <ProductPreview />
        <section className="method" id="method">
          <div>
            <h2>What moves a score?</h2>
            <p>
              Each topic earns up to 100 points. Growth matters most, but a surge on a handful of posts can be
              misleading. TrendRadar caps extreme engagement and reduces scores when the evidence is thin or a
              spike fades.
            </p>
            <p>These are the default weights. You can adjust them in Settings.</p>
            <Link href="/trends">
              Inspect the rankings <ArrowRight size={17} />
            </Link>
          </div>
          <dl>
            {factors.map(([name, value, description]) => (
              <div key={name}>
                <dt>
                  {name}
                  <small>{description}</small>
                </dt>
                <dd>
                  <span style={{ width: "calc((100% - 42px) * " + value / 0.28 + ")" }} />
                  {Math.round(value * 100)}%
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="capabilities">
          <h2>From first mention to market brief.</h2>
          <div>
            <Link href="/monitoring">
              Collect posts <ArrowUpRight />
            </Link>
            <p>
              Connect YouTube or Reddit with your API credentials. Import a CSV or explore the clearly labeled
              simulated dataset.
            </p>
          </div>
          <div>
            <Link href="/alerts">
              Watch for changes <ArrowUpRight />
            </Link>
            <p>
              Set score, growth or keyword alerts. Add a minimum confidence level to keep small samples out of
              your queue.
            </p>
          </div>
          <div>
            <Link href="/reports">
              Share the findings <ArrowUpRight />
            </Link>
            <p>
              Trace a rule-based or AI-generated brief to its sources, then export the rankings as CSV or
              print a report to PDF.
            </p>
          </div>
        </section>
      </main>
      <footer>
        <Brand />
        <Link className="demo-link" href="/overview">
          Explore Demo <ArrowRight size={17} />
        </Link>
      </footer>
    </div>
  );
}
