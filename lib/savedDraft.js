// The passport somebody is making, kept in this browser until it is theirs. Once it is in an account, or its owner signs out, it must not
// show up again: it holds a name, an email and a photo.

export const KEEP_TOKEN_KEY = "ppg_keep_passport_token";
export const CREATE_KEY = "ppg_passport_create_v1";
export const DRAFT_GONE = "ppg-draft-gone";
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, drop = (k) => { try { localStorage.removeItem(k); } catch {} };
export function savedDraft() { try { return JSON.parse(read(CREATE_KEY) || "null"); } catch { return null; } }
const tell = () => { try { window.dispatchEvent(new Event(DRAFT_GONE)); } catch {} };

// This finished passport is in an account now. Another one, or one that isn't finished, stays.
export function forgetDraft(token) {
  if (read(KEEP_TOKEN_KEY) === token) drop(KEEP_TOKEN_KEY);
  if (token && savedDraft()?.done?.token === token) { drop(CREATE_KEY); tell(); }
}

// Signing out. A finished one goes completely; it is still saved for the person it was made for. One that isn't finished keeps the pet's
// details, and loses who was making it.
export function forgetOwner() {
  drop(KEEP_TOKEN_KEY);
  const s = savedDraft();
  if (!s) { drop(CREATE_KEY); return; }
  if (s.done) { drop(CREATE_KEY); tell(); return; }
  const f = { ...s.f }; for (const k of ["handler_name", "email", "signed_name", "attest", "vet_name", "vet_phone", "vet_email"]) delete f[k];
  try { localStorage.setItem(CREATE_KEY, JSON.stringify({ ...s, f })); } catch { drop(CREATE_KEY); }
  tell();
}
