"use client";

import { useState } from "react";
import { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import {
  formatSupplierEvidenceTimestamp,
  formatSupplierEvidenceValue,
  safeSupplierEvidenceUrl,
} from "./supplier-evidence-view";
import styles from "./page.module.css";

type CatalogClient = ReturnType<typeof createZeemarktCatalogClient>;

interface SupplierEvidenceReview {
  decision: string;
  reviewed_at: string;
  notes: string;
  reviewed_by: string;
}

interface SupplierEvidenceObservation {
  id: string;
  supplier_id: string;
  field_key: string;
  raw_value: unknown;
  normalized_value: unknown | null;
  source_url: string | null;
  source_reference: string | null;
  evidence_class: "reported" | "observed" | "estimated";
  observed_at: string;
  captured_at: string;
  confidence: number;
  confidence_method: string;
  latest_review: SupplierEvidenceReview | null;
}

interface SupplierEvidenceResponse {
  country: "LB" | "EG";
  evidence: SupplierEvidenceObservation[];
  evidence_history_truncated?: boolean;
  read_only?: boolean;
}

interface SupplierEvidencePanelProps {
  client: CatalogClient;
  supplierId: string;
  supplierName: string;
}

export function SupplierEvidencePanel({
  client,
  supplierId,
  supplierName,
}: SupplierEvidencePanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [observations, setObservations] = useState<SupplierEvidenceObservation[]>([]);
  const [historyTruncated, setHistoryTruncated] = useState(false);

  async function openEvidence() {
    if (expanded) {
      setExpanded(false);
      return;
    }

    setExpanded(true);
    if (loaded || loading) return;

    setLoading(true);
    setError("");
    try {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError || !sessionData.session) {
        throw new Error("Your staff session has expired. Sign in again to view supplier evidence.");
      }

      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!supabaseUrl || !anonKey) {
        throw new Error("Supplier evidence service is not configured for this deployment.");
      }

      const endpoint = new URL("/functions/v1/staff-supplier-evidence", supabaseUrl);
      endpoint.searchParams.set("supplier_id", supplierId);
      const response = await fetch(endpoint, {
        method: "GET",
        headers: {
          apikey: anonKey,
          Authorization: "Bearer " + sessionData.session.access_token,
          Accept: "application/json",
        },
        cache: "no-store",
      });

      const payload = await response.json().catch(() => null) as
        | SupplierEvidenceResponse
        | { error?: string }
        | null;

      if (!response.ok) {
        const message = payload && "error" in payload && typeof payload.error === "string"
          ? payload.error
          : "Supplier evidence could not be loaded.";
        throw new Error(message);
      }

      if (!payload || !("evidence" in payload) || !Array.isArray(payload.evidence)) {
        throw new Error("Supplier evidence response was invalid.");
      }
      if (payload.country !== (process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB")) {
        throw new Error("Supplier evidence country did not match this marketplace.");
      }

      setObservations(payload.evidence.filter((item) => item.supplier_id === supplierId));
      setHistoryTruncated(payload.evidence_history_truncated === true);
      setLoaded(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Supplier evidence could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.evidencePanel}>
      <button
        className={styles.evidenceToggle}
        type="button"
        aria-expanded={expanded}
        onClick={openEvidence}
        disabled={loading}
      >
        {loading ? "Loading evidence…" : expanded ? "Hide evidence history" : "View evidence history"}
      </button>
      {expanded && (
        <div className={styles.evidenceHistory} aria-live="polite">
          <p className={styles.eyebrow}>FIELD-LEVEL SOURCE HISTORY · {supplierName}</p>
          {error && <p className={styles.error}>{error}</p>}
          {loaded && observations.length === 0 && (
            <p className={styles.helper}>
              No field-level observations are recorded yet. Values in the supplier profile remain claims until independently checked.
            </p>
          )}
          {observations.map((item) => {
            const sourceUrl = safeSupplierEvidenceUrl(item.source_url);
            const displayValue = item.normalized_value ?? item.raw_value;
            return (
              <article className={styles.evidenceObservation} key={item.id}>
                <div className={styles.evidenceObservationHead}>
                  <strong>{item.field_key.replaceAll("_", " ")}</strong>
                  <span className={styles.evidenceClass}>{item.evidence_class.replaceAll("_", " ")}</span>
                </div>
                <p><strong>Value:</strong> {formatSupplierEvidenceValue(displayValue)}</p>
                <p><strong>Observed:</strong> {formatSupplierEvidenceTimestamp(item.observed_at)}</p>
                <p><strong>Confidence:</strong> {Math.round(item.confidence * 100)}% · {item.confidence_method}</p>
                {sourceUrl
                  ? <p><strong>Source:</strong> <a href={sourceUrl} target="_blank" rel="noreferrer">{sourceUrl}</a></p>
                  : <p><strong>Source reference:</strong> {item.source_reference ?? "Not recorded"}</p>}
                {item.latest_review && (
                  <p>
                    <strong>Human review:</strong> {item.latest_review.decision.replaceAll("_", " ")}
                    {" · "}{formatSupplierEvidenceTimestamp(item.latest_review.reviewed_at)}
                    {item.latest_review.notes ? " · " + item.latest_review.notes : ""}
                  </p>
                )}
              </article>
            );
          })}
          {historyTruncated && (
            <p className={styles.helper}>
              This view reached the response history limit. It may not contain every historical observation or review event.
            </p>
          )}
          <p className={styles.helper}>
            This is a read-only evidence history. Viewing or reviewing evidence here does not approve a supplier or authorize a purchase or payment.
          </p>
        </div>
      )}
    </div>
  );
}
