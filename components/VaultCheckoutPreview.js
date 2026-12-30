"use client";

import { tokens, font } from "../lib/theme";
import VaultPhone from "./home/VaultPhone";

const HIGHLIGHTS = [
  ["Their passport, always with you", "Photo, ID and the details anyone asks for, ready on your phone."],
  ["Records in one place", "Vaccines and health papers stay organized, with a reminder before they expire."],
  ["Share in one tap", "Show or send what the vet, groomer or boarding desk needs."],
  ["Trip readiness", "See what this flight still needs before you reach the gate."],
];

export default function VaultCheckoutPreview({ name }) {
  const pet = name || "your pet";
  return (
    <div className="mt-4 rounded-3xl p-4 sm:p-5" style={{ background: tokens.navy, color: "#fff" }}>
      <div style={{ fontFamily: font.body, fontSize: 12, fontWeight: 800, letterSpacing: ".12em", color: tokens.gold }}>PET VAULT</div>
      <div className="mt-1" style={{ fontFamily: font.display, fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>See {pet}&apos;s world on your phone</div>
      <p className="mt-1.5" style={{ fontFamily: font.body, fontSize: 15, color: "#D5DEEB", lineHeight: 1.45 }}>
        Passport, records, reminders and trip readiness, kept together after you keep the passport.
      </p>
      <ul className="mt-5 grid gap-2.5 sm:grid-cols-2" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {HIGHLIGHTS.map(([title, note]) => (
          <li key={title} className="rounded-2xl px-3.5 py-3" style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)" }}>
            <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 15.5, color: "#fff" }}>{title}</div>
            <div className="mt-0.5" style={{ fontFamily: font.body, fontSize: 14, color: "#D5DEEB", lineHeight: 1.4 }}>{note}</div>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-center">
        <VaultPhone compact />
      </div>
    </div>
  );
}
