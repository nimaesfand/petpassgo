// Keeps a preview away from real customers, real money and the outside world. Used when the site is built (next.config.mjs) and again when the
// server starts (instrumentation.js). Production is only checked for the opposite mistake. It prints setting NAMES, never values.
import { testAddress, testMessage } from "./testRecipient.mjs";

const TEST_DATABASE = "rusappfykfzoeeylizra"; // a project name, as in its public address. A preview may use this one and no other.

const databaseOf = (env) => { try { return new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0]; } catch { return null; } };
// An older-style key says inside which project it belongs to. A newer one doesn't; it simply doesn't work on another project.
const projectIn = (key) => { try { return JSON.parse(Buffer.from(String(key).split(".")[1], "base64url").toString("utf8")).ref || null; } catch { return null; } };

export const isPreview = (env = process.env) => env.VERCEL_ENV === "preview";

// -> the list of problems; empty = fine
export function envProblems(env = process.env) {
  const out = [], db = databaseOf(env), pay = String(env.STRIPE_SECRET_KEY || "");
  const test = /^(sk|rk)_test_/.test(pay);
  const keys = [["NEXT_PUBLIC_SUPABASE_ANON_KEY", projectIn(env.NEXT_PUBLIC_SUPABASE_ANON_KEY)], ["SUPABASE_SERVICE_ROLE_KEY", projectIn(env.SUPABASE_SERVICE_ROLE_KEY)]];
  for (const [name, ref] of keys) if (ref && db && ref !== db) out.push(`${name} belongs to another database than NEXT_PUBLIC_SUPABASE_URL`);
  if (isPreview(env)) {
    if (db !== TEST_DATABASE) out.push("NEXT_PUBLIC_SUPABASE_URL is not the test database");
    if (pay && !test) out.push("STRIPE_SECRET_KEY is not a test key");
    if (/live/i.test(String(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || ""))) out.push("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is a live key");
    for (const k of ["STRIPE_PRICE_PASS", "STRIPE_PRICE_MEMBER_PASS", "STRIPE_PRICE_MEMBERSHIP"]) if (env[k]) out.push(`${k} must be empty: prices are found by name`);
    if (!/^https:\/\/petpassgo-git-(?!main-)[a-z0-9-]+\.vercel\.app$/i.test(String(env.NEXT_PUBLIC_SITE_URL || ""))) out.push("NEXT_PUBLIC_SITE_URL is not the preview's own address"); // unset, links in emails would lead to the real site
    if (env.NEXT_PUBLIC_SITE_LAUNCHED !== "true") out.push("NEXT_PUBLIC_SITE_LAUNCHED must be true, or Pet Vault is open to everyone and the test shows nothing");
    if (String(env.RESEND_API_KEY || "captured") !== "captured") out.push("RESEND_API_KEY must be the word captured");
    // The email test: one plain address and a key made for this test, or neither.
    if (env.TEST_EMAIL_TO && !testAddress(env)) out.push("TEST_EMAIL_TO must be one plain address");
    if (env.TEST_EMAIL_MESSAGE && !testMessage(env)) out.push("TEST_EMAIL_MESSAGE must name one test receipt");
    if (env.TEST_EMAIL_KEY && !env.TEST_EMAIL_TO) out.push("TEST_EMAIL_KEY needs TEST_EMAIL_TO");
    for (const k of ["APPLE_WALLET_ENABLED", "GOOGLE_WALLET_ENABLED", "REMINDER_EMAILS_ENABLED"]) if (env[k] === "true") out.push(`${k} must be false`);
  }
  if (env.VERCEL_ENV === "production") {
    if (db === TEST_DATABASE) out.push("NEXT_PUBLIC_SUPABASE_URL is the test database");
    if (test) out.push("STRIPE_SECRET_KEY is a test key");
    for (const k of ["TEST_EMAIL_TO", "TEST_EMAIL_KEY", "TEST_EMAIL_MESSAGE"]) if (env[k]) out.push(`${k} belongs to the test preview only`);
  }
  return out;
}

export function refuseWrongEnv(env = process.env) {
  const bad = envProblems(env);
  if (bad.length) throw new Error(`STOPPED: this ${env.VERCEL_ENV || "build"} is not set up safely. ${bad.join(". ")}.`);
}
