"use client";
import QRCode from "qrcode";
import { fmtDob } from "./petProfile";
import { stockPhoto } from "./stockPhoto";

// Images made in the browser from the passport: a shareable passport card
// (Save image) and a small square photo for the Apple Wallet pass.

const NAVY = "#14213D";
const GOLD = "#F2B84B";
const CREAM = "#FBF7EE";
const MUTED = "#6B7585";

async function bitmapFrom(src) {
  if (!src) return null;
  try {
    const img = await new Promise((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = src;
    });
    if (img) return img;
    const r = await fetch(src, { mode: "cors" });
    if (!r.ok) return null;
    return await createImageBitmap(await r.blob());
  } catch { return null; }
}

function photoSize(bmp) {
  return {
    w: bmp?.naturalWidth || bmp?.width || 0,
    h: bmp?.naturalHeight || bmp?.height || 0,
  };
}

// The photo currently shown on the passport, if any.
export function passportPhotoSrc() {
  const img = document.querySelector("[data-pet-passport] .ppg-pp-photo img");
  return img?.currentSrc || img?.src || "";
}

async function passportPhoto(pet) {
  const shown = typeof document !== "undefined" ? document.querySelector("[data-pet-passport] .ppg-pp-photo img") : null;
  if (shown && photoSize(shown).w) return shown;
  const src = passportPhotoSrc() || stockPhoto(pet?.animal_type, pet);
  return bitmapFrom(src);
}

function cover(c, bmp, x, y, w, h) {
  const { w: bw, h: bh } = photoSize(bmp);
  if (!bw || !bh) return false;
  const s = Math.max(w / bw, h / bh);
  const sw = w / s, sh = h / s;
  c.drawImage(bmp, (bw - sw) / 2, (bh - sh) / 2, sw, sh, x, y, w, h);
  return true;
}

function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function roleKind(role) {
  if (/service/i.test(role || "")) return "service";
  if (/emotional|esa/i.test(role || "")) return "esa";
  return "pet";
}

function drawRoleBadge(c, role, signed, x, y, w) {
  const kind = roleKind(role);
  const title = kind === "service" ? "SERVICE DOG" : kind === "esa" ? "EMOTIONAL SUPPORT" : "PET";
  const sub = kind === "esa" ? "Flies as a pet" : kind === "pet" ? "Records in Pet Vault" : signed ? "Handler statement signed" : "Statement not signed yet";
  const bg = kind === "service" ? "#1D4ED8" : kind === "esa" ? "#B91C1C" : "#C2410C";
  const h = 78;
  rr(c, x, y, w, h, 10); c.fillStyle = bg; c.fill();
  c.strokeStyle = GOLD; c.lineWidth = 2; rr(c, x, y, w, h, 10); c.stroke();
  c.fillStyle = "#fff"; c.beginPath(); c.arc(x + w / 2, y + 20, 11, 0, Math.PI * 2); c.fill();
  c.fillStyle = bg; c.font = "800 11px system-ui"; c.textAlign = "center";
  c.fillText(kind === "esa" ? "♥" : kind === "service" ? "★" : "●", x + w / 2, y + 24);
  c.fillStyle = "#fff"; c.font = "800 13px system-ui";
  if (kind === "esa") {
    c.fillText("EMOTIONAL", x + w / 2, y + 42);
    c.fillText("SUPPORT", x + w / 2, y + 56);
  } else {
    c.fillText(title, x + w / 2, y + 46);
  }
  c.fillStyle = "#F7D58A"; c.font = "600 10px system-ui";
  c.fillText(sub, x + w / 2, y + 70);
  c.textAlign = "left";
}

export async function savePassportImage(pet, publicUrl) {
  const W = 760, H = 1120;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d");
  c.fillStyle = "#E9EEF5"; c.fillRect(0, 0, W, H);
  rr(c, 30, 30, W - 60, H - 60, 36); c.save(); c.clip();
  c.fillStyle = CREAM; c.fillRect(30, 30, W - 60, H - 60);
  c.strokeStyle = "rgba(20,33,61,0.05)"; c.lineWidth = 1;
  for (let r = 20; r < 900; r += 14) { c.beginPath(); c.arc(W, 120, r, 0, Math.PI * 2); c.stroke(); }
  const g = c.createLinearGradient(30, 30, W, 150); g.addColorStop(0, NAVY); g.addColorStop(1, "#22386A");
  c.fillStyle = g; c.fillRect(30, 30, W - 60, 120);
  c.fillStyle = GOLD; c.fillRect(30, 150, W - 60, 5);
  c.fillStyle = "#fff"; c.font = "800 36px system-ui, sans-serif"; c.fillText("PetPass", 58, 92);
  const pw = c.measureText("PetPass").width; c.fillStyle = GOLD; c.fillText("Go", 58 + pw, 92);
  c.font = "800 14px system-ui"; c.fillStyle = GOLD; c.fillText("PET PASSPORT", 60, 122);
  if (pet.passport_no) {
    c.textAlign = "right"; c.fillStyle = GOLD; c.font = "800 13px system-ui"; c.fillText("PASSPORT NO.", W - 58, 82);
    c.fillStyle = "#fff"; c.font = "700 22px ui-monospace, Menlo, monospace"; c.fillText(pet.passport_no, W - 58, 112); c.textAlign = "left";
  }
  const bmp = await passportPhoto(pet);
  c.fillStyle = "#fff"; rr(c, 58, 180, 220, 270, 18); c.fill();
  c.save(); rr(c, 68, 190, 200, 250, 12); c.clip();
  if (!bmp || !cover(c, bmp, 68, 190, 200, 250)) {
    const fallback = await bitmapFrom(stockPhoto(pet.animal_type, pet));
    if (!fallback || !cover(c, fallback, 68, 190, 200, 250)) {
      c.fillStyle = "#E8EEF7"; c.fillRect(68, 190, 200, 250);
    }
  }
  c.restore(); c.strokeStyle = GOLD; c.lineWidth = 3; rr(c, 58, 180, 220, 270, 18); c.stroke();
  drawRoleBadge(c, pet.role, !!pet.service_attested_at, 58, 462, 220);
  c.fillStyle = MUTED; c.font = "800 14px system-ui"; c.fillText("NAME", 304, 210);
  c.fillStyle = NAVY; c.font = "800 48px system-ui"; c.fillText(String(pet.name || "My pet").slice(0, 14), 300, 262);
  if (pet.handler_name) {
    c.fillStyle = MUTED; c.font = "800 13px system-ui"; c.fillText(/service/i.test(pet.role || "") ? "HANDLER" : "OWNER", 304, 292);
    c.fillStyle = NAVY; c.font = "700 22px system-ui"; c.fillText(String(pet.handler_name).slice(0, 22), 304, 318);
  }
  if (pet.passport_issued_at) {
    c.fillStyle = MUTED; c.font = "800 13px system-ui"; c.fillText("ISSUED", 304, 360);
    c.fillStyle = NAVY; c.font = "700 20px system-ui";
    c.fillText(new Date(pet.passport_issued_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), 304, 384);
  }
  const fields = [
    ["SPECIES", pet.animal_type], ["BREED", pet.breed], ["SEX", pet.sex],
    ["BORN", fmtDob(pet.date_of_birth)], ["WEIGHT", pet.weight_lb ? `${pet.weight_lb} lb` : ""], ["COLOR", pet.color],
  ].filter(([, v]) => v);
  fields.forEach(([k, v], i) => {
    const x = 58 + (i % 2) * 330, y = 570 + Math.floor(i / 2) * 70;
    c.fillStyle = MUTED; c.font = "800 13px system-ui"; c.fillText(k, x, y);
    c.fillStyle = NAVY; c.font = "700 26px system-ui"; c.fillText(String(v).slice(0, 18), x, y + 32);
  });
  const url = publicUrl || "";
  if (url) {
    const qr = await QRCode.toDataURL(url, { width: 400, margin: 1, errorCorrectionLevel: "H", color: { dark: NAVY, light: "#ffffff" } });
    const qi = new Image(); await new Promise((res, rej) => { qi.onload = res; qi.onerror = rej; qi.src = qr; });
    c.fillStyle = "#fff"; rr(c, 270, 780, 220, 200, 16); c.fill(); c.strokeStyle = GOLD; c.lineWidth = 3; rr(c, 270, 780, 220, 200, 16); c.stroke();
    c.drawImage(qi, 292, 792, 176, 176);
    c.fillStyle = NAVY; c.font = "800 14px system-ui"; c.textAlign = "center"; c.fillText("SCAN IF FOUND", 380, 1000); c.textAlign = "left";
  }
  c.fillStyle = "#F1EADA"; rr(c, 58, 1010, W - 116, 70, 12); c.fill();
  c.fillStyle = NAVY; c.font = "600 16px ui-monospace, Menlo, monospace";
  const name = String(pet.name || "").toUpperCase().replace(/[^A-Z]/g, "<");
  const breed = String(pet.breed || pet.animal_type || "").toUpperCase().replace(/[^A-Z]/g, "<");
  c.fillText(`P<PPG${name}<<${breed}`.padEnd(42, "<").slice(0, 42), 74, 1038);
  c.fillText(`${String(pet.passport_no || "").replace(/[^A-Z0-9]/gi, "")}<${String(pet.animal_type || "").toUpperCase().slice(0, 3)}`.padEnd(42, "<").slice(0, 42), 74, 1064);
  c.restore();
  const a = document.createElement("a");
  a.download = `${(pet.name || "pet").replace(/[^a-z0-9]+/gi, "-")}-petpassgo-passport.png`;
  a.href = cv.toDataURL("image/png");
  a.click();
}

// Square PNG of the pet photo for the Wallet pass thumbnail (base64, no prefix).
export async function walletThumbBase64(size = 180) {
  const bmp = await bitmapFrom(passportPhotoSrc());
  if (!bmp) return "";
  const cv = document.createElement("canvas"); cv.width = size; cv.height = size;
  const c = cv.getContext("2d");
  cover(c, bmp, 0, 0, size, size);
  return cv.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
}
