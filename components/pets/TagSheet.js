"use client";
import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";

import PetQr from "../../lib/PetQr";
import { Wordmark } from "../Logo";
import { PetIllustration } from "../PetIdCard";
import { tokens, font } from "../../lib/theme";
import { profileLabel, profileUrl } from "../../lib/petProfile";
import { sandboxBackHref } from "../../lib/sandbox";

// One printable US Letter sheet: 8 collar tags, 2 carrier/crate stickers and a
// fold-over wallet card. All sizes are in real inches so they print true to size.
const IN = 96; // CSS px per inch

const cut = { border: "1.5px dashed #9AA4B2" };
const label = { fontFamily: font.body, fontSize: 10, fontWeight: 800, letterSpacing: ".16em", color: tokens.muted, margin: "0 0 6px" };

// Common store sizes that still leave room for a scannable QR.
export const TAGS = [
  { shape: "circle", w: 1.25, h: 1.25, size: "1.25 in" },
  { shape: "circle", w: 1.25, h: 1.25, size: "1.25 in" },
  { shape: "square", w: 1.25, h: 1.25, size: "1.25 in" },
  { shape: "square", w: 1.25, h: 1.25, size: "1.25 in" },
  { shape: "bone", w: 1.97, h: 1.1, size: "1.97 × 1.10 in" },
  { shape: "bone", w: 1.97, h: 1.1, size: "1.97 × 1.10 in" },
  { shape: "rect", w: 2, h: 1.1, size: "2.00 × 1.10 in" },
  { shape: "rect", w: 2, h: 1.1, size: "2.00 × 1.10 in" },
];

const BONE = "M38 10c-16 0-28 16-28 32 0 10 5 18 12 24-7 6-12 14-12 24 0 16 12 32 28 32 12 0 20-8 26-16h72c6 8 14 16 26 16 16 0 28-16 28-32 0-10-5-18-12-24 7-6 12-14 12-24 0-16-12-32-28-32-12 0-20 8-26 16H64c-6-8-14-16-26-16z";

function CollarTag({ pet, tag }) {
  const bone = tag.shape === "bone";
  const rect = tag.shape === "rect";
  const square = tag.shape === "square";
  const w = tag.w * IN;
  const h = tag.h * IN;
  const radius = tag.shape === "circle" ? "50%" : square ? 8 : rect ? 12 : 0;
  const qr = Math.round((bone ? 0.5 : rect ? 0.52 : 0.62) * IN);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <div className="ppg-tag" style={{ ...cut, width: w, height: h, borderRadius: radius, border: bone ? "none" : cut.border, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#fff", position: "relative", overflow: "visible" }}>
        {bone ? <svg aria-hidden="true" viewBox="-8 -8 216 136" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}><path d={BONE} fill="#fff" stroke="#9AA4B2" strokeWidth="2.2" strokeDasharray="5 4" /></svg> : null}
        {bone ? (
          <div style={{ position: "relative", display: "grid", gridTemplateColumns: `1fr ${qr}px 1fr`, alignItems: "center", width: "100%", padding: "0 2px" }}>
            <div style={{ textAlign: "center", fontFamily: font.body, fontSize: 6, fontWeight: 800, letterSpacing: ".03em", lineHeight: 1.25, color: tokens.primary, paddingLeft: 24 }}>SCAN<br />IF FOUND</div>
            <PetQr petId={pet.id} publicKey={pet.public_slug || pet.id} size={qr} color={tokens.navy} />
            <div style={{ textAlign: "center", fontFamily: font.display, fontSize: 9.5, fontWeight: 800, lineHeight: 1.1, color: tokens.navy, overflowWrap: "anywhere", padding: "0 3px" }}>{pet.name}</div>
          </div>
        ) : (
          <>
            <div style={{ position: "relative", fontFamily: font.body, fontSize: 7, fontWeight: 800, letterSpacing: ".12em", color: tokens.primary }}>SCAN IF FOUND</div>
            <div style={{ position: "relative" }}><PetQr petId={pet.id} publicKey={pet.public_slug || pet.id} size={qr} color={tokens.navy} /></div>
            <div style={{ position: "relative", fontFamily: font.display, fontSize: 10, fontWeight: 800, color: tokens.navy, maxWidth: w - 28, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{pet.name}</div>
          </>
        )}
      </div>
      <div style={{ fontFamily: font.body, fontSize: 10, fontWeight: 700, color: tokens.muted }}>{tag.shape === "rect" ? "Rectangle" : tag.shape[0].toUpperCase() + tag.shape.slice(1)} · {tag.size}</div>
    </div>
  );
}

function Sticker({ pet, photo }) {
  return (
    <div style={{ ...cut, width: 3.6 * IN, height: 2.3 * IN, borderRadius: 14, background: "#fff", display: "flex", overflow: "hidden" }}>
      <div style={{ width: 1.45 * IN, background: tokens.navy, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, padding: 8 }}>
        <div style={{ background: "#fff", borderRadius: 10, padding: 5 }}>
          <PetQr petId={pet.id} publicKey={pet.public_slug || pet.id} size={Math.round(1.05 * IN)} color={tokens.navy} />
        </div>
        <div style={{ fontFamily: font.body, fontSize: 8, fontWeight: 800, letterSpacing: ".14em", color: tokens.gold }}>POINT YOUR CAMERA</div>
      </div>
      <div style={{ flex: 1, padding: "12px 14px", display: "flex", flexDirection: "column", justifyContent: "space-between", minWidth: 0 }}>
        <div>
          <div style={{ fontFamily: font.display, fontSize: 19, fontWeight: 800, color: tokens.primary, lineHeight: 1.05 }}>If found,<br />scan me.</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
            <div style={{ width: 40, height: 40, borderRadius: "50%", overflow: "hidden", border: `2px solid ${tokens.gold}`, background: "#E8EEF7", flexShrink: 0 }}>{photo}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: font.display, fontSize: 16, fontWeight: 800, color: tokens.navy, lineHeight: 1.05, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pet.name}</div>
              <div style={{ fontFamily: font.body, fontSize: 10.5, color: tokens.muted }}>{pet.breed || pet.animal_type}</div>
            </div>
          </div>
        </div>
        <div style={{ fontFamily: font.body, fontSize: 9.5, lineHeight: 1.3, color: tokens.ink }}>The scan opens my page and lets you message my owner right away.</div>
        <Wordmark size={12} />
      </div>
    </div>
  );
}

// Same wording as the passport badge and the Apple Wallet pass. Never "official" or "certified".
function roleLine(pet) {
  const r = String(pet.role || "");
  if (/service/i.test(r)) return pet.service_attested_at ? "Service dog · Handler statement signed" : "Service dog · Statement not signed yet";
  if (/emotional|esa/i.test(r)) return "Emotional support animal · Flies as a pet";
  return "";
}

function WalletCard({ pet, photo }) {
  const facts = [pet.color, pet.weight_lb ? `${pet.weight_lb} lb` : ""].filter(Boolean).join(" · ");
  const role = roleLine(pet);
  const w = 3.375 * IN, h = 2.125 * IN;
  return (
    <div style={{ display: "flex", ...cut, borderRadius: 12, overflow: "hidden", width: w * 2 }}>
      <div style={{ width: w, height: h, background: `linear-gradient(135deg, #0F766E, ${tokens.navy})`, color: "#fff", padding: 12, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Wordmark size={13} onDark />
          <span style={{ background: tokens.gold, color: tokens.navy, borderRadius: 99, padding: "1px 7px", fontFamily: font.body, fontSize: 7.5, fontWeight: 800, letterSpacing: ".14em" }}>PET ID</span>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <div style={{ width: 0.8 * IN, height: 0.95 * IN, borderRadius: 8, overflow: "hidden", border: `2px solid ${tokens.gold}`, background: "#E8EEF7", flexShrink: 0 }}>{photo}</div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: font.display, fontSize: 20, fontWeight: 800, lineHeight: 1 }}>{pet.name}</div>
            <div style={{ fontFamily: font.body, fontSize: 10.5, opacity: 0.9 }}>{pet.breed || pet.animal_type}</div>
            {facts ? <div style={{ fontFamily: font.body, fontSize: 10.5, opacity: 0.9 }}>{facts}</div> : null}
            {role ? <div style={{ fontFamily: font.body, fontSize: 8.5, fontWeight: 800, letterSpacing: ".04em", lineHeight: 1.25, marginTop: 5, color: tokens.gold }}>{role}</div> : null}
            {pet.passport_no ? <div style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 10, marginTop: 4 }}>{pet.passport_no}</div> : null}
          </div>
        </div>
        <div style={{ fontFamily: font.body, fontSize: 8, opacity: 0.8 }}>Digital pet ID. Not a government ID.</div>
      </div>
      <div style={{ width: w, height: h, background: "#fff", borderLeft: "1.5px dashed #C9D2DE", display: "flex", alignItems: "center", gap: 10, padding: 12 }}>
        <PetQr petId={pet.id} publicKey={pet.public_slug || pet.id} size={Math.round(1.25 * IN)} color={tokens.navy} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: font.display, fontSize: 15, fontWeight: 800, color: tokens.primary, lineHeight: 1.1 }}>Scan if found</div>
          <div style={{ fontFamily: font.body, fontSize: 9.5, color: tokens.ink, marginTop: 4, lineHeight: 1.3 }}>Opens {pet.name}'s page so you can message the owner.</div>
          <div style={{ fontFamily: font.body, fontSize: 8.5, color: tokens.muted, marginTop: 4, overflowWrap: "anywhere" }}>{profileLabel(pet)}</div>
        </div>
      </div>
    </div>
  );
}

export default function TagSheet({ pet, photoUrl }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const backHref = typeof window !== "undefined" ? sandboxBackHref() : "/account?tab=vault";
  async function shareLink() {
    const url = profileUrl(pet);
    try {
      if (navigator.share) { await navigator.share({ title: `${pet.name}'s collar tag page`, url }); return; }
    } catch { return; }
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  }
  async function downloadPdf() {
    setBusy(true);
    try {
      const { data: ses } = await supabase.auth.getSession();
      const r = await fetch("/api/tag-pdf", { method: "POST", headers: { "Content-Type": "application/json", "x-sb-token": ses?.session?.access_token || "" }, body: JSON.stringify({ pet_id: pet.id }) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error || "The tag sheet could not be made."); return; }
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a"); a.href = url; a.download = `${String(pet.name || "pet").replace(/[^a-z0-9]+/gi, "-")}-QR-tags.pdf`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } finally { setBusy(false); }
  }
  const photo = photoUrl
    ? <img src={photoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
    : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}><PetIllustration type={pet.animal_type} size={36} /></div>;

  return (
    <main style={{ background: tokens.sky, minHeight: "100vh" }}>
      <div className="ppg-no-print" style={{ position: "sticky", top: 0, zIndex: 5, background: tokens.sky, borderBottom: `1px solid ${tokens.line}` }}>
        <div style={{ maxWidth: 820, margin: "0 auto", padding: "12px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <a href={backHref} className="ppg-btn ppg-btn-primary" style={{ textDecoration: "none" }}>Back</a>
          <a href={backHref} aria-label={`Close and go back to ${pet.name}`} style={{ width: 44, height: 44, borderRadius: 999, background: tokens.navy, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none", fontSize: 26, fontWeight: 700, lineHeight: 1 }}>×</a>
        </div>
      </div>
      <div className="ppg-no-print" style={{ maxWidth: 820, margin: "0 auto", padding: "20px 16px 8px" }}>
        <h1 style={{ fontFamily: font.display, fontSize: 30, fontWeight: 800, color: tokens.navy }}>{pet.name}'s QR tags</h1>
        <p style={{ fontFamily: font.body, fontSize: 16, color: tokens.ink, marginTop: 4 }}>One sheet: 8 collar tags in common store sizes, 2 carrier stickers and a fold-over wallet card. Download gives you the 8 collar tags as a PDF. Print this page for the whole sheet.</p>
        <div className="mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5" style={{ background: "#FFF1E8", color: tokens.primary, fontFamily: font.body, fontSize: 14, fontWeight: 800 }}>Print these at home, then put one on their collar tag.</div>
        <p style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink, margin: "12px 0 0", lineHeight: 1.5 }}>Regular paper and tape will not last on a dog tag. Print on waterproof sticker paper and stick it on, or slip a cut-out into a clear tag holder.</p>
        <ol style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink, margin: "12px 0 0", paddingLeft: 20, lineHeight: 1.6, listStyle: "decimal" }}>
          <li>Print at <b>100% / Actual size</b> (not "fit to page").</li>
          <li>Scan one with your phone camera before cutting, to make sure it opens {pet.name}'s page.</li>
          <li>Cut on the dashed lines, then stick it on or slide it into the holder.</li>
        </ol>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
          <button type="button" onClick={shareLink} className="ppg-btn ppg-btn-secondary">{copied ? "Link copied" : "Share the link"}</button>
          <button type="button" onClick={downloadPdf} className="ppg-btn ppg-btn-primary">{busy ? "Preparing…" : "Download"}</button>
          <button type="button" onClick={() => window.print()} className="ppg-btn ppg-btn-secondary">Print this page</button>
        </div>
      </div>

      <div className="ppg-tag-sheet" style={{ width: "8.5in", maxWidth: "100%", margin: "16px auto 32px", background: "#fff", padding: "0.4in", boxShadow: "0 10px 30px rgba(20,33,61,.12)" }}>
        <p style={label}>COLLAR TAGS · CIRCLE 1.25 IN, SQUARE 1.25 IN, BONE 1.97 × 1.10 IN, RECTANGLE 2.00 × 1.10 IN</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.18in 0.16in", alignItems: "flex-end", justifyContent: "flex-start" }}>
          {TAGS.map((tag, i) => <CollarTag key={i} pet={pet} tag={tag} />)}
        </div>

        <p style={{ ...label, marginTop: 22 }}>CARRIER &amp; CRATE STICKERS</p>
        <div style={{ display: "flex", gap: "0.25in", flexWrap: "wrap" }}>
          <Sticker pet={pet} photo={photo} />
          <Sticker pet={pet} photo={photo} />
        </div>

        <p style={{ ...label, marginTop: 22 }}>WALLET CARD · CUT OUT, FOLD ON THE MIDDLE LINE</p>
        <div style={{ overflowX: "auto", paddingBottom: 4 }}><WalletCard pet={pet} photo={photo} /></div>
      </div>
    </main>
  );
}
