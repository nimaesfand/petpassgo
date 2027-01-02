const BUCKET = "pet-documents"; // same bucket as lib/storage
import { createHash } from "node:crypto";
import { cleanDraft } from "./passportDraft";
import { isMember } from "./stripeServer";
import { alertPerson } from "./paymentAlert";
import { STATEMENT_VERSION, statementText } from "./training";

// The pet gets the saved passport's own number, and each record and the photo a number worked out from it. So every step can be run again:
// what is there stays as it is, what is missing is added, and there can never be a second pet.
const numberFor = (id, what) => { const h = createHash("sha256").update(`${id}:${what}`).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const SORRY = { error: "We couldn't add the whole passport yet. It's safe. Please try again in a moment.", status: 503 };
const must = (r, allow) => { if (r.error && r.error.code !== allow) throw r.error; return r.data; };

const asked = (d) => { const f = cleanDraft(d.data), sv = f.service, raw = d.data?.service || {}; return { f, sv, raw, signed: !!(sv?.attest && sv.signed_name && /\s/.test(sv.signed_name) && sv.tasks.length && sv.trained_by) }; };
const settle = async (svc, d, userId) => { if (!must(await svc.from("passport_drafts").update({ finished_at: new Date().toISOString() }).eq("id", d.id).eq("claimed_by", userId).select("id").maybeSingle())) throw new Error("the passport couldn't be marked as finished"); };
const first = async (q) => must(await q.limit(1))?.[0] || null;
const rabiesOf = (svc, petId, userId) => first(svc.from("pet_health_records").select("id").eq("pet_id", petId).eq("user_id", userId).eq("kind", "vaccine").eq("name", "Rabies"));
const statementOf = (svc, petId, userId) => first(svc.from("service_dog_statements").select("id").eq("pet_id", petId).eq("user_id", userId));
const KEPT = { error: "This passport was already kept.", status: 409 };

// Move one saved passport into a member's account. Returns { pet_id } or { error, status }.
export async function claimDraft(svc, user, d) {
  if (d.finished_at) return d.claimed_by === user.id && d.claimed_pet_id ? { pet_id: d.claimed_pet_id, already: true } : KEPT;
  if (d.claimed_by && d.claimed_by !== user.id) return { error: "This passport was already kept on another account.", status: 409 };
  if (d.claimed_at && !d.progress) { try { return await settleOlder(svc, user, d); } catch (e) { console.error("passport_older", e?.code || e?.message); return SORRY; } }
  // One that was started while it was still good is finished, however long that takes.
  if (!d.claimed_at && new Date(d.expires_at) < new Date()) return { error: "This passport expired. You can make a new one in a minute.", status: 410 };
  if (!(await isMember(svc, user.id))) return { error: "Keeping the passport needs Pet Vault.", status: 402, need: "vault" };

  // One request at a time: the page, the payment check and the sign-in can all ask at once.
  const BUSY = { error: "This passport is being added to your account right now. Refresh in a moment.", status: 423 };
  if (d.claimed_at && Date.now() - Date.parse(d.claimed_at) < 60000) return BUSY;
  const mark = svc.from("passport_drafts").update({ claimed_at: new Date().toISOString(), claimed_by: user.id, progress: d.progress || {} }).eq("id", d.id).is("finished_at", null);
  const held = await (d.claimed_at ? mark.eq("claimed_at", d.claimed_at) : mark.is("claimed_at", null)).select("*").maybeSingle();
  if (held.error) return SORRY;
  if (!held.data) return BUSY;
  try { const petId = await moveIn(svc, user, held.data); return petId ? { pet_id: petId } : KEPT; } catch (e) {
    console.error("passport_claim", e?.code || e?.message);
    // Still marked as this person's and not finished: the next visit, sign-in or payment check goes on from here.
    await svc.from("passport_drafts").update({ claimed_at: new Date(Date.now() - 60000).toISOString() }).eq("id", d.id).eq("claimed_at", held.data.claimed_at);
    return SORRY;
  }
}

// Kept by an earlier version. It marked a passport only after it had tried every part, and it didn't say when a part had failed. So a part
// that is missing now was never saved, or its owner removed it, and nobody can tell which. Nothing is put back: a person is told instead.
// A pet that is gone was deleted, because that version always noted the pet it had made.
async function settleOlder(svc, user, d) {
  const { sv, signed } = asked(d), pet = d.claimed_pet_id ? must(await svc.from("pets").select("id,training,photo_url").eq("id", d.claimed_pet_id).eq("user_id", user.id).maybeSingle()) : null;
  if (pet) {
    const missing = [sv?.rabies_exp && !(await rabiesOf(svc, pet.id, user.id)) && "the vaccine record", signed && !(await statementOf(svc, pet.id, user.id)) && "the signed statement", sv && !pet.training && "the training details", d.photo_path && !pet.photo_url && "the photo"].filter(Boolean);
    if (missing.length) await alertPerson(svc, "passport_review", `passport:${d.id}`, [`The pet is on the account, and this is not: ${missing.join(", ")}.`, "It was never saved, or the owner removed it. Nothing was put back. Ask the owner before you add anything."]);
  }
  await settle(svc, d, user.id);
  return pet ? { pet_id: pet.id, older: true } : KEPT;
}

// Each part is noted as soon as it is there. A part that was noted and is gone later was removed by its owner, and isn't added again.
async function moveIn(svc, user, d) {
  const { f, sv, raw, signed } = asked(d); let done = d.progress || {};
  const note = async (k) => { done = { ...done, [k]: true }; must(await svc.from("passport_drafts").update({ progress: done }).eq("id", d.id).eq("claimed_by", user.id)); };
  let petId = d.claimed_pet_id || (done.pet ? null : d.id);
  if (!done.pet) {
    // One that the earlier version made just before it was cut off has another number, and the same moment as its passport.
    const old = await first(svc.from("pets").select("id").eq("user_id", user.id).eq("name", f.name).eq("passport_issued_at", d.created_at).order("created_at"));
    if (old) petId = old.id;
    else {
     const row = {
      id: petId, user_id: user.id, name: f.name, animal_type: f.animal_type, role: f.role,
      breed: f.breed || null, sex: f.sex || null,
      handler_name: f.handler_name || null, passport_issued_at: d.created_at,
      ...(sv ? { weight_lb: sv.weight, vet_name: sv.vet_name || null, vet_phone: sv.vet_phone || null } : {}),
     };
     // Before PROPOSED_008 there is no place for a birthday that is only partly known. The pet is saved without one, never with a made-up day.
     let r = await svc.from("pets").insert(f.birth_known ? { ...row, birth_known: f.birth_known } : row);
     if (f.birth_known && ["42703", "PGRST204"].includes(r.error?.code)) r = await svc.from("pets").insert(row);
     must(r, "23505");
    }
  }
  const pet = petId ? must(await svc.from("pets").select("id,user_id,photo_url").eq("id", petId).maybeSingle()) : null;
  if (!pet && done.pet) { await settle(svc, d, user.id); return null; } // it was there, and its owner deleted it
  if (!pet || pet.user_id !== user.id) throw new Error("the pet isn't there after it was added");
  if (!done.pet) { must(await svc.from("passport_drafts").update({ claimed_pet_id: petId }).eq("id", d.id).eq("claimed_by", user.id)); await note("pet"); }

  // Only what is still empty, and the database itself looks whether it is, at the moment it is written: an owner may be changing it right now.
  const fill = async (k, value) => must(await svc.from("pets").update({ [k]: value }).eq("id", petId).eq("user_id", user.id).is(k, null));
  if (sv) {
    if (sv.rabies_exp && !done.rabies) { if (!(await rabiesOf(svc, petId, user.id))) must(await svc.from("pet_health_records").insert({ id: numberFor(d.id, "rabies"), pet_id: petId, user_id: user.id, kind: "vaccine", name: "Rabies", expires_on: sv.rabies_exp }), "23505"); await note("rabies"); }
    const at = raw.signed_at || d.created_at;
    if (signed && !done.statement) {
      if (!(await statementOf(svc, petId, user.id))) must(await svc.from("service_dog_statements").insert({
        id: numberFor(d.id, "statement"), pet_id: petId, user_id: user.id, signed_name: sv.signed_name, tasks: sv.tasks, trained_by: sv.trained_by,
        trainer_name: sv.trained_by === "trainer" ? [sv.trainer_name, sv.trainer_business].filter(Boolean).join(", ") || null : sv.trainer_business || null,
        trained_where: null, statement_version: STATEMENT_VERSION, statement_text: statementText({ petName: f.name, signedName: sv.signed_name }),
        ip: raw.ip || null, user_agent: raw.user_agent || null, created_at: at,
      }), "23505");
      await note("statement");
    }
    if (!done.training) {
      await fill("training", { levels: ["tasks"], trained_by: sv.trained_by || null, trainer_name: sv.trainer_name || null, trainer_business: sv.trainer_business || null, tasks: sv.tasks, show_tasks: false });
      if (signed) await fill("service_attested_at", at);
      await note("training");
    }
  }
  if (d.photo_path && !done.photo) {
    if (!pet.photo_url) {
      const dest = `${user.id}/${petId}/profile-photo-${d.id}.jpg`, cp = await svc.storage.from(BUCKET).copy(d.photo_path, dest);
      if (!cp.error || /exist|duplicate/i.test(`${cp.error.message} ${cp.error.error || ""}`)) await fill("photo_url", dest); // copied now, or by the try that was cut off
      else if (!/not.?found/i.test(`${cp.error.message} ${cp.error.error || ""}`)) throw cp.error; // the photo itself is gone: the passport moves in without it
    }
    await note("photo");
  }
  await settle(svc, d, user.id);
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
  if (!rows.length) return [];
  const out = [];
  for (const d of rows) { const r = await claimDraft(svc, user, d); if (r.pet_id && !r.older) out.push(r.pet_id); }
  return out;
}
