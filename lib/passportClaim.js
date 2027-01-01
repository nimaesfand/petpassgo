const BUCKET = "pet-documents"; // same bucket as lib/storage
import { cleanDraft } from "./passportDraft";
import { isMember } from "./stripeServer";
import { STATEMENT_VERSION, statementText } from "./training";

// Move one saved passport into a member's account. Returns { pet_id } or { error, status }.
export async function claimDraft(svc, user, d) {
  // Started for this member today but cut off before the pet was added: start again. Never an older one, whose pet may have been removed.
  const cutOff = !!d.claimed_at && d.claimed_by === user.id && !d.claimed_pet_id && Date.now() - Date.parse(d.claimed_at) < 864e5;
  if (d.claimed_at && !cutOff) {
    if (d.claimed_by === user.id && d.claimed_pet_id) return { pet_id: d.claimed_pet_id };
    return { error: "This passport was already kept on another account.", status: 409 };
  }
  if (new Date(d.expires_at) < new Date()) return { error: "This passport expired. You can make a new one in a minute.", status: 410 };
  if (!(await isMember(svc, user.id))) return { error: "Keeping the passport needs Pet Vault.", status: 402, need: "vault" };

  // One request at a time: the page, the payment check and the sign-in can all ask at once, and the pet must be added once.
  const BUSY = { error: "This passport is being added to your account right now. Refresh in a moment.", status: 423 };
  if (cutOff && Date.now() - Date.parse(d.claimed_at) < 120000) return BUSY;
  const mark = svc.from("passport_drafts").update({ claimed_at: new Date().toISOString(), claimed_by: user.id }).eq("id", d.id);
  const held = await (cutOff ? mark.eq("claimed_at", d.claimed_at) : mark.is("claimed_at", null)).select("id").maybeSingle();
  if (held.error) return { error: "We couldn't add the passport. Please try again.", status: 500 };
  if (!held.data) return BUSY;

  const f = cleanDraft(d.data);
  const { data: pet, error } = await svc.from("pets").insert({
    user_id: user.id, name: f.name, animal_type: f.animal_type, role: f.role,
    breed: f.breed || null, sex: f.sex || null, date_of_birth: f.date_of_birth || null,
    handler_name: f.handler_name || null, passport_issued_at: d.created_at,
    ...(f.service ? { weight_lb: f.service.weight, vet_name: f.service.vet_name || null, vet_phone: f.service.vet_phone || null } : {}),
  }).select("id").single();
  if (error || !pet) { await svc.from("passport_drafts").update({ claimed_at: null, claimed_by: null }).eq("id", d.id); console.error("passport_claim", error?.code || "no row"); return { error: "We couldn't add the passport. Please try again.", status: 500 }; }
  await svc.from("passport_drafts").update({ claimed_pet_id: pet.id }).eq("id", d.id);
  const sv = f.service;
  if (sv) {
    const raw = d.data?.service || {};
    if (sv.rabies_exp) await svc.from("pet_health_records").insert({ pet_id: pet.id, user_id: user.id, kind: "vaccine", name: "Rabies", expires_on: sv.rabies_exp });
    const training = { levels: ["tasks"], trained_by: sv.trained_by || null, trainer_name: sv.trainer_name || null, trainer_business: sv.trainer_business || null, tasks: sv.tasks, show_tasks: false };
    const signed = sv.attest && sv.signed_name && /\s/.test(sv.signed_name) && sv.tasks.length && sv.trained_by;
    if (signed) {
      const at = raw.signed_at || d.created_at;
      await svc.from("service_dog_statements").insert({
        pet_id: pet.id, user_id: user.id, signed_name: sv.signed_name, tasks: sv.tasks, trained_by: sv.trained_by,
        trainer_name: sv.trained_by === "trainer" ? [sv.trainer_name, sv.trainer_business].filter(Boolean).join(", ") || null : sv.trainer_business || null,
        trained_where: null, statement_version: STATEMENT_VERSION, statement_text: statementText({ petName: f.name, signedName: sv.signed_name }),
        ip: raw.ip || null, user_agent: raw.user_agent || null, created_at: at,
      });
      await svc.from("pets").update({ training, service_attested_at: at }).eq("id", pet.id);
    } else {
      await svc.from("pets").update({ training }).eq("id", pet.id);
    }
  }
  if (d.photo_path) {
    const dest = `${user.id}/${pet.id}/profile-photo-${Date.now()}.jpg`;
    const cp = await svc.storage.from(BUCKET).copy(d.photo_path, dest);
    if (!cp.error) await svc.from("pets").update({ photo_url: dest }).eq("id", pet.id);
  }
  return { pet_id: pet.id };
}

// On sign-in: keep every unexpired passport made with this member's email.
export async function claimDraftsByEmail(svc, user) {
  const email = String(user?.email || "").toLowerCase();
  if (!email) return [];
  let { data: rows } = await svc.from("passport_drafts").select("*").ilike("email", email).is("claimed_at", null).gt("expires_at", new Date().toISOString()).order("created_at").limit(5);
  const stuck = await svc.from("passport_drafts").select("*").eq("claimed_by", user.id).gt("claimed_at", new Date(Date.now() - 864e5).toISOString()).is("claimed_pet_id", null).limit(5);
  rows = [...(rows || []), ...(stuck.data || [])];
  if (!rows?.length || !(await isMember(svc, user.id))) return [];
  const out = [];
  for (const d of rows) { const r = await claimDraft(svc, user, d); if (r.pet_id) out.push(r.pet_id); }
  return out;
}
