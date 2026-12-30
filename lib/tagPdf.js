import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

// Print-ready QR tag sheet (US Letter). The QR is drawn as vector squares, so it
// prints sharp at any size. Common collar-tag shapes, at real store sizes.
const PT = 72; // points per inch
const NAVY = rgb(20 / 255, 33 / 255, 61 / 255);
const GOLD = rgb(242 / 255, 184 / 255, 75 / 255);
const LINE = rgb(0.72, 0.75, 0.8);
const INK = rgb(0.2, 0.24, 0.3);

export const TAG_SIZES = [
  { shape: "circle", w: 1.25, h: 1.25, label: "Circle · 1.25 in" },
  { shape: "circle", w: 1.25, h: 1.25, label: "Circle · 1.25 in" },
  { shape: "square", w: 1.25, h: 1.25, label: "Square · 1.25 in" },
  { shape: "square", w: 1.25, h: 1.25, label: "Square · 1.25 in" },
  { shape: "bone", w: 1.97, h: 1.1, label: "Bone · 1.97 × 1.10 in" },
  { shape: "bone", w: 1.97, h: 1.1, label: "Bone · 1.97 × 1.10 in" },
  { shape: "rect", w: 2, h: 1.1, label: "Rectangle · 2.00 × 1.10 in" },
  { shape: "rect", w: 2, h: 1.1, label: "Rectangle · 2.00 × 1.10 in" },
];

const BONE = "M38 10c-16 0-28 16-28 32 0 10 5 18 12 24-7 6-12 14-12 24 0 16 12 32 28 32 12 0 20-8 26-16h72c6 8 14 16 26 16 16 0 28-16 28-32 0-10-5-18-12-24 7-6 12-14 12-24 0-16-12-32-28-32-12 0-20 8-26 16H64c-6-8-14-16-26-16z";

function drawQr(page, modules, x, y, side) {
  const n = modules.size;
  const cell = side / n;
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!modules.get(r, c)) { c++; continue; }
      let end = c;
      while (end + 1 < n && modules.get(r, end + 1)) end++;
      page.drawRectangle({ x: x + c * cell, y: y + side - (r + 1) * cell, width: (end - c + 1) * cell + 0.05, height: cell + 0.05, color: NAVY });
      c = end + 1;
    }
  }
}

function centerText(page, font, text, size, cx, y, color = NAVY) {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: cx - w / 2, y, size, font, color });
}

export async function buildTagPdf({ url, petName }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${petName || "Pet"} QR tags`);
  pdf.setCreator("PetPassGo");
  const page = pdf.addPage([8.5 * PT, 11 * PT]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const qr = QRCode.create(url, { errorCorrectionLevel: "Q" }).modules;
  const withQuiet = { size: qr.size + 2, get: (r, c) => r >= 1 && c >= 1 && r <= qr.size && c <= qr.size && qr.get(r - 1, c - 1) };
  const name = String(petName || "").toUpperCase().slice(0, 14);

  const left = 0.5 * PT;
  let top = 11 * PT - 0.55 * PT;
  page.drawText(`${petName || "Your pet"}'s QR tags`, { x: left, y: top - 20, size: 20, font: bold, color: NAVY });
  page.drawText("Print at 100% (Actual size), not \"Fit to page\". Cut along the dashed lines.", { x: left, y: top - 40, size: 10.5, font: reg, color: INK });
  page.drawText("Use waterproof sticker paper, or a clear tag holder. Regular paper and tape will not last.", { x: left, y: top - 55, size: 10.5, font: reg, color: INK });
  top -= 78;

  page.drawText("Two circles, two squares, two bones, two rectangles. Sizes match common store tags.", { x: left, y: top - 12, size: 10, font: bold, color: INK });
  top -= 28;
  const gapX = 0.18 * PT;
  const gapY = 0.34 * PT;
  const rows = [TAG_SIZES.slice(0, 4), TAG_SIZES.slice(4, 6), TAG_SIZES.slice(6, 8)];
  for (const row of rows) {
    let x = left;
    let rowH = 0;
    for (const t of row) {
      const w = t.w * PT;
      const h = t.h * PT;
      const cx = x + w / 2;
      const cy = top - h / 2;
      if (t.shape === "circle") page.drawCircle({ x: cx, y: cy, size: w / 2, borderColor: LINE, borderWidth: 0.6, borderDashArray: [3, 2], color: rgb(1, 1, 1) });
      else if (t.shape === "bone") {
        const scale = Math.min(w / 200, h / 120);
        const drawW = 200 * scale;
        const drawH = 120 * scale;
        page.drawSvgPath(BONE, { x: x + (w - drawW) / 2, y: top - (h - drawH) / 2, scale, borderColor: LINE, borderWidth: 0.8, borderDashArray: [3, 2], color: rgb(1, 1, 1) });
      } else page.drawRectangle({ x, y: top - h, width: w, height: h, borderColor: LINE, borderWidth: 0.6, borderDashArray: [3, 2], color: rgb(1, 1, 1) });
      const side = Math.min(w, h) * (t.shape === "bone" || t.shape === "rect" ? 0.48 : 0.5);
      drawQr(page, withQuiet, cx - side / 2, cy - side / 2 + 1, side);
      centerText(page, bold, "SCAN ME", 5.5, cx, cy + side / 2 + 5, NAVY);
      if (name) centerText(page, bold, name, 5.5, cx, cy - side / 2 - 8, NAVY);
      centerText(page, reg, t.label, 7, cx, top - h - 11, INK);
      x += w + gapX;
      rowH = Math.max(rowH, h);
    }
    top -= rowH + gapY + 12;
  }

  page.drawRectangle({ x: left, y: 0.62 * PT, width: 14, height: 14, color: NAVY });
  page.drawText("Go", { x: left + 2.2, y: 0.62 * PT + 3.8, size: 7, font: bold, color: GOLD });
  page.drawText("Tip: waterproof sticker paper, or a clear tag holder. Regular paper and tape are not enough.", { x: left + 22, y: 0.62 * PT + 4, size: 9, font: reg, color: INK });
  return pdf.save();
}
