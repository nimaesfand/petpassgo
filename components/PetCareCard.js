"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { tokens, font } from "../lib/theme";
import { pingSaved } from "./SavedToast";

const input = { fontFamily: font.body, fontSize: 16, border: `2px solid ${tokens.line}`, borderRadius: 12, padding: "12px 14px", width: "100%", background: "#fff", color: tokens.ink };
const label = { fontFamily: font.body, fontSize: 15, fontWeight: 700, color: tokens.navy, display: "grid", gap: 6 };
const MEALS = ["Breakfast", "Lunch", "Dinner"];

function parseFeed(raw) {
  const meals = { Breakfast: "", Lunch: "", Dinner: "" };
  const notes = [];
  String(raw || "").split(/\n/).forEach((line) => {
    const m = line.trim().match(/^(Breakfast|Lunch|Dinner)\s+(.+)$/i);
    if (m) meals[m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()] = m[2].trim();
    else if (line.trim()) notes.push(line.trim());
  });
  return { meals, notes: notes.join("\n") };
}

function packFeed(meals, notes) {
  const lines = MEALS.filter((m) => meals[m]).map((m) => `${m} ${meals[m]}`);
  if (notes.trim()) lines.push(notes.trim());
  return lines.join("\n").slice(0, 500) || null;
}

export default function PetCareCard({ pet, userId, onChanged }) {
  const parsed = parseFeed(pet.feeding_schedule);
  const [form, setForm] = useState(() => ({
    food: pet.food || "",
    allergies: pet.allergies || "",
    vet_name: pet.vet_name || "",
    vet_phone: pet.vet_phone || "",
    temperament: pet.temperament || "",
    feedNotes: parsed.notes,
  }));
  const [meals, setMeals] = useState(parsed.meals);
  const [meds, setMeds] = useState([]);
  const [med, setMed] = useState({ name: "", dose: "", timing: "" });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function loadMeds() {
    const { data, error } = await supabase.from("pet_health_records").select("id,name,dose,timing,notes").eq("pet_id", pet.id).eq("kind", "medication").order("created_at", { ascending: false });
    if (error && /dose|timing|schema cache|column/i.test(error.message || "")) {
      const again = await supabase.from("pet_health_records").select("id,name,notes").eq("pet_id", pet.id).eq("kind", "medication").order("created_at", { ascending: false });
      setMeds(again.data || []);
      return;
    }
    setMeds(data || []);
  }

  useEffect(() => { loadMeds(); }, [pet.id]);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    const patch = {
      allergies: form.allergies.trim() || null,
      vet_name: form.vet_name.trim() || null,
      vet_phone: form.vet_phone.trim() || null,
      food: form.food.trim() || null,
      feeding_schedule: packFeed(meals, form.feedNotes),
      temperament: form.temperament.trim() || null,
    };
    let { error } = await supabase.from("pets").update(patch).eq("id", pet.id).eq("user_id", userId);
    if (error && /food|feeding_schedule|temperament|schema cache|PGRST204|column/i.test(error.message || "")) {
      const { food, feeding_schedule, temperament, ...rest } = patch;
      ({ error } = await supabase.from("pets").update(rest).eq("id", pet.id).eq("user_id", userId));
      setSaving(false);
      if (!error) onChanged?.();
      alert("Food, feeding, and temperament save after the account update is applied. The rest of Care was saved.");
      return;
    }
    setSaving(false);
    if (!error) { setSaved(true); pingSaved(); onChanged?.(); setTimeout(() => setSaved(false), 4000); }
    else alert("Couldn't save Care. Please try again.");
  }

  async function addMed(e) {
    e.preventDefault();
    const name = med.name.trim();
    if (!name) return;
    const row = { pet_id: pet.id, user_id: userId, kind: "medication", name, dose: med.dose.trim() || null, timing: med.timing.trim() || null, show_to_finder: false };
    let { error } = await supabase.from("pet_health_records").insert(row);
    if (error && /dose|timing|schema cache|PGRST204|column/i.test(error.message || "")) {
      ({ error } = await supabase.from("pet_health_records").insert({ pet_id: pet.id, user_id: userId, kind: "medication", name, notes: [med.dose, med.timing].filter(Boolean).join(" · ") || null, show_to_finder: false }));
    }
    if (error) { alert("Couldn't add that medication. Please try again."); return; }
    setMed({ name: "", dose: "", timing: "" });
    loadMeds();
  }

  async function removeMed(id) {
    if (!window.confirm("Remove this medication?")) return;
    await supabase.from("pet_health_records").delete().eq("id", id).eq("user_id", userId);
    setMeds((rows) => rows.filter((r) => r.id !== id));
  }

  function toggleMeal(name) {
    setMeals((m) => ({ ...m, [name]: m[name] ? "" : "08:00" }));
  }

  return (
    <section data-pet-care className="rounded-3xl p-4 sm:p-6 min-w-0 max-w-full" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
      <form onSubmit={save} className="grid gap-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <label style={label}>Vet clinic<input aria-label="Vet clinic name" value={form.vet_name} onChange={set("vet_name")} style={input} /></label>
          <label style={label}>Vet phone<input aria-label="Vet phone" value={form.vet_phone} onChange={set("vet_phone")} style={input} inputMode="tel" /></label>
        </div>
        <label style={label}>Allergies
          <span style={{ fontWeight: 500, color: tokens.muted, fontSize: 13.5 }}>What they react to, and what to do.</span>
          <textarea aria-label="Allergies" rows={2} maxLength={500} value={form.allergies} onChange={set("allergies")} placeholder="Chicken. Itchy ears. No chicken treats." style={input} />
        </label>

        <div>
          <h4 style={{ fontFamily: font.display, fontSize: 18, fontWeight: 700, color: tokens.navy }} className="mb-3">Medications</h4>
          <div className="grid gap-2 mb-3">
            {meds.map((row) => (
              <div key={row.id} className="rounded-2xl p-3 flex items-start justify-between gap-3" style={{ background: tokens.paper }}>
                <div>
                  <div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 16, color: tokens.navy }}>{row.name}</div>
                  <div style={{ fontFamily: font.body, fontSize: 16, color: tokens.ink }}>{[row.dose, row.timing, !row.dose && !row.timing ? row.notes : ""].filter(Boolean).join(" · ")}</div>
                </div>
                <button type="button" onClick={() => removeMed(row.id)} className="ppg-btn ppg-btn-secondary">Remove</button>
              </div>
            ))}
          </div>
          <div className="grid gap-2">
            <label style={label}>Medication<input aria-label="Medication name" value={med.name} onChange={(e) => setMed({ ...med, name: e.target.value })} style={input} /></label>
            <div className="grid sm:grid-cols-2 gap-2">
              <label style={label}>Dose<input aria-label="Dose" value={med.dose} onChange={(e) => setMed({ ...med, dose: e.target.value })} style={input} /></label>
              <label style={label}>Timing<input aria-label="Timing" value={med.timing} onChange={(e) => setMed({ ...med, timing: e.target.value })} style={input} /></label>
            </div>
            <button type="button" onClick={addMed} className="ppg-btn ppg-btn-secondary" style={{ justifySelf: "start" }}>Add medication</button>
          </div>
        </div>

        <label style={label}>Food
          <span style={{ fontWeight: 500, color: tokens.muted, fontSize: 13.5 }}>What they eat, homemade or store-bought.</span>
          <textarea aria-label="Food" rows={2} value={form.food} onChange={set("food")} placeholder="Store-bought kibble, or homemade chicken and rice" style={input} />
        </label>

        <div>
          <div style={label}>Feeding schedule</div>
          <p className="mt-1 mb-2" style={{ fontFamily: font.body, fontSize: 13.5, color: tokens.muted }}>Pick the meals, then the time.</p>
          <div className="flex flex-wrap gap-2 mb-2">
            {MEALS.map((name) => (
              <button key={name} type="button" onClick={() => toggleMeal(name)} className="ppg-chip-btn" aria-pressed={!!meals[name]} style={meals[name] ? { background: tokens.navy, color: "#fff", borderColor: tokens.navy } : undefined}>{name}</button>
            ))}
          </div>
          <div className="grid gap-2">
            {MEALS.filter((name) => meals[name]).map((name) => (
              <label key={name} style={label}>{name} time
                <input type="time" aria-label={`${name} time`} value={meals[name]} onChange={(e) => setMeals((m) => ({ ...m, [name]: e.target.value }))} style={input} />
              </label>
            ))}
          </div>
          <label className="mt-2" style={label}>Feeding notes <span style={{ fontWeight: 400, color: tokens.muted, fontSize: 13.5 }}>(optional)</span>
            <textarea aria-label="Feeding notes" rows={2} value={form.feedNotes} onChange={set("feedNotes")} placeholder="Half a cup, with a little warm water" style={input} />
          </label>
        </div>

        <label style={label}>Temperament and behavior<textarea aria-label="Temperament" rows={3} value={form.temperament} onChange={set("temperament")} placeholder="Friendly with people. Nervous around other dogs." style={input} /></label>

        <div className="flex items-center gap-3 flex-wrap">
          <button type="submit" disabled={saving} className="ppg-btn ppg-btn-primary">{saving ? "Saving…" : "Save care"}</button>
          {saved ? <span className="rounded-full px-3 py-1" style={{ fontFamily: font.body, fontSize: 14, fontWeight: 800, color: tokens.green, background: "#EAF6EE" }}>Saved</span> : null}
        </div>
      </form>
    </section>
  );
}
