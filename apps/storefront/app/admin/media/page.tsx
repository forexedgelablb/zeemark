"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import styles from "./page.module.css";
import { groupMediaTasksByCampaign } from "./task-state";

type PageState = "loading" | "configuration" | "login" | "ready" | "error";
type Objective = "awareness" | "product_launch" | "traffic" | "sales" | "retention";
type Tone = "premium_minimal" | "bold_editorial" | "playful" | "luxury" | "educational";
type Channel = "instagram" | "facebook" | "tiktok" | "youtube" | "pinterest";
type Status = "draft" | "in_production" | "ready_for_review" | "approved" | "scheduled" | "published" | "rejected";

type Product = { id: string; title: string; currency: string };
type Campaign = {
  id: string; name: string; objective: Objective; audience: string; locale: string;
  tone: Tone; key_message: string; offer: string; channels: Channel[];
  status: Status; created_at: string;
};
type MediaTask = {
  id: string; campaign_id: string; task_key: string; role: string; title: string;
  objective: string; status: "pending" | "running" | "completed" | "failed";
  output_text: string | null; provider_model: string | null; error_code: string | null; attempt_count: number;
};

const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";
const channelOptions: Channel[] = ["instagram", "facebook", "tiktok", "youtube", "pinterest"];
const statusLabels: Record<Status, string> = {
  draft: "Draft", in_production: "In production", ready_for_review: "Ready for review",
  approved: "Approved", scheduled: "Scheduled", published: "Published", rejected: "Rejected",
};
const nextActions: Partial<Record<Status, { action: string; label: string }>> = {
  draft: { action: "start_production", label: "Start production" },
  in_production: { action: "submit_for_review", label: "Submit for review" },
  ready_for_review: { action: "approve", label: "Approve campaign" },
  rejected: { action: "request_revision", label: "Reopen for revision" },
};

export default function MediaStudioPage() {
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);
  const [state, setState] = useState<PageState>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [tasksByCampaign, setTasksByCampaign] = useState<Record<string, MediaTask[]>>({});
  const [taskStorageReady, setTaskStorageReady] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [selectedChannels, setSelectedChannels] = useState<Channel[]>(["instagram", "tiktok"]);
  const [name, setName] = useState("");
  const [objective, setObjective] = useState<Objective>("product_launch");
  const [audience, setAudience] = useState("");
  const [locale, setLocale] = useState(countryCode === "LB" ? "en-LB" : "en-EG");
  const [tone, setTone] = useState<Tone>("bold_editorial");
  const [keyMessage, setKeyMessage] = useState("");
  const [offer, setOffer] = useState("");

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) { setState("configuration"); return; }
    const supabase = createZeemarktCatalogClient({ supabaseUrl: url, supabaseAnonKey: anonKey, countryCode });
    setClient(supabase);
    let active = true;
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!active) return;
      if (error || !data.session) { setState("login"); return; }
      await loadStudio(supabase, active);
    });
    return () => { active = false; };
  }, []);

  async function loadStudio(supabase = client, active = true) {
    if (!supabase) return;
    setState("loading");
    setMessage("");
    const [productResult, campaignResult] = await Promise.all([
      supabase.from("products")
        .select("id,title,currency")
        .eq("country_code", countryCode)
        .eq("review_status", "approved")
        .not("published_at", "is", null)
        .order("title"),
      supabase.from("media_campaigns")
        .select("id,name,objective,audience,locale,tone,key_message,offer,channels,status,created_at")
        .eq("country_code", countryCode)
        .order("created_at", { ascending: false }),
    ]);
    if (!active) return;
    if (productResult.error || campaignResult.error) {
      setMessage("The Media Studio database is not ready yet, or your staff role does not have access. Apply the ZEEMARK media-agency database migrations and confirm your country staff role.");
      setState("error");
      return;
    }
    const campaignRows = (campaignResult.data ?? []) as Campaign[];
    setProducts((productResult.data ?? []) as Product[]);
    setCampaigns(campaignRows);

    // Task outputs are private staff data. Read them only through the signed-in
    // Supabase client so the database's country/role RLS remains authoritative.
    let taskQuery = supabase.from("media_campaign_tasks").select(
      "id,campaign_id,task_key,role,title,objective,status,output_text,provider_model,error_code,attempt_count",
    );
    taskQuery = campaignRows.length > 0
      ? taskQuery.in("campaign_id", campaignRows.map((campaign) => campaign.id))
      : taskQuery.limit(1);
    const taskResult = await taskQuery;
    if (!active) return;

    if (taskResult.error) {
      setTasksByCampaign({});
      setTaskStorageReady(false);
    } else {
      const taskRows = campaignRows.length > 0 ? (taskResult.data ?? []) as MediaTask[] : [];
      setTasksByCampaign(groupMediaTasksByCampaign(taskRows));
      setTaskStorageReady(true);
    }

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
    await loadStudio(client);
    setBusy(false);
  }

  async function handleCreateCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    if (selectedProducts.length === 0) { setMessage("Select at least one approved ZEEMARK product."); return; }
    if (selectedChannels.length === 0) { setMessage("Choose at least one campaign channel."); return; }
    setBusy(true);
    setMessage("");
    const { error } = await client.rpc("staff_create_media_campaign", {
      p_name: name.trim(),
      p_objective: objective,
      p_audience: audience.trim(),
      p_locale: locale.trim(),
      p_tone: tone,
      p_key_message: keyMessage.trim(),
      p_offer: offer.trim(),
      p_channels: selectedChannels,
      p_product_ids: selectedProducts,
    });
    if (error) {
      setMessage("Campaign was not saved. Check the required fields, product approval and media database migration.");
      setBusy(false);
      return;
    }
    setName("");
    setAudience("");
    setKeyMessage("");
    setOffer("");
    setSelectedProducts([]);
    setMessage("Campaign brief saved in ZEEMARK. It is still a draft; no creative has been generated or published.");
    await loadStudio(client);
    setBusy(false);
  }

  async function handleTransition(campaign: Campaign) {
    if (!client) return;
    const next = nextActions[campaign.status];
    if (!next) return;
    if (next.action === "approve" && !window.confirm("Approve this campaign brief for the next production stage? This does not publish anything.")) return;
    setBusy(true);
    setMessage("");
    const { error } = await client.rpc("staff_transition_media_campaign", {
      p_campaign_id: campaign.id,
      p_action: next.action,
      p_notes: "",
    });
    if (error) {
      setMessage("Campaign status was not changed. Refresh and confirm your staff permissions.");
      setBusy(false);
      return;
    }
    await loadStudio(client);
    setMessage(`${campaign.name}: ${next.label.toLowerCase()} completed.`);
    setBusy(false);
  }

  async function handleRunNextTask(campaign: Campaign, retryFailed = false) {
    if (!client || !taskStorageReady) return;
    setBusy(true);
    setMessage("");
    const { data, error } = await client.functions.invoke("media-agent-runner", {
      body: { campaignId: campaign.id, retryFailed },
    });
    if (error || data?.error) {
      await loadStudio(client);
      setMessage(data?.error ?? "The AI runtime is not deployed or could not be reached. Check the ZEEMARK runtime configuration.");
      setBusy(false);
      return;
    }
    await loadStudio(client);
    setMessage(data?.completedTask
      ? `${data.completedTask.title} completed and saved. Run the next specialist task when ready.`
      : data?.status === "all_tasks_completed"
        ? "All specialist tasks are complete. The campaign can now be submitted for human review."
        : "Production task state refreshed.");
    setBusy(false);
  }

  async function handleLogout() {
    if (!client) return;
    await client.auth.signOut();
    setCampaigns([]);
    setProducts([]);
    setPassword("");
    setState("login");
  }

  const productNames = useMemo(() => new Map(products.map((product) => [product.id, product.title])), [products]);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a href="/" className={styles.brand}><span className={styles.mark}>Z</span> ZEEMARK</a>
        <span className={styles.headerLabel}>CREATIVE & GROWTH STUDIO · {countryCode}</span>
        {state !== "login" && state !== "configuration" && <button className={styles.logout} onClick={handleLogout}>Sign out</button>}
      </header>

      <section className={styles.shell}>
        <a className={styles.backLink} href="/admin">← Operations overview</a>
        <div className={styles.hero}>
          <div>
            <p className={styles.eyebrow}>ZEEMARK IN-HOUSE MEDIA AGENCY</p>
            <h1>Make every product<br /><em>impossible to ignore.</em></h1>
            <p>One creative command center for strategy, visual direction, video concepts, brand review and campaign performance.</p>
          </div>
          <div className={styles.heroMark}><span>ZM</span><small>CREATIVE ENGINE<br />COUNTRY {countryCode}</small></div>
        </div>

        {state === "configuration" && <div className={styles.notice}><strong>Connection not configured</strong><p>Supabase public connection settings are missing from this deployment.</p></div>}
        {state === "login" && (
          <form className={styles.loginCard} onSubmit={handleLogin}>
            <p className={styles.eyebrow}>STAFF ACCESS ONLY</p><h2>Enter the studio</h2>
            <label htmlFor="staff-email">Work email</label><input id="staff-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
            <label htmlFor="staff-password">Password</label><input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
            {message && <p className={styles.error}>{message}</p>}
            <button className={styles.primaryButton} type="submit" disabled={busy || !client}>{busy ? "Signing in…" : "Sign in securely"}</button>
            <p className={styles.helper}>Only provisioned ZEEMARK country staff can access campaign information.</p>
          </form>
        )}
        {state === "loading" && <div className={styles.notice}>Verifying staff access and loading the studio…</div>}
        {state === "error" && <div className={styles.notice}><strong>Media Studio is not ready</strong><p>{message}</p><button className={styles.secondaryButton} onClick={handleLogout}>Return to sign in</button></div>}

        {state === "ready" && <>
          <div className={styles.metrics}>
            <div><span>CAMPAIGNS</span><strong>{campaigns.length.toString().padStart(2, "0")}</strong><small>Saved in this market</small></div>
            <div><span>APPROVED PRODUCTS</span><strong>{products.length.toString().padStart(2, "0")}</strong><small>Available for campaigns</small></div>
            <div><span>AGENCY TEAM</span><strong>07</strong><small>Specialist roles defined</small></div>
            <div><span>LIVE PUBLISHING</span><strong className={styles.offline}>OFF</strong><small>Provider connection pending</small></div>
          </div>

          <div className={styles.workspace}>
            <section className={styles.builder}>
              <div className={styles.sectionTop}><div><p className={styles.eyebrow}>01 / CAMPAIGN BRIEF</p><h2>Start a new campaign</h2></div><span className={styles.draftTag}>NEW PROJECT</span></div>
              <form onSubmit={handleCreateCampaign}>
                <label htmlFor="campaign-name">Campaign name</label>
                <input id="campaign-name" required minLength={2} maxLength={120} placeholder="e.g. The Summer Edit" value={name} onChange={(event) => setName(event.target.value)} />
                <div className={styles.twoCol}>
                  <div><label htmlFor="objective">Primary objective</label><select id="objective" value={objective} onChange={(event) => setObjective(event.target.value as Objective)}>
                    <option value="product_launch">Product launch</option><option value="awareness">Brand awareness</option><option value="traffic">Traffic</option><option value="sales">Sales</option><option value="retention">Retention</option>
                  </select></div>
                  <div><label htmlFor="tone">Creative direction</label><select id="tone" value={tone} onChange={(event) => setTone(event.target.value as Tone)}>
                    <option value="bold_editorial">Bold editorial</option><option value="premium_minimal">Premium minimal</option><option value="luxury">Luxury</option><option value="playful">Playful</option><option value="educational">Educational</option>
                  </select></div>
                </div>
                <label htmlFor="audience">Who are we speaking to?</label>
                <textarea id="audience" required minLength={3} maxLength={500} rows={2} placeholder="Describe the audience, location, needs and buying motivation…" value={audience} onChange={(event) => setAudience(event.target.value)} />
                <div className={styles.twoCol}>
                  <div><label htmlFor="locale">Campaign language / locale</label><input id="locale" required value={locale} onChange={(event) => setLocale(event.target.value)} placeholder="en-LB" /></div>
                  <div><label htmlFor="offer">Offer (optional)</label><input id="offer" value={offer} onChange={(event) => setOffer(event.target.value)} placeholder="Approved offer only" /></div>
                </div>
                <label htmlFor="key-message">Main message</label>
                <textarea id="key-message" rows={2} value={keyMessage} onChange={(event) => setKeyMessage(event.target.value)} placeholder="What should people remember?" />
                <label>Choose approved ZEEMARK products</label>
                <div className={styles.productPicker}>
                  {products.length === 0 ? <p>No approved and published products are available yet. Product approval is required before campaign use.</p> :
                    products.map((product) => <label key={product.id} className={styles.checkRow}><input type="checkbox" checked={selectedProducts.includes(product.id)} onChange={(event) => setSelectedProducts((current) => event.target.checked ? [...current, product.id] : current.filter((id) => id !== product.id))} /><span>{product.title}</span><small>{product.currency}</small></label>)}
                </div>
                <label>Campaign channels</label>
                <div className={styles.channels}>
                  {channelOptions.map((channel) => <label key={channel} className={styles.channel}><input type="checkbox" checked={selectedChannels.includes(channel)} onChange={(event) => setSelectedChannels((current) => event.target.checked ? [...current, channel] : current.filter((item) => item !== channel))} /><span>{channel}</span></label>)}
                </div>
                {message && <p className={message.startsWith("Campaign brief saved") || message.includes("completed") ? styles.success : styles.error}>{message}</p>}
                <button className={styles.primaryButton} type="submit" disabled={busy || products.length === 0}>{busy ? "Saving campaign…" : "Create campaign brief →"}</button>
                <p className={styles.helper}>This creates a country-scoped campaign record. Start production to run the specialist AI team one task at a time. Visual rendering and social publishing remain separate, approval-gated integrations.</p>
              </form>
            </section>

            <aside className={styles.teamPanel}>
              <p className={styles.eyebrow}>02 / THE IN-HOUSE TEAM</p><h2>Creative intelligence.</h2>
              <p className={styles.teamIntro}>Seven specialist roles. One coordinated production pipeline.</p>
              {[
                ["01","Creative Director","Campaign concept & storytelling"],
                ["02","Growth Strategist","Audience, funnel & experiments"],
                ["03","Visual Art Director","Image concepts & art direction"],
                ["04","Video Producer","Reels, Shorts & storyboards"],
                ["05","Brand Guardian","Accuracy & creative quality"],
                ["06","Performance Analyst","Metrics & optimization"],
                ["07","Media Orchestrator","Task routing & production flow"],
              ].map(([number, title, description]) => <div className={styles.agent} key={number}><span>{number}</span><div><strong>{title}</strong><small>{description}</small></div><i>DEFINED</i></div>)}
              <div className={styles.teamFoot}><span className={styles.pulse} /> AI TASK RUNTIME <small>Server-side execution is implemented. Deployment and provider secrets are still required.</small></div>
            </aside>
          </div>

          <section className={styles.campaigns}>
            <div className={styles.sectionTop}><div><p className={styles.eyebrow}>03 / CAMPAIGN CONTROL</p><h2>Your campaigns</h2></div><span className={styles.draftTag}>{campaigns.length} TOTAL</span></div>
            {campaigns.length === 0 ? <div className={styles.empty}><strong>Your creative pipeline starts here.</strong><p>Create the first campaign brief to open its production workflow.</p></div> :
              <div className={styles.campaignList}>{campaigns.map((campaign) => {
                const campaignTasks = tasksByCampaign[campaign.id] ?? [];
                const allTasksCompleted = campaignTasks.length > 0 && campaignTasks.every((task) => task.status === "completed");
                const failedTask = campaignTasks.some((task) => task.status === "failed");
                const runningTask = campaignTasks.some((task) => task.status === "running");
                const canSubmitForReview = campaign.status !== "in_production" || allTasksCompleted;
                return <article className={styles.campaign} key={campaign.id}>
                  <div className={styles.campaignInfo}>
                    <span className={styles.campaignObjective}>{campaign.objective.replaceAll("_", " ")}</span><h3>{campaign.name}</h3><p>{campaign.audience}</p>
                    <small>{campaign.channels.join(" · ")} · {campaign.locale} · {campaign.tone.replaceAll("_", " ")}</small>
                    <small>{campaign.created_at ? new Date(campaign.created_at).toLocaleDateString() : ""}</small>
                    {campaign.status === "in_production" && !taskStorageReady && <p className={styles.error}>Apply migration 0019 and deploy the media-agent-runner function to activate AI execution.</p>}
                    {campaignTasks.length > 0 && <div className={styles.taskList}>
                      {campaignTasks.map((task) => <details className={styles.taskItem} key={task.id}>
                        <summary><span>{task.title}</span><small>{task.status.replaceAll("_", " ")}</small></summary>
                        {task.output_text && <pre>{task.output_text}</pre>}
                        {task.error_code && <p className={styles.error}>Task error: {task.error_code}. Use Retry failed task after checking the provider connection.</p>}
                        {task.provider_model && <small>Generated with {task.provider_model}</small>}
                      </details>)}
                    </div>}
                  </div>
                  <div className={styles.campaignActions}>
                    <span className={`${styles.status} ${styles[campaign.status] ?? ""}`}>{statusLabels[campaign.status]}</span>
                    {campaign.status === "in_production" && taskStorageReady && !allTasksCompleted && !runningTask &&
                      <button disabled={busy} onClick={() => handleRunNextTask(campaign, failedTask)}>{busy ? "Working…" : failedTask ? "Retry failed task →" : "Run next AI task →"}</button>}
                    {runningTask && <small>AI task running…</small>}
                    {nextActions[campaign.status] && canSubmitForReview && <button disabled={busy} onClick={() => handleTransition(campaign)}>{nextActions[campaign.status]?.label} →</button>}
                  </div>
                </article>;
              })}</div>}
            {!taskStorageReady && <p className={styles.error}>AI task storage is not available yet. Apply database migration 0019 before activating the runtime.</p>}
            <p className={styles.helper}>AI outputs are saved per campaign and must be reviewed by a human. Visual rendering, ad spend, scheduling and external publishing are not enabled by this runtime.</p>
          </section>
        </>}
      </section>
    </main>
  );
}
