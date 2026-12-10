"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  createZeemarktCatalogClient,
  getPublicPromotions,
  formatMinorCurrency,
  type PublicPromotion,
} from "@zeemarkt/catalog-data";
import styles from "./hot-deals.module.css";

type State = "loading" | "ready" | "empty" | "configuration" | "error";
const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";

export default function HotDealsSection() {
  const [deals, setDeals] = useState<PublicPromotion[]>([]);
  const [state, setState] = useState<State>("loading");
  const client = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return null;
    return createZeemarktCatalogClient({ supabaseUrl: url, supabaseAnonKey: anonKey, countryCode });
  }, []);

  useEffect(() => {
    let active = true;
    if (!client) {
      setState("configuration");
      return () => { active = false; };
    }
    getPublicPromotions(client, countryCode)
      .then((items) => {
        if (!active) return;
        setDeals(items);
        setState(items.length ? "ready" : "empty");
      })
      .catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, [client]);

  return (
    <section className={styles.section} aria-labelledby="hot-deals-title">
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>LIMITED-TIME OFFERS</p>
          <h2 id="hot-deals-title">Hot <em>Deals.</em></h2>
          <p className={styles.description}>Special prices, published only after availability and margin checks.</p>
        </div>
        <Link className={styles.allDeals} href="/hot-deals/">View all deals ↗</Link>
      </div>

      {state === "loading" && <p className={styles.message}>Checking today's offers…</p>}
      {state === "configuration" && <p className={styles.message}>Offers will appear here once the live catalogue connection is configured.</p>}
      {state === "error" && <p className={styles.message}>Hot Deals are temporarily unavailable. Please check again shortly.</p>}
      {state === "empty" && (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>✦</span>
          <div><strong>Our first Hot Deals are being prepared.</strong><p>Only verified offers with confirmed stock and protected ZEEMARK margins will appear here.</p></div>
        </div>
      )}
      {state === "ready" && (
        <div className={styles.grid}>
          {deals.slice(0, 4).map((deal) => {
            const discount = Math.max(0, Math.round(((Number(deal.original_price_minor) - Number(deal.offer_price_minor)) / Number(deal.original_price_minor)) * 100));
            return (
              <article className={styles.card} key={deal.id}>
                <div className={styles.visual}>
                  {/* External supplier images are displayed as ordinary remote images. */}
                  <img src={deal.image_url} alt="" loading="lazy" />
                  <span className={styles.badge}>{deal.badge_text}</span>
                  {discount > 0 && <span className={styles.discount}>-{discount}%</span>}
                </div>
                <div className={styles.cardInfo}>
                  <h3>{deal.title}</h3>
                  <p>{deal.description || "Limited-time ZEEMARK offer"}</p>
                  <div className={styles.prices}>
                    <strong>{formatMinorCurrency(deal.offer_price_minor, deal.currency, "en-LB")}</strong>
                    <del>{formatMinorCurrency(deal.original_price_minor, deal.currency, "en-LB")}</del>
                  </div>
                  <small>Offer ends {new Date(deal.ends_at).toLocaleDateString("en-LB")}</small>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
