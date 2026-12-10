"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import styles from "../suppliers/page.module.css";

type OrderItem = {
  id: string;
  product_title_snapshot: string;
  quantity: number;
  currency: string;
  retail_unit_price_minor: number | string;
  supplier_unit_cost_minor: number | string;
  delivery_cost_minor: number | string;
};
type OrderStatusEvent = { id: string; previous_status: string; new_status: string; note: string; created_at: string; actor_id: string };
type OrderRecord = {
  id: string;
  order_reference: string;
  status: string;
  currency: string;
  subtotal_minor: number | string;
  shipping_minor: number | string;
  total_minor: number | string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: Record<string, string>;
  created_at: string;
  order_items: OrderItem[];
  order_status_events?: OrderStatusEvent[];
};
type PageState = "loading" | "configuration" | "login" | "ready" | "error";
const operationalTransitions: Record<string, string[]> = {
  awaiting_supplier_confirmation: ["accepted", "partially_accepted", "cancelled"],
  partially_accepted: ["accepted", "cancelled"],
  accepted: ["fulfilling", "cancelled"],
  fulfilling: ["fulfilled"],
};
const countryCode = process.env.NEXT_PUBLIC_ZEEMARK_COUNTRY === "EG" ? "EG" : "LB";

function money(minor: number | string, currency: string) {
  const amount = Number(minor);
  const digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(amount / 10 ** digits);
}
function addressText(address: Record<string, string> | null) {
  if (!address) return "No address supplied";
  return [address.line1, address.line2, address.area, address.city, address.notes].filter(Boolean).join(", ");
}

export default function OrderOperationsPage() {
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);
  const [state, setState] = useState<PageState>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [records, setRecords] = useState<OrderRecord[]>([]);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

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
      await loadOrders(supabase, active);
    });
    return () => { active = false; };
  }, []);

  async function loadOrders(supabase = client, active = true) {
    if (!supabase) return;
    setState("loading"); setMessage("");
    const { data, error } = await supabase.functions.invoke("staff-order-requests", { method: "POST" });
    if (!active) return;
    if (error) {
      setMessage(data?.error || "Your session does not have order operations access, or the service is unavailable.");
      setState("error");
      return;
    }
    setRecords((data?.records ?? []) as OrderRecord[]);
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
    await loadOrders(client); setBusy(false);
  }

  async function handleStatusUpdate(event: FormEvent<HTMLFormElement>, orderId: string) {
    event.preventDefault();
    if (!client || updatingOrderId) return;
    const form = new FormData(event.currentTarget);
    const status = String(form.get("status") ?? "");
    const note = String(form.get("note") ?? "").trim();
    setUpdatingOrderId(orderId); setMessage("");
    const { data, error } = await client.functions.invoke("staff-order-status", {
      body: { orderId, status, note },
    });
    if (error || data?.error) {
      setMessage(data?.error || "The order could not be updated. Refresh and try again.");
      setUpdatingOrderId(null);
      return;
    }
    await loadOrders(client);
    setUpdatingOrderId(null);
  }

  async function handleLogout() {
    if (!client) return;
    await client.auth.signOut();
    setRecords([]); setPassword(""); setState("login");
  }

  return <main className={styles.page}>
    <header className={styles.header}>
      <a href="/" className={styles.brand}><span className={styles.mark}>Z</span> ZEEMARK</a>
      <span className={styles.headerLabel}>ORDER OPERATIONS · {countryCode}</span>
      {state !== "login" && state !== "configuration" && <button className={styles.logout} onClick={handleLogout}>Sign out</button>}
    </header>
    <section className={styles.shell}>
      <a className={styles.backLink} href="/admin">← Operations overview</a>
      <div className={styles.heading}>
        <p className={styles.eyebrow}>ZEEMARK INTERNAL</p>
        <h1>Order <em>requests.</em></h1>
        <p>Review customer requests, delivery details and supplier cost snapshots. No payment is collected from this screen.</p>
      </div>
      {state === "configuration" && <div className={styles.notice}><strong>Connection not configured</strong><p>Supabase public connection settings are missing from this deployment.</p></div>}
      {state === "login" && <form className={styles.loginCard} onSubmit={handleLogin}>
        <p className={styles.eyebrow}>STAFF ACCESS ONLY</p><h2>Sign in to continue</h2>
        <label htmlFor="staff-email">Work email</label><input id="staff-email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        <label htmlFor="staff-password">Password</label><input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        {message && <p className={styles.error}>{message}</p>}
        <button className={styles.primaryButton} type="submit" disabled={busy || !client}>{busy ? "Signing in…" : "Sign in securely"}</button>
        <p className={styles.helper}>Only provisioned ZEEMARKT staff accounts can access customer order details.</p>
      </form>}
      {state === "loading" && <div className={styles.notice}>Verifying staff access and loading order requests…</div>}
      {state === "error" && <div className={styles.notice}><strong>Order access could not be confirmed</strong><p>{message}</p><button className={styles.secondaryButton} onClick={handleLogout}>Return to sign in</button></div>}
      {message && state === "ready" && <p className={styles.error}>{message}</p>}
      {state === "ready" && <section className={styles.listCard}>
        <div className={styles.sectionHead}>
          <div><p className={styles.eyebrow}>CUSTOMER REQUEST REGISTER</p><h2>Latest requests</h2></div>
          <div><span>{records.length} records · newest first</span> <button className={styles.secondaryButton} onClick={() => loadOrders()}>Refresh</button></div>
        </div>
        {records.length === 0 ? <p className={styles.empty}>No customer order requests have been received yet.</p> : <div className={styles.orderList}>
          {records.map(order => <article className={styles.orderCard} key={order.id}>
            <div className={styles.orderHeader}>
              <div><p className={styles.eyebrow}>{order.order_reference}</p><h3>{order.customer_name}</h3><span>{new Date(order.created_at).toLocaleString("en-LB")}</span></div>
              <span className={styles.status}>{order.status.replaceAll("_", " ")}</span>
            </div>
            <div className={styles.orderCustomer}>
              <p><strong>Email:</strong> {order.customer_email} · <strong>Phone:</strong> {order.customer_phone}</p>
              <p><strong>Delivery:</strong> {addressText(order.shipping_address)}</p>
            </div>
            <div className={styles.tableWrap}><table><thead><tr><th>Product</th><th>Qty</th><th>Retail unit</th><th>Supplier cost</th><th>Delivery cost</th></tr></thead><tbody>
              {(order.order_items ?? []).map(item => <tr key={item.id}>
                <td><strong>{item.product_title_snapshot}</strong></td><td>{item.quantity}</td>
                <td>{money(item.retail_unit_price_minor, item.currency)}</td>
                <td>{money(item.supplier_unit_cost_minor, item.currency)}</td>
                <td>{money(item.delivery_cost_minor, item.currency)}</td>
              </tr>)}
            </tbody></table></div>
            {(order.order_status_events ?? []).length > 0 && <div style={{ marginTop: 14, padding: 14, background: "#f7f8f4" }}>
              <p className={styles.eyebrow}>AUDIT HISTORY</p>
              {[...(order.order_status_events ?? [])].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).map(event => <p key={event.id} className={styles.helper}>
                {new Date(event.created_at).toLocaleString("en-LB")} · {event.previous_status.replaceAll("_", " ")} → {event.new_status.replaceAll("_", " ")} — {event.note}
              </p>)}
            </div>}
            <div className={styles.orderTotals}>
              <span>Subtotal: <strong>{money(order.subtotal_minor, order.currency)}</strong></span>
              <span>Shipping: <strong>{money(order.shipping_minor, order.currency)}</strong></span>
              <span>Total before supplier confirmation: <strong>{money(order.total_minor, order.currency)}</strong></span>
            </div>
            <p className={styles.helper}>Next step: confirm supplier stock, delivery and final payable amount. Do not request payment until these are verified.</p>
            {(operationalTransitions[order.status] ?? []).length > 0 && <form onSubmit={event => handleStatusUpdate(event, order.id)} style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid #edf0ea" }}>
              <p className={styles.eyebrow}>RECORD VERIFIED OPERATIONAL UPDATE</p>
              <div className={styles.formGrid}>
                <label>New order status
                  <select name="status" required defaultValue={operationalTransitions[order.status][0]}>
                    {operationalTransitions[order.status].map(status => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
                  </select>
                </label>
                <label className={styles.full}>Internal note / supplier confirmation evidence
                  <textarea name="note" minLength={5} maxLength={1000} required rows={3} placeholder="Record who confirmed stock, delivery estimate, tracking details, or the reason for cancellation." />
                </label>
              </div>
              <button className={styles.primaryButton} type="submit" disabled={updatingOrderId !== null}>
                {updatingOrderId === order.id ? "Saving update…" : "Save audited status"}
              </button>
            </form>}

          </article>)}
        </div>}
      </section>}
    </section>
  </main>;
}
