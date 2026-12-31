// Keeps an open page honest about the founding offer. Pure: the caller passes in how to ask the server, the timers and the clocks,
// so every path can be tested without a browser.
//
// The rule: the offer may be shown only while a server answer is still good. Each "open" answer is good for a limited time, never
// past the close the server itself reported. When that time is up the offer comes off the page on its own, whether the next request
// succeeded, failed, or never came back. The visitor's clock can end the offer early, never extend it.
import { OFFER_POLL_MS, nextOfferCheckDelay } from "./discover.js";

export const OFFER_TIMEOUT_MS = 8000;             // a request that takes longer is treated as failed
export const OFFER_RETRY_MS = 30 * 1000;          // after a failure
export const OFFER_GOOD_FOR_MS = OFFER_POLL_MS + 60 * 1000; // one missed check is forgiven, a second one is not
export const OFFER_PAGE_GOOD_FOR_MS = 60 * 1000;  // the answer printed in the page itself, counted from when the SERVER wrote it
export const CLOCK_SLACK_MS = 5 * 60 * 1000;      // a visitor's clock may run this far behind before a page's age counts as unknown

// How old the answer printed in a page already is when the page's code starts running. A slow connection can make that long after the
// server wrote it, and a restored tab can make it days. Two clues, and the older one counts:
//   sinceLoad   time since this page began to load. Doesn't depend on the visitor's clock, but knows nothing about a stored copy.
//   the server's own time in the answer against the visitor's clock. Knows about a stored copy, but trusts that clock.
// -> ms, or null when the age can't be told (no server time, or a clock well behind it): then the answer isn't used.
export function pageAnswerAge(answer, wallNow, sinceLoad = 0) {
  if (typeof answer?.at !== "number" || !Number.isFinite(answer.at) || !Number.isFinite(sinceLoad)) return null;
  const byClock = wallNow - answer.at;
  return byClock < -CLOCK_SLACK_MS ? null : Math.max(0, byClock, sinceLoad);
}

// ask(signal) -> Promise<{ open, msUntilClose }>   onChange(open: boolean)
// steady(): ms that only goes forward (performance.now)   wall(): Date.now, which keeps counting while a laptop sleeps
// initial: the answer the server gave with the page ({ open, msUntilClose, at }), or null when there isn't one yet
// sinceLoad: ms since this page began to load
export function watchOffer({ ask, onChange, initial = null, sinceLoad = 0, steady, wall, setTimer = setTimeout, clearTimer = clearTimeout, newAbort = () => new AbortController() }) {
  let stopped = false, over = false, turn = 0, shown, pollTimer = null, endTimer = null, good = null, current = null;

  const show = (open) => { if (!stopped && shown !== open) { shown = open; onChange(open); } };
  const poll = (ms) => { clearTimer(pollTimer); if (!stopped && !over) pollTimer = setTimer(check, ms); };
  const end = () => { good = null; clearTimer(endTimer); show(false); };

  // An "open" answer without a usable countdown contradicts itself and is not trusted. Time spent waiting for it is taken off.
  function accept(answer, waited, goodFor = OFFER_GOOD_FOR_MS) {
    const left = answer?.msUntilClose;
    if (answer?.open !== true || typeof left !== "number" || !Number.isFinite(left)) return false;
    const ms = Math.min(goodFor, left) - waited;
    if (ms <= 0) return false;
    good = { ms, at: steady(), wall: wall() };
    clearTimer(endTimer); endTimer = setTimer(end, ms);
    show(true);
    return true;
  }
  function stillGood() {
    if (!good) return false;
    const w = wall() - good.wall;
    return steady() - good.at < good.ms && w >= 0 && w < good.ms;
  }

  async function check() {
    if (stopped || over) return;
    const mine = ++turn, began = steady();
    current?.abort?.(); // only the newest question matters
    const abort = current = newAbort();
    let limit = null, answer = null;
    try {
      answer = await Promise.race([
        Promise.resolve().then(() => ask(abort.signal)),
        new Promise((_, no) => { limit = setTimer(() => { abort.abort(); no(new Error("timeout")); }, OFFER_TIMEOUT_MS); }),
      ]);
    } catch { answer = null; }
    clearTimer(limit);
    if (stopped || mine !== turn) return;
    current = null;
    if (answer && answer.open === false) { over = true; end(); return; } // the server says it is over: it does not reopen, so stop asking
    if (accept(answer, steady() - began)) { poll(nextOfferCheckDelay(answer.msUntilClose)); return; }
    if (!stillGood()) end(); // never confirmed, or the last confirmation has run out
    poll(OFFER_RETRY_MS);
  }

  // The page's own answer gets only what is left of its minute, not a fresh one, and is checked right away. If it is older than that, or
  // its age can't be told, the standard price shows until the server confirms.
  if (initial && initial.open !== true) { over = true; show(false); }
  else { if (initial) { const age = pageAnswerAge(initial, wall(), sinceLoad); if (age === null || !accept(initial, age, OFFER_PAGE_GOOD_FOR_MS)) show(false); } check(); }

  return {
    // The tab came back (or the laptop woke up): take the offer down first if its time ran out, then ask.
    wake() { if (stopped || over) return; if (good && !stillGood()) end(); check(); },
    stop() { stopped = true; clearTimer(pollTimer); clearTimer(endTimer); current?.abort?.(); },
  };
}
