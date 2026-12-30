import { tokens, font } from "../lib/theme";
import { fmtDate } from "../lib/lost";
import { PetIllustration } from "./PetIdCard";

// The one lost-pet flyer look (Report lost flyer, Lost tab preview; the /lost-flyer maker
// draws the same layout on a canvas). Warm and easy to read from a few steps away.
export const RED = "#B91C1C";
const CREAM = "#FBF7EE";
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

export default function LostFlyerSheet({ name, kind = "PET", breed, color, sex, weight, chipped, area, date, note, reward, phone, pageUrl, qr, photo, animalType = "Dog", placeholder }) {
  const details = flyerDetails({ breed, color, sex, weight, chipped });
  const rw = rewardText(reward);
  const petName = name || "this pet";
  return (
    <article className="ppg-print-sheet mx-auto min-w-0" style={{ width: "8.5in", maxWidth: "100%", overflow: "hidden", color: tokens.ink, fontFamily: font.body, background: CREAM, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
      <div className="text-center" style={{ background: NAVY, color: "#fff", padding: "18px 16px 16px" }}>
        <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 14, letterSpacing: "0.18em", color: "#F2B84B" }}>PLEASE HELP</div>
        <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: 42, lineHeight: 1.05, marginTop: 4 }}>Have you seen {petName}?</div>
      </div>
      <div className="text-center" style={{ padding: "16px 28px 14px" }}>
        <div className="mx-auto overflow-hidden" style={{ width: "4.6in", maxWidth: "78%", aspectRatio: "1 / 1", background: "#fff", border: "6px solid #fff", borderRadius: 28, boxShadow: "0 10px 24px rgba(20,33,61,.16)" }}>
          <div className="flex items-center justify-center" style={{ width: "100%", height: "100%" }}>{photo || <PetIllustration type={animalType} size={180} />}</div>
        </div>
        <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: 34, lineHeight: 1.1, color: NAVY, marginTop: 12, overflowWrap: "anywhere" }}>{petName}</div>
        {details ? <div style={{ fontSize: 18, fontWeight: 700, color: NAVY, marginTop: 6 }}>{details}</div> : null}
        <div style={{ fontSize: 17, fontWeight: 700, marginTop: 6 }}>
          {area || date ? <>Last seen {area || ""}{date ? `${area ? " · " : ""}${fmtDate(date)}` : ""}</> : placeholder ? <span style={{ color: tokens.muted }}>Last seen: where and when (you add this when you report)</span> : null}
        </div>
        {note ? <div style={{ fontSize: 16, marginTop: 4, overflow: "hidden", maxHeight: 46 }}>{note}</div> : null}
        {rw ? <div style={{ fontFamily: font.display, fontSize: 22, fontWeight: 800, color: RED, marginTop: 8 }}>{rw}</div> : null}
        <div style={{ fontSize: 15.5, fontWeight: 700, color: NAVY, marginTop: 8 }}>If you see {petName}, please don&apos;t chase. A calm voice and a scan of the code help more.</div>
        <div className="flex items-center justify-center gap-4" style={{ marginTop: 14, textAlign: "left", background: "#fff", borderRadius: 18, padding: "12px 14px" }}>
          {qr ? <div className="ppg-flyer-qr" style={{ width: 132, height: 132, flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: qr }} /> : <div style={{ width: 132, height: 132, flexShrink: 0, border: `2px dashed ${tokens.line}`, borderRadius: 12 }} />}
          <div className="min-w-0" style={{ maxWidth: 320 }}>
            <div style={{ fontFamily: font.display, fontSize: 22, fontWeight: 800, color: NAVY }}>Seen {petName}?</div>
            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>Scan the code to message the owner{phone ? <> or call {phone}</> : ""}.</div>
            {pageUrl ? <div style={{ fontSize: 12, marginTop: 4, overflowWrap: "anywhere" }}>{pageUrl}</div> : null}
          </div>
        </div>
      </div>
    </article>
  );
}
