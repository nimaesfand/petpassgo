// What this browser remembers about a customer. Signing out forgets all of it: on a shared computer the next person must not find the
// last one's pet, photo, trip or email. What was finished isn't lost. A passport that was made is held on the server for seven days: its
// owner gets to it with the link in the email, or by joining with the same email. What was bought is in the account.
export const KEEP_TOKEN_KEY = "ppg_keep_passport_token";
export const CREATE_KEY = "ppg_passport_create_v1";
// Everything the site stores starts like this. Two things aren't about a customer: this browser's own privacy choice, and which ad it came from.
const OURS = /^(ppg|petpassgo)/, STAYS = new Set(["ppg_ads_optout", "ppg_attribution"]);
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, drop = (k) => { try { localStorage.removeItem(k); } catch {} };

// A finished passport that is in an account now. Another one stays.
export function forgetDraft(token) {
  if (read(KEEP_TOKEN_KEY) === token) drop(KEEP_TOKEN_KEY);
  let d = null; try { d = JSON.parse(read(CREATE_KEY) || "null"); } catch {}
  if (token && d?.done?.token === token) drop(CREATE_KEY);
}

// After this, nothing that is still on the screen may be saved again.
let over = false;
export const signedOut = () => over;
export function forgetCustomer() {
  over = true;
  for (const name of ["localStorage", "sessionStorage"]) try { const s = window[name]; for (const k of Object.keys(s)) if (OURS.test(k) && !STAYS.has(k)) s.removeItem(k); } catch {}
}
