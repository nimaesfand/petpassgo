"use client";
import React, { useState } from "react";
import { startGuestCheckout } from "../lib/checkout";
import { saveCheckoutIntent } from "../lib/resumeIntent";
import { tokens, font } from "../lib/theme";
import { PRICES as P, usd } from "../lib/pricing";
import GuaranteeLine from "./GuaranteeLine";
import WithdrawalConsent from "./WithdrawalConsent";
import { MEMBERSHIP_TERMS } from "../lib/travelPassOffer";
import { WITHDRAWAL_BLOCKED, rememberWithdrawalConsent } from "../lib/withdrawal";
import MarketingOptIn from "./MarketingOptIn";
import { KEEP_TOKEN_KEY } from "../lib/passportDraft";

// One small step before Stripe for signed-out buyers: email → Continue.
// Existing accounts are sent to log in (members get the member price); new emails go to Stripe.
// plan: "membership" | "pass" | "join". trip: assessment answers for passes.
export default function GuestEmailStep({ plan, trip, cancelPath, onClose, showConsent = true, showMarketing = true, marketingOptIn, onMarketingChange, defaultEmail = "", compact = false, keepToken = "", cta = "Continue" }) {
  const [email, setEmail] = useState(defaultEmail);
  const [editEmail, setEditEmail] = useState(!defaultEmail);
  const [consent, setConsent] = useState(false);
  const [localTips, setLocalTips] = useState(false);
  const tips = marketingOptIn != null ? marketingOptIn : localTips;
  const setTips = onMarketingChange || setLocalTips;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [login, setLogin] = useState(null); // { member }

  async function go(e) {
    e.preventDefault();
    if (showConsent && !consent) { setErr(WITHDRAWAL_BLOCKED); return; }
    setBusy(true); setErr("");
    try { localStorage.setItem("petpassgo_marketing_opt_in", tips ? "1" : "0"); if (keepToken) localStorage.setItem(KEEP_TOKEN_KEY, keepToken); } catch {}
    const r = await startGuestCheckout(plan, trip, cancelPath, email, { immediate_access_consent: true, marketing_opt_in: tips });
    if (r.redirecting) return;
    setBusy(false);
    if (r.login) { rememberWithdrawalConsent(); setLogin({ member: r.member }); }
    else setErr(r.error);
  }

  function toLogin() {
    try {
      if (plan === "membership") saveCheckoutIntent(login?.member ? null : "membership");
      else {
        localStorage.setItem("petpassgo_pending_trip", JSON.stringify(trip));
        // Members buy just the pass at the member price; never a second membership.
        localStorage.setItem("petpassgo_purchase_intent", login?.member ? "pass" : plan === "join" ? "join" : "pass");
      localStorage.setItem("petpassgo_marketing_opt_in", tips ? "1" : "0");
      }
    } catch {}
    window.location.href = `/login?email=${encodeURIComponent(email.trim())}`;
  }

  const msg = !login ? null
    : login.member ? (plan === "membership" ? "You're already a member — log in." : `You're already a member. Log in to get your Travel Pass for ${usd(P.memberPass)}.`)
    : "You already have a PetPassGo account — log in to continue.";

  const btn = { background: tokens.stamp, color: "#fff", fontFamily: font.body, fontWeight: 600, border: "none" };
  return (
    <div>
      {login ? (
        <>
          <p style={{ fontFamily: font.body, fontSize: 15.5, color: tokens.navy }} className="mb-4">{msg}</p>
          <button type="button" onClick={toLogin} style={btn} className="btn-primary w-full rounded-full py-3.5 text-[16px]">Log in</button>
          <button type="button" onClick={() => setLogin(null)} className="w-full mt-2 py-2" style={{ fontFamily: font.body, fontSize: 14, color: tokens.muted, background: "none", border: "none" }}>Use a different email</button>
        </>
      ) : (
        <form onSubmit={go} className="flex flex-col gap-3">
          {editEmail ? (
            <input type="email" required autoFocus={finePointer()} autoComplete="email" inputMode="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ fontFamily: font.body, border: `2px solid ${tokens.line}`, fontSize: 16, height: 52, lineHeight: "normal" }} className="rounded-xl px-4 outline-none" />
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3" style={{ background: tokens.sky, fontFamily: font.body, fontSize: 16, color: tokens.navy }}>
              <span className="min-w-0" style={{ overflowWrap: "anywhere" }}>Using <b>{email}</b></span>
              <button type="button" onClick={() => setEditEmail(true)} style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, color: tokens.navy, textDecoration: "underline", background: "none", border: "none", cursor: "pointer" }}>Change</button>
            </div>
          )}
          {compact ? null : plan === "membership" ? <p style={{ fontFamily: font.body, fontSize: 16, lineHeight: 1.45, color: tokens.ink, margin: 0 }}>{MEMBERSHIP_TERMS}</p> : <GuaranteeLine />}
          {showMarketing ? <MarketingOptIn checked={tips} onChange={setTips} /> : null}
          {showConsent ? <WithdrawalConsent short={compact} renews={plan !== "pass"} checked={consent} onChange={(v) => { setConsent(v); setErr(""); }} error={err} /> : (err ? <p role="alert" style={{ fontFamily: font.body, fontSize: 16, lineHeight: 1.45, color: tokens.stamp, margin: 0 }}>{err}</p> : null)}
          <button type="submit" disabled={busy} style={btn} className="btn-primary rounded-full py-3.5 text-[16px]">{busy ? "One moment…" : cta}</button>
          {compact && plan !== "pass" ? <p className="text-center" style={{ fontFamily: font.body, fontSize: 14, lineHeight: 1.4, color: tokens.muted, margin: 0 }}>{usd(P.member)}/month. Cancel anytime in your account. You keep access through the month you paid.</p> : null}
          {onClose && <button type="button" onClick={onClose} className="py-1" style={{ fontFamily: font.body, fontSize: 14, color: tokens.muted, background: "none", border: "none" }}>Cancel</button>}
        </form>
      )}
    </div>
  );
}

// iPhone Safari draws the text cursor in the wrong place when a field inside a
// bottom sheet focuses itself while the keyboard is opening. Only desktop
// browsers get autofocus; on phones the person taps the field.
function finePointer() {
  try { return window.matchMedia("(pointer: fine)").matches; } catch { return false; }
}

// Bottom sheet wrapper (mobile-first).
export function GuestEmailSheet({ open, title, showConsent = true, ...rest }) {
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="ppg-kb-aware fixed inset-0 z-50 flex items-end md:items-center justify-center" style={{ background: "rgba(20,33,61,0.45)" }} onClick={(e) => { if (e.target === e.currentTarget) rest.onClose?.(); }}>
      <div className="w-full md:max-w-[440px] rounded-t-2xl md:rounded-2xl p-6" style={{ background: "#fff", paddingBottom: "calc(24px + env(safe-area-inset-bottom))" }}>
        <div style={{ fontFamily: font.display, fontSize: 20, fontWeight: 700, color: tokens.navy }} className="mb-3">{title}</div>
        <GuestEmailStep showConsent={showConsent} {...rest} />
      </div>
    </div>
  );
}
