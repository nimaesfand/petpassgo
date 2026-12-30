import { tokens, font } from "../lib/theme";
import { fmtDate } from "../lib/lost";
import { PetIllustration } from "./PetIdCard";

// Warm lost flyer. Soft colors, a round photo, and a friendly ask.
export const RED = "#C2410C";
const CREAM = "#FFF8EE";
const NAVY = "#14213D";

export function rewardText(r) {
  const v = String(r || "").trim();
  if (!v) return "";
  if (/^reward[!.]*$/i.test(v)) return "REWARD";
  if (/^reward\b/i.test(v)) return v.replace(/^reward\s*[:\-]?\s*/i, "Reward: ");
  return `Reward: ${v}`;
}

export function flyerDetails({ breed, color, sex, weight, chipped }) {
  return [breed, color, sex, Number(weight) > 0 ? `${Math.round(Number(weight))} lb` : null, chipped ? "Microchipped" : null].filter(Boolean).join(" · ");
}

export default function LostFlyerSheet({ name, kind = "PET", breed, color, sex, weight, chipped, area, date, note, reward, phone, pageUrl, qr, photo, animalType = "Dog", placeholder, compact = false }) {
  const details = flyerDetails({ breed, color, sex, weight, chipped });
  const rw = rewardText(reward);
  const petName = name || "this pet";
  return (
    <article className="ppg-print-sheet mx-auto min-w-0" style={{ width: "8.5in", minHeight: compact ? undefined : "11in", maxWidth: "100%", overflow: "hidden", color: tokens.ink, fontFamily: font.body, background: CREAM, borderRadius: 18, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
      <div className="text-center" style={{ padding: "22px 18px 8px" }}>
        <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 13, letterSpacing: "0.16em", color: "#C2410C" }}>A LITTLE HELP, PLEASE</div>
        <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: 36, lineHeight: 1.08, marginTop: 6, color: NAVY }}>Help bring {petName} home</div>
      </div>
      <div className="text-center" style={{ padding: "8px 28px 18px" }}>
        <div className="mx-auto overflow-hidden" style={{ width: "3.4in", maxWidth: "62%", aspectRatio: "1 / 1", background: "#fff", border: "8px solid #fff", borderRadius: "50%", boxShadow: "0 0 0 4px #F2B84B, 0 12px 24px rgba(20,33,61,.12)" }}>
          <div className="flex items-center justify-center" style={{ width: "100%", height: "100%" }}>{photo || <PetIllustration type={animalType} size={160} />}</div>
        </div>
        <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: 32, lineHeight: 1.1, color: NAVY, marginTop: 14, overflowWrap: "anywhere" }}>{petName}</div>
        {details ? <div style={{ fontSize: 17, fontWeight: 700, color: NAVY, marginTop: 6 }}>{details}</div> : null}
        <div style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>
          {area || date ? <>Last seen {area || ""}{date ? `${area ? " · " : ""}${fmtDate(date)}` : ""}</> : placeholder ? <span style={{ color: tokens.muted }}>Last seen: where and when (you add this when you report)</span> : null}
        </div>
        {note ? <div style={{ fontSize: 15, marginTop: 4, overflow: "hidden", maxHeight: 46 }}>{note}</div> : null}
        {rw ? <div style={{ display: "inline-block", marginTop: 10, background: "#F2B84B", color: NAVY, borderRadius: 999, padding: "6px 14px", fontFamily: font.display, fontSize: 18, fontWeight: 800 }}>{rw}</div> : null}
        <div style={{ fontSize: 15, fontWeight: 700, color: NAVY, marginTop: 10 }}>If you see {petName}, please speak softly and scan the code. No chasing.</div>
        <div className="flex items-center justify-center gap-4" style={{ marginTop: 14, textAlign: "left", background: "#fff", borderRadius: 22, padding: "12px 14px", border: "1.5px solid #F2B84B" }}>
          {qr ? <div className="ppg-flyer-qr" style={{ width: 120, height: 120, flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: qr }} /> : <div style={{ width: 120, height: 120, flexShrink: 0, border: `2px dashed ${tokens.line}`, borderRadius: 16 }} />}
          <div className="min-w-0" style={{ maxWidth: 320 }}>
            <div style={{ fontFamily: font.display, fontSize: 22, fontWeight: 800, color: NAVY }}>Seen {petName}?</div>
            <div style={{ fontSize: 15.5, fontWeight: 700, marginTop: 4 }}>Scan to message the owner{phone ? <> or call {phone}</> : ""}.</div>
            {pageUrl ? <div style={{ fontSize: 12, marginTop: 4, overflowWrap: "anywhere" }}>{pageUrl}</div> : null}
          </div>
        </div>
        {compact ? null : <div style={{ marginTop: 18, fontFamily: font.display, fontWeight: 800, fontSize: 18, color: NAVY }}>Please help {petName} get home.</div>}
      </div>
    </article>
  );
}
