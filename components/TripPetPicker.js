"use client";
import { useEffect, useRef, useState } from "react";
import { tokens, font } from "../lib/theme";

// The one place an owner chooses which pet a trip is for. It offers every pet that matches the trip with nothing chosen for them,
// and it is used for every kind of trip (paid, unpaid, past or upcoming): choosing a pet never asks for a purchase or an upgrade.
//   choices   [{ id, name }]   pets that match the trip      excluded  [{ pet, text }]   the owner's other pets and why
//   onPick(petId) -> Promise<{ ok, message }>   ok only when the server really saved the choice
//   onDark    true on the navy Travel Pass card
// Render it with key={trip.id}: a choice in progress belongs to one trip and must not carry over to the next one opened.
export default function TripPetPicker({ choices = [], excluded = [], onPick, onDark = false }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  if (!choices.length && !excluded.length) return null;
  const quiet = { fontSize: 14.5, color: onDark ? "rgba(255,255,255,.85)" : tokens.muted };
  const change = async (e) => {
    const field = e.target, id = field.value;
    if (!id || busy) return;
    setBusy(true); setFailed("");
    let r = null;
    try { r = await onPick?.(id); } catch { r = null; }
    if (!live.current) return;
    setBusy(false);
    if (!r?.ok) { setFailed(r?.message || "Couldn't save that. Nothing was changed. Please try again."); field.value = ""; }
  };
  return (
    <div className="mt-4" style={{ fontFamily: font.body, fontSize: 16, color: onDark ? "#fff" : tokens.navy }} data-testid="trip-pet-picker">
      {choices.length ? (
        <label className="block">
          Which pet is flying?
          <select disabled={busy} className="mt-1 w-full rounded-xl px-3 py-3" style={{ fontFamily: font.body, fontSize: 16, color: tokens.ink, background: "#fff", border: `2px solid ${tokens.line}` }} defaultValue="" onChange={change}>
            <option value="">Choose a pet</option>
            {choices.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      ) : null}
      {excluded.length === 1 || (excluded.length && !choices.length) ? <p className="mt-1" style={quiet}>{excluded[0].text}</p> : null}
      {busy ? <span role="status" className="block mt-1" style={{ fontSize: 14 }}>Saving…</span> : null}
      {failed ? <span role="alert" className="block mt-1" style={{ fontSize: 14.5, fontWeight: 700, color: onDark ? "#FFD9D2" : "#B91C1C" }}>{failed}</span> : null}
    </div>
  );
}
