"use client";

import { useState } from "react";
import styles from "./page.module.css";

type Brief = {
  name: string;
  product: string;
  objective: string;
  audience: string;
  offer: string;
  channels: string[];
  direction: string;
};

const channelOptions = ["Instagram", "Facebook", "TikTok", "ZEEMARK homepage", "Hot Deals"];

export default function CampaignBuilder() {
  const [name, setName] = useState("");
  const [product, setProduct] = useState("");
  const [objective, setObjective] = useState("Awareness");
  const [audience, setAudience] = useState("Value-conscious shoppers in Lebanon");
  const [offer, setOffer] = useState("");
  const [channels, setChannels] = useState(["Instagram", "ZEEMARK homepage"]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [error, setError] = useState("");

  function toggleChannel(channel: string) {
    setChannels((current) => current.includes(channel)
      ? current.filter((item) => item !== channel)
      : [...current, channel]);
  }

  function buildBrief() {
    if (!name.trim() || !product.trim()) {
      setError("Add a campaign name and the exact approved product or category.");
      setBrief(null);
      return;
    }
    if (channels.length === 0) {
      setError("Choose at least one campaign channel.");
      setBrief(null);
      return;
    }
    const directions: Record<string, string> = {
      Awareness: "Build recognition with a distinctive visual hook and a memorable product-led story.",
      Engagement: "Start a conversation with a relatable hook and invite shoppers to respond.",
      Traffic: "Create curiosity and give shoppers a clear reason to explore the product page.",
      Conversion: "Make the value clear, use verified product facts and lead with a direct next step.",
    };
    setError("");
    setBrief({
      name: name.trim(),
      product: product.trim(),
      objective,
      audience: audience.trim() || "Not specified",
      offer: offer.trim(),
      channels,
      direction: directions[objective],
    });
  }

  return (
    <section className={styles.builderSection} id="builder">
      <div className={styles.builderHeading}>
        <div><p className={styles.kicker}>INTERACTIVE CAMPAIGN BUILDER / 00</p><h2>Give the idea<br /><i>a direction.</i></h2></div>
        <p>Shape a campaign brief in minutes. This template-driven builder creates a structured starting point; it does not publish, change catalogue data or invent product claims.</p>
      </div>
      <div className={styles.builderGrid}>
        <div className={styles.builderForm}>
          <label htmlFor="campaign-name">CAMPAIGN NAME</label>
          <input id="campaign-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. The Everyday Edit" maxLength={80} />
          <label htmlFor="campaign-product">APPROVED PRODUCT OR CATEGORY</label>
          <input id="campaign-product" value={product} onChange={(event) => setProduct(event.target.value)} placeholder="Enter exact catalogue name" maxLength={120} />
          <div className={styles.formTwoCol}>
            <div><label htmlFor="campaign-objective">CAMPAIGN OBJECTIVE</label><select id="campaign-objective" value={objective} onChange={(event) => setObjective(event.target.value)}><option>Awareness</option><option>Engagement</option><option>Traffic</option><option>Conversion</option></select></div>
            <div><label htmlFor="campaign-audience">TARGET AUDIENCE</label><input id="campaign-audience" value={audience} onChange={(event) => setAudience(event.target.value)} maxLength={120} /></div>
          </div>
          <label htmlFor="campaign-offer">VERIFIED OFFER (OPTIONAL)</label>
          <input id="campaign-offer" value={offer} onChange={(event) => setOffer(event.target.value)} placeholder="Only enter an offer approved in ZEEMARK" maxLength={120} />
          <label>CHANNELS</label>
          <div className={styles.channelChoices}>{channelOptions.map((channel) => <button type="button" key={channel} aria-pressed={channels.includes(channel)} className={channels.includes(channel) ? styles.channelSelected : styles.channelButton} onClick={() => toggleChannel(channel)}>{channels.includes(channel) ? "✓ " : "+ "}{channel}</button>)}</div>
          {error && <p className={styles.formError} role="alert">{error}</p>}
          <button type="button" className={styles.buildButton} onClick={buildBrief}>Build campaign brief <span>↗</span></button>
          <p className={styles.builderFootnote}>DRAFT ONLY · NOT SAVED · NOT PUBLISHED</p>
        </div>
        <div className={styles.briefPreview} aria-live="polite">
          <div className={styles.previewTop}><span>CREATIVE BRIEF / PREVIEW</span><span>{brief ? "DRAFT GENERATED" : "AWAITING INPUT"}</span></div>
          {brief ? <>
            <p className={styles.previewIndex}>ZEEMARK CAMPAIGN / INTERNAL</p>
            <h3>{brief.name}</h3>
            <div className={styles.previewMeta}><span>OBJECTIVE</span><b>{brief.objective}</b></div>
            <div className={styles.previewMeta}><span>PRODUCT / CATEGORY</span><b>{brief.product}</b></div>
            <div className={styles.previewMeta}><span>AUDIENCE</span><b>{brief.audience}</b></div>
            <div className={styles.previewMeta}><span>CHANNELS</span><b>{brief.channels.join(" · ")}</b></div>
            {brief.offer && <div className={styles.previewMeta}><span>OFFER TO VERIFY</span><b>{brief.offer}</b></div>}
            <div className={styles.angleBlock}><span>CREATIVE DIRECTION</span><p>{brief.direction}</p></div>
            <div className={styles.previewDisclaimer}>Before production, verify product facts, image rights, stock, price and offer validity against the approved catalogue.</div>
          </> : <div className={styles.previewEmpty}><span>✳</span><h3>Your next campaign<br /><i>starts here.</i></h3><p>Complete the fields and build a structured creative direction preview.</p></div>}
        </div>
      </div>
    </section>
  );
}
