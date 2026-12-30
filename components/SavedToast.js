"use client";

import { useEffect, useState } from "react";
import { tokens, font } from "../lib/theme";

export function pingSaved() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("ppg-saved"));
}

export default function SavedToast() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let timer;
    const show = () => {
      setOn(true);
      clearTimeout(timer);
      timer = setTimeout(() => setOn(false), 1800);
    };
    window.addEventListener("ppg-saved", show);
    return () => {
      window.removeEventListener("ppg-saved", show);
      clearTimeout(timer);
    };
  }, []);
  if (!on) return null;
  return (
    <div
      className="ppg-saved-toast ppg-no-print"
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 70,
        background: "#fff",
        color: tokens.green,
        border: `1.5px solid ${tokens.green}`,
        borderRadius: 999,
        padding: "8px 16px",
        fontFamily: font.body,
        fontWeight: 800,
        fontSize: 14,
        boxShadow: "0 8px 24px rgba(20,33,61,0.12)",
      }}
    >
      Saved
    </div>
  );
}
