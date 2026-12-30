"use client";

import { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { tokens, font } from "../lib/theme";

const input = { fontFamily: font.body, fontSize: 16, border: `2px solid ${tokens.line}`, borderRadius: 12, padding: "12px 14px", width: "100%", background: "#fff", color: tokens.ink };
const label = { fontFamily: font.body, fontSize: 15, fontWeight: 700, color: tokens.navy, display: "grid", gap: 6 };

export default function VetRecordsRequest({ pet }) {
  const [open, setOpen] = useState(false);
  const [clinic, setClinic] = useState(pet.vet_name || "");
  const [email, setEmail] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function send(e) {
    e.preventDefault();
    setBusy(true); setMsg("");
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/vet-records-request", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-sb-token": data?.session?.access_token || "" },
      body: JSON.stringify({ pet_id: pet.id, email: email.trim(), clinic: clinic.trim(), agree }),
    });
    const body = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setMsg(body.error || "Couldn't send. Try again."); return; }
    setOpen(false); setEmail(""); setAgree(false);
    setMsg(`Request sent to ${clinic.trim() || email.trim()}. You got a copy of the authorization.`);
  }

  return (
    <section className="rounded-3xl p-4 sm:p-6 min-w-0 relative overflow-hidden" style={{ background: "linear-gradient(135deg, #0B1A45 0%, #1E3A8A 100%)", color: "#fff" }}>
      <span aria-hidden="true" className="ppg-foil" style={{ mixBlendMode: "screen", opacity: 0.45 }} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 style={{ fontFamily: font.display, fontSize: 21, fontWeight: 800, color: "#fff" }}>Request records from my vet</h3>
          <p className="mt-1" style={{ fontFamily: font.body, fontSize: 15, color: "rgba(255,255,255,.86)", lineHeight: 1.45 }}>
            We email the clinic that you asked. They can send the records, or check with you first. You confirm anything before it is saved.
          </p>
        </div>
        {!open ? (
          <button type="button" onClick={() => { setOpen(true); setMsg(""); }} className="ppg-btn ppg-btn-compact flex-shrink-0" style={{ background: tokens.gold, color: tokens.navy, border: "none" }}>
            Request records
          </button>
        ) : null}
      </div>
      {open ? (
        <form onSubmit={send} className="relative grid gap-3 mt-4 min-w-0 rounded-2xl p-4" style={{ background: "#fff" }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
            <label style={label}>Clinic name<input value={clinic} onChange={(e) => setClinic(e.target.value)} maxLength={80} placeholder="Westside Animal Hospital" style={input} /></label>
            <label style={label}>Clinic email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="frontdesk@clinic.com" style={input} /></label>
          </div>
          <p style={{ fontFamily: font.body, fontSize: 14, color: tokens.muted, lineHeight: 1.45 }}>
            The email shows your name, your email, {pet.name}&apos;s name, and the time you approved this. You get a copy. The clinic can reply to you.
          </p>
          <label className="flex items-start gap-3" style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink, cursor: "pointer" }}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: tokens.navy }} />
            <span>I authorize {clinic.trim() || "my vet"} to release {pet.name}&apos;s vaccine and medical records to me, and to send them through PetPassGo.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !agree || !email.trim()} className="ppg-btn ppg-btn-primary">{busy ? "Sending…" : "Send authorized request"}</button>
            <button type="button" onClick={() => setOpen(false)} className="ppg-btn ppg-btn-secondary">Cancel</button>
          </div>
        </form>
      ) : null}
      {msg ? <div className="relative mt-3" style={{ fontFamily: font.body, fontSize: 14.5, fontWeight: 700, color: /couldn|check|please|too many|isn't|authorize|Sending isn't/i.test(msg) ? "#FECACA" : tokens.gold }}>{msg}</div> : null}
    </section>
  );
}
