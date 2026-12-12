export type IntelligenceDecisionFilter =
  | "recommend_for_human_review"
  | "watchlist"
  | "insufficient_evidence"
  | "blocked";

export interface IntelligenceQuery {
  decision: IntelligenceDecisionFilter | null;
  limit: number;
}

const decisions = new Set<IntelligenceDecisionFilter>([
  "recommend_for_human_review",
  "watchlist",
  "insufficient_evidence",
  "blocked",
]);

/** Parses bounded, allowlisted filters for the staff-only intelligence endpoint. */
export function parseIntelligenceQuery(url: URL): IntelligenceQuery {
  const rawDecision = url.searchParams.get("decision");
  if (rawDecision !== null && !decisions.has(rawDecision as IntelligenceDecisionFilter)) {
    throw new Error("Unsupported intelligence decision");
  }

  const rawLimit = url.searchParams.get("limit");
  let limit = 50;
  if (rawLimit !== null) {
    if (!/^\d+$/.test(rawLimit)) throw new Error("Limit must be an integer");
    limit = Math.min(100, Math.max(1, Number(rawLimit)));
  }

  return {
    decision: rawDecision as IntelligenceDecisionFilter | null,
    limit,
  };
}
