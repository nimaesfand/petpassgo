// What a customer can pay with. Launch decision, January 1, 2027: cards. Everything else Stripe offers by default (Link, Cash App, Klarna,
// Amazon Pay, bank payments and more) stays off until it has been reviewed.
// Apple Pay and Google Pay come on one at a time, by adding "apple_pay" or "google_pay" here, after each one's own checkout check has passed.
// Stripe keeps such a choice as a named payment method configuration. It is made the first time it is needed, like the prices, and put right
// if it has changed. If it can't be made sure, no payment page is opened.
export const METHODS = ["card"];
export const METHODS_NAME = "PetPassGo checkout";
const KEEP_MS = 10 * 60 * 1000;
const kinds = (c) => Object.keys(c || {}).filter((k) => c[k]?.display_preference);
export const methodsOn = (c) => kinds(c).filter((k) => c[k].display_preference.value === "on").sort();
const right = (c) => c?.active !== false && methodsOn(c).join() === [...METHODS].sort().join();
// Only what has to change is sent: Stripe refuses a kind that this account can't have.
const change = (c) => Object.fromEntries([...new Set([...methodsOn(c), ...METHODS])].filter((k) => (c[k]?.display_preference?.value === "on") !== METHODS.includes(k)).map((k) => [k, { display_preference: { preference: METHODS.includes(k) ? "on" : "off" } }]));

let known = null;
export async function paymentMethods(stripe) {
  if (known && known.until > Date.now()) return { payment_method_configuration: known.id };
  const api = stripe.paymentMethodConfigurations, mine = [];
  for await (const c of api.list({ limit: 100 })) if (c.name === METHODS_NAME && c.active !== false) mine.push(c);
  let c = mine.find(right) || mine[0] || (await api.create({ name: METHODS_NAME, card: { display_preference: { preference: "on" } } }));
  if (!right(c)) c = await api.update(c.id, change(c));
  if (!right(c)) throw new Error(`payment methods: ${methodsOn(c).join(" ") || "none"}`);
  known = { id: c.id, until: Date.now() + KEEP_MS };
  return { payment_method_configuration: c.id };
}
export const forgetMethods = () => { known = null; }; // for tests

// The pages Stripe makes for a renewal's invoice follow the subscription, not the configuration above: without this they also offer bank debit,
// Klarna and others. Only for somebody who pays by card: another kind of payment that already works stays as it is. Never a reason to stop.
export async function renewByCard(stripe, sub) {
  try {
    const types = sub?.payment_settings?.payment_method_types, pm = sub?.default_payment_method;
    if (!["active", "trialing"].includes(sub?.status) || !pm || (types?.length === 1 && types[0] === "card")) return false;
    if ((typeof pm === "string" ? await stripe.paymentMethods.retrieve(pm) : pm)?.type !== "card") return false;
    await stripe.subscriptions.update(sub.id, { payment_settings: { payment_method_types: ["card"] } });
    return true;
  } catch (e) { console.error("renew by card", e?.code || e?.message); return false; }
}
