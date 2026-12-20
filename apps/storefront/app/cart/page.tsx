"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  createZeemarktCatalogClient,
  getPublicCatalog,
  formatMinorCurrency,
  selectEffectiveProductPrices,
  sanitizeCartSelections,
  setCartSelectionQuantity,
  removeCartSelection,
  type CartSelection,
  type PublicCatalog,
  buildOrderRequestPayload,
  getOrderRequestConflictMessage,
} from "@zeemarkt/catalog-data";
import styles from "./page.module.css";

type CartPageState = "loading" | "ready" | "configuration" | "error";

const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";
const storageKey = `zeemark-cart-${countryCode}`;

export default function CartPage() {
  const [catalog, setCatalog] = useState<PublicCatalog>({ categories: [], products: [], prices: [] });
  const [selections, setSelections] = useState<CartSelection[]>([]);
  const [state, setState] = useState<CartPageState>("loading");
  const [cartReady, setCartReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [orderReference, setOrderReference] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      setState("configuration");
      return;
    }

    const client = createZeemarktCatalogClient({ supabaseUrl: url, supabaseAnonKey: anonKey, countryCode });
    getPublicCatalog(client, countryCode)
      .then((result) => {
        setCatalog(result);
        try {
          const stored = window.localStorage.getItem(storageKey);
          const parsed: unknown = stored ? JSON.parse(stored) : [];
          setSelections(sanitizeCartSelections(parsed, result.products.map((product) => product.id)));
        } catch {
          setSelections([]);
        }
        setCartReady(true);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);

  useEffect(() => {
    if (!cartReady) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(selections));
    } catch {
      // Keep the in-memory cart usable when browser storage is unavailable.
    }
  }, [cartReady, selections]);

  const prices = useMemo(() => selectEffectiveProductPrices(catalog.prices), [catalog.prices]);
  const lines = useMemo(() => selections.map((selection) => {
    const product = catalog.products.find((candidate) => candidate.id === selection.productId);
    const price = prices.get(selection.productId);
    const usablePrice = product && price && price.currency === product.currency ? price : undefined;
    return { selection, product, price: usablePrice };
  }), [catalog.products, prices, selections]);

  const totals = useMemo(() => {
    const byCurrency = new Map<string, number>();
    for (const line of lines) {
      if (!line.price) continue;
      const amount = Number(line.price.customer_price_minor) * line.selection.quantity;
      if (!Number.isSafeInteger(amount)) continue;
      byCurrency.set(line.price.currency, (byCurrency.get(line.price.currency) ?? 0) + amount);
    }
    return Array.from(byCurrency, ([currency, amount]) => ({ currency, amount }));
  }, [lines]);

  const count = selections.reduce((sum, item) => sum + item.quantity, 0);

  async function handleOrderRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || lines.length === 0 || lines.some((line) => !line.product || !line.price)) return;
    setSubmitting(true);
    setRequestError("");
    try {
      const form = new FormData(event.currentTarget);
      const payload = { ...buildOrderRequestPayload({
        countryCode,
        customer: {
          name: String(form.get("customerName") ?? ""),
          email: String(form.get("customerEmail") ?? ""),
          phone: String(form.get("customerPhone") ?? ""),
        },
        shippingAddress: {
          line1: String(form.get("addressLine1") ?? ""),
          line2: String(form.get("addressLine2") ?? ""),
          city: String(form.get("city") ?? ""),
          area: String(form.get("area") ?? ""),
          notes: String(form.get("deliveryNotes") ?? ""),
        },
        lines: selections,
      }), website: String(form.get("website") ?? "") };
      const key = idempotencyKey || crypto.randomUUID();
      if (!idempotencyKey) setIdempotencyKey(key);
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !anonKey) throw new Error("Order requests are temporarily unavailable.");
      const client = createZeemarktCatalogClient({ supabaseUrl: url, supabaseAnonKey: anonKey, countryCode });
      const { data, error } = await client.functions.invoke("order-request", {
        body: payload,
        headers: { "idempotency-key": key },
      });
      if (error) throw new Error(await getOrderRequestConflictMessage(error) || data?.error || "We could not submit your request. Please try again.");
      if (!data?.order?.order_reference) {
        if (data?.accepted) throw new Error("We could not verify your request. Please contact ZEEMARK.");
        throw new Error(data?.error || "We could not confirm your request. Please try again.");
      }
      setOrderReference(data.order.order_reference);
      setSelections([]);
      setIdempotencyKey("");
      setCartReady(true);
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "We could not submit your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}><span className={styles.mark}>Z</span><span>ZEEMARK</span></Link>
        <span className={styles.market}>{countryCode === "LB" ? "LEBANON" : "EGYPT"} MARKETPLACE</span>
        <Link href="/catalogue" className={styles.back}>Continue shopping ↗</Link>
      </header>

      <section className={styles.content}>
        <p className={styles.eyebrow}>YOUR SELECTION · {countryCode}</p>
        <h1>Your shopping <em>cart.</em></h1>
        <p className={styles.lead}>Review your selected products. Prices are refreshed from the current catalogue.</p>

        {state === "loading" && <p className={styles.notice}>Loading your cart and checking current catalogue availability…</p>}
        {state === "configuration" && <p className={styles.notice}>The catalogue connection is not configured. Your saved cart has not been changed.</p>}
        {state === "error" && <p className={styles.notice}>We could not verify the latest catalogue. Your saved cart has not been changed. Please try again later.</p>}

        {state === "ready" && lines.length === 0 && (
          <div className={styles.empty}>
            <span className={styles.emptyMark}>Z</span>
            <h2>Your cart is waiting.</h2>
            <p>Add products from the catalogue and they will appear here.</p>
            <Link href="/catalogue" className={styles.primaryLink}>Explore the catalogue</Link>
          </div>
        )}

        {state === "ready" && lines.length > 0 && (
          <div className={styles.cartLayout}>
            <section className={styles.lineList} aria-label="Cart products">
              <div className={styles.listHead}><span>PRODUCT</span><span>QUANTITY</span><span>PRICE</span></div>
              {lines.map(({ selection, product, price }) => (
                <article className={styles.line} key={selection.productId}>
                  <div className={styles.productDetails}>
                    <span className={styles.productMark}>Z</span>
                    <div>
                      <h2>{product?.title ?? "Product no longer available"}</h2>
                      <p>{product ? product.description || "Selected for the ZEEMARK catalogue" : "This product is no longer published."}</p>
                      {!price && <strong className={styles.unavailable}>Current price unavailable — remove and reselect this item.</strong>}
                      <button type="button" className={styles.remove} onClick={() => setSelections((current) => removeCartSelection(current, selection.productId))}>Remove</button>
                    </div>
                  </div>
                  <div className={styles.quantity}>
                    <button type="button" aria-label={`Decrease quantity of ${product?.title ?? "product"}`} onClick={() => setSelections((current) => setCartSelectionQuantity(current, selection.productId, selection.quantity - 1))}>−</button>
                    <span>{selection.quantity}</span>
                    <button type="button" aria-label={`Increase quantity of ${product?.title ?? "product"}`} disabled={selection.quantity >= 10} onClick={() => setSelections((current) => setCartSelectionQuantity(current, selection.productId, selection.quantity + 1))}>+</button>
                  </div>
                  <strong className={styles.price}>{price ? formatMinorCurrency(Number(price.customer_price_minor) * selection.quantity, price.currency, "en-LB") : "—"}</strong>
                </article>
              ))}
            </section>

            <aside className={styles.summary}>
              <p className={styles.eyebrow}>ORDER SUMMARY</p>
              <h2>{count} {count === 1 ? "item" : "items"}</h2>
              {totals.map((total) => (
                <div className={styles.total} key={total.currency}>
                  <span>Subtotal · {total.currency}</span>
                  <strong>{formatMinorCurrency(total.amount, total.currency, "en-LB")}</strong>
                </div>
              ))}
              {orderReference ? (
                <div className={styles.orderSuccess} role="status">
                  <strong>Request received</strong>
                  <p>Your reference is <b>{orderReference}</b>. ZEEMARK will confirm supplier availability, delivery and the final payable amount before any payment is requested.</p>
                  <Link href="/catalogue" className={styles.continue}>Continue shopping</Link>
                </div>
              ) : (
                <>
                  <p className={styles.disclaimer}>Submitting this request does not charge you. We will confirm supplier stock, delivery and the final amount before payment.</p>
                  {lines.every((line) => line.product && line.price) && (
                    <form className={styles.checkoutForm} onSubmit={handleOrderRequest}>
                      <h3>Delivery details</h3>
                      <label htmlFor="customer-name">Full name</label>
                      <input id="customer-name" name="customerName" autoComplete="name" required maxLength={120} />
                      <label htmlFor="customer-email">Email</label>
                      <input id="customer-email" name="customerEmail" type="email" autoComplete="email" required maxLength={254} />
                      <label htmlFor="customer-phone">Phone</label>
                      <input id="customer-phone" name="customerPhone" type="tel" autoComplete="tel" required maxLength={40} />
                      <label htmlFor="address-line1">Street address</label>
                      <input id="address-line1" name="addressLine1" autoComplete="address-line1" required maxLength={180} />
                      <label htmlFor="address-line2">Building / floor (optional)</label>
                      <input id="address-line2" name="addressLine2" autoComplete="address-line2" maxLength={120} />
                      <label htmlFor="city">City</label>
                      <input id="city" name="city" autoComplete="address-level2" required maxLength={100} />
                      <label htmlFor="area">Area / district (optional)</label>
                      <input id="area" name="area" maxLength={100} />
                      <label htmlFor="delivery-notes">Delivery notes (optional)</label>
                      <textarea id="delivery-notes" name="deliveryNotes" rows={2} maxLength={500} />
                      <label className={styles.honeypot} aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
                      {requestError && <p className={styles.formError} role="alert">{requestError}</p>}
                      <button type="submit" className={styles.submitAction} disabled={submitting || lines.length === 0}>
                        {submitting ? "Submitting request…" : "Submit order request"}
                      </button>
                    </form>
                  )}
                </>
              )}
              <Link href="/catalogue" className={styles.continue}>Continue shopping</Link>
            </aside>
          </div>
        )}
      </section>

      <footer className={styles.footer}><span>ZEEMARK · {countryCode === "LB" ? "Lebanon first" : "Egypt"}</span><span>No order or payment has been created.</span></footer>
    </main>
  );
}
