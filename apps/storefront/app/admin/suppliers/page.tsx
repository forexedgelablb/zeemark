"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import styles from "./page.module.css";
import { assessSupplierQualification, assessSupplierProvenance } from "./supplier-qualification";

type Supplier = {
  id: string;
  name: string;
  supplier_type: string;
  source_marketplace: string | null;
  website_url: string | null;
  country_of_origin: string | null;
  ships_to_lebanon: boolean | null;
  supports_dropshipping: boolean | null;
  minimum_order_quantity: number | null;
  estimated_dispatch_days: number | null;
  payment_terms: string | null;
  contact_email: string | null;
  contact_url: string | null;
  shipping_methods: string[];
  return_policy: string | null;
  verification_notes: string | null;
  last_verified_at: string | null;
  status: string;
  created_at: string;
};

type PageState = "loading" | "configuration" | "login" | "ready" | "error";
type ClaimValue = "unknown" | "yes" | "no";

const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";
const supplierTypes = ["factory", "trading_company", "marketplace_seller", "brand", "local_distributor", "other"];

function supplierApprovalBlockers(supplier: Supplier): string[] {
  const blockers: string[] = [];
  if (!supplier.contact_email && !supplier.contact_url && !supplier.website_url) blockers.push("traceable contact or website is missing");
  if (supplier.ships_to_lebanon !== true) blockers.push("written Lebanon shipping confirmation is missing");
  if (supplier.supports_dropshipping !== true) blockers.push("one-piece dropshipping is not confirmed");
  if (supplier.minimum_order_quantity === null || supplier.minimum_order_quantity > 1) blockers.push("MOQ of one or less is not confirmed");
  if (!supplier.shipping_methods?.length) blockers.push("shipping methods are missing");
  if (!supplier.payment_terms?.trim()) blockers.push("written payment terms are missing");
  if (!supplier.return_policy?.trim()) blockers.push("written returns/defects policy is missing");
  if (!supplier.verification_notes?.trim()) blockers.push("verification evidence notes are missing");
  return blockers;
}

function claimToValue(value: ClaimValue): boolean | null {
  if (value === "yes") return true;
  if (value === "no") return false;
  return null;
}

export default function SupplierOperationsPage() {
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);
  const [state, setState] = useState<PageState>("loading");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [verifiedSuppliers, setVerifiedSuppliers] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [name, setName] = useState("");
  const [supplierType, setSupplierType] = useState("marketplace_seller");
  const [marketplace, setMarketplace] = useState("");
  const [website, setWebsite] = useState("");
  const [origin, setOrigin] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactUrl, setContactUrl] = useState("");
  const [externalRef, setExternalRef] = useState("");
  const [ships, setShips] = useState<ClaimValue>("unknown");
  const [dropship, setDropship] = useState<ClaimValue>("unknown");
  const [moq, setMoq] = useState("");
  const [dispatchDays, setDispatchDays] = useState("");
  const [shippingMethods, setShippingMethods] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [returnPolicy, setReturnPolicy] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      setState("configuration");
      return;
    }
    const supabase = createZeemarktCatalogClient({ supabaseUrl: url, supabaseAnonKey: anonKey, countryCode });
    setClient(supabase);
    let active = true;
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!active) return;
      if (error || !data.session) {
        setState("login");
        return;
      }
      await loadSuppliers(supabase, active);
    });
    return () => { active = false; };
  }, []);

  async function loadSuppliers(supabase = client, active = true) {
    if (!supabase) return;
    setState("loading");
    setMessage("");
    const { data, error } = await supabase
      .from("suppliers")
      .select("id,name,supplier_type,source_marketplace,website_url,country_of_origin,ships_to_lebanon,supports_dropshipping,minimum_order_quantity,estimated_dispatch_days,payment_terms,contact_email,contact_url,shipping_methods,return_policy,verification_notes,last_verified_at,status,created_at")
      .eq("country_code", countryCode)
      .order("created_at", { ascending: false });
    if (!active) return;
    if (error) {
      setMessage("Your session does not have supplier operations access, or the supplier service is unavailable.");
      setState("error");
      return;
    }
    setSuppliers((data ?? []) as Supplier[]);
    setState("ready");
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
    await loadSuppliers(client);
    setBusy(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    const cleanName = name.trim();
    if (!cleanName) {
      setMessage("Supplier name is required.");
      return;
    }
    const parsedMoq = moq.trim() ? Number(moq) : null;
    const parsedDispatch = dispatchDays.trim() ? Number(dispatchDays) : null;
    if (parsedMoq !== null && (!Number.isSafeInteger(parsedMoq) || parsedMoq < 0)) {
      setMessage("Minimum order quantity must be a non-negative whole number.");
      return;
    }
    if (parsedDispatch !== null && (!Number.isSafeInteger(parsedDispatch) || parsedDispatch < 0)) {
      setMessage("Estimated dispatch days must be a non-negative whole number.");
      return;
    }
    const country = origin.trim().toUpperCase();
    if (country && !/^[A-Z]{2}$/.test(country)) {
      setMessage("Country of origin must be a two-letter ISO country code.");
      return;
    }

    setBusy(true);
    setMessage("");
    const { error } = await client.from("suppliers").insert({
      country_code: countryCode,
      name: cleanName,
      supplier_type: supplierType,
      marketplace_name: marketplace.trim() || null,
      source_marketplace: marketplace.trim() || null,
      website_url: website.trim() || null,
      country_of_origin: country || null,
      contact_email: contactEmail.trim() || null,
      contact_url: contactUrl.trim() || website.trim() || null,
      external_supplier_ref: externalRef.trim() || null,
      ships_to_lebanon: claimToValue(ships),
      supports_dropshipping: claimToValue(dropship),
      minimum_order_quantity: parsedMoq,
      estimated_dispatch_days: parsedDispatch,
      shipping_methods: shippingMethods.split(",").map((item) => item.trim()).filter(Boolean),
      payment_terms: paymentTerms.trim() || null,
      return_policy: returnPolicy.trim() || null,
      verification_notes: notes.trim() || null,
      status: "pending_review",
    });
    if (error) {
      setMessage("Supplier was not saved. Confirm staff permissions and the submitted details, then try again.");
      setBusy(false);
      return;
    }
    setName("");
    setSupplierType("marketplace_seller");
    setMarketplace("");
    setWebsite("");
    setOrigin("");
    setContactEmail("");
    setContactUrl("");
    setExternalRef("");
    setShips("unknown");
    setDropship("unknown");
    setMoq("");
    setDispatchDays("");
    setShippingMethods("");
    setPaymentTerms("");
    setReturnPolicy("");
    setNotes("");
    setMessage("Supplier saved in pending review. No supplier has been approved or paid.");
    await loadSuppliers(client);
    setBusy(false);
  }

  async function handleApproveSupplier(supplier: Supplier) {
    if (!client) return;
    const blockers = supplierApprovalBlockers(supplier);
    if (blockers.length) {
      setMessage(`${supplier.name} cannot be approved: ${blockers.join("; ")}.`);
      return;
    }
    if (!verifiedSuppliers[supplier.id]) {
      setMessage("Confirm that you independently checked the supplier evidence before approval.");
      return;
    }
    setBusy(true);
    const { error } = await client.from("suppliers")
      .update({ status: "approved", last_verified_at: new Date().toISOString() })
      .eq("id", supplier.id)
      .eq("country_code", countryCode)
      .eq("status", "pending_review");
    if (error) {
      setMessage("Supplier approval failed. Check staff permissions and retry.");
      setBusy(false);
      return;
    }
    await loadSuppliers(client);
    setVerifiedSuppliers((current) => ({ ...current, [supplier.id]: false }));
    setMessage(`${supplier.name} approved after staff verification. No purchase or payment was made.`);
    setBusy(false);
  }

  async function handleRejectSupplier(supplier: Supplier) {
    if (!client) return;
    setBusy(true);
    const { error } = await client.from("suppliers")
      .update({ status: "rejected" })
      .eq("id", supplier.id)
      .eq("country_code", countryCode)
      .eq("status", "pending_review");
    if (error) {
      setMessage("Supplier rejection failed. Check staff permissions and retry.");
      setBusy(false);
      return;
    }
    await loadSuppliers(client);
    setMessage(`${supplier.name} moved to rejected. No purchase or payment was made.`);
    setBusy(false);
  }

  async function handleLogout() {
    if (!client) return;
    await client.auth.signOut();
    setSuppliers([]);
    setPassword("");
    setState("login");
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a href="/" className={styles.brand}><span className={styles.mark}>Z</span> ZEEMARK</a>
        <span className={styles.headerLabel}>SUPPLIER OPERATIONS · {countryCode}</span>
        {state !== "login" && state !== "configuration" && <button className={styles.logout} onClick={handleLogout}>Sign out</button>}
      </header>
      <section className={styles.shell}>
        <a className={styles.backLink} href="/admin">← Operations overview</a>
        <div className={styles.heading}>
          <p className={styles.eyebrow}>ZEEMARKT INTERNAL</p>
          <h1>Supplier <em>intake.</em></h1>
          <p>Record supplier candidates, source terms and due-diligence evidence. Every new record stays pending review until an authorized reviewer verifies it.</p><a className={styles.backLink} href="/admin/review">Open product review queue →</a>
        </div>

        {state === "configuration" && <div className={styles.notice}><strong>Connection not configured</strong><p>Supabase public connection settings are missing from this deployment.</p></div>}
        {state === "login" && (
          <form className={styles.loginCard} onSubmit={handleLogin}>
            <p className={styles.eyebrow}>STAFF ACCESS ONLY</p><h2>Sign in to continue</h2>
            <label htmlFor="staff-email">Work email</label><input id="staff-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
            <label htmlFor="staff-password">Password</label><input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
            {message && <p className={styles.error}>{message}</p>}
            <button className={styles.primaryButton} type="submit" disabled={busy || !client}>{busy ? "Signing in…" : "Sign in securely"}</button>
            <p className={styles.helper}>Only provisioned ZEEMARKT staff accounts can access this area. Public registration is disabled.</p>
          </form>
        )}
        {state === "loading" && <div className={styles.notice}>Checking staff permissions and loading supplier records…</div>}
        {state === "error" && <div className={styles.notice}><strong>Supplier access could not be confirmed</strong><p>{message}</p><button className={styles.secondaryButton} onClick={handleLogout}>Return to sign in</button></div>}

        {state === "ready" && (
          <>
            <section className={styles.formCard}>
              <div className={styles.sectionHead}><div><p className={styles.eyebrow}>NEW CANDIDATE</p><h2>Supplier profile</h2></div><span>Saved as pending review</span></div>
              <form onSubmit={handleSubmit}>
                <div className={styles.formGrid}>
                  <div><label htmlFor="supplier-name">Supplier / company name *</label><input id="supplier-name" required value={name} onChange={(event) => setName(event.target.value)} /></div>
                  <div><label htmlFor="supplier-type">Supplier type</label><select id="supplier-type" value={supplierType} onChange={(event) => setSupplierType(event.target.value)}>{supplierTypes.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}</select></div>
                  <div><label htmlFor="marketplace">Source marketplace</label><input id="marketplace" placeholder="Alibaba, SHEIN, Made-in-China…" value={marketplace} onChange={(event) => setMarketplace(event.target.value)} /></div>
                  <div><label htmlFor="website">Supplier website / store URL</label><input id="website" type="url" placeholder="https://" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
                  <div><label htmlFor="origin">Country of origin (ISO-2)</label><input id="origin" maxLength={2} placeholder="CN" value={origin} onChange={(event) => setOrigin(event.target.value)} /></div>
                  <div><label htmlFor="external-ref">Supplier ID / store reference</label><input id="external-ref" value={externalRef} onChange={(event) => setExternalRef(event.target.value)} /></div>
                  <div><label htmlFor="contact-email">Contact email</label><input id="contact-email" type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} /></div>
                  <div><label htmlFor="contact-url">Contact page URL</label><input id="contact-url" type="url" value={contactUrl} onChange={(event) => setContactUrl(event.target.value)} /></div>
                  <div><label htmlFor="ships">Ships to Lebanon?</label><select id="ships" value={ships} onChange={(event) => setShips(event.target.value as ClaimValue)}><option value="unknown">Not verified</option><option value="yes">Supplier claims yes</option><option value="no">Supplier says no</option></select></div>
                  <div><label htmlFor="dropship">Supports dropshipping?</label><select id="dropship" value={dropship} onChange={(event) => setDropship(event.target.value as ClaimValue)}><option value="unknown">Not verified</option><option value="yes">Supplier claims yes</option><option value="no">Supplier says no</option></select></div>
                  <div><label htmlFor="moq">Minimum order quantity</label><input id="moq" type="number" min="0" step="1" value={moq} onChange={(event) => setMoq(event.target.value)} /></div>
                  <div><label htmlFor="dispatch">Estimated dispatch days</label><input id="dispatch" type="number" min="0" step="1" value={dispatchDays} onChange={(event) => setDispatchDays(event.target.value)} /></div>
                  <div className={styles.full}><label htmlFor="shipping">Shipping methods (comma-separated)</label><input id="shipping" placeholder="DHL, Aramex, air cargo…" value={shippingMethods} onChange={(event) => setShippingMethods(event.target.value)} /></div>
                  <div className={styles.full}><label htmlFor="payment">Supplier-stated payment terms</label><textarea id="payment" rows={2} value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} /></div>
                  <div className={styles.full}><label htmlFor="returns">Returns / defects policy</label><textarea id="returns" rows={2} value={returnPolicy} onChange={(event) => setReturnPolicy(event.target.value)} /></div>
                  <div className={styles.full}><label htmlFor="notes">Verification notes / evidence still required</label><textarea id="notes" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} /></div>
                </div>
                {message && <p className={message.startsWith("Supplier saved") ? styles.success : styles.error}>{message}</p>}
                <div className={styles.formFooter}><p>Claims are recorded as unverified until evidence is checked. This form cannot approve a supplier or authorize a payment.</p><button className={styles.primaryButton} type="submit" disabled={busy}>{busy ? "Saving…" : "Save supplier for review"}</button></div>
              </form>
            </section>

            <section className={styles.listCard}>
              <div className={styles.sectionHead}><div><p className={styles.eyebrow}>COUNTRY SUPPLIER REGISTER</p><h2>Supplier candidates</h2></div><span>{suppliers.length} records</span></div>
              {suppliers.length === 0 ? <p className={styles.empty}>No supplier candidates have been entered yet.</p> : (
                <div className={styles.tableWrap}><table><thead><tr><th>Supplier</th><th>Source</th><th>Ships to LB</th><th>Dropship</th><th>MOQ</th><th>Readiness</th><th>Status</th></tr></thead><tbody>
                  {suppliers.map((supplier) => {
                    const assessment = assessSupplierQualification(supplier);
                    return <tr key={supplier.id}><td><strong>{supplier.name}</strong><small>{supplier.supplier_type.replaceAll("_", " ")} · {supplier.country_of_origin ?? "Origin unknown"}</small></td><td>{supplier.source_marketplace ?? "—"}</td><td>{supplier.ships_to_lebanon === null ? "Unverified" : supplier.ships_to_lebanon ? "Claimed yes" : "Claimed no"}</td><td>{supplier.supports_dropshipping === null ? "Unverified" : supplier.supports_dropshipping ? "Claimed yes" : "Claimed no"}</td><td>{supplier.minimum_order_quantity ?? "—"}</td><td><strong>{assessment.readinessScore}/100</strong><small>{assessment.verificationState.replaceAll("_", " ")}</small></td><td><span className={styles.status}>{supplier.status.replaceAll("_", " ")}</span></td></tr>;
                  })}
                </tbody></table></div>
              )}
              <p className={styles.helper}>Supplier claims are not independent verification. Approval remains a separate human-controlled review.</p>
              {suppliers.some((supplier) => supplier.status === "pending_review") && <div className={styles.reviewQueue}>
                <p className={styles.eyebrow}>QUALIFICATION GATES</p>
                <h3>Review pending suppliers</h3>
                {suppliers.filter((supplier) => supplier.status === "pending_review").map((supplier) => {
                  const blockers = supplierApprovalBlockers(supplier);
                  const assessment = assessSupplierQualification(supplier);
                  const provenance = assessSupplierProvenance(supplier);
                  return <article className={styles.reviewCard} key={supplier.id}>
                    <div><strong>{supplier.name}</strong><span>{supplier.source_marketplace ?? supplier.supplier_type.replaceAll("_", " ")}</span></div>
                    <div className={styles.supplierEvidence}>
                      <p><strong>Website:</strong> {supplier.website_url ? <a href={supplier.website_url} target="_blank" rel="noreferrer">{supplier.website_url}</a> : "Not provided"}</p>
                      <p><strong>Contact:</strong> {supplier.contact_email ?? "No email"} {supplier.contact_url ? <a href={supplier.contact_url} target="_blank" rel="noreferrer">· Contact page</a> : ""}</p>
                      <p><strong>Lebanon shipping:</strong> {supplier.ships_to_lebanon === true ? "Confirmed in record" : "Not confirmed"} · <strong>Dropshipping:</strong> {supplier.supports_dropshipping === true ? "Claimed" : "Not confirmed"} · <strong>MOQ:</strong> {supplier.minimum_order_quantity ?? "Unknown"}</p>
                      <p><strong>Shipping methods:</strong> {supplier.shipping_methods?.join(", ") || "Not provided"}</p>
                      <p><strong>Payment terms:</strong> {supplier.payment_terms || "Not provided"}</p>
                      <p><strong>Returns / defects:</strong> {supplier.return_policy || "Not provided"}</p>
                      <p><strong>Verification evidence:</strong> {supplier.verification_notes || "Not provided"}</p>
                    </div>
                    <p className={styles.blockers}><strong>Qualification readiness: {assessment.readinessScore}/100.</strong> This measures file completeness, not supplier reliability. {assessment.verificationState === "independently_verified" ? "Independent verification is recorded." : "Supplier claims remain unverified."} {assessment.missingRequirements.length ? `Missing: ${assessment.missingRequirements.join("; ")}.` : "Recorded qualification fields are complete."}</p>
                    <div className={styles.provenanceNotice}>
                      <strong>Evidence provenance · {provenance.reportedFields.length} reported fields · {provenance.unknownFields.length} unknown fields</strong>
                      <p>Populated values are supplier-reported records, not field-level independent verification. {provenance.unknownFields.length ? `Unknown: ${provenance.unknownFields.join(", ")}.` : "No required field in this summary is blank."}</p>
                      <p>{provenance.recordVerification === "record_level_timestamp_present"
                        ? `A record-level verification timestamp exists (${provenance.verifiedAt}); it does not identify which individual fields or sources were checked.`
                        : "No record-level verification timestamp is recorded."} Field-level source references, capture dates and confidence are not available in the current supplier schema.</p>
                    </div>
                    <p className={styles.blockers}>{blockers.length ? `Still required: ${blockers.join("; ")}.` : "All recorded qualification fields are present. Independently verify the evidence before approval."}</p>
                    <label className={styles.verifyRow}>
                      <input type="checkbox" checked={Boolean(verifiedSuppliers[supplier.id])} onChange={(event) => setVerifiedSuppliers((current) => ({ ...current, [supplier.id]: event.target.checked }))} />
                      I independently checked the legal identity, one-piece fulfillment, Lebanon shipping, payment terms, returns policy and supporting evidence.
                    </label>
                    <div className={styles.reviewActions}>
                      <button className={styles.primaryButton} type="button" disabled={busy || blockers.length > 0 || !verifiedSuppliers[supplier.id]} onClick={() => handleApproveSupplier(supplier)}>Approve verified supplier</button>
                      <button className={styles.rejectButton} type="button" disabled={busy} onClick={() => handleRejectSupplier(supplier)}>Reject</button>
                    </div>
                  </article>;
                })}
              </div>}
            </section>
          </>
        )}
      </section>
    </main>
  );
}
