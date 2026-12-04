"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import styles from "../suppliers/page.module.css";

type PageState = "loading" | "configuration" | "login" | "ready" | "error";
type Supplier = { id: string; name: string; status: string };
type Category = { id: string; name: string; slug: string };
type Product = {
  id: string; title: string; supplier_product_ref: string; review_status: string;
  availability: string; currency: string; supplier_cost_minor: number | string;
  delivery_cost_minor: number | string; source_url: string | null;
  source_currency: string | null; source_price_minor: number | string | null;
  created_at: string; supplier: { name: string }[] | null; category: { name: string }[] | null;
};

const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";
const currencies = ["USD", "LBP", "EUR", "CNY", "AED", "EGP"];

function currencyDigits(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}
function toMinor(value: string, currency: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const minor = Math.round(parsed * 10 ** currencyDigits(currency));
  return Number.isSafeInteger(minor) ? minor : null;
}
function money(minor: number | string, currency: string) {
  const value = Number(minor);
  const digits = currencyDigits(currency);
  try { return new Intl.NumberFormat("en", { style: "currency", currency }).format(value / 10 ** digits); }
  catch { return currency + " " + (value / 10 ** digits).toFixed(digits); }
}

export default function ProductIntakePage() {
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);
  const [state, setState] = useState<PageState>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [supplierId, setSupplierId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [supplierRef, setSupplierRef] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [supplierCost, setSupplierCost] = useState("");
  const [deliveryCost, setDeliveryCost] = useState("");
  const [sourceCurrency, setSourceCurrency] = useState("USD");
  const [sourcePrice, setSourcePrice] = useState("");
  const [weight, setWeight] = useState("");
  const [targetMargin, setTargetMargin] = useState("35");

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
      await loadData(supabase, active);
    });
    return () => { active = false; };
  }, []);

  async function loadData(supabase = client, active = true) {
    if (!supabase) return;
    setState("loading");
    setMessage("");
    const [supplierResult, categoryResult, productResult] = await Promise.all([
      supabase.from("suppliers").select("id,name,status").eq("country_code", countryCode).order("name"),
      supabase.from("categories").select("id,name,slug").eq("country_code", countryCode).eq("is_active", true).order("sort_order"),
      supabase.from("products").select("id,title,supplier_product_ref,review_status,availability,currency,supplier_cost_minor,delivery_cost_minor,source_url,source_currency,source_price_minor,created_at,supplier:suppliers(name),category:categories(name)").eq("country_code", countryCode).order("created_at", { ascending: false }),
    ]);
    if (!active) return;
    const failure = supplierResult.error || categoryResult.error || productResult.error;
    if (failure) { setMessage("Your session does not have product intake access, or the catalogue service is unavailable."); setState("error"); return; }
    setSuppliers((supplierResult.data ?? []) as Supplier[]);
    setCategories((categoryResult.data ?? []) as Category[]);
    setProducts((productResult.data ?? []) as Product[]);
    if (!supplierId && supplierResult.data?.[0]) setSupplierId(supplierResult.data[0].id);
    if (!categoryId && categoryResult.data?.[0]) setCategoryId(categoryResult.data[0].id);
    setState("ready");
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true); setMessage("");
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) { setMessage("We could not sign you in. Check your credentials and try again."); setState("login"); setBusy(false); return; }
    await loadData(client); setBusy(false);
  }

  const economics = useMemo(() => {
    const supplier = toMinor(supplierCost, currency);
    const delivery = toMinor(deliveryCost || "0", currency);
    const margin = Number(targetMargin);
    if (supplier === null || delivery === null || !Number.isFinite(margin) || margin < 0 || margin >= 90) return null;
    const landed = supplier + delivery;
    return { landed, retail: Math.ceil(landed / (1 - margin / 100)), profit: Math.ceil(landed / (1 - margin / 100)) - landed };
  }, [supplierCost, deliveryCost, targetMargin, currency]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    const cleanTitle = title.trim();
    const supplierMinor = toMinor(supplierCost, currency);
    const deliveryMinor = toMinor(deliveryCost || "0", currency);
    const sourceMinor = sourcePrice.trim() ? toMinor(sourcePrice, sourceCurrency) : null;
    const grams = weight.trim() ? Number(weight) : null;
    if (!supplierId || !categoryId) { setMessage("Select a supplier and category before saving."); return; }
    if (!cleanTitle || !supplierRef.trim()) { setMessage("Product title and supplier product reference are required."); return; }
    if (supplierMinor === null || deliveryMinor === null || (sourcePrice.trim() && sourceMinor === null)) { setMessage("Enter valid non-negative costs. Amounts use the selected currency precision."); return; }
    if (grams !== null && (!Number.isSafeInteger(grams) || grams < 0)) { setMessage("Weight must be a non-negative whole number of grams."); return; }
    if (sourceUrl.trim() && !/^https?:\/\//i.test(sourceUrl.trim())) { setMessage("Source URL must start with http:// or https://."); return; }
    if (imageUrl.trim() && !/^https?:\/\//i.test(imageUrl.trim())) { setMessage("Image URL must start with http:// or https://."); return; }
    setBusy(true); setMessage("");
    const { error } = await client.from("products").insert({
      country_code: countryCode, supplier_id: supplierId, category_id: categoryId,
      supplier_product_ref: supplierRef.trim(), title: cleanTitle, description: description.trim(),
      currency, supplier_cost_minor: supplierMinor, delivery_cost_minor: deliveryMinor,
      source_url: sourceUrl.trim() || null, image_url: imageUrl.trim() || null,
      source_currency: sourcePrice.trim() ? sourceCurrency : null, source_price_minor: sourceMinor,
      weight_grams: grams, review_status: "pending_review", availability: "unknown", published_at: null,
    });
    if (error) { setMessage("Product was not saved. Confirm staff permissions and required details, then try again."); setBusy(false); return; }
    setTitle(""); setDescription(""); setSupplierRef(""); setSourceUrl(""); setImageUrl("");
    setSupplierCost(""); setDeliveryCost(""); setSourcePrice(""); setWeight("");
    setMessage("Product submitted for review. It is not approved, priced for sale, or published.");
    await loadData(client); setBusy(false);
  }

  async function handleLogout() {
    if (!client) return;
    await client.auth.signOut(); setProducts([]); setPassword(""); setState("login");
  }

  return <main className={styles.page}>
    <header className={styles.header}>
      <a href="/" className={styles.brand}><span className={styles.mark}>Z</span> ZEEMARK</a>
      <span className={styles.headerLabel}>PRODUCT INTAKE · {countryCode}</span>
      {state !== "login" && state !== "configuration" && <button className={styles.logout} onClick={handleLogout}>Sign out</button>}
    </header>
    <section className={styles.shell}>
      <a className={styles.backLink} href="/admin">← Operations overview</a>
      <div className={styles.heading}>
        <p className={styles.eyebrow}>ZEEMARKT INTERNAL</p><h1>Product <em>intake.</em></h1>
        <p>Capture supplier source, landed cost and product evidence. Every submission stays pending review; nothing is automatically published or purchased.</p><a className={styles.backLink} href="/admin/review">Open product review queue →</a>
      </div>
      {state === "configuration" && <div className={styles.notice}><strong>Connection not configured</strong><p>Supabase public connection settings are missing from this deployment.</p></div>}
      {state === "login" && <form className={styles.loginCard} onSubmit={handleLogin}>
        <p className={styles.eyebrow}>STAFF ACCESS ONLY</p><h2>Sign in to continue</h2>
        <label htmlFor="staff-email">Work email</label><input id="staff-email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        <label htmlFor="staff-password">Password</label><input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        {message && <p className={styles.error}>{message}</p>}
        <button className={styles.primaryButton} type="submit" disabled={busy || !client}>{busy ? "Signing in…" : "Sign in securely"}</button>
        <p className={styles.helper}>Only provisioned ZEEMARKT staff accounts can access this area. Public registration is disabled.</p>
      </form>}
      {state === "loading" && <div className={styles.notice}>Checking staff permissions and loading product records…</div>}
      {state === "error" && <div className={styles.notice}><strong>Product intake access could not be confirmed</strong><p>{message}</p><button className={styles.secondaryButton} onClick={handleLogout}>Return to sign in</button></div>}
      {state === "ready" && <>
        <section className={styles.formCard}>
          <div className={styles.sectionHead}><div><p className={styles.eyebrow}>NEW CATALOGUE CANDIDATE</p><h2>Product source & costs</h2></div><span>Saved as pending review</span></div>
          {suppliers.length === 0 || categories.length === 0 ? <div className={styles.notice}>Add supplier candidates and ensure categories are configured before submitting products.</div> : <form onSubmit={handleSubmit}>
            <div className={styles.formGrid}>
              <div><label htmlFor="product-title">Product title *</label><input id="product-title" required value={title} onChange={e => setTitle(e.target.value)} /></div>
              <div><label htmlFor="supplier">Supplier *</label><select id="supplier" required value={supplierId} onChange={e => setSupplierId(e.target.value)}><option value="">Choose supplier</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name} · {s.status.replaceAll("_", " ")}</option>)}</select></div>
              <div><label htmlFor="category">Category *</label><select id="category" required value={categoryId} onChange={e => setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
              <div><label htmlFor="supplier-ref">Supplier product ID / SKU *</label><input id="supplier-ref" required value={supplierRef} onChange={e => setSupplierRef(e.target.value)} /></div>
              <div className={styles.full}><label htmlFor="description">Product description / specifications</label><textarea id="description" rows={3} value={description} onChange={e => setDescription(e.target.value)} /></div>
              <div><label htmlFor="source-url">Original product URL</label><input id="source-url" type="url" placeholder="https://" value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} /></div>
              <div><label htmlFor="image-url">Product image URL</label><input id="image-url" type="url" placeholder="https://" value={imageUrl} onChange={e => setImageUrl(e.target.value)} /></div>
              <div><label htmlFor="currency">Internal cost currency</label><select id="currency" value={currency} onChange={e => setCurrency(e.target.value)}>{currencies.map(c => <option key={c}>{c}</option>)}</select></div>
              <div><label htmlFor="supplier-cost">Supplier cost ({currency}) *</label><input id="supplier-cost" type="number" min="0" step="0.01" required value={supplierCost} onChange={e => setSupplierCost(e.target.value)} /></div>
              <div><label htmlFor="delivery-cost">Estimated delivery / import cost ({currency})</label><input id="delivery-cost" type="number" min="0" step="0.01" value={deliveryCost} onChange={e => setDeliveryCost(e.target.value)} /></div>
              <div><label htmlFor="weight">Weight (grams)</label><input id="weight" type="number" min="0" step="1" value={weight} onChange={e => setWeight(e.target.value)} /></div>
              <div><label htmlFor="source-currency">Source listing currency</label><select id="source-currency" value={sourceCurrency} onChange={e => setSourceCurrency(e.target.value)}>{currencies.map(c => <option key={c}>{c}</option>)}</select></div>
              <div><label htmlFor="source-price">Source listing price</label><input id="source-price" type="number" min="0" step="0.01" value={sourcePrice} onChange={e => setSourcePrice(e.target.value)} /></div>
              <div><label htmlFor="margin">Target gross margin (%)</label><input id="margin" type="number" min="0" max="89.99" step="0.5" value={targetMargin} onChange={e => setTargetMargin(e.target.value)} /></div>
            </div>
            {economics && <div className={styles.notice}><strong>Indicative unit economics · {currency}</strong><p>Landed cost: {money(economics.landed, currency)} · Suggested retail at {targetMargin}% gross margin: {money(economics.retail, currency)} · Gross profit before fees, failed delivery, returns and other overhead: {money(economics.profit, currency)}.</p></div>}
            {message && <p className={message.startsWith("Product submitted") ? styles.success : styles.error}>{message}</p>}
            <div className={styles.formFooter}><p>Indicative only: confirm shipping, customs, currency conversion, collection fees and return costs before setting a retail price. Saving does not authorize a purchase.</p><button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? "Saving…" : "Submit product for review"}</button></div>
          </form>}
        </section>
        <section className={styles.listCard}>
          <div className={styles.sectionHead}><div><p className={styles.eyebrow}>COUNTRY PRODUCT REGISTER</p><h2>Product candidates</h2></div><span>{products.length} records</span></div>
          {products.length === 0 ? <p className={styles.empty}>No product candidates have been submitted yet.</p> : <div className={styles.tableWrap}><table><thead><tr><th>Product</th><th>Supplier</th><th>Category</th><th>Supplier cost</th><th>Delivery</th><th>Review</th><th>Stock</th></tr></thead><tbody>
            {products.map(p => <tr key={p.id}><td><strong>{p.title}</strong><small>{p.supplier_product_ref}</small></td><td>{p.supplier?.[0]?.name ?? "—"}</td><td>{p.category?.[0]?.name ?? "—"}</td><td>{money(p.supplier_cost_minor, p.currency)}</td><td>{money(p.delivery_cost_minor, p.currency)}</td><td><span className={styles.status}>{p.review_status.replaceAll("_", " ")}</span></td><td>{p.availability.replaceAll("_", " ")}</td></tr>)}
          </tbody></table></div>}
          <p className={styles.helper}>Supplier and product review remain separate. No automatic listing, stock confirmation, order or supplier payment is triggered.</p>
        </section>
      </>}
    </section>
  </main>;
}
