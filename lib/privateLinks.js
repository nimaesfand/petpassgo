// Some pages open with a secret in their address: a saved passport, shared records, a clinic's reply, a finished payment. Whoever has that
// address can use it. So it is never given to a measuring service, and it isn't written down.
const PAGES = /^\/(passport\/keep|check|vet-verify|verify|unsubscribe)(\/|$)/;
const SECRETS = ["t", "token", "session_id", "code", "access_token", "refresh_token", "token_hash", "email"];
// What a campaign puts in an address. Nothing else in a query is passed on.
export const CAMPAIGN = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid", "ttclid"];

export const isPrivatePage = (path) => PAGES.test(String(path || ""));
export function hasSecret(href) {
  try { const u = new URL(href); return isPrivatePage(u.pathname) || SECRETS.some((k) => u.searchParams.has(k)) || /(access_token|refresh_token)=/.test(u.hash); } catch { return true; }
}
// The address as others may know it: the page, and the campaign that led to it.
export function publicAddress(href) {
  try {
    const u = new URL(href); if (isPrivatePage(u.pathname)) return `${u.origin}/`;
    const q = new URLSearchParams(); for (const k of CAMPAIGN) { const v = u.searchParams.get(k); if (v) q.set(k, v.slice(0, 200)); }
    return `${u.origin}${u.pathname}${q.size ? `?${q}` : ""}`;
  } catch { return ""; }
}
