"use client";
import { useEffect, useMemo, useState } from "react";
import EmptyState from "./EmptyState";
import Icon from "./Icon";
import QRCode from "qrcode";
import { supabase } from "../lib/supabaseClient";
import { tokens, font } from "../lib/theme";
import { PUBLIC_ID_BASE } from "../lib/PetQr";
import VetImport from "./VetImport";
import { WhatsNeededNext, TravelStamps, FindAVet } from "./PetExtras";

const AAHA = "https://www.aaha.org/for-veterinary-professionals/microchip-registry-lookup-tool-aaha-find-your-pets-microchip-registry/";
const input = { fontFamily: font.body, fontSize: 16, border: `2px solid ${tokens.line}`, borderRadius: 10, padding: "9px 12px", width: "100%", background: "#fff" };
const label = { fontFamily: font.body, fontSize: 13, fontWeight: 700, color: tokens.navy, letterSpacing: "0.02em" };
const section = { borderTop: `1px solid ${tokens.line}`, paddingTop: 16, marginTop: 16 };
const h3 = { fontFamily: font.display, fontSize: 18, fontWeight: 700, color: tokens.navy };

export const maskChip = (v) => {
  const s = String(v || "").replace(/[^0-9A-Za-z]/g, "");
  return s ? `•••• ${s.slice(-4)}` : "";
};
const chipDigits = (v) => String(v || "").replace(/\D/g, "");
export const chipLooksValid = (v) => [9, 10, 15].includes(chipDigits(v).length);
const fmtDate = (v) => (v ? new Date(`${v}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
const plusYear = (iso) => { const d = new Date(`${iso}T12:00:00`); d.setFullYear(d.getFullYear() + 1); return d; };
const todayISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });

function DueBadge({ children, tone = "muted" }) {
  const colors = { muted: [tokens.sky, tokens.muted], warn: ["#FFF3D6", "#8A5A00"], bad: ["#FDE8E2", tokens.stamp], good: ["#EAF6EE", tokens.green] };
  const [bg, fg] = colors[tone] || colors.muted;
  return <span className="rounded-full px-2.5 py-1 inline-block" style={{ background: bg, color: fg, fontFamily: font.body, fontSize: 12.5, fontWeight: 700 }}>{children}</span>;
}

function expiryState(exp) {
  if (!exp) return null;
  const days = Math.round((new Date(`${exp}T12:00:00`) - new Date(`${todayISO()}T12:00:00`)) / 86400000);
  if (days < 0) return { tone: "bad", word: "Expired", text: `Expired ${fmtDate(exp)}`, date: fmtDate(exp) };
  if (days <= 30) return { tone: "warn", word: "Renew soon", text: `Expires ${fmtDate(exp)} · ${days} days`, date: fmtDate(exp) };
  return { tone: "good", word: "Current", text: `Expires ${fmtDate(exp)}`, date: fmtDate(exp) };
}

export function ChipVault({ pet, userId, onChanged, bare = false }) {
  const [form, setForm] = useState({
    microchip_number: pet.microchip_number || "", chip_brand: pet.chip_brand || "", chip_registry: pet.chip_registry || "",
    chip_registry_phone: pet.chip_registry_phone || "", chip_registry_url: pet.chip_registry_url || "", chip_verified_at: pet.chip_verified_at || "",
  });
  const [saving, setSaving] = useState(false); const [saved, setSaved] = useState(false); const [checker, setChecker] = useState(false);
  const [trip, setTrip] = useState(null);
  useEffect(() => { setForm({ microchip_number: pet.microchip_number || "", chip_brand: pet.chip_brand || "", chip_registry: pet.chip_registry || "", chip_registry_phone: pet.chip_registry_phone || "", chip_registry_url: pet.chip_registry_url || "", chip_verified_at: pet.chip_verified_at || "" }); }, [pet.id, pet.microchip_number, pet.chip_brand, pet.chip_registry, pet.chip_verified_at]);
  useEffect(() => { supabase.from("trips").select("travel_date,airline").eq("paid", true).gte("travel_date", todayISO()).order("travel_date").limit(1).then(({ data }) => setTrip(data?.[0] || null)); }, []);
  const due = useMemo(() => {
    if (!form.microchip_number) return null;
    if (!form.chip_verified_at) return { tone: "warn", text: "Confirm the registry has your phone and email" };
    const next = plusYear(form.chip_verified_at); const days = Math.round((next - new Date(`${todayISO()}T12:00:00`)) / 86400000);
    if (days < 0) return { tone: "bad", text: `In the app: yearly chip check was due ${fmtDate(next.toISOString().slice(0, 10))}` };
    if (days <= 30) return { tone: "warn", text: `In the app: yearly chip check due ${fmtDate(next.toISOString().slice(0, 10))}` };
    return { tone: "good", text: `Checked ${fmtDate(form.chip_verified_at)} · next check ${fmtDate(next.toISOString().slice(0, 10))}` };
  }, [form.microchip_number, form.chip_verified_at]);

  async function save(next = form) {
    setSaving(true); setSaved(false);
    const payload = Object.fromEntries(Object.entries(next).map(([k, v]) => [k, v?.trim?.() || null]));
    const { error } = await supabase.from("pets").update(payload).eq("id", pet.id).eq("user_id", userId);
    setSaving(false); if (!error) { setSaved(true); onChanged?.(); }
  }
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <section id="chip-vault" style={bare ? {} : section} aria-label="Microchip">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        {!bare && <div><div style={h3}>Microchip</div><div style={{ fontFamily: font.body, fontSize: 14, color: tokens.muted }}>Private in PetPassGo. The chip registry keeps the official record.</div></div>}
        {due && <DueBadge tone={due.tone}>{due.text}</DueBadge>}
      </div>
      {pet.microchip_number ? (
        <div className="rounded-xl p-3 mt-3 flex items-center justify-between gap-3 flex-wrap" style={{ background: tokens.paper }}>
          <span style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink }}>Chip ending <b>{maskChip(pet.microchip_number)}</b>{pet.chip_registry ? ` · ${pet.chip_registry}` : ""}</span>
          <span style={{ fontFamily: font.body, fontSize: 12.5, color: tokens.muted }}>Full number stays private</span>
        </div>
      ) : <p style={{ fontFamily: font.body, fontSize: 14.5, color: tokens.muted }} className="mt-2">No chip number saved yet. Your vet can read it with a quick, free scan.</p>}
      {trip && form.microchip_number && due?.tone !== "good" && <div className="rounded-xl p-3 mt-3" style={{ background: "#FFF9EC", fontFamily: font.body, fontSize: 14.5 }}>Before your upcoming trip, please confirm the chip registry has your current phone number and email.</div>}
      <div className="grid sm:grid-cols-2 gap-2 mt-3">
        <label style={label}>Chip number<input style={input} value={form.microchip_number} onChange={(e) => set("microchip_number", e.target.value)} placeholder="9, 10 or 15 digits" inputMode="numeric" /></label>
        <label style={label}>Chip brand / maker<input style={input} value={form.chip_brand} onChange={(e) => set("chip_brand", e.target.value)} placeholder="e.g. HomeAgain, AVID" /></label>
        <label style={label}>Registry name<input style={input} value={form.chip_registry} onChange={(e) => set("chip_registry", e.target.value)} placeholder="Where it's registered" /></label>
        <label style={label}>Registry phone<input style={input} value={form.chip_registry_phone} onChange={(e) => set("chip_registry_phone", e.target.value)} placeholder="Optional" /></label>
        <label style={label}>Registry website<input style={input} value={form.chip_registry_url} onChange={(e) => set("chip_registry_url", e.target.value)} placeholder="https://…" /></label>
        <label style={label}>Registration last verified<input type="date" style={input} value={form.chip_verified_at || ""} onChange={(e) => set("chip_verified_at", e.target.value)} /></label>
      </div>
      {form.microchip_number && !chipLooksValid(form.microchip_number) && <div style={{ fontFamily: font.body, fontSize: 13.5, color: tokens.stamp }} className="mt-2">That doesn't look like a standard 9-, 10- or 15-digit chip number. Please double-check it — we saved nothing yet.</div>}
      <div className="flex gap-2 flex-wrap mt-3">
        <button onClick={() => save()} disabled={saving} className="ppg-btn ppg-btn-primary">{saving ? "Saving…" : "Save microchip"}</button>
        <button onClick={() => { const n = { ...form, chip_verified_at: todayISO() }; setForm(n); save(n); }} disabled={!form.microchip_number || saving} className="ppg-btn ppg-btn-secondary" style={{ opacity: form.microchip_number ? 1 : 0.5 }}>I confirmed my contact info</button>
        <a href={AAHA} target="_blank" rel="noopener noreferrer" className="ppg-btn ppg-btn-secondary" style={{ textDecoration: "none" }}>Look up the chip registry</a>
        {saved && <span className="rounded-full px-3 py-1" style={{ fontFamily: font.body, fontSize: 14, fontWeight: 800, color: tokens.green, background: "#EAF6EE", alignSelf: "center" }}>Saved</span>}
      </div>
      <p style={{ fontFamily: font.body, fontSize: 13.5, color: tokens.muted }} className="mt-2">The lookup opens the AAHA registry finder. Enter the full chip number there, then confirm your phone and email with that registry.</p>
    </section>
  );
}

const KIND = [["vaccine", "Vaccine"], ["medication", "Medication"], ["allergy", "Allergy"], ["note", "Care note"]];
const NAME_PICKS = {
  vaccine: ["Rabies", "DHPP", "Bordetella", "Leptospirosis", "Lyme", "Canine influenza", "FVRCP", "Feline leukemia"],
  medication: ["Heartworm prevention", "Flea and tick", "Apoquel", "Insulin", "Antibiotic"],
  allergy: ["Chicken", "Beef", "Dairy", "Pollen", "Flea bites"],
  note: ["Diet", "Daily routine", "Behavior", "Grooming"],
};
function dateLabels(kind) {
  if (kind === "medication") return ["Date started", "Refill or end date"];
  if (kind === "allergy") return ["Date noted", ""];
  if (kind === "note") return ["Date of the note", ""];
  return ["Date of the shot", "Expires"];
}

const KIND_LOOK = {
  vaccine: { emoji: "💉", color: "#1D4E89", soft: "#E8F1FB" },
  medication: { emoji: "💊", color: "#4338CA", soft: "#EEF0FF" },
  allergy: { emoji: "⚠️", color: "#B45309", soft: "#FEF3C7" },
  note: { emoji: "📝", color: "#0F766E", soft: "#E3F5F2" },
};

// Ask the vet clinic to confirm the vaccine records. Verified records show a
// green check on the passport and on the airport check-in screen.
function VetVerifyAsk({ pet }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState("");
  const [msg, setMsg] = useState("");
  const [last, setLast] = useState(null);
  const [again, setAgain] = useState(false);
  useEffect(() => {
    let live = true;
    supabase.auth.getSession().then(async ({ data }) => {
      const r = await fetch(`/api/vet-verify/request?pet_id=${pet.id}`, { headers: { "x-sb-token": data?.session?.access_token || "" } }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (live && j.status && j.status !== "none") { setLast(j); if (j.vet_email) setEmail(j.vet_email); }
    });
    return () => { live = false; };
  }, [pet.id, state]);
  async function send(e) {
    e.preventDefault();
    setState("busy"); setMsg("");
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/vet-verify/request", { method: "POST", headers: { "Content-Type": "application/json", "x-sb-token": data?.session?.access_token || "" }, body: JSON.stringify({ pet_id: pet.id, vet_email: email }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setState(""); setMsg(j.error || "Couldn't send. Try again."); return; }
    setState("sent"); setAgain(false);
  }
  const day = (v) => (v ? new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
  const p = { fontFamily: font.body, fontSize: 15, color: tokens.ink, lineHeight: 1.45 };
  let status = null;
  if (last?.status === "waiting") status = <p className="mt-1" style={p}><b style={{ color: tokens.navy }}>Waiting on your vet.</b> Sent to {last.vet_email} on {day(last.sent_at)}.{last.reminded_at ? ` We reminded them on ${day(last.reminded_at)}.` : " If they don't reply in 3 days, we'll remind them."}</p>;
  else if (last?.status === "done") status = <p className="mt-1" style={p}>{last.confirmed ? <><b style={{ color: tokens.green }}>✓ {last.vet_name} at {last.clinic}</b> confirmed {last.confirmed} record{last.confirmed === 1 ? "" : "s"}.</> : <><b style={{ color: tokens.navy }}>{last.vet_name} at {last.clinic}</b> didn&apos;t confirm any records. Check the dates match their files, or upload their records PDF under Documents.</>}</p>;
  else if (last?.status === "expired") status = <p className="mt-1" style={p}><b style={{ color: tokens.navy }}>Your vet didn&apos;t reply.</b> Call the clinic, try another email, or ask them to email you their records PDF and upload it under Documents.</p>;
  const showForm = !last || again || last.status === "expired";
  return (
    <div className="rounded-2xl p-4 mt-3" style={{ order: 5, background: "#F3FBF6", border: "1px solid #B7E1C6" }}>
      <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 16, color: tokens.navy }}>Optional: ask the clinic to check these dates</div>
      {state === "sent" ? (
        <p className="mt-1" style={p}>Sent. We&apos;ll email you when your vet confirms. If they don&apos;t reply in 3 days, we remind them.</p>
      ) : (
        <>
          {status}
          {!last ? <p className="mt-1" style={{ ...p, fontSize: 14.5 }}>We email the clinic a private link. They can confirm the dates match their files.</p> : null}
          {showForm ? (
            <form onSubmit={send} className="flex gap-2 mt-2 flex-wrap">
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your vet clinic's email" style={{ ...input, flex: "1 1 220px" }} />
              <button disabled={state === "busy"} className="ppg-btn ppg-btn-primary">{state === "busy" ? "Sending…" : last ? "Send again" : "Send to my vet"}</button>
            </form>
          ) : (
            <button type="button" onClick={() => setAgain(true)} className="mt-2" style={{ background: "none", border: "none", padding: 0, fontFamily: font.body, fontWeight: 800, fontSize: 14.5, color: tokens.navy, textDecoration: "underline", cursor: "pointer" }}>{last.status === "done" ? "Ask again (for new records)" : "Send again or use a different email"}</button>
          )}
          {msg ? <p role="alert" className="mt-1" style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700, color: tokens.stamp }}>{msg}</p> : null}
        </>
      )}
    </div>
  );
}

export function HealthPassport({ pet, userId, refreshKey = 0, bare = false, onRows }) {
  const [rows, setRows] = useState([]); const [loading, setLoading] = useState(true); const [show, setShow] = useState(false);
  const [f, setF] = useState({ kind: "vaccine", name: "", date_given: "", expires_on: "", clinic: "", notes: "", show_to_finder: false });
  async function load() { const { data } = await supabase.from("pet_health_records").select("*").eq("pet_id", pet.id).order("expires_on", { ascending: true, nullsFirst: false }); setRows(data || []); setLoading(false); onRows?.(data || []); }
  useEffect(() => { load(); }, [pet.id, refreshKey]);
  async function add(e) { e.preventDefault(); const payload = { pet_id: pet.id, user_id: userId, kind: f.kind, name: f.name.trim(), date_given: f.date_given || null, expires_on: f.expires_on || null, clinic: f.clinic.trim() || null, notes: f.notes.trim() || null, show_to_finder: !!f.show_to_finder }; if (!payload.name) return; const { error } = await supabase.from("pet_health_records").insert(payload); if (!error) { setF({ kind: "vaccine", name: "", date_given: "", expires_on: "", clinic: "", notes: "", show_to_finder: false }); setShow(false); load(); } }
  async function remove(id) { if (window.confirm("Remove this health record?")) { await supabase.from("pet_health_records").delete().eq("id", id); load(); } }
  async function toggle(row) { await supabase.from("pet_health_records").update({ show_to_finder: !row.show_to_finder }).eq("id", row.id); load(); }
  return (
    <section id="health-passport" style={bare ? { display: "flex", flexDirection: "column" } : section} aria-label="Health records">
      {bare ? null : <div className="flex items-start justify-between gap-3 flex-wrap"><div><div style={h3}>Health records</div><div style={{ fontFamily: font.body, fontSize: 16, color: tokens.ink }}>Vaccines, meds and allergies you enter.</div></div><button onClick={() => setShow((v) => !v)} className="ppg-btn ppg-btn-secondary">{show ? "Cancel" : "Add record"}</button></div>}
      {show && <form onSubmit={add} className="grid sm:grid-cols-2 gap-2 mt-3 rounded-xl p-3" style={{ background: tokens.paper, order: bare ? 3 : 0 }}>
        <label style={label}>Type<select style={input} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{KIND.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label style={label}>Name
          <input required list={`record-names-${pet.id}`} style={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Start typing, or pick from the list" />
          <datalist id={`record-names-${pet.id}`}>{(NAME_PICKS[f.kind] || []).filter((name) => !f.name || name.toLowerCase().includes(f.name.toLowerCase())).map((name) => <option key={name} value={name} />)}</datalist>
        </label>
        <div className="sm:col-span-2 flex flex-wrap gap-2">{(NAME_PICKS[f.kind] || []).map((name) => <button key={name} type="button" onClick={() => setF({ ...f, name })} className="rounded-full px-3 py-1.5" style={{ border: `1.5px solid ${f.name === name ? tokens.navy : tokens.line}`, background: f.name === name ? tokens.navy : "#fff", color: f.name === name ? "#fff" : tokens.navy, fontFamily: font.body, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>{name}</button>)}</div>
        <label style={label}>{dateLabels(f.kind)[0]}<input type="date" style={input} value={f.date_given} onChange={(e) => setF({ ...f, date_given: e.target.value })} /></label>
        {dateLabels(f.kind)[1] ? <label style={label}>{dateLabels(f.kind)[1]}<input type="date" style={input} value={f.expires_on} onChange={(e) => setF({ ...f, expires_on: e.target.value })} /></label> : null}
        <label style={label}>Clinic / vet<input style={input} value={f.clinic} onChange={(e) => setF({ ...f, clinic: e.target.value })} placeholder="Optional" /></label>
        <label style={label}>Notes<input style={input} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Dose, reaction, instructions…" /></label>
        <label className="flex gap-2 items-center sm:col-span-2" style={{ fontFamily: font.body, fontSize: 14 }}><input type="checkbox" checked={f.show_to_finder} onChange={(e) => setF({ ...f, show_to_finder: e.target.checked })} /> Show this if someone scans the collar tag</label>
        <button className="ppg-btn ppg-btn-primary">Save record</button>
      </form>}
      {loading ? <div style={{ fontFamily: font.body, color: tokens.muted }} className="mt-2">Loading…</div> : rows.length === 0 ? <div className="mt-3"><EmptyState icon="stethoscope" color="#0F766E" soft="#E6F4F1" title={`Add ${pet.name}'s rabies shot first`} text="Groomers, daycare and boarding ask for it first. Add it once and we'll remind you before it's due." action={show ? null : "Add a record"} onClick={() => setShow(true)} /></div> : <div className="mt-3 grid gap-2">{rows.map((r) => { const ex = expiryState(r.expires_on); const look = KIND_LOOK[r.kind] || KIND_LOOK.note; const tone = ex?.tone === "bad" ? tokens.primary : ex?.tone === "warn" ? "#8A5A00" : tokens.green; return <div key={r.id} className="ppg-pass-row ppg-lift min-w-0" style={{ borderLeft: `4px solid ${look.color}` }}>
        <span className="flex items-center justify-center rounded-xl flex-shrink-0" style={{ width: 42, height: 42, background: look.soft, color: look.color, fontSize: 19 }} aria-hidden="true">{look.emoji}</span>
        <div className="min-w-0">
          <div style={{ fontFamily: font.body, fontSize: 11, fontWeight: 800, letterSpacing: ".14em", color: tokens.muted }}>{(KIND.find(([k]) => k === r.kind)?.[1] || "Record").toUpperCase()}</div>
          <div className="min-w-0" style={{ fontFamily: font.display, fontWeight: 800, fontSize: 22, color: tokens.navy, overflowWrap: "anywhere", lineHeight: 1.15 }}>{/^dhpp$/i.test(r.name) ? "DHPP (distemper shot)" : r.name}</div>
          {(r.kind === "vaccine" || r.kind === "medication") ? (r.verified_at ? <div className="mt-0.5" style={{ fontFamily: font.body, fontSize: 12.5, fontWeight: 800, color: tokens.green }}>Confirmed by your vet · {r.verified_by_name}, {r.verified_by_clinic}</div> : <div className="mt-0.5" style={{ fontFamily: font.body, fontSize: 12.5, fontWeight: 700, color: tokens.muted }}>Not confirmed by a vet yet</div>) : null}
          <div style={{ fontFamily: font.body, fontSize: 13.5, color: tokens.muted }}>{[r.date_given ? `Given ${fmtDate(r.date_given)}` : "", r.clinic || ""].filter(Boolean).join(" · ")}</div>
          {r.notes ? <div style={{ fontFamily: font.body, fontSize: 13.5, color: tokens.ink }}>{r.notes}</div> : null}
          <div className="flex gap-2 mt-2 items-center flex-wrap" style={{ fontFamily: font.body, fontSize: 12.5, fontWeight: 700 }}><span className="rounded-full px-2.5 py-1" style={{ background: r.show_to_finder ? "#EAF6EE" : tokens.sky, color: r.show_to_finder ? tokens.green : tokens.muted }}>{r.show_to_finder ? "Shown if the tag is scanned" : "Private"}</span><button onClick={() => toggle(r)} className="rounded-full px-2.5 py-1" style={{ color: tokens.navy, background: tokens.sky, border: "none", cursor: "pointer", fontWeight: 800 }}>{r.show_to_finder ? "Make private" : "Show if tag is scanned"}</button><button onClick={() => remove(r.id)} className="rounded-full px-2.5 py-1" style={{ color: tokens.muted, background: "transparent", border: "none", cursor: "pointer", fontWeight: 800 }}>Remove</button></div>
        </div>
        <div className="ppg-pass-status">
          {ex ? <><div style={{ fontFamily: font.body, fontSize: 11, fontWeight: 800, letterSpacing: ".14em", color: tone }}>{ex.word.toUpperCase()}</div><div className="ppg-pass-date" style={{ fontFamily: font.display, fontSize: 16, fontWeight: 800, color: tokens.navy, lineHeight: 1.2 }}>{ex.date}</div></> : <DueBadge>No date</DueBadge>}
        </div>
      </div>; })}</div>}
      {bare && (rows.length > 0 || show) ? <button onClick={() => setShow((v) => !v)} className="ppg-btn ppg-btn-secondary mt-3" style={{ order: 4, alignSelf: "flex-start" }}>{show ? "Cancel" : "+ Add a record"}</button> : null}
      {rows.some((r) => (r.kind === "vaccine" || r.kind === "medication") && !r.verified_at) ? <VetVerifyAsk pet={pet} /> : null}
    </section>
  );
}

// Draws the pet ID card as a PNG and downloads it.
export async function savePetIdImage(pet) {
  const qr = await QRCode.toDataURL(`${PUBLIC_ID_BASE}${pet.public_slug || pet.id}`, { width: 360, margin: 1, errorCorrectionLevel: "H" });
  const canvas = document.createElement("canvas"); canvas.width = 900; canvas.height = 540; const c = canvas.getContext("2d");
  c.fillStyle = "#14213D"; c.fillRect(0, 0, 900, 120); c.fillStyle = "#fff"; c.fillRect(0, 120, 900, 420);
  c.fillStyle = "#F2B84B"; c.font = "700 25px system-ui"; c.fillText("PETPASSGO · DIGITAL PET ID", 42, 72);
  c.fillStyle = "#14213D"; c.font = "700 58px system-ui"; c.fillText(pet.name || "My pet", 42, 220);
  c.font = "30px system-ui"; c.fillStyle = "#52606D"; c.fillText([pet.breed, pet.animal_type].filter(Boolean).join(" · "), 42, 270);
  if (pet.passport_no) { c.font = "700 24px system-ui"; c.fillStyle = "#14213D"; c.fillText(`PetPassGo ID ${pet.passport_no}`, 42, 315); }
  c.font = "700 26px system-ui"; c.fillStyle = "#C2410C"; c.fillText("SCAN IF FOUND", 42, 350);
  c.font = "22px system-ui"; c.fillStyle = "#52606D"; c.fillText("Message the owner through PetPassGo.", 42, 390); c.fillText("No chip number or owner phone is shown.", 42, 425);
  const img = new Image(); await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = qr; }); c.drawImage(img, 590, 160, 260, 260);
  const a = document.createElement("a"); a.download = `${(pet.name || "pet").replace(/[^a-z0-9]+/gi, "-")}-petpassgo-id.png`; a.href = canvas.toDataURL("image/png"); a.click();
}

export function WalletCard({ pet, onDone, bare = false }) {
  const [busy, setBusy] = useState("");
  const [wallet, setWallet] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    supabase.auth.getSession().then(async ({ data }) => {
      const r = await fetch("/api/pet-wallet", { headers: { "x-sb-token": data?.session?.access_token || "" } });
      const j = await r.json().catch(() => ({}));
      if (live) setWallet(!!j.available);
    }).catch(() => { if (live) setWallet(false); });
    return () => { live = false; };
  }, [pet.id]);
  async function downloadPng() {
    setBusy("png");
    setErr("");
    try { await savePetIdImage(pet); onDone?.(); } finally { setBusy(""); }
  }
  async function downloadPass() {
    setBusy("wallet");
    setErr("");
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/pet-wallet", { method: "POST", headers: { "Content-Type": "application/json", "x-sb-token": data?.session?.access_token || "" }, body: JSON.stringify({ pet_id: pet.id }) });
      if (!r.ok) {
        setWallet(false);
        const j = await r.json().catch(() => ({}));
        setErr(j.error || "Apple Wallet is not available. Save the image instead.");
        return;
      }
      const blob = await r.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(pet.name || "pet").replace(/[^a-z0-9]+/gi, "-")}-pet-id.pkpass`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      onDone?.();
    } catch {
      setErr("The Wallet pass could not be created. Save the image instead.");
    } finally { setBusy(""); }
  }
  return (
    <section id="wallet-card" style={bare ? { marginTop: 16 } : section}>
      <div style={h3}>Pet ID card</div>
      <p style={{ fontFamily: font.body, fontSize: 16, lineHeight: 1.45, color: tokens.ink }} className="mt-1">The QR code opens {pet.name ? `${pet.name}'s` : "this pet's"} public page. Save the image to your phone.</p>
      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" disabled={!!busy} onClick={downloadPng} className="ppg-btn ppg-btn-primary">{busy === "png" ? "Saving…" : "Save to phone"}</button>
        {wallet && <button type="button" disabled={!!busy} onClick={downloadPass} className="ppg-btn ppg-btn-secondary">{busy === "wallet" ? "Preparing…" : "Add to Apple Wallet"}</button>}
      </div>
      {err && <p style={{ fontFamily: font.body, fontSize: 15, color: tokens.primary }} className="mt-2">{err}</p>}
    </section>
  );
}

export function ShareCard({ pet, userId, onDone, bare = false }) {
  const [days, setDays] = useState(7); const [preset, setPreset] = useState("sitter"); const [url, setUrl] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [links, setLinks] = useState([]);
  async function load() { const { data } = await supabase.from("pet_share_cards").select("id,expires_at,revoked_at,created_at,view_count,preset").eq("pet_id", pet.id).order("created_at", { ascending: false }).limit(5); setLinks(data || []); }
  useEffect(() => { load(); }, [pet.id]);
  async function create() { setBusy(true); setErr(""); const { data: s } = await supabase.auth.getSession(); const r = await fetch("/api/pet-share", { method: "POST", headers: { "Content-Type": "application/json", "x-sb-token": s?.session?.access_token || "" }, body: JSON.stringify({ pet_id: pet.id, days, preset }) }); const j = await r.json().catch(() => ({})); if (r.ok && j.url) { setUrl(j.url); load(); onDone?.(); } else setErr(j.error || "Couldn't create the link."); setBusy(false); }
  async function revoke(id) { await supabase.from("pet_share_cards").update({ revoked_at: new Date().toISOString() }).eq("id", id); load(); }
  const active = links.filter((l) => !l.revoked_at && new Date(l.expires_at) > new Date());
  return <section id="share-card" style={bare ? {} : section}>{!bare && <div style={h3}>{pet.name}'s Care Card</div>}<p style={{ fontFamily: font.body, fontSize: 14.5, color: tokens.muted }} className="mt-1">{preset === "emergency" ? "Meds, allergies, vet and who to call — first. For an emergency vet." : "Feeding, walks, meds, quirks, and who to call. Made for sitters and vets."} A private, expiring link; it never shows the full chip number.</p>
    <div className="flex gap-2 mt-3" role="tablist" aria-label="Care Card type">{[["sitter", "Sitter"], ["emergency", "Emergency"]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={preset === k} onClick={() => setPreset(k)} className="rounded-full px-4 py-2" style={{ fontFamily: font.body, fontSize: 14.5, fontWeight: 700, background: preset === k ? tokens.navy : tokens.sky, color: preset === k ? "#fff" : tokens.navy, border: "none", cursor: "pointer" }}>{l}</button>)}</div>
    <div className="flex gap-2 items-center flex-wrap mt-3"><label style={label}>Expires in <select value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ ...input, width: "auto", display: "inline-block", marginLeft: 6, background: "#fff" }}><option value={1}>1 day</option><option value={7}>7 days</option><option value={30}>30 days</option></select></label><button disabled={busy} onClick={create} className="ppg-btn ppg-btn-primary">{busy ? "Creating…" : "Create share link"}</button></div>
    {err && <div style={{ fontFamily: font.body, fontSize: 14, color: tokens.stamp }} className="mt-2">{err}</div>}
    {url && <div className="rounded-xl p-3 mt-3 flex gap-2 flex-wrap items-center" style={{ background: tokens.paper }}><input readOnly value={url} style={{ ...input, flex: 1, minWidth: 0 }} onFocus={(e) => e.target.select()} /><button onClick={() => navigator.clipboard?.writeText(url)} className="ppg-btn ppg-btn-secondary">Copy</button><a href={url} target="_blank" rel="noopener noreferrer" className="ppg-btn ppg-btn-secondary">Open / PDF</a></div>}
    {active.length > 0 && <div className="mt-3 space-y-1">{active.map((l) => <div key={l.id} className="flex justify-between gap-2" style={{ fontFamily: font.body, fontSize: 13.5, color: tokens.muted }}><span>{l.preset === "emergency" ? "Emergency" : "Sitter"} · active until {fmtDate(String(l.expires_at).slice(0, 10))} · viewed {l.view_count || 0}×</span><button onClick={() => revoke(l.id)} style={{ color: tokens.stamp, fontWeight: 700 }}>Turn off</button></div>)}</div>}
  </section>;
}

export function ActivationChecklist({ pet, userId, refreshKey }) {
  const [act, setAct] = useState(null); const [counts, setCounts] = useState({ health: 0, docs: 0, bonus: false });
  const load = async () => {
    const [{ data: a }, { count: health }, { count: docs }, { data: bonus }] = await Promise.all([
      supabase.from("pet_activation").select("*").eq("pet_id", pet.id).maybeSingle(),
      supabase.from("pet_health_records").select("id", { count: "exact", head: true }).eq("pet_id", pet.id),
      supabase.from("documents").select("id", { count: "exact", head: true }).eq("pet_id", pet.id),
      supabase.rpc("activation_bonus"),
    ]);
    setAct(a || {}); setCounts({ health: health || 0, docs: docs || 0, bonus: !!bonus });
  };
  useEffect(() => { load(); }, [pet.id, refreshKey]);
  async function save(patch) { await supabase.from("pet_activation").upsert({ pet_id: pet.id, user_id: userId, ...patch, updated_at: new Date().toISOString() }); load(); }
  useEffect(() => { const h = () => save({ qr_done_at: new Date().toISOString() }); window.addEventListener("ppg-qr-done", h); return () => window.removeEventListener("ppg-qr-done", h); }, [pet.id]);
  if (!act) return null;
  const steps = [
    { done: !!pet.photo_url, title: "Add a photo", text: "A clear headshot helps anyone who finds them.", href: `#pet-top-${pet.id}`, cta: "Add photo" },
    { done: !!(pet.microchip_number && pet.chip_verified_at), title: "Save the chip & check it", text: "Two minutes now can bring them home later.", href: "#chip-vault", cta: "Open Microchip" },
    { done: counts.health + counts.docs > 0, title: "Add one health record", text: "A vaccine, med or allergy — typed in or smart-imported.", href: "#health-passport", cta: "Add a record" },
    { done: !!act.qr_done_at, title: "Download or share the QR card", text: "Keep it on your phone, ready for a sitter or a just-in-case moment.", href: "#wallet-card", cta: "Get the card" },
    { done: counts.bonus, title: "Optional: plan a trip or say hello", text: "Start trip questions or browse your airline's board.", href: "/assessment", cta: "Explore", optional: true },
  ];
  const required = steps.slice(0, 4); const done = required.filter((x) => x.done).length; const pct = Math.round((done / 4) * 100);
  if (act.dismissed_at && done < 4) return null;
  if (done === 4) return null;
  const r = 15, c = 2 * Math.PI * r;
  const todo = required.filter((x) => !x.done);
  return <details className="rounded-2xl mt-3" style={{ background: "#FFF9EC", border: `1.5px solid ${tokens.gold}` }}>
    <summary className="flex items-center gap-3 px-3 py-2.5" style={{ cursor: "pointer", listStyle: "none" }}>
      <svg width="38" height="38" viewBox="0 0 38 38" className="flex-shrink-0" aria-label={`${pct}% done`}><circle cx="19" cy="19" r={r} fill="none" stroke={tokens.line} strokeWidth="4"/><circle cx="19" cy="19" r={r} fill="none" stroke={tokens.stamp} strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - c * pct / 100} transform="rotate(-90 19 19)"/><text x="19" y="23" textAnchor="middle" style={{ fontFamily: font.body, fontWeight: 700, fontSize: 10.5, fill: tokens.navy }}>{done}/4</text></svg>
      <span className="flex-1 min-w-0" style={{ fontFamily: font.body, fontWeight: 700, fontSize: 15.5, color: tokens.navy }}>Finish {pet.name}'s ID <span style={{ fontWeight: 500, color: tokens.muted }}>· {4 - done} left</span></span>
      <button type="button" onClick={(e) => { e.preventDefault(); save({ dismissed_at: new Date().toISOString() }); }} style={{ fontFamily: font.body, fontSize: 13, color: tokens.muted }}>Later</button>
    </summary>
    <div className="grid gap-2 px-3 pb-3">{todo.map((s) => <div key={s.title} className="flex items-center gap-3 rounded-xl px-3 py-2.5" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
      <div className="min-w-0 flex-1"><div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 14.5, color: tokens.navy }}>{s.title}</div><div style={{ fontFamily: font.body, fontSize: 13, color: tokens.muted }}>{s.text}</div></div>
      <a href={s.href} className="rounded-full px-3 py-1.5 flex-shrink-0" style={{ background: tokens.sky, color: tokens.navy, fontFamily: font.body, fontSize: 13, fontWeight: 700, textDecoration: "none" }}>{s.cta}</a>
    </div>)}</div>
  </details>;
}
export default function PetIdV2({ pet, userId, onChanged }) {
  const [refresh, setRefresh] = useState(0);
  return <div className="rounded-xl p-5 mt-4" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
    <div style={{ fontFamily: font.mono, fontSize: 11.5, letterSpacing: "0.12em", color: tokens.stamp, fontWeight: 700 }}>PET ID EXTRAS</div>
    <ActivationChecklist pet={pet} userId={userId} refreshKey={refresh} />
    <ChipVault pet={pet} userId={userId} onChanged={onChanged} />
    <WhatsNeededNext pet={pet} />
    <HealthPassport pet={pet} userId={userId} refreshKey={refresh} />
    <VetImport pet={pet} userId={userId} onSaved={() => { setRefresh((v) => v + 1); onChanged?.(); }} />
    <ShareCard pet={pet} userId={userId} onDone={() => window.dispatchEvent(new CustomEvent("ppg-qr-done"))} />
    <WalletCard pet={pet} onDone={() => window.dispatchEvent(new CustomEvent("ppg-qr-done"))} />
    <TravelStamps pet={pet} />
    <FindAVet pet={pet} />
  </div>;
}
