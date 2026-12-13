"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  calculateOrderContribution,
  createZeemarktCatalogClient,
  type OrderContributionInput,
  type OrderContributionResult,
} from "@zeemarkt/catalog-data";
import styles from "../orders/page.module.css";

type PageState = "loading" | "configuration" | "login" | "ready" | "error";
type AmountKey =
  | "merchandiseRevenueMinor"
  | "shippingChargedMinor"
  | "discountsMinor"
  | "supplierCostMinor"
  | "supplierDispatchMinor"
  | "importDutyTaxMinor"
  | "packagingHandlingMinor"
  | "courierCostMinor"
  | "fixedPaymentFeeMinor"
  | "returnsFailedDeliveryReserveMinor"
  | "customerAcquisitionCostMinor";

const amountFields: Array<{ key: AmountKey; label: string; helper: string }> = [
  { key: "merchandiseRevenueMinor", label: "Merchandise revenue", helper: "Basket merchandise total before discounts; exclude customer shipping and taxes collected for authorities." },
  { key: "shippingChargedMinor", label: "Shipping charged to customer", helper: "Pass-through shipping amount. It offsets courier cost but is not merchandise revenue." },
  { key: "discountsMinor", label: "Merchandise discounts", helper: "Discounts applied to merchandise only." },
  { key: "supplierCostMinor", label: "Supplier item costs", helper: "Total supplier cost for all items in the basket." },
  { key: "supplierDispatchMinor", label: "Supplier dispatch / freight", helper: "Supplier-side dispatch or freight cost not already included elsewhere." },
  { key: "importDutyTaxMinor", label: "Duties and taxes absorbed", helper: "Only costs paid by ZEEMARK; exclude taxes collected on behalf of authorities." },
  { key: "packagingHandlingMinor", label: "Packaging and handling", helper: "Order-level packing, handling or preparation cost." },
  { key: "courierCostMinor", label: "Courier cost", helper: "Actual courier cost for the customer delivery." },
  { key: "fixedPaymentFeeMinor", label: "Fixed processor fee", helper: "Fixed fee per transaction, if applicable." },
  { key: "returnsFailedDeliveryReserveMinor", label: "Returns / failed-delivery reserve", helper: "Expected order-level cost for returns, refusals, re-attempts and non-refundable fees." },
  { key: "customerAcquisitionCostMinor", label: "Customer acquisition cost", helper: "Advertising spend allocated to this order. Enter 0 only when no paid acquisition cost applies." },
];

const initialValues: Record<AmountKey, string> = {
  merchandiseRevenueMinor: "",
  shippingChargedMinor: "",
  discountsMinor: "",
  supplierCostMinor: "",
  supplierDispatchMinor: "",
  importDutyTaxMinor: "",
  packagingHandlingMinor: "",
  courierCostMinor: "",
  fixedPaymentFeeMinor: "",
  returnsFailedDeliveryReserveMinor: "",
  customerAcquisitionCostMinor: "",
};

const countryCode = process.env.NEXT_PUBLIC_ZEEMARK_COUNTRY === "EG" ? "EG" : "LB";

function currencyDigits(currency: string) {
  return currency === "LBP" ? 0 : 2;
}

function parseMinor(raw: string, digits: number): number | null {
  if (!raw.trim()) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0) return null;
  const minor = Math.round(amount * 10 ** digits);
  return Number.isSafeInteger(minor) ? minor : null;
}

function parseBasisPoints(raw: string): number | null {
  if (!raw.trim()) return null;
  const percentage = Number(raw);
  if (!Number.isFinite(percentage) || percentage < 0 || percentage >= 100) return null;
  const basisPoints = Math.round(percentage * 100);
  return Number.isInteger(basisPoints) && basisPoints < 10_000 ? basisPoints : null;
}

function money(minor: number, currency: string) {
  return new Intl.NumberFormat("en-LB", {
    style: "currency",
    currency,
    minimumFractionDigits: currencyDigits(currency),
    maximumFractionDigits: currencyDigits(currency),
  }).format(minor / 10 ** currencyDigits(currency));
}

export default function ProfitabilityPlannerPage() {
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);
  const [state, setState] = useState<PageState>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [currency, setCurrency] = useState<"USD" | "LBP">("USD");
  const [values, setValues] = useState<Record<AmountKey, string>>(initialValues);
  const [paymentFeePercent, setPaymentFeePercent] = useState("");
  const [targetMarginPercent, setTargetMarginPercent] = useState("");

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) { setState("configuration"); return; }
    const supabase = createZeemarktCatalogClient({ supabaseUrl: url, supabaseAnonKey: anonKey, countryCode });
    setClient(supabase);
    let active = true;
    async function verifyStaff() {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;
      if (sessionError || !sessionData.session) { setState("login"); return; }
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (!active) return;
      const metadata = userData.user?.app_metadata ?? {};
      if (userError || metadata.role !== "catalog_admin" || metadata.country_code !== countryCode) {
        setMessage("This planning tool is restricted to the trusted country catalogue administrator.");
        setState("error");
        return;
      }
      setState("ready");
    }
    void verifyStaff();
    return () => { active = false; };
  }, []);

  async function verifySignedInStaff(supabase: NonNullable<typeof client>) {
    const { data, error } = await supabase.auth.getUser();
    const metadata = data.user?.app_metadata ?? {};
    if (error || metadata.role !== "catalog_admin" || metadata.country_code !== countryCode) {
      setMessage("This planning tool is restricted to the trusted country catalogue administrator.");
      setState("error");
      return false;
    }
    setState("ready");
    return true;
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
    await verifySignedInStaff(client);
    setBusy(false);
  }

  async function handleLogout() {
    if (!client) return;
    await client.auth.signOut();
    setPassword("");
    setState("login");
  }

  function updateAmount(key: AmountKey, value: string) {
    setValues(current => ({ ...current, [key]: value }));
  }

  const digits = currencyDigits(currency);
  const invalidAmounts = amountFields
    .filter(field => values[field.key].trim() && parseMinor(values[field.key], digits) === null)
    .map(field => field.label);
  const feeBps = parseBasisPoints(paymentFeePercent);
  const targetBps = parseBasisPoints(targetMarginPercent);
  let result: OrderContributionResult | null = null;
  let calculationError = "";
  if (feeBps !== null && targetBps !== null && invalidAmounts.length === 0) {
    const input: OrderContributionInput = {
      currency,
      merchandiseRevenueMinor: parseMinor(values.merchandiseRevenueMinor, digits),
      shippingChargedMinor: parseMinor(values.shippingChargedMinor, digits),
      discountsMinor: parseMinor(values.discountsMinor, digits),
      supplierCostMinor: parseMinor(values.supplierCostMinor, digits),
      supplierDispatchMinor: parseMinor(values.supplierDispatchMinor, digits),
      importDutyTaxMinor: parseMinor(values.importDutyTaxMinor, digits),
      packagingHandlingMinor: parseMinor(values.packagingHandlingMinor, digits),
      courierCostMinor: parseMinor(values.courierCostMinor, digits),
      fixedPaymentFeeMinor: parseMinor(values.fixedPaymentFeeMinor, digits),
      paymentFeeBps: feeBps,
      returnsFailedDeliveryReserveMinor: parseMinor(values.returnsFailedDeliveryReserveMinor, digits),
      customerAcquisitionCostMinor: parseMinor(values.customerAcquisitionCostMinor, digits),
      targetContributionMarginBps: targetBps,
    };
    try {
      result = calculateOrderContribution(input);
    } catch (error) {
      calculationError = error instanceof Error ? error.message : "The scenario could not be calculated.";
    }
  }

  return <main className={styles.page}>
    <header className={styles.header}>
      <a href="/" className={styles.brand}><span className={styles.mark}>Z</span> ZEEMARK</a>
      <span className={styles.headerLabel}>PROFITABILITY PLANNER · {countryCode}</span>
      {state !== "login" && state !== "configuration" && <button className={styles.logout} onClick={handleLogout}>Sign out</button>}
    </header>
    <section className={styles.shell}>
      <a className={styles.backLink} href="/admin">← Operations overview</a>
      <div className={styles.heading}>
        <p className={styles.eyebrow}>ZEEMARK INTERNAL · {countryCode}</p>
        <h1>Order <em>profitability.</em></h1>
        <p>Test a supplier quote or basket before launch. Missing costs block the result; customer-paid delivery is treated as a courier recovery, not merchandise revenue.</p>
      </div>
      {state === "configuration" && <div className={styles.notice}><strong>Connection not configured</strong><p>Supabase public connection settings are missing from this deployment.</p></div>}
      {state === "login" && <form className={styles.loginCard} onSubmit={handleLogin}>
        <p className={styles.eyebrow}>STAFF ACCESS ONLY</p><h2>Sign in to continue</h2>
        <label htmlFor="staff-email">Work email</label><input id="staff-email" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} />
        <label htmlFor="staff-password">Password</label><input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
        {message && <p className={styles.error}>{message}</p>}
        <button className={styles.primaryButton} type="submit" disabled={busy || !client}>{busy ? "Signing in…" : "Sign in securely"}</button>
        <p className={styles.helper}>Only the trusted country catalogue administrator can use this planning tool.</p>
      </form>}
      {state === "loading" && <div className={styles.notice}>Verifying staff access…</div>}
      {state === "error" && <div className={styles.notice}><strong>Profitability planner access denied</strong><p>{message}</p><button className={styles.secondaryButton} onClick={handleLogout}>Return to sign in</button></div>}
      {state === "ready" && <>
        <section className={styles.formCard}>
          <div className={styles.sectionHead}>
            <div><p className={styles.eyebrow}>SCENARIO INPUTS</p><h2>Basket and costs</h2></div>
            <label>Currency
              <select value={currency} onChange={event => { setCurrency(event.target.value as "USD" | "LBP"); setValues(initialValues); }}>
                <option value="USD">USD</option><option value="LBP">LBP</option>
              </select>
            </label>
          </div>
          <p className={styles.helper}>Enter every amount, including 0 where a cost genuinely does not apply. Do not enter the same delivery cost in both supplier dispatch and courier cost. Values are not saved or sent to Supabase.</p>
          <div className={styles.formGrid}>
            {amountFields.map(field => <label key={field.key}>
              {field.label}
              <input
                type="number"
                min="0"
                step={digits === 0 ? "1" : "0.01"}
                inputMode="decimal"
                value={values[field.key]}
                onChange={event => updateAmount(field.key, event.target.value)}
                placeholder={digits === 0 ? "0" : "0.00"}
              />
              <span className={styles.helper}>{field.helper}</span>
            </label>)}
            <label>Payment processor fee (%)
              <input type="number" min="0" max="99.99" step="0.01" value={paymentFeePercent} onChange={event => setPaymentFeePercent(event.target.value)} placeholder="e.g. 3.00" />
              <span className={styles.helper}>Percentage charged on the full checkout amount, including customer shipping.</span>
            </label>
            <label>Target contribution margin (%)
              <input type="number" min="0" max="99.99" step="0.01" value={targetMarginPercent} onChange={event => setTargetMarginPercent(event.target.value)} placeholder="Set an approved target" />
              <span className={styles.helper}>Use the approved country/category target; do not guess.</span>
            </label>
          </div>
          <div className={styles.formFooter}>
            <p>Planning only: this does not create an order, collect payment, approve a supplier or publish a product.</p>
            <button className={styles.secondaryButton} type="button" onClick={() => { setValues(initialValues); setPaymentFeePercent(""); setTargetMarginPercent(""); }}>Clear scenario</button>
          </div>
          {invalidAmounts.length > 0 && <p className={styles.error}>Check these amount fields: {invalidAmounts.join(", ")}.</p>}
          {calculationError && <p className={styles.error}>{calculationError}</p>}
        </section>
        <section className={styles.listCard}>
          <div className={styles.sectionHead}>
            <div><p className={styles.eyebrow}>CALCULATION</p><h2>Contribution result</h2></div>
            {result?.calculable && <span className={styles.status}>{result.meetsTargetContributionMargin ? "Target met" : "Below target"}</span>}
          </div>
          {feeBps === null || targetBps === null
            ? <p className={styles.empty}>Enter the processor fee and approved target margin to calculate.</p>
            : invalidAmounts.length > 0
              ? <p className={styles.empty}>Correct invalid amount fields to calculate.</p>
              : !result?.calculable
                ? <><p className={styles.empty}>Calculation blocked until all required inputs are supplied.</p><ul className={styles.blockers}>{(result?.blockers ?? []).map(blocker => <li key={blocker}>{blocker}</li>)}</ul></>
                : <>
                  <div className={styles.orderTotals}>
                    <span>Merchandise revenue after discounts: <strong>{money(result.netRevenueMinor!, currency)}</strong></span>
                    <span>Estimated payment fee: <strong>{money(result.estimatedPaymentFeeMinor!, currency)}</strong></span>
                    <span>Customer shipping recovery: <strong>{money(result.shippingRecoveryMinor!, currency)}</strong></span>
                    <span>Courier cost left for ZEEMARK: <strong>{money(result.netCourierCostMinor!, currency)}</strong></span>
                    <span>Total variable costs incl. CAC: <strong>{money(result.totalVariableCostMinor!, currency)}</strong></span>
                    <span>Contribution before CAC: <strong>{money(result.contributionBeforeCacMinor!, currency)}</strong></span>
                    <span>Break-even CAC ceiling: <strong>{money(result.breakEvenCacMinor!, currency)}</strong></span>
                    <span>Customer acquisition cost: <strong>{money(result.customerAcquisitionCostMinor!, currency)}</strong></span>
                    <span>Contribution after CAC: <strong>{money(result.contributionProfitMinor!, currency)}</strong></span>
                    <span>Contribution margin: <strong>{(result.contributionMarginBps! / 100).toFixed(2)}%</strong></span>
                  </div>
                  <p className={result.isContributionPositive && result.meetsTargetContributionMargin ? styles.success : styles.error}>
                    {result.isContributionPositive && result.meetsTargetContributionMargin
                      ? "This scenario is contribution-positive and meets the entered target. It is not yet a guarantee of net operating profit."
                      : result.isContributionPositive
                        ? "This scenario is positive after variable costs but does not meet the entered target margin."
                        : "This scenario loses money after variable costs. Do not treat it as a profitable order."}
                  </p>
                </>}
        </section>
      </>}
    </section>
  </main>;
}
