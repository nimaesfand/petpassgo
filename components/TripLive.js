"use client";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import { supabase } from "../lib/supabaseClient";
import { tokens, font } from "../lib/theme";
import { todayPT, daysUntil } from "../lib/travelDates";
import { useTodayPT } from "../lib/useTodayPT";
import { findAirport } from "../lib/airports";
import { PET_RELIEF } from "../lib/petRelief";
import { AIRLINE_GUIDES } from "../lib/airlineGuides";
import { getSignedUrl, SignedImg } from "../lib/storage";
import { LiveFlightCard } from "./FlightLookup";
import { JOIN_CTA } from "../lib/cta";
import { cargoTempCopy, lastCheckedLabel } from "../lib/passCards";

// The pet this trip is explicitly linked to, for names and photos. A trip with no linked pet has NO pet here (null): it is never
// given the owner's first pet, even when they have only one. A slow answer for an earlier trip, or a failed read, never
// leaves another pet on screen.
export function useTripPet(trip) {
  const [pet, setPet] = useState(null);
  useEffect(() => {
    let live = true;
    setPet(null);
    if (!trip || !trip.pet_id) return () => { live = false; };
    (async () => {
      let data = null;
      try {
        ({ data } = await supabase.from("pets").select("id,name,photo_url,animal_type,breed,weight_lb,passport_no,carrier_length_in,carrier_width_in,carrier_height_in,date_of_birth,microchip_number,sex,color,handler_name").eq("id", trip.pet_id).limit(1));
      } catch { data = null; }
      if (live) setPet((data && data[0]) || null);
    })();
    return () => { live = false; };
  }, [trip?.id, trip?.pet_id]);
  return pet;
}

export function isTravelDay(trip) {
  return !!trip?.travel_date && trip.travel_date === todayPT();
}

function PetAvatar({ pet, size = 56 }) {
  return (
    <div className="rounded-full overflow-hidden flex items-center justify-center flex-shrink-0" style={{ width: size, height: size, background: tokens.gold, border: "3px solid #fff" }}>
      {pet?.photo_url ? (
        <SignedImg value={pet.photo_url} alt={pet.name} className="object-cover" style={{ width: "100%", height: "100%" }} />
      ) : (
        <span style={{ color: tokens.navy }}><Icon name="paw" size={Math.round(size * 0.5)} stroke={1.5} /></span>
      )}
    </div>
  );
}

export function TripCountdown({ trip, pet, done, total }) {
  const name = pet?.name || "Your pet";
  const today = useTodayPT();
  const days = trip.travel_date ? daysUntil(trip.travel_date, today) : null;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const [shown, setShown] = useState(0);
  useEffect(() => { const t = setTimeout(() => setShown(pct), 150); return () => clearTimeout(t); }, [pct]);
  let headline;
  if (days == null) headline = `${name}'s trip is being planned`;
  else if (days > 1) headline = `${name} flies in ${days} days`;
  else if (days === 1) headline = `${name} flies tomorrow!`;
  else if (days === 0) headline = `${name} flies today!`;
  else if (trip.return_date && trip.return_date >= today) headline = `${name} is away · back ${new Date(`${trip.return_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  else headline = total > 0 && done < total ? `${name}'s trip date has passed` : `${name}'s trip is done. Welcome home!`;
  const r = 26, c = 2 * Math.PI * r;
  return (
    <div className="rounded-2xl p-5 mb-4 flex items-center gap-4" style={{ background: "#fff", border: `1.5px solid ${tokens.gold}` }}>
      <PetAvatar pet={pet} />
      <div className="flex-1 min-w-0">
        <div style={{ fontFamily: font.display, fontSize: 21, fontWeight: 700, color: tokens.navy, lineHeight: 1.2 }}>{headline}</div>
        <div style={{ fontFamily: font.body, fontSize: 14.5, color: tokens.muted }} className="mt-1">
          {total > 0 ? (done === total ? "Travel Pass complete. Every step stays saved on this pass." : `${done} of ${total} steps done.`) : "Your checklist is below."}
        </div>
      </div>
      {total > 0 && (
        <svg width="64" height="64" viewBox="0 0 64 64" aria-label={`${pct}% ready`} className="flex-shrink-0">
          <circle cx="32" cy="32" r={r} fill="none" stroke={tokens.line} strokeWidth="6" />
          <circle cx="32" cy="32" r={r} fill="none" stroke={pct === 100 ? tokens.green : tokens.stamp} strokeWidth="6" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c - (c * shown) / 100} transform="rotate(-90 32 32)" style={{ transition: "stroke-dashoffset 900ms ease" }} />
          <text x="32" y="37" textAnchor="middle" style={{ fontFamily: font.body, fontWeight: 700, fontSize: 14, fill: tokens.navy }}>{pct}%</text>
        </svg>
      )}
    </div>
  );
}

export function PetReliefCard({ airportLabel, title }) {
  const a = findAirport(airportLabel);
  const data = a && PET_RELIEF[a.code];
  if (!data?.source || !data?.checked) return null;
  const groups = [["before", "Before security"], ["after", "After security"]];
  return (
    <details className="rounded-xl p-5 mb-4" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
      <summary style={{ fontFamily: font.body, fontWeight: 700, fontSize: 16, color: tokens.navy, cursor: "pointer" }}>{title || "Pet relief areas"} at {a.code}</summary>
      {groups.map(([k, label]) => {
        const rows = data.areas.filter((x) => x.where === k);
        if (!rows.length) return null;
        return (
          <div key={k} className="mt-3">
            <div style={{ fontFamily: font.body, fontSize: 14, fontWeight: 800, letterSpacing: "0.04em", color: tokens.stamp }} className="mb-1">{label}</div>
            <ul className="space-y-1">
              {rows.map((x, i) => (
                <li key={i} style={{ fontFamily: font.body, fontSize: 14.5, color: tokens.ink }}><b>{x.terminal}:</b> {x.spot}</li>
              ))}
            </ul>
          </div>
        );
      })}
      <a href={data.source} target="_blank" rel="noopener noreferrer" className="inline-block mt-3 py-2" style={{ fontFamily: font.body, color: tokens.primary, fontWeight: 700, fontSize: 16, textDecoration: "underline" }}>{data.linkText || `Open ${a.code} animal relief areas`}</a>
      {data.checked ? <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.muted }} className="mt-1">{lastCheckedLabel(data.checked)}</div> : null}
    </details>
  );
}

// Members-only community pulse for the trip's airline.
export function CommunityPulse({ trip, isMember }) {
  const guide = AIRLINE_GUIDES.find((g) => g.name === trip.airline);
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!guide || !isMember) return;
    (async () => {
      const since = new Date(Date.now() - 7 * 864e5).toISOString();
      const { count } = await supabase.from("community_posts").select("id", { count: "exact", head: true }).eq("board", guide.slug).is("parent_id", null).gte("created_at", since);
      const { data } = await supabase.from("community_posts").select("title,body,author_name,created_at").eq("board", guide.slug).is("parent_id", null).eq("post_type", "tip").order("created_at", { ascending: false }).limit(1);
      setState({ count: count || 0, newest: data?.[0] || null });
    })();
  }, [guide?.slug, isMember]);
  if (!guide) return null;
  if (!isMember) {
    return (
      <div className="rounded-xl p-5 mb-4" style={{ background: tokens.sky, border: `1px solid ${tokens.line}` }}>
        <p style={{ fontFamily: font.body, fontSize: 16, color: tokens.ink }} className="mb-3">Pet Vault members can read and post on the {guide.name} board.</p>
        <a href="/join" className="inline-block rounded-full px-5 py-2.5" style={{ background: tokens.navy, color: "#fff", fontFamily: font.body, fontWeight: 700, fontSize: 16, textDecoration: "none" }}>{JOIN_CTA}</a>
      </div>
    );
  }
  if (!state) return null;
  const n = state.count;
  return (
    <div className="rounded-xl p-5 mb-4" style={{ background: tokens.sky, border: `1px solid ${tokens.line}` }}>
      <div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 16, color: tokens.navy }}>
        {n === 0 ? `Be the first to share a tip about ${guide.name} this week` : `${n} traveler${n === 1 ? "" : "s"} posted about ${guide.name} this week`}
      </div>
      {state.newest && (
        <blockquote className="mt-2 rounded-lg p-3" style={{ background: "#fff", fontFamily: font.body, fontSize: 15, color: tokens.ink }}>
          {state.newest.title && <b>{state.newest.title}. </b>}{String(state.newest.body || "").slice(0, 220)}
          <div style={{ fontSize: 14, color: tokens.muted }} className="mt-1">— {state.newest.author_name || "A member"}</div>
        </blockquote>
      )}
      <a href={`/community/${guide.slug}`} className="inline-block mt-3 rounded-full px-5 py-2" style={{ background: tokens.navy, color: "#fff", fontFamily: font.body, fontWeight: 600, fontSize: 15, textDecoration: "none" }}>Open the {guide.name} board</a>
    </div>
  );
}

export function DayOfMode({ trip, pet, actionItems = [], onShowFull }) {
  const name = pet?.name || "your pet";
  const [docs, setDocs] = useState([]);
  useEffect(() => {
    (async () => {
      let q = supabase.from("documents").select("id,document_type,file_url,pet_id,trip_id");
      q = pet?.id ? q.or(`pet_id.eq.${pet.id},trip_id.eq.${trip.id}`) : q.eq("trip_id", trip.id);
      const { data } = await q;
      setDocs(data || []);
    })();
  }, [trip.id, pet?.id]);
  async function openDoc(d) {
    const u = await getSignedUrl(d.file_url);
    if (u) window.open(u, "_blank", "noopener");
  }
  const origin = findAirport(trip.origin);
  const steps = [
    `Give ${name} a last walk and a small, early meal`,
    "Head to the airport early. Many airlines require pets to be checked in at the counter, so leave extra time",
    origin && PET_RELIEF[origin.code] ? `Use a pet relief area before security (see below)` : "Find a pet relief area before security if your airport has one",
    `At security, carry ${name} through the scanner while the carrier goes through the X-ray`,
    `Keep ${name}'s documents open on your phone (below)`,
  ];
  return (
    <div className="mb-4">
      <div className="rounded-2xl p-6 mb-4 text-center" style={{ background: tokens.navy, color: "#fff" }}>
        <div className="flex justify-center mb-3"><PetAvatar pet={pet} size={72} /></div>
        <div style={{ fontFamily: font.mono, fontSize: 12, color: tokens.gold, letterSpacing: "0.12em" }}>TRAVEL DAY</div>
        <div style={{ fontFamily: font.display, fontSize: 26, fontWeight: 700 }} className="mt-1">Today's the day, {name}!</div>
        <div style={{ fontFamily: font.body, fontSize: 15, opacity: 0.8 }} className="mt-1">{trip.airline} · {trip.origin} → {trip.destination}</div>
      </div>
      <div className="rounded-xl p-5 mb-4" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
        <div style={{ fontFamily: font.display, fontSize: 19, fontWeight: 700, color: tokens.navy }} className="mb-2">What to do right now</div>
        <ol className="space-y-2">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3" style={{ fontFamily: font.body, fontSize: 15.5, color: tokens.ink }}>
              <span className="rounded-full flex items-center justify-center flex-shrink-0" style={{ width: 26, height: 26, background: tokens.gold, color: tokens.navy, fontWeight: 700, fontSize: 13 }}>{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        {actionItems.length > 0 && (
          <div className="mt-4 rounded-lg p-3" style={{ background: "#FFF9EC", fontFamily: font.body, fontSize: 14.5 }}>
            Still open on your checklist: {actionItems.slice(0, 3).map((r) => r.title).join(" · ")}{actionItems.length > 3 ? ` +${actionItems.length - 3} more` : ""}
          </div>
        )}
      </div>
      <div className="rounded-xl p-5 mb-4" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
        <div style={{ fontFamily: font.display, fontSize: 19, fontWeight: 700, color: tokens.navy }} className="mb-2">{pet?.name ? `${pet.name}'s documents` : "Documents"}, ready to show</div>
        {docs.length === 0 ? (
          <div style={{ fontFamily: font.body, fontSize: 14.5, color: tokens.muted }}>No documents uploaded yet. Add them under Pet Profile so they're one tap away.</div>
        ) : (
          <div className="grid gap-2">
            {docs.map((d) => (
              <button key={d.id} onClick={() => openDoc(d)} className="w-full text-left rounded-xl px-4 py-3.5 flex items-center justify-between" style={{ background: tokens.sky, fontFamily: font.body, fontSize: 16, fontWeight: 600, color: tokens.navy }}>
                <span><Icon name="file" size={16} /> {d.document_type || "Document"}</span><span>Open →</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <LiveFlightCard trip={trip} />
      {pet?.id && (
        <div className="rounded-xl p-5 mb-4 flex flex-wrap items-center justify-between gap-3" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
          <div>
            <div style={{ fontFamily: font.display, fontSize: 19, fontWeight: 700, color: tokens.navy }}>{name}’s Pet ID, one tap away</div>
            <div style={{ fontFamily: font.body, fontSize: 14, color: tokens.muted }}>The page a finder (or gate agent) sees — QR, message button, shared details.</div>
          </div>
          <a href={`/id/${pet.id}`} target="_blank" rel="noopener noreferrer" className="rounded-full px-5 py-2.5" style={{ background: tokens.navy, color: "#fff", fontFamily: font.body, fontWeight: 600, fontSize: 14.5, textDecoration: "none" }}>Open Pet ID →</a>
        </div>
      )}
      <TripExtras trip={trip} pet={pet} />
      <div id="pet-relief">
        <PetReliefCard airportLabel={trip.origin} title="Pet relief areas" />
        <PetReliefCard airportLabel={trip.destination} title="When you land: pet relief" />
      </div>
      <button onClick={onShowFull} className="w-full rounded-full py-3" style={{ background: "#fff", border: `2px solid ${tokens.navy}`, color: tokens.navy, fontFamily: font.body, fontWeight: 600 }}>Show my full checklist</button>
    </div>
  );
}

const WX_ICON = { clearsky: "sun", fair: "cloudSun", partlycloudy: "cloudSun", cloudy: "cloud", fog: "fog" };
const WX_WORD = { clearsky: "Clear", fair: "Fair", partlycloudy: "Partly cloudy", cloudy: "Cloudy", fog: "Fog" };
export function wxIcon(sym = "") {
  if (WX_ICON[sym]) return WX_ICON[sym];
  if (/thunder/.test(sym)) return "storm";
  if (/snow|sleet/.test(sym)) return "snow";
  if (/rain|showers/.test(sym)) return "rain";
  return "thermometer";
}
export function wxWord(sym = "") {
  if (WX_WORD[sym]) return WX_WORD[sym];
  if (/thunder/.test(sym)) return "Thunderstorms";
  if (/snow|sleet/.test(sym)) return "Snow";
  if (/rain|showers/.test(sym)) return "Rain";
  return "Weather";
}
export function precipLine(mm) {
  if (mm == null) return null;
  if (mm < 0.2) return "No rain in this forecast";
  const inches = Math.round((mm / 25.4) * 100) / 100;
  return `About ${inches} in of rain`;
}
const SPOT_LABEL = { emergency_vet: "Emergency vet", vet: "Vet", dog_park: "Dog park", pet_store: "Pet store" };

export function WeatherTile({ label, end }) {
  const w = end?.weather;
  const rain = w?.status === "ok" ? precipLine(w.precipMm) : null;
  return (
    <div className="rounded-xl p-4 flex-1 min-w-[160px]" style={{ background: tokens.sky }}>
      <div style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, color: tokens.muted }}>{label} · {end?.code}</div>
      {w?.status === "ok" ? (
        <>
          <div className="flex items-center gap-2 mt-1">
            <span style={{ color: tokens.navy }}><Icon name={wxIcon(w.symbol)} size={28} stroke={1.5} /></span>
            <div>
              <div style={{ fontFamily: font.display, fontSize: 28, fontWeight: 700, color: tokens.navy, lineHeight: 1 }}>{w.tempF ?? w.highF}°</div>
              <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink }}>{wxWord(w.symbol)}</div>
            </div>
          </div>
          <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink }} className="mt-2">High {w.highF}° · Low {w.lowF}°</div>
          {w.windMph != null && <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink }}>Wind {w.windMph} mph</div>}
          {rain && <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink }}>{rain}</div>}
        </>
      ) : (
        <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.muted }} className="mt-1">{w?.status === "later" ? "The forecast shows up closer to your trip, about 9 days out." : "Weather isn’t available right now."}</div>
      )}
      <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink }} className="mt-1">{end?.city}</div>
    </div>
  );
}

function spotMapHref(s) {
  const apple = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent || "");
  if (apple) return `https://maps.apple.com/?q=${encodeURIComponent(s.name)}${s.lat != null ? `&ll=${s.lat},${s.lon}` : ""}`;
  return s.map; // Google Maps universal URL built server-side
}

// Travel Pass trips are cabin pets. Cargo numbers stay behind one disclosure so a cabin trip doesn't open with a cargo warning.
export function CargoTempCheck({ x, trip, name }) {
  const airline = x.airline || trip.airline || "Your airline";
  const copy = cargoTempCopy({ policy: x.cargoPolicy, airline, name });
  return (
    <div className="mt-3 rounded-lg p-3" style={{ background: tokens.sky }}>
      <div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 15, color: tokens.navy }}>Cargo temperature check</div>
      <div style={{ fontFamily: font.body, fontSize: 14.5, color: tokens.ink, marginTop: 4, lineHeight: 1.45 }}>{copy.lead}</div>
      {copy.sourceUrl ? (
        <details className="mt-2">
          <summary style={{ fontFamily: font.body, fontWeight: 700, fontSize: 14, color: tokens.navy, cursor: "pointer" }}>Cargo limits</summary>
          <p style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink, marginTop: 6, lineHeight: 1.45 }}>{copy.detail}</p>
          <a href={copy.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-block py-2" style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, color: tokens.primary, textDecoration: "underline" }}>
            Official source{copy.lastChecked ? ` · ${copy.lastChecked}` : ""}
          </a>
        </details>
      ) : (
        <p style={{ fontFamily: font.body, fontSize: 15, color: tokens.ink, margin: "6px 0 0", lineHeight: 1.4 }}>{copy.detail}</p>
      )}
    </div>
  );
}

export function useTripExtras(tripId) {
  const [weather, setWeather] = useState(null);
  const [spots, setSpots] = useState(null);
  const [originSpots, setOriginSpots] = useState(null);
  useEffect(() => {
    if (!tripId) return;
    let gone = false;
    const slow = setTimeout(() => { if (!gone) setWeather((cur) => cur || { failed: true }); }, 12000);
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const h = { headers: { "x-sb-token": s?.session?.access_token || "" } };
      const weatherP = fetch(`/api/trip-extras?trip_id=${tripId}`, { ...h, signal: AbortSignal.timeout(10000) }).catch(() => null);
      const spotsP = fetch(`/api/trip-extras?trip_id=${tripId}&part=spots`, { ...h, signal: AbortSignal.timeout(20000) }).catch(() => null);
      const r = await weatherP;
      if (gone) return;
      setWeather(r && r.ok ? await r.json().catch(() => ({ failed: true })) : { failed: true });
      const r2 = await spotsP;
      if (gone) return;
      const j2 = r2 && r2.ok ? await r2.json().catch(() => null) : null;
      setSpots(j2?.spots || []);
      setOriginSpots(j2?.originSpots || []);
    })();
    return () => { gone = true; clearTimeout(slow); };
  }, [tripId]);
  return { weather, spots, originSpots };
}

function spotMatches(s, filter) {
  return filter === "all" || s.type === filter || (filter === "vet" && s.type === "emergency_vet");
}

function SpotList({ title, spots, empty }) {
  if (!spots) return null;
  return (
    <div className="mt-4">
      <div style={{ fontFamily: font.body, fontWeight: 700, fontSize: 16, color: tokens.navy }} className="mb-1">{title}</div>
      {spots.length === 0 ? (
        <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.muted }}>{empty}</div>
      ) : (
        <ul className="divide-y" style={{ borderColor: tokens.line }}>
          {spots.map((s) => (
            <li key={`${s.name}-${s.lat}-${s.lon}`} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div style={{ fontFamily: font.body, fontSize: 16, fontWeight: 700, color: tokens.navy }} className="truncate">{s.name}</div>
                <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.muted }}>{SPOT_LABEL[s.type]}</div>
              </div>
              <a href={spotMapHref(s)} target="_blank" rel="noopener noreferrer" className="rounded-full px-3 py-2 flex-shrink-0" style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, background: tokens.sky, color: tokens.navy, textDecoration: "none", minHeight: 44 }}>Map</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TripExtras({ trip, pet, pack, showSpots = true, showWeather = true }) {
  const fetched = useTripExtras(pack ? null : trip?.id);
  const x = pack ? pack.weather : fetched.weather;
  const spotsData = pack ? pack.spots : fetched.spots;
  const originSpots = pack ? pack.originSpots : fetched.originSpots;
  const [filter, setFilter] = useState("all");
  const weatherMissing = !x || x.failed || (!x.origin && !x.destination);
  const temps = [x?.origin?.weather, x?.destination?.weather].filter((w) => w?.status === "ok");
  const hot = temps.some((w) => w.highF >= 85), cold = temps.some((w) => w.lowF <= 45);
  const name = pet?.name || "your pet";
  const arrival = (spotsData || []).filter((s) => spotMatches(s, filter));
  const depart = (originSpots || []).filter((s) => spotMatches(s, filter));
  const arriveLabel = x?.destination?.city || x?.destination?.code || "arrival";
  const departLabel = x?.origin?.city || x?.origin?.code || "departure";
  return (
    <>
      {showWeather && !x && <div className="rounded-xl p-5 mb-4" style={{ background: "#fff", border: `1px solid ${tokens.line}`, fontFamily: font.body, fontSize: 16, color: tokens.ink }}>Checking the weather…</div>}
      {showWeather && x && weatherMissing && <div className="rounded-xl p-5 mb-4" style={{ background: "#fff", border: `1px solid ${tokens.line}`, fontFamily: font.body, fontSize: 16, color: tokens.ink }}>Weather isn’t available right now. Pet relief areas are listed when we have them from the airport’s site.</div>}
      {showWeather && x && !weatherMissing && (
      <div className="rounded-xl p-5 mb-4" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
        <div style={{ fontFamily: font.display, fontSize: 19, fontWeight: 700, color: tokens.navy }} className="mb-3">Weather on travel day</div>
        <div className="flex gap-3 flex-wrap">
          {x.origin && <WeatherTile label="Depart" end={x.origin} />}
          {x.destination && <WeatherTile label="Arrive" end={x.destination} />}
        </div>
        {(hot || cold) && (
          <div className="mt-3 rounded-lg p-3" style={{ background: "#FFF9EC", fontFamily: font.body, fontSize: 15, lineHeight: 1.45, color: tokens.ink }}>
            {hot ? `It could be warm. Keep ${name} cool and hydrated, and never leave a pet in a parked car. ` : ""}
            {cold ? `It could be chilly. A blanket in the carrier can help ${name}. ` : ""}
          </div>
        )}
        <CargoTempCheck x={x} trip={trip} name={name} />
        <div style={{ fontFamily: font.body, fontSize: 14, color: tokens.muted }} className="mt-3">
          Weather © <a href="https://www.met.no/en" target="_blank" rel="noopener noreferrer" style={{ color: tokens.primary }}>MET Norway</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" style={{ color: tokens.primary }}>CC BY 4.0</a>).
        </div>
      </div>
      )}
      {showSpots && spotsData === null && (
        <div className="rounded-xl p-5 mb-4" style={{ background: "#fff", border: `1px solid ${tokens.line}`, fontFamily: font.body, fontSize: 16, color: tokens.ink }}>Finding vets and pet stores near {arriveLabel} and {departLabel}…</div>
      )}
      {showSpots && spotsData !== null && (
        <div className="rounded-xl p-5 mb-4" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
          <div style={{ fontFamily: font.display, fontSize: 19, fontWeight: 700, color: tokens.navy }} className="mb-1">Vets and pet stores</div>
          <div style={{ fontFamily: font.body, fontSize: 15, color: tokens.muted }} className="mb-3">From public map data, near where you land and where you leave. For {name}.</div>
          <div className="ppg-hscroll flex gap-2 mb-1">
            {[["all", "All"], ["vet", "Vets"], ["pet_store", "Pet stores"], ["dog_park", "Dog parks"]].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setFilter(k)} className="rounded-full px-4 py-2 flex-shrink-0" style={{ fontFamily: font.body, fontSize: 15, fontWeight: 700, background: filter === k ? tokens.navy : tokens.sky, color: filter === k ? "#fff" : tokens.navy, border: "none", cursor: "pointer", minHeight: 44 }}>{l}</button>
            ))}
          </div>
          <SpotList title={`Near arrival · ${arriveLabel}`} spots={arrival} empty="Nothing found near arrival right now." />
          {originSpots !== null && <SpotList title={`Near departure · ${departLabel}`} spots={depart} empty="Nothing found near departure right now." />}
          <div style={{ fontFamily: font.body, fontSize: 14, color: tokens.muted }} className="mt-3">
            © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" style={{ color: tokens.primary }}>OpenStreetMap contributors</a>
          </div>
        </div>
      )}
    </>
  );
}
