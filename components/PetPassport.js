"use client";

import { useEffect, useState } from "react";
import { shortBreed } from "../lib/breeds";
import RoleBadge from "./RoleBadge";
import { supabase } from "../lib/supabaseClient";
import { Wordmark } from "./Logo";
import Icon from "./Icon";
import PetQr from "../lib/PetQr";
import { tokens, font } from "../lib/theme";
import { localISODate } from "../lib/localDate";
import { filled, fmtDob, mrzLines, issuedLabel, chipMask } from "../lib/petProfile";
import { trainingSummary, trainedByLine, tasksLine, taskGroupsLine, whereLine } from "../lib/training";

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function Cell({ k, v }) {
  if (!filled(v)) return null;
  return (
    <div className="min-w-0">
      <div style={{ fontFamily: font.body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.12em", color: tokens.muted }}>{String(k).toUpperCase()}</div>
      <div className="ppg-pp-val" style={{ fontFamily: font.body, fontWeight: 700, color: tokens.navy, overflowWrap: "break-word" }}>{v}</div>
    </div>
  );
}

function stampDate(v) {
  return fmtDob(v);
}

// The round "ISSUED" stamp. Shared with the passport-issue moment.
export function PassportStamp({ date, size = 118, className = "", style }) {
  const label = issuedLabel(date);
  return (
    <div
      aria-label={label ? `Passport issued ${label}` : "Passport issued"}
      role="img"
      className={`ppg-stamp ${className}`}
      style={{ width: size, height: size, borderRadius: "50%", border: `3.5px solid ${tokens.primary}`, display: "flex", alignItems: "center", justifyContent: "center", color: tokens.primary, transform: "rotate(-13deg)", ...style }}
    >
      <div style={{ width: size - 16, height: size - 16, borderRadius: "50%", border: `1.5px dashed ${tokens.primary}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
        <div style={{ fontFamily: font.body, fontSize: Math.round(size * 0.075), fontWeight: 800, letterSpacing: "0.2em" }}>PETPASSGO</div>
        <div style={{ fontFamily: font.display, fontSize: Math.round(size * 0.21), fontWeight: 800, letterSpacing: "0.05em", lineHeight: 1.05 }}>ISSUED</div>
        {label ? <div style={{ fontFamily: MONO, fontSize: Math.round(size * 0.08), fontWeight: 700 }}>{label}</div> : null}
      </div>
    </div>
  );
}

export function MrzStrip({ pet }) {
  const [a, b] = mrzLines(pet);
  return (
    <div aria-hidden="true" className="ppg-mrz rounded-lg px-3 py-2 overflow-hidden" style={{ background: "#F1EADA", fontFamily: MONO, fontWeight: 600, lineHeight: 1.55, color: tokens.navy, whiteSpace: "pre" }}>
      {a}
      {"\n"}
      {b}
    </div>
  );
}

function ageLabel(dob) {
  if (!dob) return "";
  const d = new Date(`${String(dob).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  const months = (new Date().getFullYear() - d.getFullYear()) * 12 + (new Date().getMonth() - d.getMonth());
  if (months < 0) return "";
  if (months < 12) return `${months} mo`;
  return `${Math.floor(months / 12)} yr${Math.floor(months / 12) === 1 ? "" : "s"}`;
}

const STATUS = {
  service: { label: "SERVICE DOG", bg: "#1D4ED8", fg: "#fff" },
  esa: { label: "EMOTIONAL SUPPORT", bg: "#B91C1C", fg: "#fff" },
  pet: { label: "PET", bg: "#F2B84B", fg: "#14213D" },
};

function statusOf(role) {
  if (/service/i.test(role || "")) return STATUS.service;
  if (/emotional|esa/i.test(role || "")) return STATUS.esa;
  return STATUS.pet;
}

// Tiny repeated text line, like the microprint on a real data page.
function Microprint({ dark = false }) {
  return (
    <div aria-hidden="true" className="overflow-hidden whitespace-nowrap" style={{ fontFamily: MONO, fontSize: 6.5, letterSpacing: "0.18em", color: dark ? "rgba(242,184,75,.45)" : "rgba(20,33,61,.28)", lineHeight: 1 }}>
      {"PETPASSGO · PET PASSPORT · ".repeat(14)}
    </div>
  );
}

// Holographic seal: a paw in a ring with a slow rainbow sheen.
function HoloSeal({ size = 54 }) {
  return (
    <div aria-hidden="true" className="ppg-holo rounded-full flex items-center justify-center flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="rgba(20,33,61,.55)">
        <ellipse cx="7" cy="9" rx="2.2" ry="2.8" /><ellipse cx="12" cy="6.5" rx="2.2" ry="2.8" /><ellipse cx="17" cy="9" rx="2.2" ry="2.8" />
        <path d="M12 11.5c-3.3 0-6 3.4-6 5.9 0 1.7 1.4 2.6 3 2.6 1.2 0 2-.6 3-.6s1.8.6 3 .6c1.6 0 3-.9 3-2.6 0-2.5-2.7-5.9-6-5.9z" />
      </svg>
    </div>
  );
}

// Training on the card: one short line. Details (who, where, tasks) live behind the
// QR on the check page, only when the owner shares them.
function trainingText(pet) {
  const t = pet.training || {};
  // Service dogs show the kind of help ("Psychiatric · Mobility"), never the task details.
  if (Array.isArray(t.tasks) && t.tasks.length) { const g = taskGroupsLine(t.tasks).split(", ").filter(Boolean).slice(0, 2).join(" · "); if (g) return g; }
  if (pet.service_attested_at && Array.isArray(t.levels) && t.levels.includes("tasks")) return "Task trained";
  const two = trainingSummary(t).split(", ").filter(Boolean).slice(0, 2).join(", ");
  return two || (pet.trained == null ? "" : pet.trained ? "House trained" : "Not yet");
}

// Role badge under the photo: deep blue (service dog) or deep red (ESA), metallic sheen.
function RoleLabel({ kind, signed, lively = false }) {
  // Same badge as the sample passports, unless the vault asks for the livelier one.
  const sub = kind === "esa" ? "Flies as a pet" : kind === "pet" ? "Records in Pet Vault" : signed ? "Handler statement signed" : "Statement not signed yet";
  return <RoleBadge kind={kind} sub={sub} width="100%" lively={lively} />;
}

// Role seals. Service dogs (including psychiatric service dogs) get blue; emotional
// support animals get red.
const SEALS = {
  service: { a: "#1D4ED8", b: "#1E3A8A", soft: "#E0E7FF", glow: "rgba(29,78,216,.3)", title: "SERVICE DOG" },
  esa: { a: "#B91C1C", b: "#7F1D1D", soft: "#FEE2E2", glow: "rgba(185,28,28,.28)", title: "EMOTIONAL SUPPORT" },
};
function RoleSeal({ kind, attestedAt }) {
  const c = SEALS[kind];
  const d = attestedAt ? new Date(attestedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toUpperCase() : "";
  const sub = kind === "esa" ? "FLIES AS A PET" : d ? `HANDLER STATEMENT · ${d}` : "STATEMENT NOT SIGNED";
  return (
    <div className="inline-flex items-center mt-2 rounded-full px-3 py-1.5" style={{ background: c.a, boxShadow: `inset 0 0 0 1px ${tokens.gold}` }}>
      <span className="min-w-0">
        <span className="block" style={{ fontFamily: font.body, fontWeight: 800, fontSize: 11.5, letterSpacing: "0.16em", color: "#fff", lineHeight: 1.1 }}>{c.title}</span>
        <span className="block" style={{ fontFamily: font.body, fontWeight: 700, fontSize: 9, letterSpacing: "0.1em", color: "#F7D98C", lineHeight: 1.3 }}>{sub}</span>
      </span>
    </div>
  );
}

// The empty photo spot: a fine line portrait, like a specimen passport, not a cartoon.
export function PhotoSlot({ type = "Dog", label = "PHOTO" }) {
  const ink = "rgba(20,33,61,.42)";
  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center" style={{ background: "repeating-linear-gradient(135deg, #F3EEE2 0 6px, #EFE8D9 6px 7px)" }}>
      <svg viewBox="0 0 100 110" style={{ width: "62%", height: "auto" }} fill="none" stroke={ink} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {type !== "Cat" && type !== "Dog" ? (
          <g fill={ink} stroke="none">
            <ellipse cx="50" cy="68" rx="15" ry="12.5" />
            <ellipse cx="30" cy="50" rx="6.5" ry="8" /><ellipse cx="70" cy="50" rx="6.5" ry="8" />
            <ellipse cx="41" cy="37" rx="6" ry="7.5" /><ellipse cx="59" cy="37" rx="6" ry="7.5" />
          </g>
        ) : type === "Cat" ? (
          <g>
            <path d="M31 44 C31 30 69 30 69 44 L69 64 C69 80 60 88 50 88 C40 88 31 80 31 64 Z" />
            <path d="M32 40 L28 19 L45 31" /><path d="M68 40 L72 19 L55 31" />
            <path d="M39 55 C41 52 45 52 47 55" /><path d="M53 55 C55 52 59 52 61 55" />
            <path d="M47 66 L50 69 L53 66 Z" fill={ink} />
            <path d="M50 69 V73 M44 76 C47 78 53 78 56 76" />
            <path d="M40 68 L24 65 M40 71 L25 73 M60 68 L76 65 M60 71 L75 73" />
            <path d="M22 108 C26 96 38 91 50 91 C62 91 74 96 78 108" />
          </g>
        ) : (
          <g>
            <path d="M31 40 C31 23 69 23 69 40 L71 62 C71 80 60 89 50 89 C40 89 29 80 29 62 Z" />
            <path d="M33 33 C21 29 14 43 17 62 C19 71 27 69 30 59" /><path d="M67 33 C79 29 86 43 83 62 C81 71 73 69 70 59" />
            <circle cx="42" cy="52" r="2.2" fill={ink} stroke="none" /><circle cx="58" cy="52" r="2.2" fill={ink} stroke="none" />
            <ellipse cx="50" cy="67" rx="5" ry="3.6" fill={ink} stroke="none" />
            <path d="M50 70.5 V75 M44 78 C47 80.5 53 80.5 56 78" />
            <path d="M22 108 C26 96 38 91 50 91 C62 91 74 96 78 108" />
          </g>
        )}
      </svg>
      <span style={{ fontFamily: font.body, fontSize: 9, fontWeight: 800, letterSpacing: "0.22em", color: "rgba(20,33,61,.5)", marginTop: 4 }}>{label}</span>
    </div>
  );
}

function Field({ k, v, wide = false, mono = false }) {
  if (!filled(v)) return null;
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <div style={{ fontFamily: font.body, fontSize: 9.5, fontWeight: 800, letterSpacing: ".16em", color: "#4B5565" }}>{String(k).toUpperCase()}</div>
      <div style={{ fontFamily: mono ? MONO : font.body, fontWeight: 700, fontSize: 15, lineHeight: 1.25, color: tokens.navy, wordBreak: "keep-all", overflowWrap: "normal", letterSpacing: mono ? "0.04em" : 0 }}>{v}</div>
    </div>
  );
}

// Replaces a fake machine-readable line: the real passport number and a signed
// code anyone can check at petpassgo.com/verify.
export function VerifyStrip({ no, code }) {
  return (
    <div className="rounded-lg px-3 py-2 flex items-center justify-between gap-3 flex-wrap" style={{ background: "#F1EADA" }}>
      <div className="min-w-0">
        <div style={{ fontFamily: font.body, fontSize: 8.5, fontWeight: 800, letterSpacing: "0.16em", color: tokens.muted }}>VERIFICATION CODE</div>
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 15, letterSpacing: "0.12em", color: tokens.navy }}>{code || "····-····-····"}</div>
      </div>
      <div className="text-right" style={{ fontFamily: font.body, fontSize: 11, fontWeight: 700, color: tokens.muted, lineHeight: 1.3 }}>Check it at<br /><span style={{ color: tokens.navy }}>petpassgo.com/verify</span></div>
    </div>
  );
}

function RabiesField({ rabies }) {
  if (!rabies) return null;
  const today = localISODate();
  const expired = rabies.expires_on && rabies.expires_on < today;
  const tag = expired ? ["EXPIRED", "#B91C1C", "#FDECEC"] : rabies.verified_at ? ["✓ VET CONFIRMED", "#15803D", "#EAF6EE"] : ["OWNER-STATED", "#6B7585", "#EEF1F5"];
  return (
    <div className="min-w-0">
      <div style={{ fontFamily: font.body, fontSize: 9.5, fontWeight: 800, letterSpacing: "0.14em", color: tokens.muted }}>RABIES</div>
      <div className="ppg-pp-val" style={{ fontFamily: font.body, fontWeight: 700, color: tokens.navy }}>{rabies.expires_on ? `Until ${fmtDob(rabies.expires_on)}` : "On file"}</div>
      <span className="inline-block rounded px-1.5 py-0.5 mt-0.5" style={{ background: tag[2], color: tag[1], fontFamily: font.body, fontWeight: 800, fontSize: 9, letterSpacing: "0.1em" }}>{tag[0]}</span>
    </div>
  );
}

const capWords = (v) => String(v || "").trim().replace(/(^|[\s\-'.])([a-z])/g, (m, a, b) => a + b.toUpperCase());

export function shortName(full) {
  const parts = String(full || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] || "";
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

// One passport look everywhere (Nima, Nov 25): the same tall card as the sample
// passports on the landing pages. Photo with a gold frame and the role badge,
// big name, handler or owner, ISSUED stamp, two-column details, MRZ lines, holo seal.
function Front({ pet, photo, owner, chipValue, sheet, pending, justIssued, onPhotoTap, onFlip, rabies, livelyBadge = false }) {
  const st = statusOf(pet.role);
  const age = ageLabel(pet.date_of_birth);
  // Full name for the owner, prints and samples; first name + last initial anywhere it's shared.
  const fullHolder = capWords(pet.handler_name);
  const holder = owner || sheet || String(pet.id || "").startsWith("sample") ? fullHolder : shortName(fullHolder);
  const name = capWords(pet.name) || "Your pet";
  const nameSize = name.length > 12 ? 24 : name.length > 9 ? 28 : name.length > 6 ? 33 : 38;
  const fields = [
    ["Species", pet.animal_type],
    ["Breed", shortBreed(pet.breed)],
    ["Sex", pet.sex],
    ["Born", [fmtDob(pet.date_of_birth), age && `(${age})`].filter(Boolean).join(" ")],
    ["Weight", pet.weight_lb ? `${pet.weight_lb} lb` : ""],
    ["Training", trainingText(pet)],
    ["Microchip", owner && !sheet ? chipMask(chipValue) : chipValue],
    // Local date, same as the ISSUED stamp (slicing the UTC timestamp showed tomorrow after 4pm PT).
    ["Issued", pet.passport_issued_at && !Number.isNaN(new Date(pet.passport_issued_at).getTime()) ? new Date(pet.passport_issued_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""],
    ["Color", pet.color],
  ];
  const badge = st === STATUS.service ? "service" : st === STATUS.esa ? "esa" : "pet";
  return (
    <article data-pet-passport className="ppg-passport ppg-guilloche-light rounded-[24px] overflow-hidden min-w-0 relative mx-auto" style={{ width: "100%", maxWidth: 380, background: "#FBF7EE", boxShadow: "0 1px 0 #E6DCC6, 0 26px 56px rgba(20,33,61,0.22)" }}>
      <div className="flex items-center justify-between gap-3" style={{ padding: "14px 18px", backgroundImage: "repeating-radial-gradient(circle at 50% 160%, rgba(242,184,75,.10) 0 1px, transparent 1px 10px), linear-gradient(120deg, #0E1A33, #1E3466)" }}>
        <div className="min-w-0">
          <Wordmark size={21} onDark />
          <div style={{ fontFamily: font.body, fontSize: 9, fontWeight: 800, letterSpacing: ".24em", color: tokens.gold, marginTop: 3 }}>PET PASSPORT</div>
        </div>
        <div className="flex items-center gap-2.5 flex-shrink-0">
          {pet.passport_no ? (
            <div className="text-right">
              <div style={{ fontFamily: font.body, fontSize: 8.5, fontWeight: 800, letterSpacing: ".16em", color: tokens.gold }}>PASSPORT NO.</div>
              <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 13.5, color: "#fff", letterSpacing: ".05em", whiteSpace: "nowrap" }}>{pet.passport_no}</div>
            </div>
          ) : null}
          {onFlip ? (
            <button type="button" onClick={(e) => { e.stopPropagation(); onFlip(); }} aria-label="Flip to the QR side" className="ppg-no-print flex items-center justify-center rounded-full" style={{ width: 32, height: 32, background: "rgba(255,255,255,.14)", color: "#fff", border: "1px solid rgba(255,255,255,.25)", cursor: "pointer" }}>
              <Icon name="repeat" size={15} />
            </button>
          ) : null}
        </div>
      </div>
      <div style={{ height: 3, background: "linear-gradient(90deg, #F2B84B, #FBE3A6 50%, #F2B84B)" }} />
      <div style={{ padding: "18px 18px 14px" }}>
        <div className="flex items-start" style={{ gap: 16 }}>
          <div className="flex flex-col items-center flex-shrink-0" style={{ gap: 10 }}>
            <div className="ppg-pp-photo relative overflow-hidden" style={{ width: 128, height: 156, borderRadius: 14, border: "3px solid #fff", outline: `2px solid ${tokens.gold}`, boxShadow: "0 8px 20px rgba(20,33,61,.2)", background: "#F4ECDA" }}>
              {photo || <PhotoSlot type={pet.animal_type} />}
              {pet.passport_no === "PPG-SAMPLE" ? <div style={{ position: "absolute", left: 7, top: 7, background: tokens.gold, color: tokens.navy, fontFamily: font.body, fontWeight: 900, fontSize: 9, letterSpacing: ".22em", padding: "3px 7px", borderRadius: 6 }}>SAMPLE</div> : null}
              {onPhotoTap ? (
                <button type="button" onClick={(e) => { e.stopPropagation(); onPhotoTap(); }} aria-label={photo ? "Retake passport photo" : "Add passport photo"} className="ppg-no-print absolute inset-0" style={{ background: "transparent", border: "none", cursor: "pointer" }}>
                  <span className="absolute flex items-center justify-center rounded-full" style={{ top: 6, right: 6, width: 28, height: 28, background: "#fff", color: tokens.navy, boxShadow: "0 2px 8px rgba(20,33,61,.3)" }}><Icon name="camera" size={15} /></span>
                </button>
              ) : null}
            </div>
            <RoleLabel kind={badge} signed={!!pet.service_attested_at} lively={livelyBadge} />
          </div>
          <div className="min-w-0" style={{ flex: 1 }}>
            <div style={{ fontFamily: font.body, fontSize: 9.5, fontWeight: 800, letterSpacing: ".16em", color: "#4B5565" }}>NAME</div>
            <h2 style={{ fontFamily: font.display, fontWeight: 800, fontSize: nameSize, lineHeight: 1, letterSpacing: "-.02em", color: tokens.navy, wordBreak: "keep-all", overflowWrap: "normal", margin: 0 }}>{name}</h2>
            {holder ? (
              <div style={{ marginTop: 8 }}>
                <div style={{ fontFamily: font.body, fontSize: 9.5, fontWeight: 800, letterSpacing: ".16em", color: "#4B5565" }}>{st === STATUS.service ? "HANDLER" : "OWNER"}</div>
                <div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 14, color: tokens.navy, wordBreak: "keep-all" }}>{holder}</div>
              </div>
            ) : null}
            {pet.passport_issued_at ? (
              <div style={{ marginTop: 8, mixBlendMode: "multiply", pointerEvents: "none" }}><PassportStamp date={pet.passport_issued_at} size={80} className={justIssued ? "ppg-pp-stamp" : ""} style={{ opacity: 0.9 }} /></div>
            ) : pending ? (
              <div className="ppg-no-print" aria-label="Not issued yet" role="img" style={{ marginTop: 8, width: 76, height: 76, borderRadius: "50%", border: "2.5px dashed #9AA4B2", display: "flex", alignItems: "center", justifyContent: "center", color: "#6B7585", fontFamily: font.body, fontSize: 10, fontWeight: 800, letterSpacing: ".1em", textAlign: "center", lineHeight: 1.2 }}>NOT<br />ISSUED</div>
            ) : null}
          </div>
        </div>
        <div style={{ borderTop: "1.5px dashed #D9CDB2", margin: "16px 0 12px" }} />
        <div className="grid grid-cols-2" style={{ gap: "11px 16px" }}>
          {fields.map(([k, v]) => <Field key={k} k={k} v={v} mono={k === "Microchip"} />)}
          <RabiesField rabies={rabies} />
        </div>
      </div>
      <div style={{ margin: "0 14px 16px", paddingRight: 62 }}><MrzStrip pet={{ ...pet, name }} /></div>
      <div className="ppg-foil" aria-hidden="true" />
      <div className="ppg-holo" aria-hidden="true" style={{ position: "absolute", right: 16, bottom: 12, width: 56, height: 56, borderRadius: "50%", zIndex: 2 }}>
        <svg width="60%" height="60%" viewBox="0 0 24 24" aria-hidden="true" style={{ position: "absolute", left: "20%", top: "20%", opacity: 0.55, mixBlendMode: "multiply" }}>
          <g fill={tokens.navy}><ellipse cx="12" cy="15.5" rx="4.2" ry="3.6" /><circle cx="6.5" cy="10" r="1.9" /><circle cx="17.5" cy="10" r="1.9" /><circle cx="9.5" cy="6.5" r="1.8" /><circle cx="14.5" cy="6.5" r="1.8" /></g>
        </svg>
      </div>
    </article>
  );
}

// Owner: open travel mode, a full-screen view of everything about the pet.
async function openTravelMode(pet) {
  if (typeof window !== "undefined" && window.__ppgSandbox) {
    window.open(`/id/${pet.public_slug || pet.id}`, "_blank", "noopener");
    return;
  }
  const win = window.open("", "_blank");
  try {
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/checkin-link", { method: "POST", headers: { "Content-Type": "application/json", "x-sb-token": data?.session?.access_token || "" }, body: JSON.stringify({ pet_id: pet.id, mode: "travel" }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.error || "Couldn't open travel mode.");
    if (win) win.location.href = j.url; else window.location.href = j.url;
  } catch (e) { if (win) win.close(); alert(e.message || "Couldn't open travel mode."); }
}

// Owner: download the print-ready QR tag sheet.
async function downloadTagPdf(pet) {
  if (typeof window !== "undefined" && window.__ppgSandbox) {
    window.location.href = `/account/tags?pet=${pet.id}`;
    return;
  }
  try {
    const { data: s } = await supabase.auth.getSession();
    const r = await fetch("/api/tag-pdf", { method: "POST", headers: { "Content-Type": "application/json", "x-sb-token": s?.session?.access_token || "" }, body: JSON.stringify({ pet_id: pet.id }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error || "The tag sheet could not be made."); return; }
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a"); a.href = url; a.download = `${String(pet.name || "pet").replace(/[^a-z0-9]+/gi, "-")}-QR-tags.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch { alert("The tag sheet could not be made."); }
}

function Back({ pet, stamps, owner, qr, onFlip, onCheckin, code }) {
  const kindNow = statusOf(pet.role);
  const contact = [pet.emergency_contact_name, pet.emergency_contact_phone].filter(filled);
  const showContact = owner || pet.show_contact_on_public_id;
  const medical = (owner || pet.show_medical_on_public) ? [
    pet.allergies && ["Allergies", pet.allergies],
    pet.medications && ["Medications", pet.medications],
    pet.vet_name && ["Vet", [pet.vet_name, pet.vet_phone].filter(Boolean).join(" · ")],
  ].filter(Boolean) : [];
  return (
    <article className="rounded-[24px] overflow-hidden min-w-0 h-full flex flex-col relative mx-auto" style={{ width: "100%", maxWidth: 380, background: `linear-gradient(160deg, ${tokens.navy}, #1B2D55 60%, #0F1B36)`, color: "#fff", boxShadow: "0 22px 50px rgba(20,33,61,0.25)" }}>
      <div className="ppg-guilloche-dark absolute inset-0 pointer-events-none" aria-hidden="true" />
      <div className="relative px-4 sm:px-6 py-3 flex items-center justify-between">
        <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 11, letterSpacing: "0.22em", color: tokens.gold }}>IF FOUND · SCAN ME</div>
        {onFlip ? <button type="button" onClick={(e) => { e.stopPropagation(); onFlip(); }} aria-label="Flip to the front" className="ppg-no-print flex items-center justify-center rounded-full" style={{ width: 34, height: 34, background: "rgba(255,255,255,.14)", color: "#fff", border: "1px solid rgba(255,255,255,.25)", cursor: "pointer" }}><Icon name="repeat" size={16} /></button> : null}
      </div>
      <div className="relative px-4 sm:px-6 pb-4 flex-1 grid gap-4 sm:grid-cols-[auto_1fr] items-center">
        <div className="mx-auto rounded-2xl p-2.5" style={{ background: "#fff", boxShadow: "0 10px 30px rgba(0,0,0,.35)" }}>
          {qr || <PetQr petId={pet.id} publicKey={pet.public_slug || pet.id} size={132} color={tokens.navy} />}
        </div>
        <div className="min-w-0 text-center sm:text-left">
          <div style={{ fontFamily: font.display, fontSize: 24, fontWeight: 800, lineHeight: 1.1 }}>Hi, I&apos;m {pet.name}!</div>
          <div className="mt-1" style={{ fontFamily: font.body, fontSize: 14.5, color: "rgba(255,255,255,.8)", lineHeight: 1.4 }}>If I&apos;m lost, scan my code. It messages my family right away.</div>
          {showContact && contact.length ? (
            <div className="mt-3 rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,.1)" }}>
              <div style={{ fontFamily: font.body, fontSize: 9.5, fontWeight: 800, letterSpacing: "0.14em", color: tokens.gold }}>CALL MY FAMILY</div>
              <div style={{ fontFamily: font.body, fontSize: 16, fontWeight: 700 }}>{contact.join(" · ")}</div>
            </div>
          ) : null}
          {medical.length ? (
            <div className="mt-2 grid gap-1">
              {medical.map(([k, v]) => <div key={k} style={{ fontFamily: font.body, fontSize: 13.5, color: "rgba(255,255,255,.85)" }}><b style={{ color: tokens.gold }}>{k}:</b> {v}</div>)}
            </div>
          ) : null}
        </div>
      </div>
      {kindNow === STATUS.service || kindNow === STATUS.esa ? (
        <div className="relative px-4 sm:px-6 pb-4">
          <div className="rounded-xl px-3.5 py-3" style={{ background: "rgba(255,255,255,.1)", border: "1px solid rgba(255,255,255,.16)" }}>
            {kindNow === STATUS.service ? (
              <>
                <div style={{ fontFamily: font.body, fontSize: 9.5, fontWeight: 800, letterSpacing: "0.14em", color: tokens.gold }}>FOR STAFF · SERVICE DOG</div>
                <div className="mt-1" style={{ fontFamily: font.body, fontSize: 13.5, lineHeight: 1.4, color: "rgba(255,255,255,.92)" }}>If it isn&apos;t obvious, staff may ask only two things:</div>
                <ol className="mt-1" style={{ fontFamily: font.body, fontSize: 13.5, lineHeight: 1.4, color: "#fff", fontWeight: 700, paddingLeft: 18, listStyle: "decimal" }}>
                  <li>Is the dog needed because of a disability?</li>
                  <li>What task is the dog trained to do?</li>
                </ol>
                <div className="mt-1" style={{ fontFamily: font.body, fontSize: 12.5, lineHeight: 1.4, color: "rgba(255,255,255,.78)" }}>They can&apos;t ask for papers, a vest or a card, or ask the dog to show its task.</div>
              </>
            ) : (
              <>
                <div style={{ fontFamily: font.body, fontSize: 9.5, fontWeight: 800, letterSpacing: "0.14em", color: tokens.gold }}>EMOTIONAL SUPPORT ANIMAL</div>
                <div className="mt-1" style={{ fontFamily: font.body, fontSize: 13.5, lineHeight: 1.4, color: "rgba(255,255,255,.92)" }}>On U.S. flights, an emotional support animal flies as a pet, so the airline&apos;s pet fee and carrier rules apply. A housing letter is separate.</div>
              </>
            )}
          </div>
        </div>
      ) : null}
      <div className="relative px-4 sm:px-6 pb-3 ppg-no-print flex flex-wrap items-center justify-between gap-2" style={{ borderTop: "1px solid rgba(255,255,255,.12)", paddingTop: 10 }}>
        <div style={{ fontFamily: font.body, fontSize: 13.5, color: "rgba(255,255,255,.85)", lineHeight: 1.4 }}>Print this code for their collar tag. You get a print-ready PDF in 3 tag sizes.</div>
        {owner && pet.id && !String(pet.id).startsWith("sample") ? (
          <button type="button" onClick={(e) => { e.stopPropagation(); downloadTagPdf(pet); }} className="rounded-full px-4 flex items-center gap-1.5" style={{ minHeight: 38, background: "rgba(255,255,255,.14)", color: "#fff", border: "1px solid rgba(255,255,255,.3)", fontFamily: font.body, fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
            <Icon name="download" size={15} /> Tag PDF
          </button>
        ) : null}
      </div>
      {onCheckin ? (
        <div className="relative px-4 sm:px-6 pb-4 ppg-no-print">
          <button type="button" onClick={(e) => { e.stopPropagation(); onCheckin(); }} className="w-full rounded-full flex items-center justify-center gap-2" style={{ minHeight: 50, background: tokens.gold, color: tokens.navy, border: "none", fontFamily: font.body, fontWeight: 800, fontSize: 16, cursor: "pointer" }}>
            <Icon name="checkCircle" size={18} /> Travel mode
          </button>
        </div>
      ) : null}
      {stamps.length > 0 ? (
        <div className="relative px-4 sm:px-6 pb-4">
          <div style={{ fontFamily: font.body, fontSize: 9.5, fontWeight: 800, letterSpacing: "0.16em", color: tokens.gold }} className="mb-2">TRAVEL STAMPS</div>
          <div className="flex flex-wrap gap-2.5">
            {stamps.slice(0, 6).map((s, i) => (
              <div key={s.id || i} className="flex flex-col items-center justify-center text-center px-2" style={{ width: 92, height: 92, border: `2px solid ${["#F2B84B", "#5EEAD4", "#C4B5FD"][i % 3]}`, borderRadius: "50%", color: ["#F2B84B", "#5EEAD4", "#C4B5FD"][i % 3], transform: i % 2 ? "rotate(8deg)" : "rotate(-8deg)" }}>
                <div style={{ fontFamily: font.body, fontWeight: 800, fontSize: 10, letterSpacing: ".12em" }}>FLOWN</div>
                <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: 14 }}>{[s.origin, s.destination].filter(Boolean).map((x) => (String(x).match(/\(([A-Z]{3})\)/) || [])[1] || x).join(" → ")}</div>
                {stampDate(s.travelDate || s.travel_date) ? <div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 10.5 }}>{stampDate(s.travelDate || s.travel_date)}</div> : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <div className="relative px-4 sm:px-6 pb-3"><Microprint dark /></div>
    </article>
  );
}

export default function PetPassport({
  pet,
  photo,
  stamps = [],
  owner = false,
  chipValue = "",
  sheet = false,
  sample = false,
  qr = null,
  pending = false,
  justIssued = false,
  onPhotoTap = null,
  frontOnly = false,
  onDark = false,
  livelyBadge = false,
}) {
  const [flipped, setFlipped] = useState(false);
  const [rabies, setRabies] = useState(null);
  const [code, setCode] = useState(pet.verify_code || "");
  const flip = () => setFlipped((f) => !f);
  useEffect(() => {
    if (!owner || sample || !pet?.id) return;
    let live = true;
    supabase.from("pet_health_records").select("name,expires_on,verified_at").eq("pet_id", pet.id).ilike("name", "%rabies%").order("expires_on", { ascending: false, nullsFirst: false }).limit(1)
      .then(({ data }) => { if (live) setRabies(data?.[0] || null); });
    if (pet.passport_issued_at && !pet.verify_code) {
      supabase.auth.getSession().then(async ({ data }) => {
        const r = await fetch("/api/passport-code", { method: "POST", headers: { "Content-Type": "application/json", "x-sb-token": data?.session?.access_token || "" }, body: JSON.stringify({ pet_id: pet.id }) }).catch(() => null);
        const j = r ? await r.json().catch(() => ({})) : {};
        if (live && j.code) setCode(j.code);
      });
    }
    return () => { live = false; };
  }, [pet?.id, pet?.passport_issued_at, pet?.verify_code, owner, sample]);
  const front = <Front pet={pet} photo={photo} owner={owner} chipValue={chipValue} sheet={sheet} pending={pending} justIssued={justIssued} onPhotoTap={onPhotoTap} onFlip={sheet ? null : flip} rabies={rabies} livelyBadge={livelyBadge} />;
  const back = <Back pet={pet} stamps={stamps} owner={owner} qr={qr} code={code} onFlip={sheet ? null : flip} onCheckin={owner && !sheet && !sample ? () => openTravelMode(pet) : null} />;

  if (frontOnly) return front;
  // Printed: both sides, one above the other.
  if (sheet) return <div className="grid gap-4 min-w-0">{front}{back}</div>;

  return (
    <div className="grid gap-2 min-w-0">
      <div className="ppg-flip ppg-flip-passport" data-flipped={flipped ? "1" : "0"} onClick={flip} role="button" tabIndex={0} aria-label={flipped ? "Show the passport front" : "Show the QR side"} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } }}>
        <div className="ppg-flip-inner">
          <div className="ppg-flip-face">{front}</div>
          <div className="ppg-flip-face ppg-flip-back">{back}</div>
        </div>
      </div>
      {sample ? null : <div className="text-center ppg-no-print" style={{ fontFamily: font.body, fontSize: 13, color: onDark ? "rgba(255,255,255,.82)" : tokens.muted }}>{flipped ? "Tap the passport to flip it back. This side has the scan code and contact details." : "Tap the passport to flip it. The front shows their details and rabies date."}</div>}
    </div>
  );
}
