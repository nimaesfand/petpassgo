import { tokens, font } from "../lib/theme";
import { fmtDate } from "../lib/lost";
import { PetIllustration } from "./PetIdCard";

// High-visibility lost flyer: large photo, bold LOST line, and a clear scan block.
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
  const lostKind = String(kind || "PET").toUpperCase();
  return (
    <article className="ppg-print-sheet mx-auto min-w-0" style={{ width: "8.5in", minHeight: "11in", maxWidth: "100%", overflow: "hidden", color: tokens.ink, fontFamily: font.body, background: CREAM, borderRadius: compact ? 0 : 18, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact", display: "flex", flexDirection: "column" }}>
      <div style={{ background: NAVY, color: "#fff", padding: compact ? "26px 28px 22px" : "28px 32px 24px", textAlign: "center" }}>
        <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: compact ? 28 : 26, letterSpacing: "0.18em", color: "#F2B84B" }}>PLEASE HELP</div>
        <div style={{ height: 3, width: 88, margin: "12px auto 0", background: "#F2B84B", borderRadius: 99 }} />
        <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: compact ? 72 : 64, lineHeight: 0.92, marginTop: 12, letterSpacing: "-0.04em" }}>LOST</div>
        <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: compact ? 34 : 30, lineHeight: 1, marginTop: 4, letterSpacing: "0.16em", color: "#F2B84B" }}>{lostKind}</div>
        <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: 30, marginTop: 10 }}>{petName}</div>
      </div>
      <div style={{ padding: "22px 28px 18px", flex: 1, display: "flex", flexDirection: "column" }}>
        <div className="mx-auto overflow-hidden" style={{ width: compact ? "4.1in" : "3.8in", maxWidth: "78%", aspectRatio: "1 / 1", background: "#fff", border: "10px solid #fff", borderRadius: 28, boxShadow: "0 0 0 4px #F2B84B, 0 16px 28px rgba(20,33,61,.16)" }}>
          <div className="flex items-center justify-center" style={{ width: "100%", height: "100%" }}>{photo || <PetIllustration type={animalType} size={180} />}</div>
        </div>
        {details ? <div className="text-center" style={{ fontSize: 18, fontWeight: 700, color: NAVY, marginTop: 14 }}>{details}</div> : null}
        <div className="text-center" style={{ fontSize: 17, fontWeight: 700, marginTop: 8 }}>
          {area || date ? <>Last seen {area || ""}{date ? `${area ? " · " : ""}${fmtDate(date)}` : ""}</> : placeholder ? <span style={{ color: tokens.muted }}>Last seen: where and when (you add this when you report)</span> : null}
        </div>
        {note ? <div className="text-center" style={{ fontSize: 15, marginTop: 6, overflow: "hidden", maxHeight: 46 }}>{note}</div> : null}
        {rw ? <div className="text-center"><div style={{ display: "inline-block", marginTop: 10, background: "#F2B84B", color: NAVY, borderRadius: 999, padding: "6px 14px", fontFamily: font.display, fontSize: 18, fontWeight: 800 }}>{rw}</div></div> : null}
        <div className="text-center" style={{ fontSize: 15, fontWeight: 700, color: NAVY, marginTop: 12 }}>If you see {petName}, please speak softly and scan the code. No chasing.</div>
        <div className="flex items-center justify-center gap-4" style={{ marginTop: "auto", textAlign: "left", background: "#fff", borderRadius: 22, padding: "14px 16px", border: "1.5px solid #F2B84B" }}>
          {qr ? <div className="ppg-flyer-qr" style={{ width: 128, height: 128, flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: qr }} /> : <div style={{ width: 128, height: 128, flexShrink: 0, border: `2px dashed ${tokens.line}`, borderRadius: 16 }} />}
          <div className="min-w-0" style={{ maxWidth: 340 }}>
            <div style={{ fontFamily: font.display, fontSize: 24, fontWeight: 800, color: NAVY }}>Seen {petName}?</div>
            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>Scan to message the owner{phone ? <> or call {phone}</> : ""}.</div>
            {pageUrl ? <div style={{ fontSize: 12, marginTop: 4, overflowWrap: "anywhere" }}>{pageUrl}</div> : null}
          </div>
        </div>
      </div>
    </article>
  );
}
