"use client";

import { useEffect, useState } from "react";
import {
  listMediaCampaignDrafts,
  saveMediaCampaignDraft,
  type MediaCampaignChannel,
  type MediaCampaignDraftInput,
  type MediaCampaignObjective,
  type MediaCampaignSummary,
  type MediaCountryCode,
} from "@zeemarkt/catalog-data";
import type { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import styles from "./page.module.css";

type CampaignBuilderProps = {
  client: ReturnType<typeof createZeemarktCatalogClient>;
  countryCode: MediaCountryCode;
};

type Brief = {
  name: string;
  product: string;
  objective: MediaCampaignObjective;
  audience: string;
  offer: string;
  channels: MediaCampaignChannel[];
  direction: string;
};

const channelOptions: MediaCampaignChannel[] = [
  "Instagram",
  "Facebook",
  "TikTok",
  "ZEEMARK homepage",
  "Hot Deals",
];

const directions: Record<MediaCampaignObjective, string> = {
  Awareness: "Build recognition with a distinctive visual hook and a memorable product-led story.",
  Engagement: "Start a conversation with a relatable hook and invite shoppers to respond.",
  Traffic: "Create curiosity and give shoppers a clear reason to explore the product page.",
  Conversion: "Make the value clear, use verified product facts and lead with a direct next step.",
};

export default function CampaignBuilder({ client, countryCode }: CampaignBuilderProps) {
  const [name, setName] = useState("");
  const [product, setProduct] = useState("");
  const [objective, setObjective] = useState<MediaCampaignObjective>("Awareness");
  const [audience, setAudience] = useState("Value-conscious shoppers in Lebanon");
  const [offer, setOffer] = useState("");
  const [channels, setChannels] = useState<MediaCampaignChannel[]>(["Instagram", "ZEEMARK homepage"]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedCampaignId, setSavedCampaignId] = useState("");
  const [savedCampaigns, setSavedCampaigns] = useState<MediaCampaignSummary[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingCampaigns(true);
    listMediaCampaignDrafts(client, countryCode)
      .then((campaigns) => {
        if (active) setSavedCampaigns(campaigns);
      })
      .catch(() => {
        if (active) setSaveError("Saved campaigns could not be loaded. Check staff access and try again.");
      })
      .finally(() => {
        if (active) setLoadingCampaigns(false);
      });
    return () => { active = false; };
  }, [client, countryCode]);

  function toggleChannel(channel: MediaCampaignChannel) {
    setChannels((current) => current.includes(channel)
      ? current.filter((item) => item !== channel)
      : [...current, channel]);
  }

  function buildBrief() {
    if (!name.trim() || !product.trim()) {
      setError("Add a campaign name and a product or category reference.");
      setBrief(null);
      return;
    }
    if (!audience.trim()) {
      setError("Add a target audience.");
      setBrief(null);
      return;
    }
    if (channels.length === 0) {
      setError("Choose at least one campaign channel.");
      setBrief(null);
      return;
    }

    setError("");
    setSaveError("");
    setSavedCampaignId("");
    setBrief({
      name: name.trim(),
      product: product.trim(),
      objective,
      audience: audience.trim(),
      offer: offer.trim(),
      channels,
      direction: directions[objective],
    });
  }

  async function saveDraft() {
    if (!brief || saving) return;
    setSaving(true);
    setSaveError("");
    setSavedCampaignId("");

    const input: MediaCampaignDraftInput = {
      countryCode,
      name: brief.name,
      productReference: brief.product,
      objective: brief.objective,
      audience: brief.audience,
      offer: brief.offer,
      channels: brief.channels,
      creativeDirection: brief.direction,
    };

    try {
      const saved = await saveMediaCampaignDraft(client, input);
      setSavedCampaignId(saved.id);
      const campaigns = await listMediaCampaignDrafts(client, countryCode);
      setSavedCampaigns(campaigns);
    } catch {
      setSaveError("The campaign could not be saved. Confirm your staff role and connection, then try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.builderSection} id="builder">
      <div className={styles.builderHeading}>
        <div><p className={styles.kicker}>INTERACTIVE CAMPAIGN BUILDER / 00</p><h2>Give the idea<br /><i>a direction.</i></h2></div>
        <p>Create a structured campaign brief and save it to ZEEMARK. Product references are still text-based in this step; the approved catalogue picker is the next implementation stage.</p>
      </div>
      <div className={styles.builderGrid}>
        <div className={styles.builderForm}>
          <label htmlFor="campaign-name">CAMPAIGN NAME</label>
          <input id="campaign-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. The Everyday Edit" maxLength={100} />
          <label htmlFor="campaign-product">PRODUCT / CATEGORY REFERENCE</label>
          <input id="campaign-product" value={product} onChange={(event) => setProduct(event.target.value)} placeholder="Enter the product or category reference" maxLength={160} />
          <div className={styles.formTwoCol}>
            <div><label htmlFor="campaign-objective">CAMPAIGN OBJECTIVE</label><select id="campaign-objective" value={objective} onChange={(event) => setObjective(event.target.value as MediaCampaignObjective)}><option>Awareness</option><option>Engagement</option><option>Traffic</option><option>Conversion</option></select></div>
            <div><label htmlFor="campaign-audience">TARGET AUDIENCE</label><input id="campaign-audience" value={audience} onChange={(event) => setAudience(event.target.value)} maxLength={160} /></div>
          </div>
          <label htmlFor="campaign-offer">OFFER NOTE (OPTIONAL · VERIFY BEFORE USE)</label>
          <input id="campaign-offer" value={offer} onChange={(event) => setOffer(event.target.value)} placeholder="Internal note only; not a verified live offer" maxLength={160} />
          <label>CHANNELS</label>
          <div className={styles.channelChoices}>{channelOptions.map((channel) => <button type="button" key={channel} aria-pressed={channels.includes(channel)} className={channels.includes(channel) ? styles.channelSelected : styles.channelButton} onClick={() => toggleChannel(channel)}>{channels.includes(channel) ? "✓ " : "+ "}{channel}</button>)}</div>
          {error && <p className={styles.formError} role="alert">{error}</p>}
          <button type="button" className={styles.buildButton} onClick={buildBrief}>Build campaign brief <span>↗</span></button>
          <button type="button" className={styles.buildButton} onClick={saveDraft} disabled={!brief || saving}>{saving ? "Saving to ZEEMARK…" : "Save campaign draft"} <span>↓</span></button>
          {savedCampaignId && <p className={styles.builderSuccess} role="status">Saved to ZEEMARK · {savedCampaignId.slice(0, 8)}</p>}
          {saveError && <p className={styles.formError} role="alert">{saveError}</p>}
          <p className={styles.builderFootnote}>INTERNAL DRAFT · STAFF ACCESS ONLY · NOT PUBLISHED</p>
        </div>
        <div className={styles.briefPreview} aria-live="polite">
          <div className={styles.previewTop}><span>CREATIVE BRIEF / PREVIEW</span><span>{brief ? "DRAFT GENERATED" : "AWAITING INPUT"}</span></div>
          {brief ? <>
            <p className={styles.previewIndex}>ZEEMARK CAMPAIGN / INTERNAL</p>
            <h3>{brief.name}</h3>
            <div className={styles.previewMeta}><span>OBJECTIVE</span><b>{brief.objective}</b></div>
            <div className={styles.previewMeta}><span>PRODUCT / CATEGORY REFERENCE</span><b>{brief.product}</b></div>
            <div className={styles.previewMeta}><span>AUDIENCE</span><b>{brief.audience}</b></div>
            <div className={styles.previewMeta}><span>CHANNELS</span><b>{brief.channels.join(" · ")}</b></div>
            {brief.offer && <div className={styles.previewMeta}><span>OFFER NOTE / VERIFY</span><b>{brief.offer}</b></div>}
            <div className={styles.angleBlock}><span>CREATIVE DIRECTION</span><p>{brief.direction}</p></div>
            <div className={styles.previewDisclaimer}>This saved brief is not product approval or a verified offer. Confirm product facts, image rights, stock, price and offer validity before creative production or publication.</div>
          </> : <div className={styles.previewEmpty}><span>✳</span><h3>Your next campaign<br /><i>starts here.</i></h3><p>Complete the fields and build a structured creative direction preview.</p></div>}
        </div>
      </div>
      <div className={styles.savedCampaigns}>
        <div className={styles.savedCampaignsHeading}><div><p className={styles.kicker}>CAMPAIGN ARCHIVE / PRIVATE</p><h3>Saved campaigns</h3></div><span>{loadingCampaigns ? "LOADING" : `${savedCampaigns.length} RECENT`}</span></div>
        {loadingCampaigns ? <p className={styles.savedCampaignEmpty}>Loading saved campaign briefs…</p> : savedCampaigns.length === 0 ? <p className={styles.savedCampaignEmpty}>No saved campaign briefs yet. Build a brief and save it to start the archive.</p> : (
          <div className={styles.savedCampaignList}>
            {savedCampaigns.map((campaign) => <article className={styles.savedCampaignRow} key={campaign.id}>
              <div><b>{campaign.name}</b><small>{campaign.product_reference} · {campaign.channels.join(" · ")}</small></div>
              <span>{campaign.status.replaceAll("_", " ")}</span>
            </article>)}
          </div>
        )}
      </div>
    </section>
  );
}
