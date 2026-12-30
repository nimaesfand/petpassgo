"use client";

import { useState } from "react";
import { tokens, font } from "../../lib/theme";
import SampleChip from "../SampleChip";
import { Wordmark } from "../Logo";

const TABS = [
  { id: "passport", label: "Passport" },
  { id: "records", label: "Records" },
  { id: "share", label: "Share" },
  { id: "trip", label: "Trip" },
];

function Records() {
  const rows = [
    ["Rabies vaccine", "Current through May 2028", tokens.green],
    ["Health certificate", "On file for the next trip", tokens.navy],
    ["Microchip", "•••• 2048", tokens.muted],
  ];
  return (
    <div className="grid gap-2">
      {rows.map(([title, note, color]) => (
        <div key={title} className="rounded-2xl px-3 py-2.5" style={{ background: tokens.sky }}>
          <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 14.5, color: tokens.navy }}>{title}</div>
          <div style={{ fontFamily: font.body, fontSize: 13, fontWeight: 700, color }}>{note}</div>
        </div>
      ))}
    </div>
  );
}

function Share() {
  return (
    <div className="grid gap-2">
      {[
        ["Vet, groomer or boarding", "Send the records they asked for. One tap."],
        ["A sitter for the weekend", "They see what they need. You stay in control."],
        ["Stop sharing anytime", "Turn a link off the moment you want to."],
      ].map(([title, note]) => (
        <div key={title} className="rounded-2xl px-3 py-2.5" style={{ background: tokens.sky }}>
          <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 14.5, color: tokens.navy }}>{title}</div>
          <div style={{ fontFamily: font.body, fontSize: 13, color: tokens.ink, lineHeight: 1.4 }}>{note}</div>
        </div>
      ))}
    </div>
  );
}

function Trip() {
  return (
    <div className="grid gap-2">
      {[
        ["LAX → JFK", "Milo · cabin · Alaska", true],
        ["Rabies current", "Ready for the counter", true],
        ["Airline rules", "What this trip still needs", false],
      ].map(([title, note, ready = true]) => (
        <div key={title} className="rounded-2xl px-3 py-2.5 flex items-center justify-between gap-3" style={{ background: tokens.sky }}>
          <div>
            <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 14.5, color: tokens.navy }}>{title}</div>
            <div style={{ fontFamily: font.body, fontSize: 13, color: tokens.muted }}>{note}</div>
          </div>
          <span className="rounded-full px-2 py-0.5" style={{ background: ready ? "#E8F6EC" : "#FEF3C7", color: ready ? tokens.green : "#92400E", fontFamily: font.body, fontSize: 11.5, fontWeight: 800 }}>{ready ? "Ready" : "Next"}</span>
        </div>
      ))}
    </div>
  );
}

export default function VaultPhone({ compact = false }) {
  const [tab, setTab] = useState("passport");
  return (
    <div className="mx-auto w-full" style={{ maxWidth: compact ? 320 : 340 }}>
      <div className="rounded-[36px] p-2.5" style={{ background: tokens.navyDeep, boxShadow: "0 28px 56px rgba(8,14,28,0.38)" }}>
        <div className="rounded-[28px] overflow-hidden" style={{ background: "#fff" }}>
          <div className="px-4 pt-4 pb-3" style={{ background: tokens.navy }}>
            <div className="flex items-center justify-between">
              <Wordmark size={18} onDark />
              <SampleChip />
            </div>
            <div className="mt-3" style={{ fontFamily: font.display, fontWeight: 800, fontSize: 20, color: "#fff", lineHeight: 1.15 }}>Milo&apos;s Pet Vault</div>
            <div style={{ fontFamily: font.body, fontSize: 13.5, color: "rgba(255,255,255,0.75)" }}>Passport, records and trip steps, on your phone.</div>
          </div>
          <div className="px-3 pt-3 flex flex-wrap gap-1.5">
            {TABS.map((t) => (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} className="rounded-full px-2.5 py-1.5 whitespace-nowrap" style={{ fontFamily: font.body, fontSize: 12, fontWeight: 800, border: "none", cursor: "pointer", background: tab === t.id ? tokens.navy : tokens.sky, color: tab === t.id ? "#fff" : tokens.navy }}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="px-3 pt-3 pb-4 overflow-hidden">
            {tab === "passport" ? (
              <div className="rounded-[20px] overflow-hidden" style={{ background: "#FBF7EE", border: "1px solid #E6DCC6" }}>
                <div className="px-3 py-2.5 flex items-center justify-between" style={{ background: "linear-gradient(120deg, #0E1A33, #1E3466)" }}>
                  <div>
                    <Wordmark size={16} onDark />
                    <div style={{ fontFamily: font.body, fontSize: 8.5, fontWeight: 800, letterSpacing: ".2em", color: tokens.gold, marginTop: 2 }}>PET PASSPORT</div>
                  </div>
                  <div style={{ fontFamily: font.body, fontSize: 10, fontWeight: 800, color: tokens.gold }}>PPG-SAMPLE</div>
                </div>
                <div className="p-3 flex gap-3">
                  <div className="relative overflow-hidden flex-shrink-0" style={{ width: 84, height: 104, borderRadius: 12, border: "2px solid #fff", outline: `2px solid ${tokens.gold}` }}>
                    <img src="/images/milo-dachshund-park.jpg" alt="Milo, a sample dachshund" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "66% 62%" }} />
                    <span style={{ position: "absolute", left: 5, top: 5, background: tokens.gold, color: tokens.navy, fontFamily: font.body, fontWeight: 900, fontSize: 8, letterSpacing: ".16em", padding: "2px 5px", borderRadius: 5 }}>SAMPLE</span>
                  </div>
                  <div className="min-w-0">
                    <div style={{ fontFamily: font.body, fontSize: 9, fontWeight: 800, letterSpacing: ".14em", color: tokens.muted }}>NAME</div>
                    <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: 26, color: tokens.navy, lineHeight: 1 }}>Milo</div>
                    <div className="mt-2" style={{ fontFamily: font.body, fontSize: 9, fontWeight: 800, letterSpacing: ".14em", color: tokens.muted }}>OWNER</div>
                    <div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 14, color: tokens.navy }}>Sam Rivera</div>
                    <div className="mt-2" style={{ fontFamily: font.body, fontWeight: 700, fontSize: 12.5, color: tokens.navy, lineHeight: 1.35 }}>Dachshund · Male</div>
                    <div style={{ fontFamily: font.body, fontSize: 12, color: tokens.muted, lineHeight: 1.35 }}>Born Jun 2, 2020 · 11 lb</div>
                  </div>
                </div>
              </div>
            ) : null}
            {tab === "records" ? <Records /> : null}
            {tab === "share" ? <Share /> : null}
            {tab === "trip" ? <Trip /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
