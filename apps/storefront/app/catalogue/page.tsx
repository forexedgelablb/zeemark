"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  createZeemarktCatalogClient,
  getPublicCatalog,
  formatMinorCurrency,
  type PublicCatalog,
} from "@zeemarkt/catalog-data";
import styles from "./page.module.css";

type LoadState = "loading" | "ready" | "empty" | "configuration" | "error";

const countryCode =
  process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";

export default function CataloguePage() {
  const [catalog, setCatalog] = useState<PublicCatalog>({
    categories: [],
    products: [],
    prices: [],
  });
  const [state, setState] = useState<LoadState>("loading");

  const client = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || !anonKey) return null;

    return createZeemarktCatalogClient({
      supabaseUrl: url,
      supabaseAnonKey: anonKey,
      countryCode,
    });
  }, []);

  useEffect(() => {
    let active = true;

    if (!client) {
      setState("configuration");
      return () => {
        active = false;
      };
    }

    getPublicCatalog(client, countryCode)
      .then((result) => {
        if (!active) return;
        setCatalog(result);
        setState(result.products.length > 0 ? "ready" : "empty");
      })
      .catch(() => {
        if (active) setState("error");
      });

    return () => {
      active = false;
    };
  }, [client]);

  const latestPrices = useMemo(() => {
    const map = new Map<string, (typeof catalog.prices)[number]>();
    for (const price of catalog.prices) {
      if (!map.has(price.product_id)) map.set(price.product_id, price);
    }
    return map;
  }, [catalog.prices]);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          <span className={styles.mark}>Z</span>
          <span>ZEEMARK</span>
        </Link>
        <span className={styles.market}>LEBANON MARKETPLACE</span>
        <Link href="/" className={styles.back}>Back to home ↗</Link>
      </header>

      <section className={styles.intro}>
        <p className={styles.eyebrow}>THE ZEEMARK CATALOGUE · {countryCode}</p>
        <h1>Find your next <em>favourite.</em></h1>
        <p className={styles.lead}>
          A curated selection, checked for availability before it reaches the catalogue.
        </p>
      </section>

      <section className={styles.catalogue}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.eyebrow}>BROWSE</p>
            <h2>Categories</h2>
          </div>
          <span className={styles.count}>{catalog.categories.length} active categories</span>
        </div>

        {catalog.categories.length > 0 ? (
          <div className={styles.categories}>
            {catalog.categories.map((category) => (
              <div className={styles.category} key={category.id}>
                <span>{category.name}</span>
                <small>Explore ↗</small>
              </div>
            ))}
          </div>
        ) : (
          <p className={styles.note}>
            Our category catalogue is being prepared. Check back soon.
          </p>
        )}

        <div className={styles.sectionHeadProducts}>
          <div>
            <p className={styles.eyebrow}>AVAILABLE FINDS</p>
            <h2>Products</h2>
          </div>
          <span className={styles.count}>{catalog.products.length} published products</span>
        </div>

        {state === "loading" && <p className={styles.note}>Loading the latest catalogue…</p>}
        {state === "configuration" && (
          <p className={styles.note}>
            The live catalogue connection is not configured yet. Product previews will appear here after the ZEEMARK database connection is added to the Lebanon deployment.
          </p>
        )}
        {state === "error" && (
          <p className={styles.note}>
            The catalogue could not be loaded right now. Please try again later.
          </p>
        )}
        {state === "empty" && (
          <div className={styles.empty}>
            <span className={styles.emptyMark}>Z</span>
            <h3>Good finds are on the way.</h3>
            <p>
              We are reviewing suppliers and confirming product availability.
              Only approved products with confirmed stock will appear here.
            </p>
          </div>
        )}
        {state === "ready" && (
          <div className={styles.products}>
            {catalog.products.map((product) => {
              const price = latestPrices.get(product.id);
              return (
                <article className={styles.product} key={product.id}>
                  <div className={styles.productVisual}>Z</div>
                  <div className={styles.productInfo}>
                    <h3>{product.title}</h3>
                    <p>{product.description || "Selected for the ZEEMARK catalogue"}</p>
                    {price && (
                      <strong>
                        {formatMinorCurrency(price.customer_price_minor, price.currency, "en-LB")}
                      </strong>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className={styles.footer}>
        <span>ZEEMARK · Lebanon first</span>
        <span>Supplier availability is checked before publication.</span>
      </footer>
    </main>
  );
}
