"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { tokens, font } from "../lib/theme";

// Next visit: grooming, daycare, boarding, training, or a vet visit.
const KINDS = [["grooming", "Grooming"], ["daycare", "Daycare"], ["boarding", "Boarding"], ["training", "Training"], ["vet", "Vet visit"]];
const input = { fontFamily: font.body, fontSize: 16, border: `2px solid ${tokens.line}`, borderRadius: 12, padding: "12px 14px", width: "100%", background: "#fff", color: tokens.ink };
const label = { fontFamily: font.body, fontSize: 15, fontWeight: 700, color: tokens.navy, display: "grid", gap: 6 };
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });

function BoardingReady({ health, through, name }) {
  const need = ["Rabies", "DHPP", "Bordetella"];
  return (
    <ul className="grid gap-1.5" style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {need.map((shot) => {
        const row = health.filter((h) => new RegExp(shot, "i").test(h.name || "") && h.expires_on).sort((a, b) => String(b.expires_on).localeCompare(String(a.expires_on)))[0];
        const ok = row && String(row.expires_on).slice(0, 10) >= through;
        return (
          <li key={shot} style={{ fontFamily: font.body, fontSize: 14.5, color: ok ? tokens.green : tokens.navy, fontWeight: 700 }}>
            {ok ? `${shot} lasts through pickup.` : row ? `${shot} runs out ${String(row.expires_on).slice(0, 10)}, before pickup.` : `No ${shot} date on file for ${name}.`}
          </li>
        );
      })}
    </ul>
  );
}

export function LeaseRenewalCard({ pet, onSaved }) {
  const [lease, setLease] = useState(pet.lease_renewal_date || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { setLease(pet.lease_renewal_date || ""); }, [pet.id, pet.lease_renewal_date]);

  async function save(e) {
    e.preventDefault();
    setBusy(true); setMsg("");
    const patch = { lease_renewal_date: lease || null };
    if (lease !== (pet.lease_renewal_date || "")) patch.lease_reminded_at = null;
    const { error } = await supabase.from("pets").update(patch).eq("id", pet.id);
    setBusy(false);
    if (error) { setMsg("Couldn't save. Please try again."); return; }
    setMsg("Saved. We'll remind you 30 days before.");
    onSaved?.();
  }

  return (
    <form onSubmit={save} className="grid gap-3 mb-4 rounded-2xl p-4" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
      <div style={{ fontFamily: font.display, fontSize: 18, fontWeight: 800, color: tokens.navy }}>Lease renewal</div>
      <p style={{ fontFamily: font.body, fontSize: 14.5, color: tokens.ink, lineHeight: 1.45 }}>If a landlord may ask for {pet.name}&apos;s housing letter, add the renewal date. We remind you 30 days before.</p>
      <label style={label}>Lease renewal date
        <input type="date" value={lease} onChange={(e) => setLease(e.target.value)} style={input} />
      </label>
      <div className="flex items-center gap-3 flex-wrap">
        <button type="submit" disabled={busy} className="ppg-btn ppg-btn-primary">{busy ? "Saving…" : "Save"}</button>
        {msg ? <span role="status" style={{ fontFamily: font.body, fontSize: 14.5, fontWeight: 700, color: msg.startsWith("Saved") ? tokens.green : tokens.primary }}>{msg}</span> : null}
      </div>
    </form>
  );
}

export default function ComingUpCard({ pet, userId, health = [], onSaved }) {
  const [kind, setKind] = useState(pet.next_visit_kind || "");
  const [date, setDate] = useState(pet.next_visit_date || "");
  const [place, setPlace] = useState(pet.next_visit_place || "");
  const [weight, setWeight] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    setKind(pet.next_visit_kind || ""); setDate(pet.next_visit_date || ""); setPlace(pet.next_visit_place || ""); setWeight("");
  }, [pet.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(e) {
    e.preventDefault();
    setBusy(true); setMsg("");
    const patch = { next_visit_kind: date ? kind || null : null, next_visit_date: date || null, next_visit_place: date ? place.trim().slice(0, 80) || null : null };
    if (date !== (pet.next_visit_date || "")) patch.next_visit_reminded_at = null;
    const { error } = await supabase.from("pets").update(patch).eq("id", pet.id);
    const pounds = parseFloat(weight);
    if (!error && kind === "vet" && pounds > 0 && userId) {
      await supabase.from("pet_measurements").insert({ user_id: userId, pet_id: pet.id, metric_type: "weight", value: pounds, recorded_date: date || today() });
      await supabase.from("pets").update({ weight_lb: pounds }).eq("id", pet.id);
    }
    setBusy(false);
    if (error) { setMsg("Couldn't save. Please try again."); return; }
    setMsg(kind === "vet" && pounds > 0 ? "Saved. The weight log is updated too." : "Saved. We'll remind you before.");
    setWeight("");
    onSaved?.();
  }

  return (
    <section className="rounded-3xl overflow-hidden min-w-0 ppg-paper">
      <div className="relative overflow-hidden px-4 sm:px-6 py-4" style={{ background: "linear-gradient(135deg, #F6D58A 0%, #F2B84B 100%)", color: tokens.navy }}>
        <span aria-hidden="true" className="ppg-foil-live" />
        <div className="relative" style={{ fontFamily: font.body, fontSize: 11, fontWeight: 800, letterSpacing: ".16em", color: "#8A5A00" }}>NEXT VISIT?</div>
        <h3 className="relative" style={{ fontFamily: font.display, fontSize: 21, fontWeight: 800, color: tokens.navy }}>Appointments coming up</h3>
        <p className="relative mt-1" style={{ fontFamily: font.body, fontSize: 15, color: tokens.navy, lineHeight: 1.45 }}>
          Grooming, daycare, boarding, training, or a vet visit. Add the date and where.
        </p>
      </div>
      <form onSubmit={save} className="grid gap-3 p-4 sm:p-6 min-w-0">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Kind of visit">
          {KINDS.map(([k, t]) => (
            <button key={k} type="button" onClick={() => setKind(kind === k ? "" : k)} className="ppg-chip-btn" aria-pressed={kind === k} style={kind === k ? { background: tokens.navy, color: "#fff", borderColor: tokens.navy } : undefined}>{t}</button>
          ))}
        </div>
        {kind === "boarding" ? (
          <p style={{ fontFamily: font.body, fontSize: 14.5, color: tokens.ink, lineHeight: 1.45 }}>
            A boarding place is where {pet.name} stays while you are away. Staff check vaccine papers at drop-off, and many places need the shots to last through pickup day.
          </p>
        ) : null}
        {kind === "boarding" && date ? <BoardingReady health={health} through={date} name={pet.name} /> : null}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
          <label style={label}>{kind === "boarding" ? "Pickup date" : "Date"}<input type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} style={input} /></label>
          <label style={label}>Where <span style={{ fontWeight: 400, color: tokens.muted, fontSize: 13.5 }}>(optional)</span><input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={80} placeholder="Happy Paws Grooming" style={input} /></label>
        </div>
        {kind === "vet" ? (
          <label style={label}>Weight, if it changed <span style={{ fontWeight: 400, color: tokens.muted, fontSize: 13.5 }}>(optional, updates the weight log)</span>
            <input type="number" step="0.1" min="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="lb" style={input} />
          </label>
        ) : null}
        <div className="flex items-center gap-3 flex-wrap">
          <button type="submit" disabled={busy} className="ppg-btn ppg-btn-primary">{busy ? "Saving…" : "Save"}</button>
          {msg ? <span role="status" style={{ fontFamily: font.body, fontSize: 14.5, fontWeight: 700, color: msg.startsWith("Saved") ? tokens.green : tokens.primary }}>{msg}</span> : null}
        </div>
      </form>
    </section>
  );
}
