"use client";

import { useEffect, useState, type FormEvent } from "react";
import { calculateSellingPrice, createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import base from "../suppliers/page.module.css";
import styles from "./page.module.css";

type Client = ReturnType<typeof createZeemarktCatalogClient>;
type SupplierInfo = { name: string; status: string; ships_to_lebanon: boolean | null; last_verified_at: string | null }[];
type Product = {
  id: string; title: string; description: string; supplier_product_ref: string;
  currency: string; supplier_cost_minor: number | string; delivery_cost_minor: number | string;
  source_url: string | null; image_url: string | null; review_status: string;
  created_at: string; supplier: SupplierInfo | null; category: { name: string }[] | null;
};
type PageState = "loading" | "configuration" | "login" | "ready" | "error";
const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";

function digits(currency: string) {
  try { return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2; }
  catch { return 2; }
}
function toMinor(value: string, currency: string): number | null {
  if (!value.trim()) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return null;
  const minor = Math.round(amount * 10 ** digits(currency));
  return Number.isSafeInteger(minor) ? minor : null;
}
function percentToBasisPoints(value: string): number | null {
  if (!value.trim()) return null;
  const percent = Number(value);
  if (!Number.isFinite(percent) || percent < 0 || percent >= 100) return null;
  const basisPoints = Math.round(percent * 100);
  return Number.isSafeInteger(basisPoints) ? basisPoints : null;
}
function money(minor: number | string, currency: string) {
  const places = digits(currency);
  const amount = Number(minor) / 10 ** places;
  try { return new Intl.NumberFormat("en", { style: "currency", currency }).format(amount); }
  catch { return currency + " " + amount.toFixed(places); }
}
function productBlockers(product: Product): string[] {
  const supplier = product.supplier?.[0];
  const blockers: string[] = [];
  if (!supplier || supplier.status !== "approved" || supplier.ships_to_lebanon !== true || !supplier.last_verified_at) {
    blockers.push("supplier must be approved, verified and confirmed to ship to Lebanon");
  }
  if (!product.source_url?.match(/^https?:\/\//i)) blockers.push("original product URL is missing");
  if (!product.image_url?.match(/^https?:\/\//i)) blockers.push("product image URL is missing");
  if (Number(product.supplier_cost_minor) <= 0) blockers.push("supplier cost must be greater than zero");
  return blockers;
}

function ReviewCard({ client, product, onDone }: { client: Client; product: Product; onDone: (message: string) => void }) {
  const [internationalFreight, setInternationalFreight] = useState("");
  const [customsDuties, setCustomsDuties] = useState("");
  const [packagingCost, setPackagingCost] = useState("");
  const [handlingCost, setHandlingCost] = useState("");
  const [localDeliveryCost, setLocalDeliveryCost] = useState(
    Number(product.delivery_cost_minor) > 0
      ? (Number(product.delivery_cost_minor) / 10 ** digits(product.currency)).toFixed(digits(product.currency))
      : "",
  );
  const [fixedPaymentFee, setFixedPaymentFee] = useState("");
  const [returnsReserve, setReturnsReserve] = useState("");
  const [paymentFeePercent, setPaymentFeePercent] = useState("");
  const [targetMarginPercent, setTargetMarginPercent] = useState("");
  const [stockConfirmed, setStockConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const blockers = productBlockers(product);

  const supplierCostMinor = Number(product.supplier_cost_minor);
  const costValues = {
    internationalFreightMinor: toMinor(internationalFreight, product.currency),
    customsDutiesMinor: toMinor(customsDuties, product.currency),
    packagingMinor: toMinor(packagingCost, product.currency),
    handlingMinor: toMinor(handlingCost, product.currency),
    localDeliveryMinor: toMinor(localDeliveryCost, product.currency),
    fixedPaymentFeeMinor: toMinor(fixedPaymentFee, product.currency),
    returnsReserveMinor: toMinor(returnsReserve, product.currency),
  };
  const paymentFeeBps = percentToBasisPoints(paymentFeePercent);
  const targetMarginBps = percentToBasisPoints(targetMarginPercent);
  let preview: ReturnType<typeof calculateSellingPrice> | null = null;

  if (
    Number.isSafeInteger(supplierCostMinor) &&
    supplierCostMinor > 0 &&
    Object.values(costValues).every((value): value is number => value !== null) &&
    paymentFeeBps !== null &&
    targetMarginBps !== null
  ) {
    try {
      preview = calculateSellingPrice({
        currency: product.currency,
        supplierCostMinor,
        internationalFreightMinor: costValues.internationalFreightMinor!,
        customsDutiesMinor: costValues.customsDutiesMinor!,
        packagingMinor: costValues.packagingMinor!,
        handlingMinor: costValues.handlingMinor!,
        localDeliveryMinor: costValues.localDeliveryMinor!,
        fixedPaymentFeeMinor: costValues.fixedPaymentFeeMinor!,
        returnsReserveMinor: costValues.returnsReserveMinor!,
        paymentFeeBps,
        targetMarginBps,
      });
    } catch {
      preview = null;
    }
  }

  const pricingComplete = preview?.publishable === true;
  const canApprove = stockConfirmed && blockers.length === 0 && pricingComplete && !busy;

  async function approve() {
    if (!canApprove || !client || !preview) return;
    setBusy(true); setMessage("");
    const { data, error } = await client.rpc("staff_approve_product_with_landed_pricing", {
      p_product_id: product.id,
      p_international_freight_minor: costValues.internationalFreightMinor,
      p_customs_duties_minor: costValues.customsDutiesMinor,
      p_packaging_cost_minor: costValues.packagingMinor,
      p_handling_cost_minor: costValues.handlingMinor,
      p_local_delivery_cost_minor: costValues.localDeliveryMinor,
      p_fixed_payment_fee_minor: costValues.fixedPaymentFeeMinor,
      p_returns_reserve_minor: costValues.returnsReserveMinor,
      p_payment_fee_basis_points: paymentFeeBps,
      p_target_margin_basis_points: targetMarginBps,
      p_stock_confirmed: true,
    });
    if (error) {
      setMessage("Approval failed: " + error.message);
      setBusy(false);
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    onDone(
      `${product.title} approved and published at ${money(row.customer_price_minor, row.currency)} with ${(Number(row.actual_gross_margin_basis_points) / 100).toFixed(2)}% gross margin.`,
    );
    setBusy(false);
  }

  async function reject() {
    if (!client) return;
    setBusy(true); setMessage("");
    const { error } = await client.from("products")
      .update({ review_status: "rejected", published_at: null, availability: "unknown" })
      .eq("id", product.id)
      .eq("country_code", countryCode)
      .eq("review_status", "pending_review");
    if (error) setMessage("Rejection failed. Check staff permissions and retry.");
    else onDone(`${product.title} rejected. It was not published.`);
    setBusy(false);
  }

  return <article className={styles.reviewCard}>
    <div className={styles.cardTop}>
      <div><p className={base.eyebrow}>{product.category?.[0]?.name ?? "Uncategorized"}</p><h2>{product.title}</h2><p className={styles.subline}>SKU: {product.supplier_product_ref} · Supplier: {product.supplier?.[0]?.name ?? "Unknown"}</p></div>
      <span className={styles.pending}>Pending review</span>
    </div>
    {product.image_url && <img className={styles.productImage} src={product.image_url} alt={product.title} loading="lazy" />}
    <p className={styles.description}>{product.description || "No product description supplied."}</p>
    <div className={styles.evidence}>
      {product.source_url ? <a href={product.source_url} target="_blank" rel="noreferrer">Open original supplier listing ↗</a> : <span>Source link missing</span>}
      {product.image_url ? <a href={product.image_url} target="_blank" rel="noreferrer">Open image source ↗</a> : <span>Image source missing</span>}
    </div>
    <div className={styles.costGrid}>
      <div><span>Supplier cost</span><strong>{money(product.supplier_cost_minor, product.currency)}</strong></div>
      <div><span>Previously entered delivery estimate</span><strong>{money(product.delivery_cost_minor, product.currency)}</strong></div>
      <div><span>Currency</span><strong>{product.currency}</strong></div>
    </div>
    {blockers.length > 0 && <div className={styles.warning}><strong>Approval blocked</strong><ul>{blockers.map(item => <li key={item}>{item}</li>)}</ul></div>}
    <div className={styles.pricing}>
      <p className={base.eyebrow}>COMPLETE LANDED COSTS · {product.currency}</p>
      <p className={styles.subline}>Enter verified amounts for this exact product and delivery route. Enter 0 only when a cost is confirmed not applicable. No tax, freight or processor rate is guessed.</p>
      <div className={styles.pricingInputs}>
        <label>International freight ({product.currency})<input type="number" min="0" step="0.01" value={internationalFreight} onChange={e => setInternationalFreight(e.target.value)} /></label>
        <label>Customs / import duties ({product.currency})<input type="number" min="0" step="0.01" value={customsDuties} onChange={e => setCustomsDuties(e.target.value)} /></label>
        <label>Packaging ({product.currency})<input type="number" min="0" step="0.01" value={packagingCost} onChange={e => setPackagingCost(e.target.value)} /></label>
        <label>Handling ({product.currency})<input type="number" min="0" step="0.01" value={handlingCost} onChange={e => setHandlingCost(e.target.value)} /></label>
        <label>Local delivery ({product.currency})<input type="number" min="0" step="0.01" value={localDeliveryCost} onChange={e => setLocalDeliveryCost(e.target.value)} /></label>
        <label>Fixed payment fee ({product.currency})<input type="number" min="0" step="0.01" value={fixedPaymentFee} onChange={e => setFixedPaymentFee(e.target.value)} /></label>
        <label>Returns / failed-delivery reserve ({product.currency})<input type="number" min="0" step="0.01" value={returnsReserve} onChange={e => setReturnsReserve(e.target.value)} /></label>
        <label>Payment processing fee (%)<input type="number" min="0" max="99.99" step="0.01" value={paymentFeePercent} onChange={e => setPaymentFeePercent(e.target.value)} /></label>
        <label>Target gross margin (%)<input type="number" min="0" max="99.99" step="0.01" value={targetMarginPercent} onChange={e => setTargetMarginPercent(e.target.value)} /></label>
        <div className={styles.preview}>
          <span>Customer price</span>
          <strong>{preview?.publishable ? money(preview.customerPriceMinor!, product.currency) : "Complete all cost fields"}</strong>
          {preview?.publishable
            ? <small>Total costs {money(preview.totalFixedCostMinor!, product.currency)} · Payment fee {money(preview.estimatedPaymentFeeMinor!, product.currency)} · Gross profit {money(preview.estimatedGrossProfitMinor!, product.currency)} · Actual margin {(preview.actualGrossMarginBps! / 100).toFixed(2)}%.</small>
            : <small>All costs, payment fee and target margin are required. The combined fee and margin must be below 100%.</small>}
        </div>
      </div>
      <label className={styles.stockCheck}><input type="checkbox" checked={stockConfirmed} onChange={e => setStockConfirmed(e.target.checked)} /> I checked with the supplier and independently confirmed this exact SKU/variant is currently in stock.</label>
    </div>
    {message && <p className={base.error}>{message}</p>}
    <div className={styles.actions}>
      <button className={base.primaryButton} type="button" disabled={!canApprove} onClick={approve}>{busy ? "Processing…" : "Approve & publish with calculated price"}</button>
      <button className={styles.rejectButton} type="button" disabled={busy} onClick={reject}>Reject product</button>
    </div>
  </article>;
}

export default function ProductReviewPage() {
  const [client, setClient] = useState<Client | null>(null);
  const [state, setState] = useState<PageState>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);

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
      await loadProducts(supabase, active);
    });
    return () => { active = false; };
  }, []);

  async function loadProducts(supabase = client, active = true) {
    if (!supabase) return;
    setState("loading"); setMessage("");
    const { data, error } = await supabase.from("products")
      .select("id,title,description,supplier_product_ref,currency,supplier_cost_minor,delivery_cost_minor,source_url,image_url,review_status,created_at,supplier:suppliers(name,status,ships_to_lebanon,last_verified_at),category:categories(name)")
      .eq("country_code", countryCode)
      .eq("review_status", "pending_review")
      .is("published_at", null)
      .order("created_at", { ascending: true });
    if (!active) return;
    if (error) { setMessage("Your staff session cannot read the product review queue."); setState("error"); return; }
    setProducts((data ?? []) as Product[]);
    setState("ready");
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true); setMessage("");
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) { setMessage("We could not sign you in. Check your credentials and try again."); setState("login"); setBusy(false); return; }
    await loadProducts(client); setBusy(false);
  }

  async function handleLogout() {
    if (!client) return;
    await client.auth.signOut(); setProducts([]); setPassword(""); setState("login");
  }

  async function handleDone(nextMessage: string) {
    setMessage(nextMessage);
    await loadProducts(client);
  }

  return <main className={base.page}>
    <header className={base.header}>
      <a href="/" className={base.brand}><span className={base.mark}>Z</span> ZEEMARK</a>
      <span className={base.headerLabel}>PRODUCT REVIEW · {countryCode}</span>
      {state !== "login" && state !== "configuration" && <button className={base.logout} onClick={handleLogout}>Sign out</button>}
    </header>
    <section className={base.shell}>
      <a className={base.backLink} href="/admin">← Operations overview</a>
      <div className={base.heading}>
        <p className={base.eyebrow}>ZEEMARKT INTERNAL</p><h1>Product <em>review.</em></h1>
        <p>Verify supplier eligibility, confirm current stock, set the retail pricing rule and publish only after explicit staff approval.</p>
        <a href="/admin/suppliers" className={styles.navLink}>Supplier qualification →</a>
        <a href="/admin/products" className={styles.navLink}>Product intake →</a>
      </div>
      {state === "configuration" && <div className={base.notice}><strong>Connection not configured</strong><p>Supabase public connection settings are missing from this deployment.</p></div>}
      {state === "login" && <form className={base.loginCard} onSubmit={handleLogin}>
        <p className={base.eyebrow}>STAFF ACCESS ONLY</p><h2>Sign in to continue</h2>
        <label htmlFor="staff-email">Work email</label><input id="staff-email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        <label htmlFor="staff-password">Password</label><input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        {message && <p className={base.error}>{message}</p>}
        <button className={base.primaryButton} type="submit" disabled={busy || !client}>{busy ? "Signing in…" : "Sign in securely"}</button>
        <p className={base.helper}>Only provisioned ZEEMARKT staff accounts can access this area. Public registration is disabled.</p>
      </form>}
      {state === "loading" && <div className={base.notice}>Checking staff permissions and loading pending products…</div>}
      {state === "error" && <div className={base.notice}><strong>Product review access could not be confirmed</strong><p>{message}</p><button className={base.secondaryButton} onClick={handleLogout}>Return to sign in</button></div>}
      {state === "ready" && <>
        {message && <p className={base.success}>{message}</p>}
        <div className={styles.queueHead}><strong>{products.length} products awaiting review</strong><button className={base.secondaryButton} onClick={() => loadProducts(client)}>Refresh queue</button></div>
        {products.length === 0 ? <div className={base.notice}><strong>No pending products.</strong><p>New submissions will appear here after supplier intake. Supplier qualification must be completed before a product can be published.</p></div> :
          <div className={styles.reviewList}>{products.map(product => <ReviewCard key={product.id} client={client!} product={product} onDone={handleDone} />)}</div>}
        <p className={base.helper}>Publishing creates the retail price rule and changes product status in one database transaction. It does not order from or pay the supplier.</p>
      </>}
    </section>
  </main>;
}
