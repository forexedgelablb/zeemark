"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import {
  parseSupplierOfferCsv,
  summarizeSupplierOfferPreview,
  type SupplierOfferPreview,
} from "@zeemarkt/catalog-data";
import styles from "./page.module.css";

type PageState = "loading" | "configuration" | "login" | "ready" | "error";
const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";
const MAX_FILE_BYTES = 2 * 1024 * 1024;

export default function SupplierImportPage() {
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);
  const [state, setState] = useState<PageState>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<SupplierOfferPreview[]>([]);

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
      await verifyStaffAccess(supabase, () => active);
    });
    return () => { active = false; };
  }, []);

  async function verifyStaffAccess(supabase = client, isActive: () => boolean = () => true) {
    if (!supabase) return;
    setState("loading");
    const { error } = await supabase.functions.invoke("staff-intelligence", { method: "GET" });
    if (!isActive()) return;
    if (error) {
      setMessage("Your account is not authorized for supplier intelligence, or the staff service is unavailable.");
      setState("error");
      return;
    }
    setState("ready");
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true); setMessage("");
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setMessage("We could not sign you in. Check your credentials and try again.");
      setState("login"); setBusy(false); return;
    }
    await verifyStaffAccess(client);
    setBusy(false);
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setRows([]); setMessage(""); setFileName("");
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setMessage("Please choose a CSV file. Excel files must first be exported as CSV.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setMessage("This preview accepts CSV files up to 2 MB.");
      return;
    }
    try {
      const text = await file.text();
      const preview = parseSupplierOfferCsv(text, countryCode);
      setRows(preview);
      setFileName(file.name);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The CSV could not be read.");
    }
  }

  async function handleLogout() {
    if (!client) return;
    await client.auth.signOut();
    setRows([]); setPassword(""); setMessage(""); setState("login");
  }

  const summary = summarizeSupplierOfferPreview(rows);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a href="/" className={styles.brand}><span className={styles.mark}>Z</span> ZEEMARK</a>
        <span className={styles.headerLabel}>SUPPLIER EVIDENCE INTAKE · {countryCode}</span>
        {state === "ready" && <button className={styles.logout} onClick={handleLogout}>Sign out</button>}
      </header>
      <section className={styles.shell}>
        <a className={styles.backLink} href="/admin">← Operations overview</a>
        <div className={styles.heading}>
          <p className={styles.eyebrow}>STAFF WORKSPACE · {countryCode}</p>
          <h1>Supplier offer <em>import.</em></h1>
          <p>Upload an authorized supplier CSV, validate evidence and inspect duplicate candidates before any records are saved.</p>
        </div>

        {state === "configuration" && <div className={styles.notice}><strong>Connection not configured</strong><p>Supabase public connection settings are missing from this deployment.</p></div>}
        {state === "login" && <form className={styles.loginCard} onSubmit={handleLogin}>
          <p className={styles.eyebrow}>STAFF ACCESS ONLY</p><h2>Sign in to continue</h2>
          <label htmlFor="staff-email">Work email</label><input id="staff-email" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} />
          <label htmlFor="staff-password">Password</label><input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
          {message && <p className={styles.error}>{message}</p>}
          <button className={styles.primaryButton} type="submit" disabled={busy || !client}>{busy ? "Verifying access…" : "Sign in securely"}</button>
        </form>}
        {state === "loading" && <div className={styles.notice}>Verifying country staff access…</div>}
        {state === "error" && <div className={styles.notice}><strong>Staff access could not be confirmed</strong><p>{message}</p><button className={styles.secondaryButton} onClick={handleLogout}>Return to sign in</button></div>}
        {state === "ready" && <>
          <section className={styles.uploadCard}>
            <div><p className={styles.eyebrow}>STEP 01 · SELECT SOURCE</p><h2>Upload supplier catalogue</h2><p>CSV only · Maximum 2 MB · One supplier offer and variant per row.</p></div>
            <label className={styles.filePicker} htmlFor="supplier-csv">Choose CSV file<input id="supplier-csv" type="file" accept=".csv,text/csv" onChange={handleFile} /></label>
            <p className={styles.helper}>Only upload catalogues, quotes or feeds ZEEMARK is authorized to use. Keep the original supplier reference and capture timestamp.</p>
            {message && <p className={styles.error}>{message}</p>}
          </section>
          {rows.length > 0 && <>
            <div className={styles.summary}>
              <div><span>Rows</span><strong>{summary.total}</strong></div>
              <div><span>Candidate</span><strong>{summary.candidates}</strong></div>
              <div><span>Needs clarification</span><strong>{summary.needsClarification}</strong></div>
              <div><span>Blocked</span><strong>{summary.blocked}</strong></div>
              <div><span>Duplicates</span><strong>{summary.duplicates}</strong></div>
            </div>
            <section className={styles.preview}>
              <div className={styles.previewHead}><div><p className={styles.eyebrow}>STEP 02 · REVIEW ONLY</p><h2>{fileName}</h2></div><span>{rows.length} offer rows</span></div>
              <div className={styles.tableWrap}>
                <table className={styles.table}><thead><tr><th>Row</th><th>Supplier / product</th><th>SKU / variant</th><th>Cost</th><th>Landed cost</th><th>Status & issues</th></tr></thead>
                  <tbody>{rows.map(row => <tr key={row.rowNumber}>
                    <td>{row.rowNumber}</td>
                    <td><strong>{row.supplier || "Supplier missing"}</strong><small>{row.title || "Product title missing"}</small></td>
                    <td>{row.sku || "SKU missing"}<small>{row.variant}</small></td>
                    <td>{row.supplierUnitCost === null ? "Unknown" : `${row.supplierUnitCost.toFixed(2)} ${row.currency}`}</td>
                    <td>{row.landedCostEstimate === null ? "Incomplete" : `${row.landedCostEstimate.toFixed(2)} ${row.currency}`}</td>
                    <td><span className={row.status === "candidate" ? styles.candidate : row.status === "blocked" ? styles.blocked : styles.clarify}>{row.status.replaceAll("_", " ")}</span>
                      {row.issues.length > 0 && <ul>{row.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
                    </td>
                  </tr>)}</tbody>
                </table>
              </div>
              <p className={styles.helper}>Candidate means the row passed these basic intake checks only. It is not supplier approval, product approval, stock reservation or publication.</p>
            </section>
          </>}
          <div className={styles.notice}><strong>No database changes are made by this preview.</strong><p>Rows stay in your browser. Import commit, supplier matching and human approval will be separate, audited steps after the server-side import endpoint is implemented.</p></div>
        </>}
      </section>
    </main>
  );
}
