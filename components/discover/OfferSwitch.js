"use client";
import { useEffect, useState } from "react";
import { watchOffer } from "../../lib/offerWatch";

async function askServer(signal) {
  const r = await fetch("/api/business-offer", { cache: "no-store", signal });
  if (!r.ok) throw new Error("offer check failed");
  return r.json();
}

// Is the founding offer open, as the SERVER says? null = not known yet. See lib/offerWatch.js for how long an answer lasts.
export function useOfferOpen(initial = null) {
  const [open, setOpen] = useState(initial ? initial.open === true : null);
  useEffect(() => {
    const w = watchOffer({ ask: askServer, onChange: setOpen, initial, steady: () => performance.now(), wall: () => Date.now() });
    const visible = () => { if (document.visibilityState === "visible") w.wake(); };
    const wake = () => w.wake();
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", wake); window.addEventListener("online", wake);
    return () => { w.stop(); document.removeEventListener("visibilitychange", visible); window.removeEventListener("pageshow", wake); window.removeEventListener("online", wake); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return open;
}

// The public page renders both versions of the plans on the server and this shows the right one, so a page left open past the close
// changes to the standard price by itself. Without JavaScript the server's own answer stays.
export default function OfferSwitch({ initial, during, after }) {
  return useOfferOpen(initial) ? during : after;
}
