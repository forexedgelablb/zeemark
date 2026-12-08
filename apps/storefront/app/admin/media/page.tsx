"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import {
  buildCampaignDraft,
  type CampaignBriefInput,
  type CampaignDraft,
} from "@zeemarkt/media-agency";
import styles from "./page.module.css";

type PageState = "loading" | "configuration" | "login" | "ready" | "error";
type SavedDraft = {
  id: string;
  createdAt: string;
  input: CampaignBriefInput;
  draft: CampaignDraft;
};

const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";

const initialBrief: CampaignBriefInput = {
  productName: "",
  category: "Fashion",
  verifiedFacts: "",
  objective: "product_launch",
  channel: "instagram",
  format: "story",
  tone: "premium",
  language: "en",
  callToAction: "Shop now",
  price: "",
  discount: "",
};

export default function MediaAgencyPage() {
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);
  const [state, setState] = useState<PageState>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [brief, setBrief] = useState<CampaignBriefInput>(initialBrief);
  const [draft, setDraft] = useState<CampaignDraft | null>(null);
  const [savedDrafts, setSavedDrafts] = useState<SavedDraft[]>([]);
  const [storageKey, setStorageKey] = useState("");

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
      const sessionUserId = data.session.user.id;
      const { error: staffError } = await supabase.functions.invoke("staff-product-costs", { method: "POST" });
      if (!active) return;
      if (staffError) {
        setMessage("Your session does not have ZEEMARK staff access, or the staff service is temporarily unavailable.");
        setState("error");
        return;
      }
      const userStorageKey = `zeemark-media-agency-drafts-${countryCode}-${sessionUserId}`;
      setStorageKey(userStorageKey);
      try {
        const stored = window.localStorage.getItem(userStorageKey);
        setSavedDrafts(stored ? JSON.parse(stored) as SavedDraft[] : []);
      } catch {
        setMessage("Local drafts could not be read in this browser. You can still create and copy a new brief.");
      }
      setState("ready");
    });
    return () => { active = false; };
  }, []);

  function updateBrief<K extends keyof CampaignBriefInput>(key: K, value: CampaignBriefInput[K]) {
    setBrief((current) => ({ ...current, [key]: value }));
    setDraft(null);
  }

  function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    try {
      setDraft(buildCampaignDraft(brief));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The brief could not be generated.");
      setDraft(null);
    }
  }

  function handleSaveDraft() {
    if (!draft || !storageKey) return;
    const record: SavedDraft = {
      id: `draft-${Date.now()}`,
      createdAt: new Date().toISOString(),
      input: brief,
      draft,
    };
    const next = [record, ...savedDrafts].slice(0, 30);
    if (!storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      setSavedDrafts(next);
      setMessage("Draft saved in this browser only. It has not been uploaded to ZEEMARK.");
    } catch {
      setMessage("This browser could not save the draft. Copy the brief before leaving this page.");
    }
  }

  async function handleCopy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(`${label} copied to clipboard.`);
    } catch {
      setMessage("Clipboard access was blocked by this browser. Select and copy the text manually.");
    }
  }

  function loadDraft(record: SavedDraft) {
    setBrief(record.input);
    setDraft(record.draft);
    setMessage("Saved browser draft loaded.");
  }

  function deleteDraft(id: string) {
    const next = savedDrafts.filter((item) => item.id !== id);
    setSavedDrafts(next);
    window.localStorage.setItem(storageKey, JSON.stringify(next));
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true);
    setMessage("");
    const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) {
      setMessage("We could not sign you in. Check your credentials and try again.");
      setState("login");
      setBusy(false);
      return;
    }
    const signedInUserId = data.user.id;
    const { error: staffError } = await client.functions.invoke("staff-product-costs", { method: "POST" });
    if (staffError) {
      setMessage("Your session does not have ZEEMARK staff access, or the staff service is temporarily unavailable.");
      setState("error");
      setBusy(false);
      return;
    }
    const userStorageKey = `zeemark-media-agency-drafts-${countryCode}-${signedInUserId}`;
    setStorageKey(userStorageKey);
    try {
      const stored = window.localStorage.getItem(userStorageKey);
      setSavedDrafts(stored ? JSON.parse(stored) as SavedDraft[] : []);
    } catch {
      setSavedDrafts([]);
    }
    setState("ready");
    setBusy(false);
  }

  async function handleLogout() {
    if (!client) return;
    await client.auth.signOut();
    setDraft(null);
    setSavedDrafts([]);
    setStorageKey("");
    setPassword("");
    setState("login");
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a href="/" className={styles.brand}><span className={styles.mark}>Z</span> ZEEMARK</a>
        <span className={styles.headerLabel}>MEDIA AGENCY · {countryCode}</span>
        {state !== "login" && state !== "configuration" && <button className={styles.logout} onClick={handleLogout}>Sign out</button>}
      </header>

      <section className={styles.shell}>
        <a className={styles.backLink} href="/admin/">← Operations overview</a>
        <div className={styles.heading}>
          <p className={styles.eyebrow}>ZEEMARKT INTERNAL · CREATIVE OPERATIONS</p>
          <h1>Campaign <em>studio.</em></h1>
          <p>Turn approved product facts into a channel-ready campaign brief, caption and AI visual prompt. This first version creates drafts only; it does not generate images, publish content or spend advertising budget.</p>
        </div>

        {state === "configuration" && <div className={styles.notice}><strong>Connection not configured</strong><p>Supabase public connection settings are missing from this deployment.</p></div>}
        {state === "loading" && <div className={styles.notice}>Verifying ZEEMARK staff access…</div>}
        {state === "error" && <div className={styles.notice}><strong>Staff access could not be confirmed</strong><p>{message}</p><button className={styles.secondaryButton} onClick={handleLogout}>Return to sign in</button></div>}
        {state === "login" && (
          <form className={styles.loginCard} onSubmit={handleLogin}>
            <p className={styles.eyebrow}>STAFF ACCESS ONLY</p><h2>Sign in to continue</h2>
            <label htmlFor="staff-email">Work email</label><input id="staff-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
            <label htmlFor="staff-password">Password</label><input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
            {message && <p className={styles.error}>{message}</p>}
            <button className={styles.primaryButton} type="submit" disabled={busy || !client}>{busy ? "Signing in…" : "Sign in securely"}</button>
            <p className={styles.helper}>Only provisioned ZEEMARK staff accounts can access the Media Agency.</p>
          </form>
        )}
        {state === "error" && <div className={styles.notice}>Staff access could not be confirmed.</div>}

        {state === "ready" && (
          <>
            <div className={styles.disclaimer}><strong>Draft-only mode</strong><span>Use only product facts already checked by ZEEMARK staff. Drafts are stored in this browser, not in the shared ZEEMARK database.</span></div>
            <div className={styles.workspace}>
              <form className={styles.formCard} onSubmit={handleGenerate}>
                <div className={styles.sectionHead}><div><p className={styles.eyebrow}>STEP 01</p><h2>Campaign brief</h2></div><span>Product-led creative</span></div>
                <label htmlFor="product-name">Product name *</label>
                <input id="product-name" required value={brief.productName} onChange={(event) => updateBrief("productName", event.target.value)} placeholder="Exact approved catalogue name" />
                <label htmlFor="category">Category *</label>
                <select id="category" value={brief.category} onChange={(event) => updateBrief("category", event.target.value)}>
                  {["Fashion", "Jewelry & Bijouterie", "Beauty & Personal Care", "Home & Living", "Accessories", "Tech & Gadgets"].map((value) => <option key={value}>{value}</option>)}
                </select>
                <label htmlFor="facts">Verified product facts *</label>
                <textarea id="facts" required rows={4} value={brief.verifiedFacts} onChange={(event) => updateBrief("verifiedFacts", event.target.value)} placeholder="Only confirmed material, dimensions, color, included items and product attributes. Do not add assumptions." />
                <div className={styles.twoCol}>
                  <div><label htmlFor="objective">Campaign objective</label><select id="objective" value={brief.objective} onChange={(event) => updateBrief("objective", event.target.value as CampaignBriefInput["objective"])}><option value="product_launch">Product launch</option><option value="traffic">Store traffic</option><option value="engagement">Engagement</option><option value="hot_deal">Hot Deal</option><option value="brand_awareness">Brand awareness</option></select></div>
                  <div><label htmlFor="channel">Channel</label><select id="channel" value={brief.channel} onChange={(event) => updateBrief("channel", event.target.value as CampaignBriefInput["channel"])}><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="facebook">Facebook</option><option value="homepage">ZEEMARK homepage</option></select></div>
                  <div><label htmlFor="format">Format</label><select id="format" value={brief.format} onChange={(event) => updateBrief("format", event.target.value as CampaignBriefInput["format"])}><option value="story">Story (9:16)</option><option value="feed">Feed post (4:5)</option><option value="reel">Reel / short video (9:16)</option><option value="banner">Homepage banner (16:9)</option></select></div>
                  <div><label htmlFor="tone">Visual tone</label><select id="tone" value={brief.tone} onChange={(event) => updateBrief("tone", event.target.value as CampaignBriefInput["tone"])}><option value="premium">Premium</option><option value="minimal">Minimal</option><option value="playful">Playful</option><option value="direct">Direct</option></select></div>
                  <div><label htmlFor="language">Caption language</label><select id="language" value={brief.language} onChange={(event) => updateBrief("language", event.target.value as CampaignBriefInput["language"])}><option value="en">English</option><option value="ar">Arabic</option></select></div>
                  <div><label htmlFor="cta">Call to action *</label><input id="cta" required value={brief.callToAction} onChange={(event) => updateBrief("callToAction", event.target.value)} /></div>
                  <div><label htmlFor="price">Verified selling price (optional)</label><input id="price" value={brief.price} onChange={(event) => updateBrief("price", event.target.value)} placeholder="e.g. 15 USD" /></div>
                  <div><label htmlFor="discount">Verified discount / offer (optional)</label><input id="discount" value={brief.discount} onChange={(event) => updateBrief("discount", event.target.value)} placeholder="Only if formally approved" /></div>
                </div>
                {message && <p className={styles.message}>{message}</p>}
                <button className={styles.primaryButton} type="submit">Build campaign draft</button>
              </form>

              <section className={styles.outputCard}>
                <div className={styles.sectionHead}><div><p className={styles.eyebrow}>STEP 02</p><h2>Creative output</h2></div>{draft && <span>{draft.aspectRatio}</span>}</div>
                {!draft ? <div className={styles.empty}>Complete the brief and select “Build campaign draft”. Your caption and image/video prompt will appear here.</div> : (
                  <>
                    <h3>{draft.title}</h3>
                    <label>Caption draft</label><pre>{draft.caption}</pre>
                    <button className={styles.secondaryButton} onClick={() => handleCopy(draft.caption, "Caption")}>Copy caption</button>
                    <label>AI visual prompt</label><pre>{draft.creativePrompt}</pre>
                    <button className={styles.secondaryButton} onClick={() => handleCopy(draft.creativePrompt, "Visual prompt")}>Copy visual prompt</button>
                    <div className={styles.checklist}><h4>Before approval</h4>{draft.reviewChecklist.map((item) => <p key={item}>□ {item}</p>)}</div>
                    <button className={styles.primaryButton} onClick={handleSaveDraft}>Save draft in this browser</button>
                  </>
                )}
              </section>
            </div>

            <section className={styles.savedCard}>
              <div className={styles.sectionHead}><div><p className={styles.eyebrow}>LOCAL WORKSPACE</p><h2>Saved drafts</h2></div><span>{savedDrafts.length} / 30</span></div>
              {savedDrafts.length === 0 ? <p className={styles.empty}>No local drafts saved yet.</p> : savedDrafts.map((record) => (
                <div className={styles.savedRow} key={record.id}>
                  <div><strong>{record.draft.title}</strong><small>{new Date(record.createdAt).toLocaleString()} · {record.input.channel} · {record.input.format}</small></div>
                  <div><button className={styles.secondaryButton} onClick={() => loadDraft(record)}>Open</button><button className={styles.deleteButton} onClick={() => deleteDraft(record.id)}>Delete</button></div>
                </div>
              ))}
            </section>
          </>
        )}
      </section>
    </main>
  );
}
