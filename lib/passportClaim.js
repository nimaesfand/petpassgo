const BUCKET = "pet-documents"; // same bucket as lib/storage
import { createHash } from "node:crypto";
import { cleanDraft } from "./passportDraft";
import { isMember } from "./stripeServer";
import { STATEMENT_VERSION, statementText } from "./training";

// The pet gets the saved passport's own number, and each record and the photo a number worked out from it. So every step can be run again:
// what is there stays as it is, what is missing is added, and there can never be a second pet.
const numberFor = (id, what) => { const h = createHash("sha256").update(`${id}:${what}`).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const SORRY = { error: "We couldn't add the whole passport yet. It's safe. Please try again in a moment.", status: 503 };
const must = (r, allow) => { if (r.error && r.error.code !== allow) throw r.error; return r.data; };

// Move one saved passport into a member's account. Returns { pet_id } or { error, status }.
export async function claimDraft(svc, user, d) {
  if (d.finished_at) return d.claimed_by === user.id && d.claimed_pet_id ? { pet_id: d.claimed_pet_id } : { error: "This passport was already kept.", status: 409 };
  if (d.claimed_by && d.claimed_by !== user.id) return { error: "This passport was already kept on another account.", status: 409 };
  // One that was started while it was still good is finished, however long that takes.
  if (!d.claimed_at && new Date(d.expires_at) < new Date()) return { error: "This passport expired. You can make a new one in a minute.", status: 410 };
  if (!(await isMember(svc, user.id))) return { error: "Keeping the passport needs Pet Vault.", status: 402, need: "vault" };

  // One request at a time: the page, the payment check and the sign-in can all ask at once.
  const BUSY = { error: "This passport is being added to your account right now. Refresh in a moment.", status: 423 };
  if (d.claimed_at && Date.now() - Date.parse(d.claimed_at) < 60000) return BUSY;
  const mark = svc.from("passport_drafts").update({ claimed_at: new Date().toISOString(), claimed_by: user.id }).eq("id", d.id).is("finished_at", null);
  const held = await (d.claimed_at ? mark.eq("claimed_at", d.claimed_at) : mark.is("claimed_at", null)).select("id,claimed_at").maybeSingle();
  if (held.error) return SORRY;
  if (!held.data) return BUSY;
  try { return { pet_id: await moveIn(svc, user, d) }; } catch (e) {
    console.error("passport_claim", e?.code || e?.message);
    // Still marked as this person's and not finished: the next visit, sign-in or payment check goes on from here.
    await svc.from("passport_drafts").update({ claimed_at: new Date(Date.now() - 60000).toISOString() }).eq("id", d.id).eq("claimed_at", held.data.claimed_at);
    return SORRY;
  }
}

async function moveIn(svc, user, d) {
  const f = cleanDraft(d.data);
  let petId = d.claimed_pet_id;
  if (!petId && d.claimed_at) { // started by the earlier version, which gave the pet another number
    const old = must(await svc.from("pets").select("id").eq("user_id", user.id).eq("name", f.name).eq("passport_issued_at", d.created_at).order("created_at").limit(1));
    petId = old?.[0]?.id || null;
  }
  if (!petId) {
    petId = d.id;
    must(await svc.from("pets").insert({
      id: petId, user_id: user.id, name: f.name, animal_type: f.animal_type, role: f.role,
      breed: f.breed || null, sex: f.sex || null, date_of_birth: f.date_of_birth || null,
      handler_name: f.handler_name || null, passport_issued_at: d.created_at,
      ...(f.service ? { weight_lb: f.service.weight, vet_name: f.service.vet_name || null, vet_phone: f.service.vet_phone || null } : {}),
    }), "23505");
  }
  const pet = must(await svc.from("pets").select("id,user_id,training,service_attested_at,photo_url").eq("id", petId).maybeSingle());
  if (!pet || pet.user_id !== user.id) throw new Error("the pet isn't there after it was added");
  must(await svc.from("passport_drafts").update({ claimed_pet_id: petId }).eq("id", d.id).eq("claimed_by", user.id));

  const sv = f.service, set = {};
  if (sv) {
    const raw = d.data?.service || {};
    if (sv.rabies_exp) must(await svc.from("pet_health_records").insert({ id: numberFor(d.id, "rabies"), pet_id: petId, user_id: user.id, kind: "vaccine", name: "Rabies", expires_on: sv.rabies_exp }), "23505");
    const signed = sv.attest && sv.signed_name && /\s/.test(sv.signed_name) && sv.tasks.length && sv.trained_by, at = raw.signed_at || d.created_at;
    if (signed) {
      must(await svc.from("service_dog_statements").insert({
        id: numberFor(d.id, "statement"), pet_id: petId, user_id: user.id, signed_name: sv.signed_name, tasks: sv.tasks, trained_by: sv.trained_by,
        trainer_name: sv.trained_by === "trainer" ? [sv.trainer_name, sv.trainer_business].filter(Boolean).join(", ") || null : sv.trainer_business || null,
        trained_where: null, statement_version: STATEMENT_VERSION, statement_text: statementText({ petName: f.name, signedName: sv.signed_name }),
        ip: raw.ip || null, user_agent: raw.user_agent || null, created_at: at,
      }), "23505");
    }
    // Only what is still empty: an owner may have changed it while the rest was being added.
    if (!pet.training) set.training = { levels: ["tasks"], trained_by: sv.trained_by || null, trainer_name: sv.trainer_name || null, trainer_business: sv.trainer_business || null, tasks: sv.tasks, show_tasks: false };
    if (signed && !pet.service_attested_at) set.service_attested_at = at;
  }
  if (d.photo_path && !pet.photo_url) {
    const dest = `${user.id}/${petId}/profile-photo-${d.id}.jpg`, cp = await svc.storage.from(BUCKET).copy(d.photo_path, dest);
    if (!cp.error || /exist|duplicate/i.test(`${cp.error.message} ${cp.error.error || ""}`)) set.photo_url = dest; // copied now, or by the try that was cut off
    else if (!/not.?found/i.test(`${cp.error.message} ${cp.error.error || ""}`)) throw cp.error; // the photo itself is gone: the passport moves in without it
  }
  if (Object.keys(set).length) must(await svc.from("pets").update(set).eq("id", petId).eq("user_id", user.id));
  const end = must(await svc.from("passport_drafts").update({ finished_at: new Date().toISOString() }).eq("id", d.id).eq("claimed_by", user.id).select("id").maybeSingle());
  if (!end) throw new Error("the passport couldn't be marked as finished");
  return petId;
}

// On sign-in: keep every unexpired passport made with exactly this email, and finish any that was started.
// Emails are stored in lower case and compared exactly: in a pattern, "_" and "%" would also match someone else's address.
export async function claimDraftsByEmail(svc, user) {
  const email = String(user?.email || "").trim().toLowerCase();
  if (!email) return [];
  const fresh = must(await svc.from("passport_drafts").select("*").eq("email", email).is("claimed_at", null).is("finished_at", null).gt("expires_at", new Date().toISOString()).order("created_at").limit(20));
  const begun = must(await svc.from("passport_drafts").select("*").eq("claimed_by", user.id).is("finished_at", null).order("created_at").limit(20));
  const rows = [...(begun || []), ...(fresh || [])];
  if (!rows.length || !(await isMember(svc, user.id))) return [];
  const out = [];
  for (const d of rows) { const r = await claimDraft(svc, user, d); if (r.pet_id) out.push(r.pet_id); }
  return out;
}
