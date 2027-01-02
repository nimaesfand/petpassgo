"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import Logo from "../components/Logo";
import { SITE_URL } from "./site";

export const PUBLIC_ID_BASE = `${SITE_URL}/id/`;

export default function PetQr({ petId, size = 64, color = "#14213D", publicKey, preview = false }) {
  const key = publicKey || petId;
  const [svg, setSvg] = useState("");
  useEffect(() => {
    if (!key || preview) return;
    QRCode.toString(`${PUBLIC_ID_BASE}${key}`, {
      type: "svg",
      margin: 1,
      errorCorrectionLevel: "H",
      color: { dark: color, light: "#ffffff" },
    }).then(setSvg);
  }, [key, color, preview]);
  if (preview) return <div role="img" aria-label="The collar code goes here" className="flex-shrink-0 flex items-center justify-center text-center" style={{ width: size, height: size, border: "2px dashed #9AA6B8", borderRadius: 10, color: "#4B5565", fontSize: 13, fontWeight: 700, lineHeight: 1.3, padding: 10 }}>Your pet&apos;s own code goes here</div>;
  const badge = Math.max(18, Math.round(size * 0.22));
  return (
    <a href={`/id/${key}`} target="_blank" rel="noopener noreferrer" title="Open public Pet ID" className="flex-shrink-0" style={{ position: "relative", display: "inline-block", width: size, height: size }}>
      <div style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />
      <span aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", width: badge, height: badge, transform: "translate(-50%, -50%)", borderRadius: Math.round(badge * 0.28), background: "#fff", padding: 2, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Logo size={badge - 4} />
      </span>
    </a>
  );
}
