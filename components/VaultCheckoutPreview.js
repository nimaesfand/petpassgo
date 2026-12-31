import { tokens, font } from "../lib/theme";

const HIGHLIGHTS = [
  ["Their passport, ready to show", "Photo, name, and the details anyone asks for."],
  ["Records and photos, kept together", "Vaccines, papers, and pictures, each with a name and a date."],
  ["Send them anywhere", "A groomer, boarding stay, sitter, or friend. One tap, or download and send it yourself."],
  ["Service dog forms", "The DOT form fills in from the passport, ready to review and download."],
];

export default function VaultCheckoutPreview({ name }) {
  const pet = name || "your pet";
  return (
    <div className="mt-4 rounded-3xl p-4 sm:p-5" style={{ background: tokens.navy, color: "#fff" }}>
      <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 800, letterSpacing: ".12em", color: tokens.gold }}>PET VAULT</div>
      <div className="mt-1" style={{ fontFamily: font.display, fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>Keep {pet}&apos;s passport and records together</div>
      <p className="mt-1.5" style={{ fontFamily: font.body, fontSize: 15, color: "#D5DEEB", lineHeight: 1.45 }}>
        The passport stays with you. The records can go to whoever needs them.
      </p>
      <ul className="mt-5 grid gap-2.5 sm:grid-cols-2" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {HIGHLIGHTS.map(([title, note]) => (
          <li key={title} className="rounded-2xl px-3.5 py-3" style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)" }}>
            <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 15.5, color: "#fff" }}>{title}</div>
            <div className="mt-0.5" style={{ fontFamily: font.body, fontSize: 14, color: "#D5DEEB", lineHeight: 1.4 }}>{note}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
