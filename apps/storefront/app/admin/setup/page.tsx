"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createZeemarktCatalogClient } from "@zeemarkt/catalog-data";
import styles from "../suppliers/page.module.css";
import { resolveAdminSetupState, type SetupState } from "./setup-state";


export default function FirstAdminSetupPage() {
  const router = useRouter();
  const [client, setClient] = useState<ReturnType<typeof createZeemarktCatalogClient> | null>(null);
  const [state, setState] = useState<SetupState>("loading");
  const [email, setEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      setMessage("The secure account connection is not configured.");
      setState("error");
      return;
    }
    const supabase = createZeemarktCatalogClient({
      supabaseUrl: url,
      supabaseAnonKey: anonKey,
      countryCode: "LB",
    });
    setClient(supabase);
    let active = true;
    // Supabase may finish exchanging the recovery code after getSession resolves.
    // Listen for PASSWORD_RECOVERY first so a late empty getSession result cannot
    // replace the password form with the ordinary invitation sign-in screen.
    const recoveryDetected = { current: false };
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY") {
        recoveryDetected.current = true;
        setState("password");
        setMessage("Recovery verified. Choose a new administrator password below.");
      } else if (session && stateIsPending) {
        setState("password");
      }
    });
    let stateIsPending = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      stateIsPending = false;
      if (error) {
        setMessage("We could not verify the recovery session. Open the newest password-reset email link again.");
        setState("error");
        return;
      }
      setState(resolveAdminSetupState(Boolean(data.session), recoveryDetected.current));
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  async function signInAndActivate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    setBusy(true);
    setMessage("");
    const { error: signInError } = await client.auth.signInWithPassword({
      email: email.trim(),
      password: loginPassword,
    });
    if (signInError) {
      setMessage("We could not sign you in. Use the same ZEEMARK email and password that accepted the invitation.");
      setBusy(false);
      return;
    }

    const { data, error } = await client.functions.invoke("admin-bootstrap", {
      body: { action: "claim" },
    });
    if (error || data?.error) {
      setMessage(data?.error || "Your invited account could not be activated. Please retry.");
      setBusy(false);
      return;
    }

    await client.auth.refreshSession();
    setLoginPassword("");
    setMessage(data?.message || "Administrator access is active.");
    setState("complete");
    setBusy(false);
    router.replace("/admin");
    router.refresh();
  }

  async function sendPasswordReset() {
    if (!client || busy || !email.trim()) {
      setMessage("Enter the designated ZEEMARK administrator email first.");
      return;
    }
    setBusy(true);
    setMessage("");
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: "https://zeemark-lb.onrender.com/admin/setup",
    });
    if (error) {
      setMessage("The password reset email could not be sent. Check the administrator email and try again.");
    } else {
      setMessage("If this is the designated administrator email, a secure password-reset link has been sent. Open it in this browser, then set a new password on this page.");
    }
    setBusy(false);
  }

  async function requestInvitation() {
    if (!client || busy) return;
    setBusy(true);
    setMessage("");
    const { data, error } = await client.functions.invoke("admin-bootstrap", {
      body: { action: "invite" },
    });
    if (error || data?.error) {
      setMessage(data?.error || "The invitation could not be sent. Please retry later.");
      setState("error");
    } else {
      setMessage(data?.message || "Check the designated ZEEMARK email inbox for the secure invitation.");
      setState("invite");
    }
    setBusy(false);
  }

  async function completeSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    if (password.length < 12) {
      setMessage("Use a password with at least 12 characters.");
      return;
    }
    if (password !== confirmation) {
      setMessage("The passwords do not match.");
      return;
    }
    setBusy(true);
    setMessage("");
    const { error: passwordError } = await client.auth.updateUser({ password });
    if (passwordError) {
      setMessage("The password could not be saved. Check the invitation session and try again.");
      setBusy(false);
      return;
    }
    const { data, error } = await client.functions.invoke("admin-bootstrap", {
      body: { action: "claim" },
    });
    if (error || data?.error) {
      setMessage(data?.error || "Administrator access could not be activated. Please retry.");
      setBusy(false);
      return;
    }
    await client.auth.refreshSession();
    setPassword("");
    setConfirmation("");
    setMessage(data?.message || "Administrator access is active.");
    setState("complete");
    setBusy(false);
    router.replace("/admin");
    router.refresh();
  }

  async function signOut() {
    if (!client) return;
    await client.auth.signOut();
    setPassword("");
    setConfirmation("");
    setMessage("Signed out. Open the invitation link sent to the designated ZEEMARK email account.");
    setState("invite");
  }

  return <main className={styles.page}>
    <header className={styles.header}>
      <a href="/" className={styles.brand}><span className={styles.mark}>Z</span> ZEEMARK</a>
      <span className={styles.headerLabel}>SECURE ADMINISTRATOR SETUP · LB</span>
    </header>
    <section className={styles.shell}>
      <a className={styles.backLink} href="/admin">← Operations console</a>
      <div className={styles.heading}>
        <p className={styles.eyebrow}>ONE-TIME ACCOUNT PROVISIONING</p>
        <h1>First admin <em>setup.</em></h1>
        <p>This invitation is restricted to the pre-authorized ZEEMARK account. No public staff registration is available.</p>
      </div>

      {state === "loading" && <div className={styles.notice}>Checking your secure invitation session…</div>}
      {state === "invite" && <section className={styles.loginCard}>
        <p className={styles.eyebrow}>STEP 1 · VERIFY YOUR INVITED ACCOUNT</p>
        <h2>Finish administrator setup</h2>
        <p className={styles.helper}>If you have already accepted the ZEEMARK invitation, sign in with that same email and password below. ZEEMARK will verify the invitation and activate your Lebanon administrator role.</p>
        <form onSubmit={signInAndActivate}>
          <label htmlFor="existing-admin-email">ZEEMARK email</label>
          <input id="existing-admin-email" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} />
          <label htmlFor="existing-admin-password">Password</label>
          <input id="existing-admin-password" type="password" autoComplete="current-password" required value={loginPassword} onChange={event => setLoginPassword(event.target.value)} />
          {message && <p className={styles.error}>{message}</p>}
          <button className={styles.primaryButton} type="submit" disabled={busy || !client}>
            {busy ? "Verifying and activating…" : "Sign in and activate administrator"}
          </button>
          <button className={styles.secondaryButton} type="button" disabled={busy || !client} onClick={sendPasswordReset}>
            {busy ? "Sending secure link…" : "Forgot password? Send reset link"}
          </button>
          {message && <p className={styles.error} role="status">{message}</p>}
        </form>
        <div className={styles.notice}>
          <p className={styles.eyebrow}>HAVE NOT ACCEPTED THE INVITATION?</p>
          <p className={styles.helper}>Request the one-time invitation below. It is restricted to the administrator email configured in Supabase.</p>
          <button className={styles.secondaryButton} type="button" disabled={busy || !client} onClick={requestInvitation}>
            {busy ? "Sending invitation…" : "Send secure invitation"}
          </button>
        </div>
      </section>}
      {state === "password" && <form className={styles.loginCard} onSubmit={completeSetup}>
        <p className={styles.eyebrow}>STEP 2 · VERIFY AND ACTIVATE</p>
        <h2>Set your administrator password</h2>
        <label htmlFor="admin-password">New password</label>
        <input id="admin-password" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={event => setPassword(event.target.value)} />
        <label htmlFor="admin-password-confirm">Confirm password</label>
        <input id="admin-password-confirm" type="password" autoComplete="new-password" minLength={12} required value={confirmation} onChange={event => setConfirmation(event.target.value)} />
        {message && <p className={styles.error}>{message}</p>}
        <button className={styles.primaryButton} type="submit" disabled={busy || !client}>
          {busy ? "Activating administrator…" : "Activate ZEEMARK administrator"}
        </button>
        <button className={styles.secondaryButton} type="button" onClick={signOut}>Use a different invitation session</button>
      </form>}
      {state === "error" && <div className={styles.notice}>
        <strong>Setup needs attention</strong>
        <p>{message}</p>
        <button className={styles.secondaryButton} type="button" onClick={() => { setState("invite"); setMessage(""); }}>Try again</button>
      </div>}
      {state === "complete" && <div className={styles.notice}><strong>Administrator access activated.</strong><p>{message}</p><a href="/admin">Open the operations console →</a></div>}
    </section>
  </main>;
}
