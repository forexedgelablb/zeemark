"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  createZeemarktCatalogClient,
  formatMinorCurrency,
} from "@zeemarkt/catalog-data";
import styles from "./page.module.css";

type StaffRecord = {
  id: string;
  title: string;
  currency: string;
  supplier_cost_minor: number | string;
  delivery_cost_minor: number | string;
  review_status: string;
  availability: string;
  supplier: { name: string; status: string } | null;
  latest_price: {
    customer_price_minor: number | string;
    currency: string;
    markup_basis_points: number;
    platform_fee_basis_points: number;
  } | null;
};

type PageState = "configuration" | "login" | "loading" | "ready" | "empty" | "error";

const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";

export default function AdminPage() {
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);
  const [state, setState] = useState<PageState>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [records, setRecords] = useState<StaffRecord[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      setState("configuration");
      return;
    }

    const supabase = createZeemarktCatalogClient({
      supabaseUrl: url,
      supabaseAnonKey: anonKey,
      countryCode,
    });
    setClient(supabase);

    let active = true;
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!active) return;
      if (error || !data.session) {
        setState("login");
        return;
      }
      await loadStaffRecords(supabase, active);
    });

    return () => {
      active = false;
    };
  }, []);

  async function loadStaffRecords(
    supabase: ReturnType<typeof createZeemarktCatalogClient>,
    active = true,
  ) {
    setState("loading");
    setMessage("");
    const { data, error } = await supabase.functions.invoke("staff-product-costs", {
      method: "POST",
    });
    if (!active) return;
    if (error) {
      setMessage("Your session does not have ZEEMARKT staff access, or the staff service is temporarily unavailable.");
      setState("error");
      return;
    }
    const result = data as { records?: StaffRecord[] };
    const nextRecords = result.records ?? [];
    setRecords(nextRecords);
    setState(nextRecords.length > 0 ? "ready" : "empty");
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true);
    setMessage("");
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setMessage("We could not sign you in. Check your credentials and try again.");
      setState("login");
      setBusy(false);
      return;
    }
    await loadStaffRecords(client);
    setBusy(false);
  }

  async function handleLogout() {
    if (!client) return;
    await client.auth.signOut();
    setRecords([]);
    setPassword("");
    setMessage("");
    setState("login");
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a href="/" className={styles.brand}><span className={styles.mark}>Z</span> ZEEMARK</a>
        <span className={styles.headerLabel}>OPERATIONS CONSOLE · {countryCode}</span>
        {state !== "login" && state !== "configuration" && (
          <button className={styles.logout} onClick={handleLogout}>Sign out</button>
        )}
      </header>

      <section className={styles.shell}>
        <div className={styles.heading}>
          <p className={styles.eyebrow}>ZEEMARKT INTERNAL</p>
          <h1>Catalogue <em>operations.</em></h1>
          <p>Supplier review, product quality and internal pricing — restricted to authorized country staff.</p>
          <a href="/admin/media" style={{ display: "inline-block", marginTop: 16, color: "#657e50", fontSize: 12, fontWeight: 700 }}>Open Creative & Growth Studio →</a>
          <a href="/admin/suppliers" style={{ display: "inline-block", marginTop: 16, marginLeft: 16, color: "#657e50", fontSize: 12, fontWeight: 700 }}>Open supplier intake →</a>
          <a href="/admin/orders" style={{ display: "inline-block", marginTop: 16, marginLeft: 16, color: "#657e50", fontSize: 12, fontWeight: 700 }}>Open order requests →</a>
          <a href="/admin/profitability" style={{ display: "inline-block", marginTop: 16, marginLeft: 16, color: "#657e50", fontSize: 12, fontWeight: 700 }}>Open profitability planner →</a>
          <a href="/admin/intelligence" style={{ display: "inline-block", marginTop: 10, color: "#657e50", fontSize: 12, fontWeight: 700 }}>Open product intelligence →</a>
          <a href="/admin/supplier-import" style={{ display: "inline-block", marginTop: 10, marginLeft: 16, color: "#657e50", fontSize: 12, fontWeight: 700 }}>Open supplier CSV import →</a>
          <a href="/admin/products" style={{ display: "inline-block", marginTop: 10, color: "#657e50", fontSize: 12, fontWeight: 700 }}>Open product intake →</a>
          <a href="/admin/review" style={{ display: "inline-block", marginTop: 10, marginLeft: 16, color: "#657e50", fontSize: 12, fontWeight: 700 }}>Open product review →</a>
        </div>

        {state === "configuration" && (
          <div className={styles.notice}>
            <strong>Connection not configured</strong>
            <p>Add the Lebanon Supabase URL and publishable key to the deployment environment to enable staff login.</p>
          </div>
        )}

        {state === "login" && (
          <form className={styles.loginCard} onSubmit={handleLogin}>
            <p className={styles.eyebrow}>STAFF ACCESS ONLY</p>
            <h2>Sign in to continue</h2>
            <label htmlFor="staff-email">Work email</label>
            <input id="staff-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
            <label htmlFor="staff-password">Password</label>
            <input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
            {message && <p className={styles.error}>{message}</p>}
            <button className={styles.primaryButton} type="submit" disabled={busy || !client}>
              {busy ? "Signing in…" : "Sign in securely"}
            </button>
            <p className={styles.helper}>Staff accounts are provisioned by an administrator. Public customer registration is not available here.</p>
            <p className={styles.helper}><a href="/admin/setup">First administrator? Complete secure setup →</a></p>
          </form>
        )}

        {state === "loading" && <div className={styles.notice}>Verifying staff access and loading the catalogue…</div>}
        {state === "error" && (
          <div className={styles.notice}>
            <strong>Staff access could not be confirmed</strong>
            <p>{message}</p>
            <button className={styles.secondaryButton} onClick={handleLogout}>Return to sign in</button>
          </div>
        )}
        {state === "empty" && (
          <div className={styles.notice}>
            <strong>Staff console is connected.</strong>
            <p>No supplier products have been submitted for review yet. Once verified supplier records and product submissions arrive, they will appear here.</p>
            <button className={styles.secondaryButton} onClick={() => client && loadStaffRecords(client)}>Refresh catalogue</button>
          </div>
        )}
        {state === "ready" && (
          <section className={styles.records}>
            <div className={styles.recordsHead}>
              <div><p className={styles.eyebrow}>PRIVATE CATALOGUE</p><h2>Supplier & product review</h2></div>
              <span>{records.length} records</span>
            </div>
            <div className={styles.tableWrap}>
              <table>
                <thead><tr><th>Product</th><th>Supplier</th><th>Supplier cost</th><th>Delivery cost</th><th>Retail price</th><th>Review</th><th>Stock</th></tr></thead>
                <tbody>
                  {records.map((record) => (
                    <tr key={record.id}>
                      <td><strong>{record.title}</strong><small>{record.id.slice(0, 8)}</small></td>
                      <td>{record.supplier?.name ?? "Supplier unavailable"}<small>{record.supplier?.status ?? "—"}</small></td>
                      <td>{formatMinorCurrency(record.supplier_cost_minor, record.currency, "en-LB")}</td>
                      <td>{formatMinorCurrency(record.delivery_cost_minor, record.currency, "en-LB")}</td>
                      <td>{record.latest_price ? formatMinorCurrency(record.latest_price.customer_price_minor, record.latest_price.currency, "en-LB") : "Not priced"}</td>
                      <td><span className={styles.status}>{record.review_status.replaceAll("_", " ")}</span></td>
                      <td>{record.availability.replaceAll("_", " ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={styles.helper}>This first console is read-only. Product approvals, pricing changes and supplier status changes will remain separate, auditable actions.</p>
          </section>
        )}
      </section>
    </main>
  );
}
