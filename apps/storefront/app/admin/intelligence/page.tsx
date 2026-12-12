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
};
type ApiResult = { country?: string; records?: RecordItem[]; error?: string };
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
