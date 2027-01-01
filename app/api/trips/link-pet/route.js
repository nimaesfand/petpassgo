import { NextResponse } from "next/server";
import { requireUser } from "../../../../lib/paidUser";
import { allowRequest, clientIp } from "../../../../lib/rateLimit";
import { decideLink } from "../../../../lib/tripPet";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const no = (error, status, extra = {}) => NextResponse.json({ ok: false, error, ...extra }, { status });

// Links one trip to the pet its owner chose. The server reads the trip and the pet itself, checks that both belong to the
// signed-in owner and that the pet matches the trip, and writes only if the trip still has the pet (or no pet) the owner was
// looking at. Nothing here looks at payment: paid, unpaid, current and past trips are all allowed, and only pet_id is written.
export async function POST(req) {
  const { user, sb } = await requireUser(req);
  if (!user || !sb) return no("Please sign in.", 401);
  if (!(await allowRequest(sb, `link_pet:${user.id}:${clientIp(req)}`, 60, 3600))) return no("Too many tries. Try again later.", 429);
  const body = await req.json().catch(() => ({}));
  const tripId = String(body.trip_id || ""), petId = String(body.pet_id || "");
  const expected = body.expected_pet_id == null ? null : String(body.expected_pet_id);
  if (!UUID.test(tripId) || !UUID.test(petId) || (expected && !UUID.test(expected))) return no("Choose a pet and try again.", 400);

  const [t, p] = await Promise.all([
    sb.from("trips").select("id,user_id,pet_id,animal_type,role").eq("id", tripId).eq("user_id", user.id).maybeSingle(),
    sb.from("pets").select("id,user_id,name,animal_type,role").eq("id", petId).eq("user_id", user.id).maybeSingle(),
  ]);
  if (t.error || p.error) return no("Couldn't save that. Nothing was changed. Please try again.", 503);
  const d = decideLink({ userId: user.id, trip: t.data, pet: p.data, expected });
  if (d.action === "already") return NextResponse.json({ ok: true, pet_id: petId });
  if (d.action === "refuse") return no(d.message, d.status, { reason: d.reason, pet_id: d.reason === "changed" ? t.data.pet_id : undefined });

  // Compare and set in one statement, so two choices made at the same moment cannot overwrite each other.
  let q = sb.from("trips").update({ pet_id: petId }).eq("id", tripId).eq("user_id", user.id);
  q = expected ? q.eq("pet_id", expected) : q.is("pet_id", null);
  const { data, error } = await q.select("id,pet_id");
  if (error) { console.error("link_pet", error.code); return no("Couldn't save that. Nothing was changed. Please try again.", 503); }
  if (data?.length === 1 && data[0].pet_id === petId) return NextResponse.json({ ok: true, pet_id: petId });
  const now = await sb.from("trips").select("pet_id").eq("id", tripId).eq("user_id", user.id).maybeSingle();
  if (now.data?.pet_id === petId) return NextResponse.json({ ok: true, pet_id: petId });
  return no("This trip was linked to another pet after you opened it, so that choice was kept.", 409, { reason: "changed", pet_id: now.data?.pet_id });
}
