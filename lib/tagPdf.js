import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

// Print-ready QR tag sheet (US Letter). The QR is drawn as vector squares, so it
// prints sharp at any size. Common collar-tag shapes, at real size.
const PT = 72; // points per inch
const NAVY = rgb(20 / 255, 33 / 255, 61 / 255);
const GOLD = rgb(242 / 255, 184 / 255, 75 / 255);
const LINE = rgb(0.72, 0.75, 0.8);
const INK = rgb(0.2, 0.24, 0.3);

export const TAG_SIZES = [
  { shape: "circle", w: 1.5, h: 1.5, label: "Circle" },
  { shape: "circle", w: 1.5, h: 1.5, label: "Circle" },
  { shape: "square", w: 1.5, h: 1.5, label: "Square" },
  { shape: "square", w: 1.5, h: 1.5, label: "Square" },
  { shape: "bone", w: 1.85, h: 1.15, label: "Bone" },
  { shape: "bone", w: 1.85, h: 1.15, label: "Bone" },
  { shape: "rect", w: 1.85, h: 1.15, label: "Rectangle" },
  { shape: "rect", w: 1.85, h: 1.15, label: "Rectangle" },
];

function drawQr(page, modules, x, y, side) {
  const n = modules.size;
  const cell = side / n;
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!modules.get(r, c)) { c++; continue; }
      let end = c;
      while (end + 1 < n && modules.get(r, end + 1)) end++;
      // Slight overlap avoids hairline gaps between squares in some viewers.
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
  // Quiet zone of 1 module around the code.
  const withQuiet = { size: qr.size + 2, get: (r, c) => r >= 1 && c >= 1 && r <= qr.size && c <= qr.size && qr.get(r - 1, c - 1) };
  const name = String(petName || "").toUpperCase().slice(0, 14);

  const left = 0.6 * PT;
  let top = 11 * PT - 0.6 * PT;
  page.drawText(`${petName || "Your pet"}'s QR tags`, { x: left, y: top - 20, size: 20, font: bold, color: NAVY });
  page.drawText("Print at 100% (Actual size), not \"Fit to page\". Cut along the dashed lines.", { x: left, y: top - 40, size: 10.5, font: reg, color: INK });
  page.drawText("Each code opens your pet's page and lets a finder message you.", { x: left, y: top - 55, size: 10.5, font: reg, color: INK });
  top -= 80;

  page.drawText("Two circles, two squares, two bones, two rectangles.", { x: left, y: top - 12, size: 10, font: bold, color: INK });
  top -= 22;
  const gap = 0.18 * PT;
  let x = left;
  let rowH = 0;
  for (const t of TAG_SIZES) {
    const w = t.w * PT;
    const h = t.h * PT;
    if (x + w > 8.5 * PT - left) { x = left; top -= rowH + gap; rowH = 0; }
    const cx = x + w / 2;
    const cy = top - h / 2;
    if (t.shape === "circle") page.drawCircle({ x: cx, y: cy, size: w / 2, borderColor: LINE, borderWidth: 0.6, borderDashArray: [3, 2], color: rgb(1, 1, 1) });
    else page.drawRectangle({ x, y: top - h, width: w, height: h, borderColor: LINE, borderWidth: 0.6, borderDashArray: [3, 2], color: rgb(1, 1, 1) });
    const side = Math.min(w, h) * 0.58;
    drawQr(page, withQuiet, cx - side / 2, cy - side / 2 + 2, side);
    centerText(page, bold, "SCAN ME", 6, cx, cy + side / 2 + 6, NAVY);
    if (name) centerText(page, bold, name, 6, cx, cy - side / 2 - 8, NAVY);
    x += w + gap;
    rowH = Math.max(rowH, h);
  }

  // Footer tips and a small brand mark.
  page.drawRectangle({ x: left, y: 0.62 * PT, width: 14, height: 14, color: NAVY });
  page.drawText("Go", { x: left + 2.2, y: 0.62 * PT + 3.8, size: 7, font: bold, color: GOLD });
  page.drawText("Tip: print on sticker paper or cardstock, then cover with a clear epoxy dome sticker to keep it waterproof.", { x: left + 22, y: 0.62 * PT + 4, size: 9, font: reg, color: INK });
  return pdf.save();
}
