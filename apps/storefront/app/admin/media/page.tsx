"use client";

import { useEffect, useState } from "react";
import { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import styles from "./page.module.css";
import CampaignBuilder from "./CampaignBuilder";

type AccessState = "checking" | "configuration" | "signed-out" | "authorized";
const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";

const agents = [
  { initials: "MR", name: "Market researcher", task: "Signals, trends & audience", state: "Ready for orchestration" },
  { initials: "CD", name: "Creative director", task: "Campaign concept & art direction", state: "Ready for orchestration" },
  { initials: "VX", name: "Visual producer", task: "Product visuals & campaign assets", state: "Provider not connected" },
  { initials: "CW", name: "Copy & localization", task: "Captions, stories & ad copy", state: "Ready for orchestration" },
  { initials: "QA", name: "Brand & rights review", task: "Claims, permissions & quality", state: "Approval gate" },
];

const workspaces = [
  { number: "01", name: "Campaign universe", tag: "STRATEGY", description: "Turn an approved product, category or Hot Deal into a complete campaign brief and creative direction.", accent: "lime" },
  { number: "02", name: "AI creative studio", tag: "PRODUCTION", description: "Build visual concepts for storefront banners, product ads, stories, carousels and video treatments.", accent: "violet" },
  { number: "03", name: "Brand universe", tag: "IDENTITY", description: "Manage ZEEMARK's visual language, reusable templates, campaign rules and future client brand kits.", accent: "blue" },
  { number: "04", name: "Agent control room", tag: "INTELLIGENCE", description: "Coordinate specialist agents with clear tasks, outputs, status, evidence and an auditable history.", accent: "orange" },
  { number: "05", name: "Social & media command", tag: "DISTRIBUTION", description: "Prepare channel calendars, advertising concepts, experiments and performance reporting.", accent: "pink" },
  { number: "06", name: "Approval theatre", tag: "GOVERNANCE", description: "Review creative, product facts, pricing, usage rights and final publishing decisions in one place.", accent: "white" },
];

export default function MediaAgencyPage() {
  const [access, setAccess] = useState<AccessState>("checking");
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) { setAccess("configuration"); return; }
    const supabase = createZeemarktCatalogClient({ supabaseUrl: url, supabaseAnonKey: anonKey, countryCode });
    setClient(supabase);
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (active) setAccess(!error && data.session ? "authorized" : "signed-out");
    });
    return () => { active = false; };
  }, []);

  if (access === "checking") return <main className={styles.loading}><span className={styles.loader} />Opening the creative floor…</main>;
  if (access !== "authorized") return (
    <main className={styles.gatePage}>
      <section className={styles.gate}>
        <a className={styles.wordmark} href="/admin">Z<span>·</span> ZEEMARK <small>CREATIVE LAB</small></a>
        <p className={styles.kicker}>PRIVATE STUDIO / {countryCode}</p>
        <h1>Your next big idea starts behind this door.</h1>
        <p>{access === "configuration" ? "Staff authentication is not configured in this deployment." : "Sign in through the ZEEMARK operations console to enter the creative studio."}</p>
        <a className={styles.primaryButton} href="/admin">Enter staff sign in <span>↗</span></a>
      </section>
    </main>
  );

  return (
    <main className={styles.shell}>
      <aside className={styles.rail}>
        <a className={styles.railLogo} href="/admin" aria-label="ZEEMARK operations">Z<span>·</span></a>
        <div className={styles.railLinks}>
          <a href="/admin" aria-label="Operations">⌂</a>
          <a className={styles.railActive} href="/admin/media" aria-label="Creative Lab">✳</a>
          <a href="#campaigns" aria-label="Campaigns">◫</a>
          <a href="#agents" aria-label="AI agents">⌘</a>
          <a href="#approvals" aria-label="Approvals">◉</a>
        </div>
        <div className={styles.railBottom}><span className={styles.onlineDot} /><span>LIVE</span></div>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.breadcrumb}>ZEEMARK <span>/</span> CREATIVE LAB <span>/</span> <b>STUDIO OVERVIEW</b></div>
          <div className={styles.topRight}><span className={styles.countryPill}>◈ {countryCode} MARKET</span><a href="/admin">Operations ↗</a><span className={styles.avatar}>Z</span></div>
        </header>

        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <div className={styles.liveLabel}><span /> THE IN-HOUSE MEDIA AGENCY</div>
            <h1>Make noise.<br /><i>Make meaning.</i></h1>
            <p className={styles.heroText}>A creative command centre where strategy, AI and visual storytelling come together. Built into ZEEMARK. Ready to grow beyond it.</p>
            <div className={styles.heroFoot}>
              <a className={styles.primaryButton} href="#campaigns">Explore the lab <span>↘</span></a>
              <span className={styles.heroNote}>ONE STUDIO. INFINITE DIRECTIONS.</span>
            </div>
          </div>
          <div className={styles.artStage} aria-label="Abstract creative campaign artwork">
            <div className={styles.artOrbit} />
            <div className={styles.artHalo} />
            <div className={styles.artDisc}><span>CREATE<br />WHAT'S<br /><b>NEXT.</b></span></div>
            <div className={styles.artRibbon}>IDEAS INTO IMPACT · ZEEMARK CREATIVE LAB · </div>
            <div className={styles.artIndex}>VISUAL SYSTEM / 001</div>
            <div className={styles.artMark}>✳</div>
          </div>
          <div className={styles.heroStamp}><b>01</b><span>THE CREATIVE<br />ERA STARTS HERE</span></div>
        </section>

        <section className={styles.signalBar}>
          <div><span className={styles.signalIcon}>✳</span><b>ZEEMARK FIRST</b><small>Our flagship client</small></div>
          <div><span className={styles.signalIcon}>◈</span><b>ONE SOURCE OF TRUTH</b><small>Connected catalogue</small></div>
          <div><span className={styles.signalIcon}>⌁</span><b>HUMAN IN CONTROL</b><small>Approval-led publishing</small></div>
          <div><span className={styles.signalIcon}>↗</span><b>BUILT TO SCALE</b><small>Future client workspaces</small></div>
        </section>

        {client && <CampaignBuilder client={client} countryCode={countryCode} />}

        <section className={styles.campaignSection} id="campaigns">
          <div className={styles.sectionIntro}>
            <div><p className={styles.kicker}>THE CAMPAIGN UNIVERSE / 01</p><h2>From product<br /><i>to phenomenon.</i></h2></div>
            <p>One approved catalogue item can become a complete creative package: campaign concept, storefront hero, Hot Deals artwork, social content and advertising variations.</p>
          </div>
          <div className={styles.featureCanvas}>
            <div className={styles.featureLeft}>
              <span className={styles.canvasLabel}>LIVE CREATIVE PREVIEW / CONCEPT</span>
              <div className={styles.featureTypography}>THE<br /><em>NEW</em><br />DROP<span>®</span></div>
              <div className={styles.featureBottom}><span>PRODUCT-LED STORYTELLING</span><span>ZEEMARK / 2026</span></div>
            </div>
            <div className={styles.featureRight}>
              <div className={styles.orbSmall} /><span className={styles.verticalType}>FIND YOUR NEXT FAVOURITE</span>
              <div className={styles.featureCaption}><b>01 / DISCOVER</b><span>Campaign art direction<br />starts with real product data.</span></div>
            </div>
          </div>
          <div className={styles.outputStrip}>
            <div><span>01</span><b>Storefront hero</b><small>Homepage & category banners</small></div>
            <div><span>02</span><b>Hot Deals takeover</b><small>Offer-led creative variations</small></div>
            <div><span>03</span><b>Social content pack</b><small>Posts, stories & carousels</small></div>
            <div><span>04</span><b>Advertising kit</b><small>Creative concepts & formats</small></div>
          </div>
        </section>

        <section className={styles.workspaceSection}>
          <div className={styles.sectionTitle}><div><p className={styles.kicker}>THE FIVE CREATIVE DIMENSIONS / 02</p><h2>Inside the <i>machine.</i></h2></div><span>BUILT AS ONE ZEEMARK PLATFORM</span></div>
          <div className={styles.workspaceGrid}>
            {workspaces.map((item) => <article className={styles.workspaceCard} data-accent={item.accent} key={item.number}>
              <div className={styles.cardTop}><span>{item.number} / 06</span><span>{item.tag}</span></div>
              <div className={styles.cardGlyph}>{item.number === "01" ? "✳" : item.number === "02" ? "◒" : item.number === "03" ? "◈" : item.number === "04" ? "⌘" : item.number === "05" ? "↗" : "◎"}</div>
              <h3>{item.name}</h3><p>{item.description}</p><span className={styles.cardArrow}>↗</span>
            </article>)}
          </div>
        </section>

        <section className={styles.agentSection} id="agents">
          <div className={styles.agentHeading}><div><p className={styles.kicker}>THE INTELLIGENCE LAYER / 03</p><h2>Your creative <i>collective.</i></h2></div><p>Specialist AI roles will work as one coordinated team—not disconnected chatbots. The roster below is the planned operating model, not yet running automation.</p></div>
          <div className={styles.agentBoard}>
            <div className={styles.agentBoardHead}><span>AGENT ROSTER</span><span>PHASE 1 / PLANNED TEAM</span></div>
            {agents.map((agent) => <div className={styles.agentRow} key={agent.initials}><span className={styles.agentInitials}>{agent.initials}</span><div className={styles.agentName}><b>{agent.name}</b><small>{agent.task}</small></div><span className={styles.agentState}>{agent.state}</span><span className={styles.agentArrow}>↗</span></div>)}
          </div>
        </section>

        <section className={styles.guardrailSection} id="approvals">
          <div className={styles.guardrailGlyph}>◎</div><div><p className={styles.kicker}>THE NON-NEGOTIABLE</p><h2>Creative freedom.<br /><i>Commercial discipline.</i></h2><p>Every asset must respect approved product facts, live pricing, stock, usage rights and brand standards. A person approves public publishing, outreach and advertising spend. No invented claims. No silent launches.</p></div>
          <div className={styles.guardrailSeal}>HUMAN<br /><b>APPROVAL</b><br />REQUIRED</div>
        </section>

        <footer className={styles.footer}><span>ZEEMARK CREATIVE LAB <b>© 2026</b></span><span>BUILT INSIDE ZEEMARK · {countryCode} MARKET</span><a href="/admin">BACK TO OPERATIONS ↑</a></footer>
      </div>
    </main>
  );
}
