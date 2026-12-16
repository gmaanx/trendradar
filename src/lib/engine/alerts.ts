import type { AlertRule, AlertSeverity, OriginCounts, TopicSummary } from "@/lib/types";

export interface TriggeredAlertCandidate {
  ruleId: number;
  ruleName: string;
  topicId: string;
  topicName: string;
  severity: AlertSeverity;
  message: string;
  metricValue: number;
  thresholdValue: number;
  originSummary: string;
  fingerprint: string;
}

export function formatOriginSummary(origins: OriginCounts): string {
  const parts: string[] = [];
  if (origins.live > 0) parts.push(`${origins.live} live`);
  if (origins.imported > 0) parts.push(`${origins.imported} imported`);
  if (origins.simulated > 0) parts.push(`${origins.simulated} simulated`);
  return parts.length > 0 ? parts.join(", ") : "0 records";
}

export function evaluateAlertRules(
  rules: AlertRule[],
  topics: TopicSummary[],
  epochTag: string,
): TriggeredAlertCandidate[] {
  const candidates: TriggeredAlertCandidate[] = [];

  for (const rule of rules) {
    if (!rule.enabled) continue;

    for (const topic of topics) {
      if (topic.confidence < rule.minConfidence) continue;

      if (rule.ruleType === "score_threshold") {
        if (topic.trendScore >= rule.threshold) {
          candidates.push({
            ruleId: rule.id,
            ruleName: rule.name,
            topicId: topic.id,
            topicName: topic.name,
            severity: rule.severity,
            message: `${topic.name} reached trend score ${topic.trendScore.toFixed(1)} (threshold ≥ ${rule.threshold}, confidence ${topic.confidence.toFixed(0)}%).`,
            metricValue: topic.trendScore,
            thresholdValue: rule.threshold,
            originSummary: formatOriginSummary(topic.origins),
            fingerprint: `score:${rule.id}:${topic.id}:${epochTag}`,
          });
        }
      } else if (rule.ruleType === "growth_threshold") {
        if (topic.growthVelocity >= rule.threshold) {
          candidates.push({
            ruleId: rule.id,
            ruleName: rule.name,
            topicId: topic.id,
            topicName: topic.name,
            severity: rule.severity,
            message: `${topic.name} hit +${Math.round(topic.growthVelocity)}% growth velocity (threshold ≥ +${rule.threshold}%, ${topic.recentMentions} recent mentions).`,
            metricValue: topic.growthVelocity,
            thresholdValue: rule.threshold,
            originSummary: formatOriginSummary(topic.origins),
            fingerprint: `growth:${rule.id}:${topic.id}:${epochTag}`,
          });
        }
      } else if (rule.ruleType === "keyword_watch") {
        const needle = rule.keyword.trim().toLowerCase();
        if (!needle) continue;
        const haystack = [
          topic.name,
          topic.category,
          ...topic.keywords.map((k) => k.term),
        ]
          .join(" ")
          .toLowerCase();
        if (haystack.includes(needle) && topic.recentMentions >= Math.max(1, rule.threshold)) {
          candidates.push({
            ruleId: rule.id,
            ruleName: rule.name,
            topicId: topic.id,
            topicName: topic.name,
            severity: rule.severity,
            message: `Watched keyword "${rule.keyword.trim()}" matched ${topic.name} (${topic.recentMentions} recent mentions, score ${topic.trendScore.toFixed(1)}).`,
            metricValue: topic.recentMentions,
            thresholdValue: Math.max(1, rule.threshold),
            originSummary: formatOriginSummary(topic.origins),
            fingerprint: `kw:${rule.id}:${topic.id}:${epochTag}`,
          });
        }
      }
    }
  }

  return candidates;
}
