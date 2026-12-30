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

const TAG_SHAPES = ["circle", "circle", "square", "square", "bone", "bone", "rect", "rect"];

function CollarTag({ pet, shape = "circle" }) {
  const bone = shape === "bone";
  const rect = shape === "rect";
  const square = shape === "square";
  const w = bone ? 1.9 * IN : rect ? 1.7 * IN : 1.45 * IN;
  const h = bone || rect ? 1.2 * IN : 1.45 * IN;
  const radius = shape === "circle" ? "50%" : square ? 8 : rect ? 14 : 0;
  return (
    <div className="ppg-tag" style={{ ...cut, width: w, height: h, borderRadius: radius, border: bone ? "none" : cut.border, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#fff", position: "relative" }}>
      {bone ? <svg aria-hidden="true" viewBox="0 0 190 120" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}><path d="M34 16c-18 0-30 16-30 34 0 11 5 20 13 26-8 6-13 15-13 26 0 18 12 34 30 34 14 0 22-8 28-16h66c6 8 14 16 28 16 18 0 30-16 30-34 0-11-5-20-13-26 8-6 13-15 13-26 0-18-12-34-30-34-14 0-22 8-28 16H62c-6-8-14-16-28-16z" fill="#fff" stroke="#9AA4B2" strokeWidth="2.2" strokeDasharray="5 4" /></svg> : null}
      <div style={{ position: "relative", fontFamily: font.body, fontSize: 7, fontWeight: 800, letterSpacing: ".12em", color: tokens.primary }}>SCAN IF FOUND</div>
      <div style={{ position: "relative" }}><PetQr petId={pet.id} publicKey={pet.public_slug || pet.id} size={Math.round((bone || rect ? 0.58 : 0.72) * IN)} color={tokens.navy} /></div>
      <div style={{ position: "relative", fontFamily: font.display, fontSize: 10, fontWeight: 800, color: tokens.navy, maxWidth: w - 28, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{pet.name}</div>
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

function WalletCard({ pet, photo }) {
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
          <a href={backHref} className="ppg-btn ppg-btn-primary" style={{ textDecoration: "none" }}>Back to {pet.name}</a>
          <a href={backHref} aria-label={`Close and go back to ${pet.name}`} style={{ width: 44, height: 44, borderRadius: 999, background: tokens.navy, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none", fontSize: 26, fontWeight: 700, lineHeight: 1 }}>×</a>
        </div>
      </div>
      <div className="ppg-no-print" style={{ maxWidth: 820, margin: "0 auto", padding: "20px 16px 8px" }}>
        <h1 style={{ fontFamily: font.display, fontSize: 30, fontWeight: 800, color: tokens.navy }}>{pet.name}'s QR tags</h1>
        <p style={{ fontFamily: font.body, fontSize: 16, color: tokens.ink, marginTop: 4 }}>One sheet: 8 collar tags in common shapes, 2 carrier stickers and a fold-over wallet card.</p>
        <div className="mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5" style={{ background: "#FFF1E8", color: tokens.primary, fontFamily: font.body, fontSize: 14, fontWeight: 800 }}>Print these at home, then slide one onto their collar.</div>
        <ol style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink, margin: "12px 0 0", paddingLeft: 20, lineHeight: 1.6, listStyle: "decimal" }}>
          <li>Print at <b>100% / Actual size</b> (not "fit to page") on cardstock or sticker paper.</li>
          <li>Scan one with your phone camera before cutting, to make sure it opens {pet.name}'s page.</li>
          <li>Cut on the dashed lines. Cover collar tags with clear packing tape, or slip one into a clear tag holder (about $5 online).</li>
        </ol>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
          <button type="button" onClick={shareLink} className="ppg-btn ppg-btn-secondary">{copied ? "Link copied" : "Share the link"}</button>
          <button type="button" onClick={downloadPdf} className="ppg-btn ppg-btn-primary">{busy ? "Preparing…" : "Download"}</button>
          <button type="button" onClick={() => window.print()} className="ppg-btn ppg-btn-secondary">Print this page</button>
          <a href={backHref} className="ppg-btn ppg-btn-primary" style={{ textDecoration: "none" }}>Back to {pet.name}</a>
        </div>
      </div>

      <div className="ppg-tag-sheet" style={{ width: "8.5in", maxWidth: "100%", margin: "16px auto 32px", background: "#fff", padding: "0.4in", boxShadow: "0 10px 30px rgba(20,33,61,.12)" }}>
        <p style={label}>COLLAR TAGS · CIRCLE, SQUARE, BONE, AND RECTANGLE</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, max-content)", gap: "0.16in", alignItems: "center", justifyContent: "start" }}>
          {TAG_SHAPES.map((shape, i) => <CollarTag key={i} pet={pet} shape={shape} />)}
        </div>

        <p style={{ ...label, marginTop: 22 }}>CARRIER &amp; CRATE STICKERS</p>
        <div style={{ display: "flex", gap: "0.25in", flexWrap: "wrap" }}>
          <Sticker pet={pet} photo={photo} />
          <Sticker pet={pet} photo={photo} />
        </div>

        <p style={{ ...label, marginTop: 22 }}>WALLET CARD · CUT OUT, FOLD ON THE MIDDLE LINE</p>
        <WalletCard pet={pet} photo={photo} />
      </div>
    </main>
  );
}
