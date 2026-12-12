"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createZeemarktCatalogClient, formatMinorCurrency } from "@zeemarkt/catalog-data";
import styles from "./page.module.css";

type Decision = "recommend_for_human_review" | "watchlist" | "insufficient_evidence" | "blocked";
type DemandSignal = { id: string; signal_type: string; source_name: string; verification_status: string; normalized_score: number | null; raw_value: number | null; observed_at: string; confidence: number; evidence_url: string | null };
type RecordItem = {
  id: string; product_id: string; opportunity_score: number | null; confidence: number; decision: Decision; model_version: string; blockers: string[]; calculated_at: string;
  product: { id: string; title: string; supplier_product_ref: string; currency: string; supplier_cost_minor: number; delivery_cost_minor: number; review_status: string; availability: string };
  supplier: { name: string; status: string; minimum_order_quantity: number | null; ships_to_lebanon: boolean | null; supports_dropshipping: boolean | null; last_verified_at: string | null } | null;
  latest_supplier_evidence: { source_kind?: string; verification_status?: string; currency?: string | null; supplier_cost_minor?: number | null; stock_status?: string; units_sold?: number | null; sales_window_days?: number | null; evidence_url?: string | null } | null;
  market_demand_evidence: DemandSignal[];
  google_search_demand_evidence: GoogleDemandEvidence[];
};
type GoogleDemandEvidence = { id: string; keyword_text: string; source_provider: string; metric_type: string; language_code: string; geo_target_resource: string; search_network: string | null; average_monthly_searches: number | null; monthly_search_volumes: Array<{ year: number; month: string; monthly_searches: number }>; trend_index: number | null; metric_window_start: string; metric_window_end: string; confidence: number; verification_status: string; observed_at: string; source_reference: string | null };
type SupplierOption = { id: string; name: string; status: string };
type CatalogueCandidate = {
  id: string; batch_id: string; supplier_id: string; supplier_name: string; source_row_number: number;
  supplier_sku: string; title: string; category: string; currency: string; supplier_cost_minor: number;
  minimum_order_quantity: number | null; stock_status: string; reported_units_sold: number | null;
  sales_window_days: number | null; source_url: string | null; image_url: string | null;
  duplicate_fingerprint: string; evidence_status: string; review_status: string; created_at: string;
};
type ImportBatch = { id: string; supplier_id: string; source_filename: string; status: string; total_rows: number; accepted_rows: number; rejected_rows: number; created_at: string };
type ApiResult = { country?: string; records?: RecordItem[]; suppliers?: SupplierOption[]; catalogue_candidates?: CatalogueCandidate[]; import_batches?: ImportBatch[]; error?: string };
type State = "loading" | "configuration" | "login" | "ready" | "empty" | "error";
const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";
const labels: Record<Decision, string> = { recommend_for_human_review: "Review recommended", watchlist: "Watchlist", insufficient_evidence: "Insufficient evidence", blocked: "Blocked by qualification gate" };

export default function IntelligencePage() {
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);
  const [state, setState] = useState<State>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [country, setCountry] = useState(countryCode);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [candidates, setCandidates] = useState<CatalogueCandidate[]>([]);
  const [importBatches, setImportBatches] = useState<ImportBatch[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importFeedback, setImportFeedback] = useState("");
  const [demandFile, setDemandFile] = useState<File | null>(null);
  const [demandLanguage, setDemandLanguage] = useState<"ar" | "en" | "fr">("ar");
  const [demandGeoTarget, setDemandGeoTarget] = useState("");
  const [demandWindowStart, setDemandWindowStart] = useState("");
  const [demandWindowEnd, setDemandWindowEnd] = useState("");
  const [demandCategory, setDemandCategory] = useState("");
  const [demandBusy, setDemandBusy] = useState(false);
  const [demandFeedback, setDemandFeedback] = useState("");

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) { setState("configuration"); return; }
    const supabase = createZeemarktCatalogClient({ supabaseUrl: url, supabaseAnonKey: anonKey, countryCode });
    setClient(supabase);
    let active = true;
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!active) return;
      if (error || !data.session) { setState("login"); return; }
      await loadIntelligence(supabase, active);
    });
    return () => { active = false; };
  }, []);

  async function loadIntelligence(supabase = client, active = true) {
    if (!supabase) return;
    setState("loading"); setMessage("");
    const { data, error } = await supabase.functions.invoke("staff-intelligence", { method: "GET" });
    if (!active) return;
    const result = (data ?? {}) as ApiResult;
    if (error || result.error) {
      setMessage(result.error ?? "Your session does not have intelligence access, or the service is unavailable.");
      setState("error"); return;
    }
    const nextRecords = result.records ?? [];
    const nextSuppliers = result.suppliers ?? [];
    setSuppliers(nextSuppliers);
    setCandidates(result.catalogue_candidates ?? []);
    setImportBatches(result.import_batches ?? []);
    setSelectedSupplierId(current => current && nextSuppliers.some(supplier => supplier.id === current) ? current : nextSuppliers[0]?.id ?? "");
    setCountry(result.country ?? countryCode);
    setRecords(nextRecords);
    setState(nextRecords.length ? "ready" : "empty");
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!client) return;
    setBusy(true); setMessage("");
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) { setMessage("We could not sign you in. Check your credentials and try again."); setState("login"); setBusy(false); return; }
    await loadIntelligence(client); setBusy(false);
  }

  async function handleCatalogueImport() {
    if (!client || !selectedSupplierId || !importFile) return;
    if (!importFile.name.toLowerCase().endsWith(".csv")) {
      setImportFeedback("Please choose a CSV file.");
      return;
    }
    if (importFile.size > 1_000_000) {
      setImportFeedback("The CSV must be 1 MB or smaller.");
      return;
    }
    setImportBusy(true);
    setImportFeedback("");
    try {
      const csv = await importFile.text();
      const { data, error } = await client.functions.invoke("staff-supplier-catalogue-import", {
        body: { supplier_id: selectedSupplierId, csv, source_filename: importFile.name },
      });
      const result = (data ?? {}) as { error?: string; accepted_rows?: number; rejected_rows?: number; batch_id?: string };
      if (error || result.error) {
        setImportFeedback(result.error ?? error?.message ?? "Catalogue import failed.");
      } else {
        setImportFeedback(`Saved ${result.accepted_rows ?? 0} candidates for review; ${result.rejected_rows ?? 0} rows rejected. Batch: ${result.batch_id ?? "recorded"}.`);
        setImportFile(null);
        await loadIntelligence(client);
      }
    } catch {
      setImportFeedback("Catalogue import failed. Please check the file and try again.");
    } finally {
      setImportBusy(false);
    }
  }

  async function handleGoogleDemandImport() {
    if (!client || !demandFile) return;
    if (!demandFile.name.toLowerCase().endsWith(".csv") || demandFile.size > 1_000_000) {
      setDemandFeedback("Choose a CSV file no larger than 1 MB.");
      return;
    }
    if (!/^geoTargetConstants\/\d+$/.test(demandGeoTarget.trim())) {
      setDemandFeedback("Enter the verified Google country geo target resource, for example geoTargetConstants/123456.");
      return;
    }
    if (!demandWindowStart || !demandWindowEnd || demandWindowStart > demandWindowEnd) {
      setDemandFeedback("Enter a valid reporting start and end date.");
      return;
    }
    setDemandBusy(true);
    setDemandFeedback("");
    try {
      const csv = await demandFile.text();
      const { data, error } = await client.functions.invoke("staff-google-demand-csv-import", {
        body: { csv, file_name: demandFile.name, language_code: demandLanguage, geo_target_resource: demandGeoTarget.trim(), metric_window_start: demandWindowStart, metric_window_end: demandWindowEnd, category_key: demandCategory.trim() || null },
      });
      const result = (data ?? {}) as { error?: string; message?: string; stored_observations?: number; rejected_rows?: number; duplicate_rows?: number };
      if (error || result.error) {
        setDemandFeedback(result.message ?? result.error ?? error?.message ?? "Google demand import failed.");
      } else {
        setDemandFeedback("Imported " + (result.stored_observations ?? 0) + " observations; " + (result.rejected_rows ?? 0) + " rejected and " + (result.duplicate_rows ?? 0) + " duplicates skipped.");
        setDemandFile(null);
        await loadIntelligence(client);
      }
    } catch {
      setDemandFeedback("Google demand import failed. Check the file and report settings.");
    } finally {
      setDemandBusy(false);
    }
  }

  async function handleLogout() {
    if (!client) return;
    await client.auth.signOut(); setRecords([]); setPassword(""); setMessage(""); setState("login");
  }

  return <main className={styles.page}>
    <header className={styles.header}>
      <a href="/" className={styles.brand}><span className={styles.mark}>Z</span> ZEEMARK</a>
      <span className={styles.headerLabel}>INTELLIGENCE ENGINE · {country}</span>
      {state !== "login" && state !== "configuration" && <button className={styles.logout} onClick={handleLogout}>Sign out</button>}
    </header>
    <section className={styles.shell}>
      <a className={styles.backLink} href="/admin">← Operations overview</a>
      <div className={styles.heading}>
        <p className={styles.eyebrow}>ZEEMARK INTERNAL · {country}</p>
        <h1>Product <em>intelligence.</em></h1>
        <p>Evidence-led opportunity ranking. Supplier popularity and target-market demand are displayed separately. Every recommendation remains subject to human review.</p>
      </div>
      {state === "configuration" && <div className={styles.notice}><strong>Connection not configured</strong><p>Supabase public connection settings are missing from this deployment.</p></div>}
      {state === "login" && <form className={styles.loginCard} onSubmit={handleLogin}>
        <p className={styles.eyebrow}>STAFF ACCESS ONLY</p><h2>Sign in to continue</h2>
        <label htmlFor="staff-email">Work email</label><input id="staff-email" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} />
        <label htmlFor="staff-password">Password</label><input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
        {message && <p className={styles.error}>{message}</p>}
        <button className={styles.primaryButton} type="submit" disabled={busy || !client}>{busy ? "Signing in…" : "Sign in securely"}</button>
        <p className={styles.helper}>Only provisioned catalogue administrators and supplier managers can view internal opportunity evidence.</p>
      </form>}
      {state === "loading" && <div className={styles.notice}>Verifying country staff access and loading opportunity evidence…</div>}
      {state === "error" && <div className={styles.notice}><strong>Intelligence access could not be confirmed</strong><p>{message}</p><button className={styles.secondaryButton} onClick={handleLogout}>Return to sign in</button></div>}
      {(state === "ready" || state === "empty") && <section className={styles.intakePanel}>
        <div>
          <p className={styles.eyebrow}>SUPPLIER DATA INTAKE</p>
          <h2>Import a supplier catalogue</h2>
          <p>Upload a supplier-provided CSV. Imported rows are stored as pending-review candidates only; no products are published and supplier sales remain labelled as reported.</p>
        </div>
        <label htmlFor="catalogue-supplier">Supplier</label>
        <select id="catalogue-supplier" value={selectedSupplierId} onChange={event => setSelectedSupplierId(event.target.value)} disabled={!suppliers.length || importBusy}>
          {suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.name} · {supplier.status.replaceAll("_", " ")}</option>)}
        </select>
        <label htmlFor="catalogue-file">CSV file (maximum 1 MB, 1,000 product rows)</label>
        <input id="catalogue-file" type="file" accept=".csv,text/csv" onChange={event => setImportFile(event.target.files?.[0] ?? null)} disabled={importBusy} />
        <button className={styles.primaryButton} type="button" onClick={handleCatalogueImport} disabled={importBusy || !selectedSupplierId || !importFile}>
          {importBusy ? "Importing catalogue…" : "Import for review"}
        </button>
        {importFeedback && <p className={styles.importFeedback}>{importFeedback}</p>}
        {!suppliers.length && <p className={styles.helper}>No pending-review or approved suppliers are available in this country yet.</p>}
        <p className={styles.helper}>Required CSV columns: SKU, title, category, currency and supplier cost. Supplier sales, stock, MOQ and image rights are not independently verified by importing.</p>
      </section>}
      {(state === "ready" || state === "empty") && <section className={styles.intakePanel}>
        <div>
          <p className={styles.eyebrow}>GOOGLE SEARCH DEMAND</p>
          <h2>Import Keyword Planner evidence</h2>
          <p>Upload a Google Keyword Planner historical-search CSV. Country is taken from your staff account. Import each language separately and use the exact location and date range selected in Google Ads. Search volume is an estimate, not proof of purchases.</p>
        </div>
        <label htmlFor="demand-language">Keyword language</label>
        <select id="demand-language" value={demandLanguage} onChange={event => setDemandLanguage(event.target.value as "ar" | "en" | "fr")} disabled={demandBusy}>
          <option value="ar">Arabic</option><option value="en">English</option><option value="fr">French</option>
        </select>
        <label htmlFor="demand-geo">Google country geo target resource</label>
        <input id="demand-geo" value={demandGeoTarget} onChange={event => setDemandGeoTarget(event.target.value)} placeholder="geoTargetConstants/123456" disabled={demandBusy} />
        <p className={styles.helper}>Use the country-level criterion ID from the <a href="https://developers.google.com/google-ads/api/data/geotargets" target="_blank" rel="noreferrer">official Google Ads geo-target list</a>. It must match {country} and the administrator-configured country allowlist; if that configuration is missing, an administrator must set it before imports can run.</p>
        <label htmlFor="demand-window-start">Reporting period start</label>
        <input id="demand-window-start" type="date" value={demandWindowStart} onChange={event => setDemandWindowStart(event.target.value)} disabled={demandBusy} />
        <label htmlFor="demand-window-end">Reporting period end</label>
        <input id="demand-window-end" type="date" value={demandWindowEnd} onChange={event => setDemandWindowEnd(event.target.value)} disabled={demandBusy} />
        <label htmlFor="demand-category">Category (optional)</label>
        <input id="demand-category" value={demandCategory} onChange={event => setDemandCategory(event.target.value)} placeholder="cosmetics, fashion, home…" disabled={demandBusy} />
        <label htmlFor="demand-file">Keyword Planner CSV (maximum 1 MB and 1,000 rows)</label>
        <input id="demand-file" type="file" accept=".csv,text/csv" onChange={event => setDemandFile(event.target.files?.[0] ?? null)} disabled={demandBusy} />
        <button className={styles.primaryButton} type="button" onClick={handleGoogleDemandImport} disabled={demandBusy || !demandFile || !demandGeoTarget || !demandWindowStart || !demandWindowEnd}>
          {demandBusy ? "Importing Google evidence…" : "Import Google Search evidence"}
        </button>
        {demandFeedback && <p className={styles.importFeedback}>{demandFeedback}</p>}
        <p className={styles.helper}>Required CSV columns: Keyword and Avg. monthly searches. Blank and rounded-range volumes are rejected. Arabic, English and French evidence is never combined automatically.</p>
      </section>}
      {(state === "ready" || state === "empty") && <section className={styles.reviewQueue}>
        <div className={styles.toolbar}>
          <div><span className={styles.eyebrow}>SUPPLIER CATALOGUE REVIEW</span><strong>{candidates.length} pending candidates · {country}</strong></div>
          <button className={styles.secondaryButton} onClick={() => loadIntelligence()}>Refresh queue</button>
        </div>
        {candidates.length === 0
          ? <div className={styles.notice}><strong>No imported product candidates yet.</strong><p>Upload a supplier catalogue above. Imported products will appear here for evidence review before any ZEEMARK listing is created.</p></div>
          : <div className={styles.grid}>{candidates.map(candidate => {
              const duplicateCount = candidates.filter(item => item.duplicate_fingerprint === candidate.duplicate_fingerprint).length;
              return <article className={styles.card} key={candidate.id}>
                <div className={styles.cardTop}>
                  <span className={styles.decision}>Pending review</span>
                  <span className={styles.footer}>CSV row {candidate.source_row_number}</span>
                </div>
                <h2>{candidate.title}</h2>
                <p className={styles.subline}>{candidate.supplier_name} · SKU {candidate.supplier_sku} · {candidate.category}</p>
                <div className={styles.meta}>
                  <span>Supplier cost<strong>{formatMinorCurrency(candidate.supplier_cost_minor, candidate.currency, country === "EG" ? "en-EG" : "en-LB")}</strong></span>
                  <span>MOQ<strong>{candidate.minimum_order_quantity ?? "Unknown"}</strong></span>
                  <span>Stock<strong>{candidate.stock_status.replaceAll("_", " ")}</strong></span>
                  <span>Supplier sales<strong>{candidate.reported_units_sold === null ? "Unknown" : `${candidate.reported_units_sold} reported${candidate.sales_window_days ? ` / ${candidate.sales_window_days} days` : ""}`}</strong></span>
                </div>
                <div className={styles.evidence}>
                  <h3>Evidence status</h3>
                  <p>{candidate.evidence_status === "reported" ? "Supplier-reported popularity — not independently verified." : "No supplier sales figures supplied."}</p>
                  <p>{duplicateCount > 1 ? `Possible duplicate: ${duplicateCount} matching catalogue rows.` : "No matching title/category candidate in this import queue."}</p>
                  {candidate.source_url && <a href={candidate.source_url} target="_blank" rel="noreferrer">Open supplier source ↗</a>}
                </div>
              </article>;
            })}</div>}
        {importBatches.length > 0 && <div className={styles.batchHistory}>
          <h3>Recent import history</h3>
          {importBatches.slice(0, 5).map(batch => <div className={styles.batchRow} key={batch.id}>
            <span>{batch.source_filename}<small>{new Date(batch.created_at).toLocaleString(country === "EG" ? "en-EG" : "en-LB")}</small></span>
            <strong>{batch.accepted_rows} accepted · {batch.rejected_rows} rejected</strong>
            <span>{batch.status.replaceAll("_", " ")}</span>
          </div>)}
        </div>}
        <p className={styles.helper}>This queue is read-only. Review candidates are not live products, and no supplier sales, stock claims or product images are treated as verified evidence.</p>
      </section>}
      {state === "empty" && <div className={styles.notice}>
        <strong>The intelligence service is connected, but no scores exist yet.</strong>
        <p>Once verified supplier offers and country demand evidence are collected, the engine will rank qualified opportunities here. No popularity or sales figures are fabricated.</p>
        <button className={styles.secondaryButton} onClick={() => loadIntelligence()}>Refresh intelligence</button>
      </div>}
      {state === "ready" && <>
        <div className={styles.toolbar}>
          <div><span className={styles.eyebrow}>LATEST COUNTRY OPPORTUNITIES</span><strong>{records.length} ranked listings · {country}</strong></div>
          <button className={styles.secondaryButton} onClick={() => loadIntelligence()}>Refresh</button>
        </div>
        <div className={styles.grid}>
          {records.map(record => <article className={styles.card} key={record.id}>
            <div className={styles.cardTop}>
              <span className={styles.decision}>{labels[record.decision]}</span>
              <span className={styles.score}>{record.opportunity_score === null ? "—" : Math.round(record.opportunity_score)}<small>/100</small></span>
            </div>
            <h2>{record.product.title}</h2>
            <p className={styles.subline}>{record.supplier?.name ?? "Supplier not linked"} · {record.product.supplier_product_ref}</p>
            <div className={styles.meta}>
              <span>Confidence <strong>{Math.round(record.confidence * 100)}%</strong></span>
              <span>Supplier status <strong>{record.supplier?.status ?? "Unknown"}</strong></span>
              <span>MOQ <strong>{record.supplier?.minimum_order_quantity ?? "Unknown"}</strong></span>
              <span>Stock <strong>{record.latest_supplier_evidence?.stock_status ?? record.product.availability}</strong></span>
            </div>
            <div className={styles.evidence}>
              <h3>Supplier evidence</h3>
              {record.latest_supplier_evidence ? <>
                <p>{(record.latest_supplier_evidence.source_kind ?? "supplier snapshot").replaceAll("_", " ")} · {record.latest_supplier_evidence.verification_status ?? "unverified"}</p>
                <p>Reported units: {record.latest_supplier_evidence.units_sold ?? "Unknown"}{record.latest_supplier_evidence.sales_window_days ? " / " + record.latest_supplier_evidence.sales_window_days + " days" : ""}</p>
                <p>Observed cost: {record.latest_supplier_evidence.supplier_cost_minor === null || record.latest_supplier_evidence.supplier_cost_minor === undefined ? "Unknown" : formatMinorCurrency(record.latest_supplier_evidence.supplier_cost_minor, record.latest_supplier_evidence.currency ?? record.product.currency, country === "EG" ? "en-EG" : "en-LB")}</p>
                {record.latest_supplier_evidence.evidence_url && <a href={record.latest_supplier_evidence.evidence_url} target="_blank" rel="noreferrer">Open source evidence ↗</a>}
              </> : <p>No supplier snapshot recorded.</p>}
            </div>
            <div className={styles.evidence}>
              <h3>Google Search demand · {country}</h3>
              {record.google_search_demand_evidence?.length ? record.google_search_demand_evidence.map(signal => <p key={signal.id}>
                <strong>{signal.keyword_text}</strong> · {signal.source_provider.replaceAll("_", " ")} · {signal.metric_type === "trend_index"
                  ? `relative Trends index ${signal.trend_index ?? "—"}/100 (not search volume)`
                  : `${signal.average_monthly_searches?.toLocaleString() ?? "—"} average monthly searches`}
                · {signal.language_code} · {signal.metric_window_start} to {signal.metric_window_end} · {signal.verification_status}
                {signal.source_reference && <> · <a href={signal.source_reference} target="_blank" rel="noreferrer">source</a></>}
              </p>) : <p>No Google Search evidence collected for this product yet.</p>}
            </div>
            <div className={styles.evidence}>
              <h3>Market demand · {country}</h3>
              {record.market_demand_evidence.length ? record.market_demand_evidence.map(signal => <p key={signal.id}>
                {signal.signal_type.replaceAll("_", " ")}: {signal.normalized_score ?? signal.raw_value ?? "Unquantified"} · {signal.verification_status}
                {signal.evidence_url && <> · <a href={signal.evidence_url} target="_blank" rel="noreferrer">source</a></>}
              </p>) : <p>No independent market-demand signal recorded.</p>}
            </div>
            {record.blockers.length > 0 && <div className={styles.blockers}><strong>Qualification blockers</strong><ul>{record.blockers.map(blocker => <li key={blocker}>{blocker.replaceAll("_", " ")}</li>)}</ul></div>}
            <p className={styles.footer}>Model {record.model_version} · calculated {new Date(record.calculated_at).toLocaleString(country === "EG" ? "en-EG" : "en-LB")}</p>
          </article>)}
        </div>
        <p className={styles.helper}>Scores are decision support only. This screen cannot approve suppliers, confirm stock, publish products or authorize payments.</p>
      </>}
    </section>
  </main>;
}
