"use client";
import { useState } from "react";
import { tokens, font } from "../lib/theme";

// Removing a pet is paused, on purpose. The database still deletes a pet's trips together with the pet, paid passes included, and the
// app cannot prevent that safely from the outside: the steps are separate requests, so a failure or a second window in between loses
// something. This component changes nothing: no request is sent and no record, document or file is touched. Removal comes back only after the
// database change (supabase/PROPOSED_003_protect_trips_and_records.sql, Vault branch) has been rehearsed and applied.
export default function RemovePetPaused({ name = "this pet" }) {
  const [open, setOpen] = useState(false);
  const link = { fontFamily: font.body, fontSize: 13, fontWeight: 700, color: tokens.muted, background: "none", border: "none", cursor: "pointer", textDecoration: "underline", padding: "6px 0" };
  if (!open) return <button type="button" onClick={() => setOpen(true)} style={link}>Remove {name}</button>;
  return (
    <div role="status" className="rounded-2xl p-4" style={{ border: `2px solid ${tokens.navy}`, background: "#fff", fontFamily: font.body, color: tokens.navy }} data-testid="remove-pet-paused">
      <div style={{ fontWeight: 700, fontSize: 16 }}>Removing a pet is paused</div>
      <p className="mt-1 mb-3" style={{ fontSize: 14.5, lineHeight: 1.45, color: tokens.ink }}>We&apos;re changing it so saved trips and Travel Passes are always kept. {name}&apos;s profile hasn&apos;t changed. Need help now? <a href="/contact" style={{ color: tokens.navy, fontWeight: 700, textDecoration: "underline" }}>Contact us</a>.</p>
      <button type="button" onClick={() => setOpen(false)} className="ppg-btn ppg-btn-secondary">Close</button>
    </div>
  );
}
