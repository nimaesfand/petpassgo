// The founding offer on a page that stays open. Pure: a fake server, fake timers and fake clocks. The React hook around it, the route
// inside Next and the rendered prices are UNRUN until the browser gate.
import test from "node:test";
import assert from "node:assert/strict";
import { watchOffer, OFFER_TIMEOUT_MS, OFFER_RETRY_MS, OFFER_GOOD_FOR_MS, OFFER_PAGE_GOOD_FOR_MS } from "./offerWatch.js";
import { OFFER_POLL_MS, offerSnapshot, offerCloseInstant } from "./discover.js";

const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
// Simulated time. `asleep` moves the wall clock without running timers or the steady clock, like a closed laptop.
function world({ start, server, initial = null }) {
  let t = 0, slept = 0, skew = 0, n = 0; const timers = new Map(), seen = []; const w = { asks: 0, aborted: 0 };
  const real = () => start + t + slept;
  const watch = watchOffer({
    initial, onChange: (o) => seen.push([real(), o]),
    ask: (signal) => { w.asks++; signal.addEventListener("abort", () => { w.aborted++; }); return server(real(), w.asks); },
    steady: () => t, wall: () => real() + skew,
    setTimer: (f, ms) => { timers.set(++n, { f, at: t + ms }); return n; }, clearTimer: (id) => timers.delete(id),
  });
  return Object.assign(w, {
    watch, seen, real, shown: () => (seen.length ? seen.at(-1)[1] : null), timers: () => timers.size, asleep: (ms) => { slept += ms; }, skew: (ms) => { skew += ms; },
    async run(ms) {
      const until = t + ms; await settle();
      for (;;) { const due = [...timers].filter(([, x]) => x.at <= until).sort((a, b) => a[1].at - b[1].at)[0]; if (!due) break; timers.delete(due[0]); t = Math.max(t, due[1].at); due[1].f(); await settle(); }
      t = until; await settle();
    },
  });
}
const CLOSE = offerCloseInstant(), MIN = 60_000;
const honest = async (now) => { const { open, msUntilClose } = offerSnapshot(new Date(now)); return { open, msUntilClose }; };
const never = () => new Promise(() => {});

test("a request that never answers cannot keep the offer up: it is timed out, retried, and the offer ends on time", async () => {
  const w = world({ start: CLOSE - 60 * MIN, server: (now, i) => (i === 1 ? honest(now) : never()) });
  await w.run(1000); assert.equal(w.shown(), true);
  await w.run(OFFER_POLL_MS + OFFER_TIMEOUT_MS); assert.equal(w.aborted, 1, "the stalled request is cancelled");
  await w.run(OFFER_GOOD_FOR_MS); assert.equal(w.shown(), false);
  assert.ok(w.asks >= 3, "it keeps trying");
  assert.ok(w.seen.at(-1)[0] - w.seen[0][0] <= OFFER_GOOD_FOR_MS, "never shown longer than one answer is good for");
});

test("every way of failing around the cutoff still ends the offer at or before the close", async () => {
  const fails = { stalls: never, throws: async () => { throw new Error("offline"); }, throwsAtOnce: () => { throw new Error("sync"); }, garbage: async () => "?", empty: async () => null, openWithoutCountdown: async () => ({ open: true, msUntilClose: null }) };
  for (const [name, bad] of Object.entries(fails)) {
    const w = world({ start: CLOSE - 2 * MIN, server: (now, i) => (i === 1 ? honest(now) : bad()) });
    await w.run(1000); assert.equal(w.shown(), true, name);
    await w.run(30 * MIN);
    assert.equal(w.shown(), false, name); assert.ok(w.seen.at(-1)[0] <= CLOSE, `${name}: ended at or before the close`);
  }
});

test("a healthy page left open across the cutoff changes at the close, then stops asking", async () => {
  const w = world({ start: CLOSE - 11 * MIN, server: honest });
  await w.run(20 * MIN);
  assert.equal(w.shown(), false); assert.ok(w.seen.at(-1)[0] <= CLOSE);
  const asks = w.asks; await w.run(60 * MIN); assert.equal(w.asks, asks); assert.equal(w.timers(), 0);
});

test("one missed check is forgiven while the last answer is still good; nothing flickers", async () => {
  const w = world({ start: CLOSE - 24 * 60 * MIN, server: (now, i) => (i === 2 ? Promise.reject(new Error("blip")) : honest(now)) });
  await w.run(60 * MIN); assert.deepEqual(w.seen.map((x) => x[1]), [true]);
});

test("never confirmed: the standard price shows, after at most one timeout, and a later good answer brings the offer in", async () => {
  const w = world({ start: CLOSE - 24 * 60 * MIN, server: (now, i) => (i === 1 ? never() : honest(now)) });
  await w.run(OFFER_TIMEOUT_MS - 1); assert.equal(w.shown(), null);
  await w.run(1); assert.equal(w.shown(), false);
  await w.run(OFFER_RETRY_MS); assert.equal(w.shown(), true);
});

test("a slow answer loses the time it spent travelling", async () => {
  let give; const w = world({ start: CLOSE - 5000, server: () => new Promise((r) => { give = r; }) });
  await w.run(1); await w.run(4000); give({ open: true, msUntilClose: 5000 }); await w.run(0);
  assert.equal(w.shown(), true); await w.run(1000); assert.equal(w.shown(), false); assert.ok(w.seen.at(-1)[0] <= CLOSE);
});

test("a laptop asleep across the cutoff: on waking the offer is taken down before the server is even asked", async () => {
  const w = world({ start: CLOSE - 60 * MIN, server: (now, i) => (i === 1 ? honest(now) : never()) });
  await w.run(1000); w.asleep(8 * 60 * MIN); assert.equal(w.shown(), true);
  w.watch.wake(); assert.equal(w.shown(), false);
});

test("the visitor's clock can end the offer early but never extend it", async () => {
  const back = world({ start: CLOSE - 2 * MIN, server: (now, i) => (i === 1 ? honest(now) : never()) });
  await back.run(1000); back.skew(-30 * 24 * 60 * MIN); await back.run(10 * MIN); assert.equal(back.shown(), false); assert.ok(back.seen.at(-1)[0] <= CLOSE);
});

test("the public page shows the server's own answer at once, checks it right away, and still ends on time offline", async () => {
  const w = world({ start: CLOSE - 3 * MIN, server: never, initial: { open: true, msUntilClose: 3 * MIN } });
  assert.equal(w.shown(), true); await w.run(0); assert.equal(w.asks, 1);
  await w.run(4 * MIN); assert.equal(w.shown(), false); assert.ok(w.seen.at(-1)[0] <= CLOSE);
  const over = world({ start: CLOSE + MIN, server: honest, initial: { open: false, msUntilClose: null } });
  await over.run(60 * MIN); over.watch.wake(); assert.deepEqual([over.shown(), over.asks, over.timers()], [false, 0, 0]);
});

test("a page the browser kept from before the close (restored tab) is corrected at once, or within a minute with no connection", async () => {
  const old = { open: true, msUntilClose: 10 * 24 * 60 * MIN };
  const w = world({ start: CLOSE + 60 * MIN, server: honest, initial: old }); await w.run(1); assert.equal(w.shown(), false);
  const off = world({ start: CLOSE + 60 * MIN, server: never, initial: old }); await off.run(OFFER_PAGE_GOOD_FOR_MS); assert.equal(off.shown(), false);
});

test("a late answer to an older question is ignored, and leaving the page stops everything", async () => {
  const give = []; const w = world({ start: CLOSE - MIN, server: () => new Promise((r) => give.push(r)) });
  await w.run(1); w.watch.wake(); await w.run(1);
  give[1]({ open: false, msUntilClose: null }); await w.run(1); give[0]({ open: true, msUntilClose: MIN }); await w.run(1);
  assert.deepEqual(w.seen.map((x) => x[1]), [false]);
  const g = world({ start: CLOSE - MIN, server: honest }); await g.run(1); g.watch.stop(); const n = g.seen.length; await g.run(10 * MIN); assert.equal(g.seen.length, n); assert.equal(g.timers(), 0);
});
