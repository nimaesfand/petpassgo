import { NextResponse } from "next/server";
import { serviceClient, emailPetOwner } from "../../../../lib/serverEmail";
import { SITE_URL } from "../../../../lib/site";
import { allowRequest, clientIp } from "../../../../lib/rateLimit";
import { hashToken } from "../../../../lib/ppgSign";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CHANGED = "The owner changed a record after you opened this page. Nothing was saved. Please check the records again.";
const SHOWN = ["kind", "name", "date_given", "expires_on", "clinic"];
const same = (a, b) => SHOWN.every((k) => (a?.[k] ?? null) === (b?.[k] ?? null));
const clip = (v, n) => String(v || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

async function load(sb, token) {
  const { data: v, error } = await sb.from("vet_verifications").select("*").eq("token_hash", hashToken(token)).maybeSingle();
  if (error) console.error("vet_verify_load", error.code, error.message);
  if (!v) return { error: "This link isn't valid.", status: 404 };
  if (v.used_at) return { error: "These records were already confirmed. Thank you!", status: 410 };
  if (new Date(v.expires_at) < new Date()) return { error: "This link has expired. The owner can send a new one.", status: 410 };
  // The request is for one owner's pet. If the pet is gone or belongs to someone else now, there is nothing to confirm, and only that
  // owner's own records for that pet are ever shown or written.
  const { data: pet, error: petError } = await sb.from("pets").select("user_id,name,animal_type,breed,sex,color,date_of_birth,microchip_number,handler_name").eq("id", v.pet_id).maybeSingle();
  if (petError) return { error: "We couldn't open this. Please try again.", status: 503 };
  if (!pet || !v.user_id || pet.user_id !== v.user_id) return { error: "This pet's profile was removed.", status: 404 };
  return { v, pet };
}

// GET: what the vet sees. POST: the vet confirms some or all records.
export async function GET(req) {
  const token = new URL(req.url).searchParams.get("token") || "";
  const sb = serviceClient();
  const r = await load(sb, token);
  if (r.error) return NextResponse.json({ error: r.error }, { status: r.status });
  const { pet } = r;
  const { data: records } = await sb.from("pet_health_records").select("id,kind,name,date_given,expires_on,clinic").eq("pet_id", r.v.pet_id).eq("user_id", r.v.user_id).in("kind", ["vaccine", "medication"]).order("expires_on", { ascending: true, nullsFirst: false });
  const chip = String(pet.microchip_number || "").replace(/[^0-9A-Za-z]/g, "");
  return NextResponse.json({
    pet: { name: pet.name, species: pet.animal_type, breed: pet.breed, sex: pet.sex, color: pet.color, born: pet.date_of_birth, chipLast4: chip ? chip.slice(-4) : "", owner: pet.handler_name },
    records: records || [],
  });
}

export async function POST(req) {
  const sb = serviceClient();
  if (!(await allowRequest(sb, `vet_confirm:${clientIp(req)}`, 20, 3600))) return NextResponse.json({ error: "Too many tries. Try again later." }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  const r = await load(sb, String(body.token || ""));
  if (r.error) return NextResponse.json({ error: r.error }, { status: r.status });
  const vetName = clip(body.vet_name, 80);
  const clinic = clip(body.clinic, 120);
  const license = clip(body.license, 40);
  if (!vetName || !clinic) return NextResponse.json({ error: "Add your name and clinic." }, { status: 400 });
  if (body.attest !== true) return NextResponse.json({ error: "Please confirm the statement." }, { status: 400 });
  // The clinic confirms what its page showed, so the page sends that along. One opened before this was added doesn't, and has to look again.
  const isId = (x) => /^[0-9a-f-]{36}$/i.test(String(x)), seen = new Map((Array.isArray(body.seen) ? body.seen : []).filter((x) => x && isId(x.id)).slice(0, 200).map((x) => [x.id, x]));
  const asked = Array.isArray(body.record_ids) ? [...new Set(body.record_ids.filter(isId))].slice(0, 50) : [], ids = asked.filter((x) => seen.has(x)), changed = () => NextResponse.json({ error: CHANGED, changed: true }, { status: 409 });
  if (!seen.size || (asked.length && !ids.length)) return changed();
  const { data: have, error: readErr } = await sb.from("pet_health_records").select("id,kind,name,date_given,expires_on,clinic").eq("pet_id", r.v.pet_id).eq("user_id", r.v.user_id).in("id", [...seen.keys()]);
  if (readErr) return NextResponse.json({ error: "We couldn't save this, and nothing was changed. Please try again." }, { status: 503 });
  if (ids.some((x) => !same(have.find((h) => h.id === x), seen.get(x)))) return changed();
  const now = new Date().toISOString(), proof = { verified_at: now, verified_source: "vet", verified_by_name: vetName, verified_by_clinic: clinic, verified_by_license: license || null };
  // Each record is saved only while it still reads exactly as the clinic saw it; the database compares and writes in one step. An owner who
  // edits it later takes the confirmation off again (the database's own rule). Before PROPOSED_005 the records are saved one by one: one that
  // changes in this very moment is left out, and the clinic is asked to look again at what is left. The link stays usable then.
  const done = [];
  for (const x of ids) {
    let q = sb.from("pet_health_records").update(proof).eq("pet_id", r.v.pet_id).eq("user_id", r.v.user_id).eq("id", x);
    for (const k of SHOWN) { const v = seen.get(x)[k] ?? null; q = v === null ? q.is(k, null) : q.eq(k, v); }
    const { data: saved, error } = await q.select("id");
    if (error || !Array.isArray(saved)) return NextResponse.json({ error: "We couldn't save everything. Please try again." }, { status: 503 });
    if (!saved.length) return NextResponse.json({ error: "The owner changed a record a moment ago. Please check the records again.", changed: true }, { status: 409 });
    done.push(x);
  }
  const { error: usedErr } = await sb.from("vet_verifications").update({ used_at: now, vet_name: vetName, clinic, license: license || null, record_ids: done, owner_notified_at: now }).eq("id", r.v.id).is("used_at", null);
  if (usedErr) return NextResponse.json({ error: "We couldn't save everything. Please try again." }, { status: 503 });
  // Tell the owner either way. A failed email doesn't undo the confirmation.
  await emailPetOwner(
    r.v.pet_id,
    ids.length ? `PetPassGo: ${vetName} confirmed {name}'s records` : "PetPassGo: your vet didn't confirm {name}'s records",
    ids.length
      ? `Good news. ${vetName} at ${clinic} confirmed ${ids.length} of {name}'s record${ids.length === 1 ? "" : "s"}. They now show as vet verified on the passport and in travel mode.\n\nSee them: ${SITE_URL}/account`
      : `${vetName} at ${clinic} opened your request but didn't confirm any of {name}'s records. That usually means a date or vaccine name doesn't match their files.\n\nCheck the records in Pet Vault, or ask the clinic to email you their records as a PDF and upload it under Documents.\n\n${SITE_URL}/account`,
    "vet_verify_result"
  );
  return NextResponse.json({ ok: true, confirmed: ids.length });
}
