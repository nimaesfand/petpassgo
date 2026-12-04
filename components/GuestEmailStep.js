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
import { renewalFields } from "../lib/renewalTerms";

// One small step before Stripe for signed-out buyers: email → Continue.
// Existing accounts are sent to log in; new emails go to Stripe.
// plan: "membership" | "pass" | "join". trip: assessment answers for passes.
// summary: optional [[label, amount], ...] price lines; the last one is the total (final checkout, B1.7).
// signedIn + onSignedIn: the same review step for a signed-in buyer (no email field).
export default function GuestEmailStep({ plan, trip, cancelPath, onClose, showConsent = true, showMarketing = true, marketingOptIn, onMarketingChange, defaultEmail = "", compact = false, keepToken = "", cta = "Continue", summary = null, signedIn = false, onSignedIn = null }) {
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
    const renew = plan !== "pass" ? renewalFields(consent) : {};
    if (signedIn && onSignedIn) {
      const e2 = await onSignedIn({ marketing_opt_in: tips, ...renew });
      if (e2) { setErr(e2); setBusy(false); }
      return;
    }
    try { localStorage.setItem("petpassgo_marketing_opt_in", tips ? "1" : "0"); if (keepToken) localStorage.setItem(KEEP_TOKEN_KEY, keepToken); } catch {}
    const r = await startGuestCheckout(plan, trip, cancelPath, email, { immediate_access_consent: true, marketing_opt_in: tips, ...renew });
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
        // Members buy just the Travel Pass; never a second membership.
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
          {summary ? (
            <dl className="rounded-xl px-4 py-3" style={{ background: "#fff", border: `1px solid ${tokens.line}`, fontFamily: font.body, fontSize: 15, color: tokens.ink, margin: 0 }}>
              {summary.map(([k, v], i) => (
                <div key={k} className={`flex justify-between gap-3 ${i ? "mt-1" : ""} ${i === summary.length - 1 && summary.length > 1 ? "pt-2 mt-2" : ""}`} style={i === summary.length - 1 && summary.length > 1 ? { borderTop: `1px solid ${tokens.line}`, fontWeight: 800, color: tokens.navy } : undefined}><dt>{k}</dt><dd style={{ margin: 0 }}>{v}</dd></div>
              ))}
            </dl>
          ) : null}
          {signedIn ? null : editEmail ? (
            <input type="email" required autoFocus={finePointer()} autoComplete="email" inputMode="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ fontFamily: font.body, border: `2px solid ${tokens.line}`, fontSize: 16, height: 52, lineHeight: "normal" }} className="rounded-xl px-4 outline-none" />
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3" style={{ background: tokens.sky, fontFamily: font.body, fontSize: 16, color: tokens.navy }}>
              <span className="min-w-0 truncate">Using <b>{email}</b></span>
              <button type="button" onClick={() => setEditEmail(true)} style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, color: tokens.navy, textDecoration: "underline", background: "none", border: "none", cursor: "pointer" }}>Change</button>
            </div>
          )}
          {showMarketing ? <MarketingOptIn checked={tips} onChange={setTips} /> : null}
          {plan === "pass" ? (compact ? null : <GuaranteeLine />) : <p style={{ fontFamily: font.body, fontSize: compact ? 14 : 15.5, lineHeight: 1.45, color: compact ? tokens.muted : tokens.ink, margin: 0 }}>{MEMBERSHIP_TERMS}</p>}
          {showConsent ? <WithdrawalConsent short={compact} renews={plan !== "pass"} checked={consent} onChange={(v) => { setConsent(v); setErr(""); }} error={err} /> : (err ? <p role="alert" style={{ fontFamily: font.body, fontSize: 16, lineHeight: 1.45, color: tokens.stamp, margin: 0 }}>{err}</p> : null)}
          <button type="submit" disabled={busy} style={btn} className="btn-primary rounded-full py-3.5 text-[16px]">{busy ? "One moment…" : cta}</button>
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
