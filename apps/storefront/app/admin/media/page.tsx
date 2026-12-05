"use client";

import { useEffect, useState } from "react";
import { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import styles from "./page.module.css";

type AccessState = "checking" | "configuration" | "signed-out" | "authorized";

const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";

const modules = [
  { name: "Campaign workspace", detail: "Create campaign briefs from approved products, categories and Hot Deals.", status: "Phase 1 foundation" },
  { name: "Creative studio", detail: "Prepare homepage banners, Hot Deals graphics and social-format creative previews.", status: "Next build step" },
  { name: "Asset library", detail: "Keep source references, rights status, versions and review decisions together.", status: "Next build step" },
  { name: "Agent control room", detail: "Coordinate research, strategy, design, copy and compliance tasks with an audit trail.", status: "Next build step" },
  { name: "Approval queue", detail: "Review every public-facing asset and claim before publication.", status: "Approval required" },
  { name: "Social calendar", detail: "Prepare channel-ready drafts and schedules; publishing connections come later.", status: "Later phase" },
];

export default function MediaAgencyPage() {
  const [access, setAccess] = useState<AccessState>("checking");

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      setAccess("configuration");
      return;
    }

    const client = createZeemarktCatalogClient({
      supabaseUrl: url,
      supabaseAnonKey: anonKey,
      countryCode,
    });
    let active = true;
    client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      setAccess(!error && data.session ? "authorized" : "signed-out");
    });
    return () => {
      active = false;
    };
  }, []);

  if (access === "checking") {
    return <main className={styles.page}><p className={styles.status}>Checking ZEEMARK staff access…</p></main>;
  }

  if (access !== "authorized") {
    return (
      <main className={styles.page}>
        <section className={styles.gate}>
          <a className={styles.brand} href="/admin">ZEEMARK <span>· MEDIA AGENCY</span></a>
          <p className={styles.eyebrow}>RESTRICTED WORKSPACE · {countryCode}</p>
          <h1>Staff access required.</h1>
          <p>{access === "configuration" ? "Supabase staff authentication is not configured in this deployment." : "Sign in through the ZEEMARK operations console before opening the Media Agency."}</p>
          <a className={styles.button} href="/admin">Go to staff sign in</a>
        </section>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a className={styles.brand} href="/admin">ZEEMARK <span>· MEDIA AGENCY</span></a>
        <nav><a href="/admin">Operations</a><a className={styles.active} href="/admin/media">Media Agency</a></nav>
        <span className={styles.country}>INTERNAL WORKSPACE · {countryCode}</span>
      </header>

      <section className={styles.hero}>
        <p className={styles.eyebrow}>ZEEMARK'S IN-HOUSE CREATIVE DEPARTMENT</p>
        <h1>One team. <em>Every channel.</em></h1>
        <p className={styles.intro}>Plan campaigns, create product-led visuals and coordinate marketing work from inside ZEEMARK. The marketplace catalogue remains the source of truth for product facts and prices.</p>
        <div className={styles.heroActions}>
          <a className={styles.button} href="#workspaces">Explore the workspace <span>↘</span></a>
          <span className={styles.guardrail}>Human approval before anything goes public</span>
        </div>
      </section>

      <section className={styles.metrics} aria-label="Media Agency operating principles">
        <div><strong>01</strong><span>ZEEMARK first client</span></div>
        <div><strong>02</strong><span>Shared catalogue data</span></div>
        <div><strong>03</strong><span>Rights and version tracking</span></div>
        <div><strong>04</strong><span>Approval before publishing</span></div>
      </section>

      <section id="workspaces" className={styles.workspace}>
        <div className={styles.sectionHead}>
          <div><p className={styles.eyebrow}>AGENCY WORKSPACE</p><h2>Creative operations.</h2></div>
          <p>This is the Phase 1 dashboard foundation. The workflow areas below are being implemented in stages; they are not presented as active automation yet.</p>
        </div>
        <div className={styles.grid}>
          {modules.map((item, index) => (
            <article className={styles.card} key={item.name}>
              <span className={styles.number}>0{index + 1}</span>
              <h3>{item.name}</h3>
              <p>{item.detail}</p>
              <span className={styles.cardStatus}>{item.status}</span>
            </article>
          ))}
        </div>
      </section>

      <footer className={styles.footer}>
        <span>ZEEMARK MEDIA AGENCY</span>
        <span>No autonomous publishing or advertising spend.</span>
      </footer>
    </main>
  );
}
