"use client";

import { useEffect, useState } from "react";
import SiteHeader from "../../../components/SiteHeader";
import PetPassport from "../../../components/PetPassport";
import GuestEmailStep from "../../../components/GuestEmailStep";
import WithdrawalConsent from "../../../components/WithdrawalConsent";
import { BennySays, LockedPages } from "../../../components/passport/BennyGuide";
import { supabase } from "../../../lib/supabaseClient";
import { startStripe } from "../../../lib/checkout";
import { trackBeginCheckout } from "../../../lib/analytics";
import { WITHDRAWAL_BLOCKED } from "../../../lib/withdrawal";
import { PRICES as P } from "../../../lib/pricing";
import { KEEP_TOKEN_KEY, forgetDraft } from "../../../lib/savedDraft";
import { fromMadeUpDate, knownBirth } from "../../../lib/birthday";
import { tokens, font } from "../../../lib/theme";

// The link in the passport email. See the passport, then keep it with Pet Vault.
// After paying, the passport moves into the account at sign-in (by email or this saved link).
const B = font.body;

export default function KeepPassport() {
  const [t, setT] = useState("");
  const [d, setD] = useState(null);
  const [state, setState] = useState("loading"); // loading | missing | expired | guest | member-needed | moving | kept
  const [err, setErr] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // The link leaves the address bar once this browser remembers it: after logging out, Back doesn't open it again.
    let token = new URLSearchParams(window.location.search).get("t") || ""; try { token = token || localStorage.getItem(KEEP_TOKEN_KEY) || ""; } catch {}
    setT(token);
    (async () => {
      const r = await fetch(`/api/passport-draft?t=${encodeURIComponent(token)}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setState("missing"); return; }
      if (j.claimed) { // says nothing about whose it is; its owner goes on to the account
        const { data: me } = await supabase.auth.getSession();
        if (!me?.session) { forgetDraft(token); setState("taken"); return; }
      } else if (!j.expired) setD(j);
      if (j.expired) { setState("expired"); return; }
      try { localStorage.setItem(KEEP_TOKEN_KEY, token); window.history.replaceState(null, "", window.location.pathname); } catch {}
      const { data } = await supabase.auth.getSession();
      if (!data?.session) { setState("guest"); return; }
      setState("moving");
      const c = await fetch("/api/passport-draft/claim", { method: "POST", headers: { "Content-Type": "application/json", "x-sb-token": data.session.access_token }, body: JSON.stringify({ t: token }) });
      const cj = await c.json().catch(() => ({}));
      if (c.ok) { forgetDraft(token); setState("kept"); setTimeout(() => { window.location.href = `/account?pet=${cj.pet_id}`; }, 1800); return; }
      if (cj.need === "vault") { setState("member-needed"); return; }
      if (c.status === 409) { forgetDraft(token); setState("taken"); return; }
      setErr(cj.error || "Something went wrong."); setState("member-needed");
    })();
  }, []);

  async function pay() {
    if (!consent) { setErr(WITHDRAWAL_BLOCKED); return; }
    setBusy(true); setErr("");
    trackBeginCheckout("membership");
    const e = await startStripe("/api/stripe/checkout", { plan: "membership", immediate_access_consent: true, marketing_opt_in: false });
    if (e) { setErr(e); setBusy(false); }
  }

  const name = d?.data?.name || "Your pet";
  const pet = d ? { id: "sample-draft", name, animal_type: d.data.animal_type || "Dog", role: d.data.role || "Pet", breed: d.data.breed, sex: d.data.sex, birth_known: knownBirth(d.data.birth_known) || fromMadeUpDate(d.data.date_of_birth), handler_name: d.data.handler_name, weight_lb: Number(d.data.service?.weight) > 0 ? Number(d.data.service.weight) : null, training: d.data.service?.trained_by ? { levels: ["tasks"], trained_by: d.data.service.trained_by, tasks: d.data.service.tasks || [] } : null, service_attested_at: d.data.service?.attest && d.data.service?.signed_name ? d.created_at : null, passport_no: "PPG-PREVIEW", passport_issued_at: d.created_at } : null;
  const photo = d?.photo ? <img src={d.photo} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null;

  let side = null;
  if (state === "loading" || state === "moving") side = <BennySays>{state === "moving" ? `Adding ${name}'s passport to your account…` : "One moment…"}</BennySays>;
  if (state === "kept") side = <BennySays sub="Taking you there now.">{name}&apos;s passport is yours!</BennySays>;
  if (state === "missing") side = (
    <>
      <BennySays sub="The link may be incomplete. You can make a new passport in about a minute.">I couldn&apos;t find that passport.</BennySays>
      <a href="/passport/create" className="mt-6 inline-flex items-center justify-center rounded-full px-8" style={{ minHeight: 60, background: tokens.primary, color: "#fff", fontFamily: B, fontWeight: 800, fontSize: 19, textDecoration: "none" }}>Make a passport</a>
    </>
  );
  if (state === "taken") side = (
    <>
      <BennySays sub="Log in to see it.">This passport is already in an account.</BennySays>
      <a href="/login" className="mt-6 inline-flex items-center justify-center rounded-full px-8" style={{ minHeight: 60, background: tokens.primary, color: "#fff", fontFamily: B, fontWeight: 800, fontSize: 19, textDecoration: "none" }}>Log in</a>
    </>
  );
  if (state === "expired") side = (
    <>
      <BennySays sub="Making it again takes about a minute.">This link has expired.</BennySays>
      <a href="/passport/create" className="mt-6 inline-flex items-center justify-center rounded-full px-8" style={{ minHeight: 60, background: tokens.primary, color: "#fff", fontFamily: B, fontWeight: 800, fontSize: 19, textDecoration: "none" }}>Make it again</a>
    </>
  );
  if (state === "taken") side = (
    <>
      <BennySays sub="Log in to see it.">This passport is already in an account.</BennySays>
      <a href="/login" className="mt-6 inline-flex items-center justify-center rounded-full px-8" style={{ minHeight: 60, background: tokens.primary, color: "#fff", fontFamily: B, fontWeight: 800, fontSize: 19, textDecoration: "none" }}>Log in</a>
    </>
  );
  if (state === "guest" || state === "member-needed") side = (
    <>
      <BennySays sub="Keep it with Pet Vault and it's ready wherever you go.">Here&apos;s {name}&apos;s passport.</BennySays>
      <div className="mt-6 rounded-3xl p-5 sm:p-6" style={{ background: "#fff", border: `2px solid ${tokens.primary}`, boxShadow: "0 18px 44px rgba(194,65,12,.14)" }}>
        <div style={{ fontFamily: font.display, fontSize: 24, fontWeight: 800, color: tokens.navy, lineHeight: 1.2 }}>Keep {name}&apos;s passport</div>
        <p className="mt-1" style={{ fontFamily: B, fontSize: 18, fontWeight: 800, color: tokens.navy }}>{P.member}/month</p>
        <p className="mt-1" style={{ fontFamily: B, fontSize: 17, color: tokens.ink }}>Pet Vault unlocks the rest of it:</p>
        <div className="mt-4"><LockedPages name={name} /></div>
        <div className="mt-5">
          {state === "guest" ? (
            <>
              <GuestEmailStep plan="membership" cancelPath={`/passport/keep?t=${t}`} defaultEmail={d?.email || ""} keepToken={t} compact showMarketing={false} cta={`Keep ${name}'s passport`} />
              <p className="mt-3 text-center" style={{ fontFamily: B, fontSize: 15, color: tokens.muted }}>Already a member? <a href="/login" style={{ color: tokens.navy, fontWeight: 700 }}>Log in</a></p>
            </>
          ) : (
            <>
              <WithdrawalConsent short renews checked={consent} onChange={(v) => { setConsent(v); setErr(""); }} error={err} />
              <button type="button" disabled={busy} onClick={pay} className="w-full rounded-full mt-2" style={{ minHeight: 60, background: tokens.primary, color: "#fff", fontFamily: B, fontWeight: 800, fontSize: 19, border: "none", cursor: "pointer" }}>{busy ? "One moment…" : `Keep ${name}'s passport`}</button>
              <p className="mt-2 text-center" style={{ fontFamily: B, fontSize: 14, color: tokens.muted }}>{P.member}/month. Cancel anytime in your account. You keep access through the month you paid.</p>
            </>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div style={{ background: tokens.sky, minHeight: "100vh" }}>
      <SiteHeader />
      <main className="max-w-[1180px] mx-auto px-4 sm:px-6 py-6 sm:py-10 grid xl:grid-cols-[minmax(380px,1fr)_minmax(540px,600px)] gap-6 xl:gap-10 items-start">
        <section className="order-2 xl:order-1 min-w-0" aria-live="polite">{side}</section>
        <aside className="ppg-hide-when-typing order-1 xl:order-2 w-full max-w-[600px] mx-auto xl:sticky xl:top-6">
          <div className="ppg-mini-pp">
          {pet ? <PetPassport pet={pet} photo={photo} sample /> : null}
          </div>
        </aside>
      </main>
    </div>
  );
}
