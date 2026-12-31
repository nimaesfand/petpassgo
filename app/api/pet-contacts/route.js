import { NextResponse } from "next/server";
import { requireUser, vaultIsOpen } from "../../../lib/paidUser";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const KINDS = ["vet", "groomer", "daycare", "boarding", "trainer", "sitter"];
const clip = (v, n) => String(v || "").replace(/[\r\n]+/g, " ").trim().slice(0, n);

async function ownedPet(sb, userId, petId) {
  const { data } = await sb.from("pets").select("id").eq("id", petId).eq("user_id", userId).maybeSingle();
  return data;
}

// GET: saved groomer, daycare, boarding, vet, sitter, and trainer contacts for one pet.
export async function GET(req) {
  const { user, sb } = await requireUser(req);
  if (!user || !sb) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const petId = new URL(req.url).searchParams.get("pet_id") || "";
  if (!UUID.test(petId)) return NextResponse.json({ error: "Missing pet." }, { status: 400 });
  if (!(await ownedPet(sb, user.id, petId))) return NextResponse.json({ error: "Pet not found." }, { status: 404 });
  const { data } = await sb.from("pet_providers").select("id,kind,name,email").eq("pet_id", petId).eq("user_id", user.id).order("created_at", { ascending: false });
  return NextResponse.json({ contacts: data || [] });
}

// POST: save or update one contact for next time.
export async function POST(req) {
  const { user, sb } = await requireUser(req);
  if (!user || !sb) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!(await vaultIsOpen(sb, user.id))) return NextResponse.json({ error: "Saving a contact is part of Pet Vault." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const petId = String(body.pet_id || "");
  const kind = String(body.kind || "").toLowerCase();
  const email = clip(body.email, 200).toLowerCase();
  const name = clip(body.name, 80);
  if (!UUID.test(petId)) return NextResponse.json({ error: "Missing pet." }, { status: 400 });
  if (!KINDS.includes(kind)) return NextResponse.json({ error: "Pick who this is for." }, { status: 400 });
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Check the email address." }, { status: 400 });
  if (!(await ownedPet(sb, user.id, petId))) return NextResponse.json({ error: "Pet not found." }, { status: 404 });

  const { data: existing } = await sb.from("pet_providers").select("id").eq("pet_id", petId).eq("user_id", user.id).eq("kind", kind).eq("email", email).maybeSingle();
  if (existing) {
    const { error } = await sb.from("pet_providers").update({ name: name || null }).eq("id", existing.id);
    if (error) return NextResponse.json({ error: "Couldn't save that contact. Please try again." }, { status: 500 });
  } else {
    const { error } = await sb.from("pet_providers").insert({ user_id: user.id, pet_id: petId, kind, name: name || null, email });
    if (error) return NextResponse.json({ error: "Couldn't save that contact. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
