"use client";

import React, { useEffect, useState } from "react";
import PasswordInput from "../../components/PasswordInput";
import { supabase } from "../../lib/supabaseClient";
import SiteHeader from "../../components/SiteHeader";
import { tokens, font } from "../../lib/theme";
import Icon from "../../components/Icon";
import { clearWithdrawalConsent } from "../../lib/withdrawal";
import MarketingOptIn from "../../components/MarketingOptIn";
import { trackPurchaseOnce, trackEvent } from "../../lib/analytics";

const card = { background: "#fff", border: `1px solid ${tokens.line}`, boxShadow: "0 10px 30px rgba(20,33,61,0.06)" };
const h = { fontFamily: font.display, fontSize: 26, fontWeight: 700, color: tokens.navy };
const p = { fontFamily: font.body, fontSize: 15.5, color: tokens.muted };
const btn = { background: tokens.stamp, color: "#fff", fontFamily: font.body, fontWeight: 600, textDecoration: "none" };

function clearSaved() {
  try { ["petpassgo_pending_trip", "petpassgo_purchase_intent", "petpassgo_checkout_intent"].forEach((k) => localStorage.removeItem(k)); } catch {}
  clearWithdrawalConsent();
}

export default function WelcomePage() {
  const [sessionId, setSessionId] = useState("");
  const [info, setInfo] = useState(null); // { state, email, first_name, plan }
  const [password, setPassword] = useState("");
  const [tips, setTips] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // busy = it is being finished right now. Ask again by itself, a few times.
  const [asked, setAsked] = useState(0);
  useEffect(() => { if (info?.state !== "busy" || asked >= 8) return; const t = setTimeout(() => setAsked((n) => n + 1), 4000); return () => clearTimeout(t); }, [info, asked]);
  useEffect(() => {
    const sid = new URLSearchParams(window.location.search).get("session_id") || "";
    setSessionId(sid);
    fetch("/api/welcome", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: sid }) })
      .then((r) => r.json().catch(() => ({ state: "error" })))
      .then((j) => { setInfo(j); if (j.state === "exists" || j.state === "claimed") clearSaved(); if (sid && (j.state === "new" || j.state === "exists")) trackPurchaseOnce({ transactionId: sid, value: j.amount_cents != null ? j.amount_cents / 100 : undefined, currency: j.currency || "USD", kind: j.plan }); })
      .catch(() => setInfo({ state: "error" }));
  }, [asked]);

  async function finish(e) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/welcome/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: sessionId, password, marketing_opt_in: tips }) });
    const j = await r.json().catch(() => ({}));
    if (j.state === "exists" || j.state === "claimed") { clearSaved(); setInfo((i) => ({ ...i, state: j.state })); setBusy(false); return; }
    if (j.account) { // the account is made; only the purchase needs another moment. Signed in, the account page finishes it.
      const { error } = await supabase.auth.signInWithPassword({ email: j.email, password });
      if (!error) { clearSaved(); window.location.href = `/account?checkout=success`; return; }
    }
    if (j.state === "busy") { setInfo((i) => ({ ...i, state: "busy" })); setBusy(false); return; }
    if (!r.ok) { setErr(j.error || "Something went wrong. Please try again."); setBusy(false); return; }
    trackEvent("sign_up", { content_name: "account" });
    const { error } = await supabase.auth.signInWithPassword({ email: j.email, password });
    clearSaved();
    if (error) { setInfo((i) => ({ ...i, state: "claimed" })); setBusy(false); return; }
    window.location.href = "/account?checkout=success";
  }

  const s = info?.state;
  return (
    <div style={{ background: tokens.sky, minHeight: "100vh" }} className="w-full ppg-fab-clear">
      <SiteHeader />
      <div className="w-full flex justify-center px-4 py-10 md:py-16">
        <div className="w-full max-w-[460px] rounded-2xl p-7" style={card}>
          {!info ? (
            <p style={p} className="text-center">Checking your payment…</p>
          ) : s === "new" ? (
            <>
              <div aria-hidden className="ppg-rise mb-3 flex items-center justify-center rounded-full" style={{ width: 56, height: 56, background: "#EAF6EE", color: tokens.green }}><Icon name="check" size={30} /></div>
              <h1 style={h} className="mb-1">Thank you{info.first_name ? `, ${info.first_name}` : ""}!</h1>
              <p style={{ ...p, fontSize: 16, color: tokens.ink }} className="mb-2">Your {info.plan === "membership" ? "Pet Vault membership is" : info.plan === "join" ? "Pet Vault and Travel Pass are" : "Travel Pass is"} ready. We sent your receipt to <b>{info.email}</b>.</p>
              <p style={{ ...p, fontSize: 16, color: tokens.ink }} className="mb-3">One last thing: pick a password so you can get back in anytime.</p>
              <form onSubmit={finish} className="flex flex-col gap-3">
                <input type="email" value={info.email || ""} readOnly aria-label="Email" style={{ fontFamily: font.body, border: `2px solid ${tokens.line}`, fontSize: 16, background: "#F5F7FA", color: tokens.navy }} className="rounded-xl px-4 py-3 outline-none" />
                <PasswordInput required aria-label="Password" minLength={6} autoFocus autoComplete="new-password" placeholder="Password (6+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} style={{ fontFamily: font.body, border: `2px solid ${tokens.line}`, fontSize: 16 }} className="rounded-xl px-4 py-3 outline-none" />
                <MarketingOptIn checked={tips} onChange={setTips} />
                {err && <div style={{ fontFamily: font.body, fontSize: 14.5, color: tokens.stamp }}>{err}</div>}
                <button type="submit" disabled={busy} style={btn} className="btn-primary rounded-full py-3.5 text-[16px] mt-1">{busy ? "Opening…" : `Open my ${info.plan === "membership" ? "Pet Vault" : "Travel Pass"}`}</button>
              </form>
            </>
          ) : s === "exists" || s === "claimed" ? (
            <>
              <h1 style={h} className="mb-1">You're all set</h1>
              <p style={p} className="mb-5">{s === "exists" ? <>You already have an account with <strong>{info.email}</strong>. Your purchase is on it. Log in to continue.</> : info.email ? <>Your purchase is saved to <strong>{info.email}</strong>. Log in to continue.</> : <>Your purchase is saved in your account. Log in with the email you paid with.</>}</p>
              <a href="/login" style={btn} className="btn-primary block text-center rounded-full py-3.5 text-[16px]">Log in</a>
            </>
          ) : s === "busy" ? (
            <div role="status">
              <h1 style={h} className="mb-1">We&apos;re finishing your purchase</h1>
              <p style={p} className="mb-5">Your payment went through. This takes a minute, and you don&apos;t need to pay again.</p>
              {asked >= 8 ? <button type="button" onClick={() => window.location.reload()} style={btn} className="btn-primary w-full rounded-full py-3.5 text-[16px]">Check again</button> : null}
            </div>
          ) : s === "error" || s === "retry" ? (
            <>
              <h1 style={h} className="mb-1">We couldn&apos;t finish just now</h1>
              <p style={p} className="mb-5">If you paid, your payment is safe and you don&apos;t need to pay again. Try once more in a minute, or email support@petpassgo.com and we&apos;ll finish it for you.</p>
              <button type="button" onClick={() => window.location.reload()} style={btn} className="btn-primary w-full rounded-full py-3.5 text-[16px]">Try again</button>
            </>
          ) : (
            <>
              <h1 style={h} className="mb-1">We couldn't find that payment</h1>
              <p style={p} className="mb-5">If you were charged, log in or sign up with the email you paid with and it will appear automatically. Questions: support@petpassgo.com</p>
              <a href="/login" style={btn} className="btn-primary block text-center rounded-full py-3.5 text-[16px]">Log in</a>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
