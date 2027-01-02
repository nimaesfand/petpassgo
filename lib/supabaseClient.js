import { createClient } from "@supabase/supabase-js";
import { forgetCustomer } from "./savedDraft";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const real = createClient(supabaseUrl, supabaseAnonKey);

// On the preview-only practice pages (/sandbox/...), every call goes to an in-browser
// stand-in with sample data instead of the real database. Everywhere else this is the
// normal Supabase client.
export const supabase = new Proxy(real, {
  get(target, key) {
    const sb = typeof window !== "undefined" ? window.__ppgSandbox : null;
    const src = sb && key in sb ? sb : target;
    const v = src[key];
    return typeof v === "function" ? v.bind(src) : v;
  },
});

// However somebody is signed out (either menu, another tab, a session that ended), every open tab of this browser forgets the customer and
// starts over, so that nothing stays on the screen or in memory. A page that comes back with the Back button loads again too.
const PERSONAL = /^\/(account|passport|assessment|welcome|business|community|login|lost-flyer)(\/|$)/;
let leaving = false;
if (typeof window !== "undefined") {
  real.auth.onAuthStateChange((event) => {
    if (event !== "SIGNED_OUT") return;
    forgetCustomer();
    if (leaving) return;
    try { if (Date.now() - Number(sessionStorage.getItem("ppg_signed_out") || 0) < 10_000) return; sessionStorage.setItem("ppg_signed_out", String(Date.now())); } catch { return; } // once, never in a circle
    window.location.reload();
  });
  window.addEventListener("pageshow", (e) => { if (e.persisted && PERSONAL.test(window.location.pathname)) window.location.reload(); });
}

// The Log out buttons. Offline, or with a session that can't be renewed, the library leaves the session where it is. Here it goes in any case.
export async function logOut() {
  leaving = true;
  try { await supabase.auth.signOut(); } catch {}
  try { for (const k of Object.keys(localStorage)) if (/^sb-.+-auth-token/.test(k)) localStorage.removeItem(k); } catch {}
  forgetCustomer();
  window.location.href = "/";
}
