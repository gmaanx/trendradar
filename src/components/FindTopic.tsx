"use client";

import { Search, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Dialog, DialogTrigger, DialogContent } from "./arc/dialog/dialog";
import type { TopicSummary } from "@/lib/types";
import { TopicIcon } from "./TopicIcon";
import { OriginCompactTag } from "./Indicators";

export function FindTopic() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [topics, setTopics] = useState<TopicSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector('[role="dialog"]')
      ) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setFailed(false);
      setTopics(null);
      try {
        const res = await fetch("/api/trends?q=" + encodeURIComponent(query), { signal: controller.signal });
        if (!res.ok) throw new Error();
        const result = await res.json();
        if (!controller.signal.aborted) setTopics(result.items.slice(0, 8));
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }, 100);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <DialogTrigger className="find-topic" aria-label="Search topics">
        <Search size={16} />
        <span>Search topics</span>
        <kbd>Ctrl K</kbd>
      </DialogTrigger>
      <DialogContent
        title="Search topics"
        description="Find a topic by name, category or keyword."
        className="tr-dialog-wide"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          document.getElementById("quick-search")?.focus();
        }}
      >
        <input
          className="tr-input"
          id="quick-search"
          type="search"
          aria-label="Find a topic"
          placeholder="Search the index"
          value={query}
          onChange={(e) => {
            setTopics(null);
            setQuery(e.target.value);
          }}
        />
        <div aria-live="polite" className="mt-3 max-h-[52vh] overflow-y-auto text-sm text-ink-secondary">
          {failed
            ? "Search unavailable. Open Trend discovery to retry."
            : !topics
              ? "Searching…"
              : topics.length === 0
                ? "No results. Try a different keyword."
                : topics.map((t) => (
                    <Link
                      key={t.id}
                      href={"/trends/" + t.id}
                      className="flex items-center gap-3 rounded-md p-2 hover:bg-raised focus-visible:-outline-offset-2"
                      onClick={() => {
                        setOpen(false);
                        setQuery("");
                      }}
                    >
                      <TopicIcon category={t.category} />
                      <span className="min-w-0 flex-1 break-words text-ink">{t.name}</span>
                      <OriginCompactTag origins={t.origins} />
                      <span>{t.trendScore.toFixed(1)}</span>
                    </Link>
                  ))}
        </div>
        <Link
          className="mt-4 inline-flex items-center gap-1 text-sm text-signal"
          href="/trends"
          onClick={() => setOpen(false)}
        >
          Trend discovery <ArrowUpRight size={14} />
        </Link>
      </DialogContent>
    </Dialog>
  );
}
