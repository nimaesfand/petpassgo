"use client";
import { tokens, font } from "../../lib/theme";
import { summarizeVaccines, tripConflicts, conflictText, fmtDay } from "../../lib/recordStatus";
import { Pop, Reveal } from "../Motion";

// One line at the top of Records: what needs attention, a calm note if a vaccine runs out before a saved trip ends,
// and a button that opens the Share sheet (every record is already ticked there).
// Dates typed by the owner stay "not confirmed by a vet yet" in the rows below, so nothing here says "verified".
export default function RecordsStatus({ pet, rows, trips, today, onShare }) {
  const s = summarizeVaccines(rows, today);
  if (!s.total) return null;
  const names = (list) => list.map((r) => r.name).join(", ");
  let tone = "good", headline = "All vaccines are current", detail = s.rabies ? `Rabies current until ${fmtDay(s.rabies)}` : "";
  if (s.expired.length) {
    tone = "bad"; headline = `${s.expired.length} expired: ${names(s.expired)}`;
    detail = s.rabies ? (s.rabies >= today ? `Rabies current until ${fmtDay(s.rabies)}` : `Rabies expired ${fmtDay(s.rabies)}`) : "";
  } else if (s.soon.length) {
    tone = "warn"; headline = `Due within 30 days: ${names(s.soon)}`;
  }
  const look = { good: { bg: "#EAF6EE", fg: tokens.green, dot: "✓" }, warn: { bg: "#FFF4D6", fg: "#8A5A00", dot: "!" }, bad: { bg: "#FDECEC", fg: "#B91C1C", dot: "!" } }[tone];
  const upcoming = (trips || []).filter((t) => t && (t.return_date || t.travel_date)).sort((a, b) => String(a.travel_date || "").localeCompare(String(b.travel_date || "")));
  const notes = upcoming.flatMap((t) => tripConflicts(rows, t, today).slice(0, 2).map((c) => ({ id: `${t.id}-${c.name}`, text: conflictText(c, t), dest: t.destination })));
  return (
    <div className="grid gap-2 mb-4" data-testid="records-status">
      <Pop className="flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3" style={{ background: look.bg, border: `1px solid ${look.fg}33` }} role="status">
        <span aria-hidden="true" className="flex items-center justify-center rounded-full flex-shrink-0" style={{ width: 28, height: 28, background: look.fg, color: "#fff", fontWeight: 800, fontFamily: font.body }}>{look.dot}</span>
        <div className="min-w-0 flex-1" style={{ minWidth: 180 }}>
          <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 16, color: tokens.navy }}>{headline}</div>
          {detail ? <div style={{ fontFamily: font.body, fontSize: 14, color: tokens.muted }}>{detail}</div> : null}
        </div>
        <button type="button" onClick={onShare} className="ppg-btn" style={{ background: tokens.navy, color: "#fff", border: "none", minHeight: 44, padding: "8px 18px", fontSize: 15 }}>Send proof</button>
      </Pop>
      {notes.map((n, i) => (
        <Reveal key={n.id} delay={0.08 + i * 0.06} className="rounded-2xl px-4 py-3" style={{ background: "#FFF9EC", border: "1px solid #F0D9A0" }} role="note">
          <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 800, letterSpacing: ".12em", color: "#8A5A00" }}>BEFORE YOUR TRIP{n.dest ? ` TO ${String(n.dest).toUpperCase()}` : ""}</div>
          <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink }}>{n.text}</div>
        </Reveal>
      ))}
    </div>
  );
}
