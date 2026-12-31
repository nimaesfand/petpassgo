// Practice mode for preview builds only. Stands in for Supabase with sample data held
// in the browser (sessionStorage), so pages can be clicked through and tested without
// signing in. Nothing here ever reaches the real database.

const USER = { id: "sandbox-user", email: "sample@petpassgo.test", user_metadata: { full_name: "Sample Owner" } };
const KEY = "ppg-sandbox-db-v2";

export const SAMPLE_PHOTO = "/images/stock-dog.jpg";

function seed() {
  const now = new Date().toISOString();
  return {
    pets: [{
      id: "pet-benny", user_id: USER.id, name: "Benny", animal_type: "Dog", role: "Service animal",
      breed: "Dachshund", sex: "Male", color: "Red", weight_lb: null, date_of_birth: "2021-04-12",
      photo_url: "sandbox/biscuit.jpg", microchip_number: "985112003456789",
      emergency_contact_name: "Sample Owner", emergency_contact_phone: "555-0100",
      vet_name: "Sample Vet Clinic", vet_phone: "555-0199", allergies: null, medications: null,
      about_bio: null, housing_notes: null, handler_name: "Sample Owner",
      passport_no: "PPG-000-0001", passport_issued_at: null, public_slug: "biscuit-sample", verify_code: "SAMP-LE7K-Q3XA",
      show_dob_on_public: true, show_weight_on_public: false, show_sex_on_public: true, show_color_on_public: true,
      show_about_on_public: true, show_medical_on_public: false, show_contact_on_public_id: true,
      show_documents_on_public: false, show_housing_on_public: false, show_travel_on_public: false,
      created_at: now, updated_at: now,
    }],
    pet_health_records: [
      { id: "h1", pet_id: "pet-benny", user_id: USER.id, kind: "vaccine", name: "Rabies", date_given: "2025-05-01", expires_on: "2028-05-01", clinic: "Sample Vet Clinic", notes: null, show_to_finder: false },
      { id: "h2", pet_id: "pet-benny", user_id: USER.id, kind: "vaccine", name: "DHPP", date_given: "2025-05-01", expires_on: "2026-12-01", clinic: "Sample Vet Clinic", notes: null, show_to_finder: false },
    ],
    pet_measurements: [], documents: [], pet_providers: [],
    trips: [{
      id: "trip-hawaii", user_id: USER.id, pet_id: "pet-benny", origin: "LAX", destination: "HNL", airline: "Alaska Airlines",
      travel_date: new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10), return_date: new Date(Date.now() + 28 * 864e5).toISOString().slice(0, 10),
      status: "paid", paid: true, paid_at: now, created_at: now, animal_type: "Dog", role: "Service animal", pet_travel: "cabin", connecting: false, second_airline: null,
      flight_number: null, return_flight_number: null, details_first_viewed_at: null, service_kind: null,
    }], trip_requirement_status: [], pet_share_cards: [],
    pet_lost_reports: [], finder_messages: [], pet_scans: [], purchases: [], memberships: [], pet_activation: [],
  };
}

function readStore() {
  try { const s = sessionStorage.getItem(KEY); if (s) return s; } catch {}
  try { return localStorage.getItem(KEY); } catch {}
  return null;
}

function load() {
  try { const s = readStore(); if (s) return JSON.parse(s); } catch {}
  return seed();
}

export function resetSandbox() {
  try { sessionStorage.removeItem(KEY); } catch {}
  try { localStorage.removeItem(KEY); } catch {}
}

function practiceRequested() {
  try { return new URLSearchParams(window.location.search).get("practice") === "1"; } catch { return false; }
}

// Other pages (print, tags, the finder page) leave /sandbox/pets, so they need
// the same practice data if this browser still has it. A new tab does not share
// sessionStorage, so practice links also carry ?practice=1 and the copy in localStorage.
export function ensureSandbox() {
  if (typeof window === "undefined") return false;
  if (window.__ppgSandbox) return true;
  try {
    const hasSession = !!sessionStorage.getItem(KEY);
    const hasLocal = !!localStorage.getItem(KEY);
    if (!hasSession && !(practiceRequested() && hasLocal)) return false;
  } catch { return false; }
  window.__ppgSandbox = createSandboxClient();
  return true;
}

export function practiceHref(href) {
  if (typeof window === "undefined" || !window.__ppgSandbox) return href;
  const url = new URL(href, window.location.origin);
  url.searchParams.set("practice", "1");
  return url.pathname + url.search + url.hash;
}

export function sandboxBackHref() {
  return typeof window !== "undefined" && window.__ppgSandbox ? "/sandbox/pets?tab=vault&practice=1" : "/account?tab=vault";
}

export function createSandboxClient() {
  const db = load();
  const blobs = {};
  const save = () => {
    const raw = JSON.stringify(db);
    try { sessionStorage.setItem(KEY, raw); } catch {}
    try { localStorage.setItem(KEY, raw); } catch {}
  };
  save();
  let n = 0;
  const id = () => `sb-${Date.now().toString(36)}-${(n++).toString(36)}`;

  function query(table) {
    const st = { op: "select", filters: [], order: [], limit: null, single: null, payload: null };
    const cmp = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), undefined, { numeric: true });
    const api = {
      select() { return api; },
      insert(p) { st.op = "insert"; st.payload = p; return api; },
      upsert(p) { st.op = "upsert"; st.payload = p; return api; },
      update(p) { st.op = "update"; st.payload = p; return api; },
      delete() { st.op = "delete"; return api; },
      eq(k, v) { st.filters.push((r) => String(r[k]) === String(v)); return api; },
      neq(k, v) { st.filters.push((r) => String(r[k]) !== String(v)); return api; },
      in(k, a) { const s = (a || []).map(String); st.filters.push((r) => s.includes(String(r[k]))); return api; },
      is(k, v) { st.filters.push((r) => (r[k] ?? null) === v); return api; },
      gt(k, v) { st.filters.push((r) => cmp(r[k], v) > 0); return api; },
      gte(k, v) { st.filters.push((r) => cmp(r[k], v) >= 0); return api; },
      lt(k, v) { st.filters.push((r) => cmp(r[k], v) < 0); return api; },
      lte(k, v) { st.filters.push((r) => cmp(r[k], v) <= 0); return api; },
      match(o) { Object.entries(o || {}).forEach(([k, v]) => api.eq(k, v)); return api; },
      order(k, o = {}) { st.order.push([k, o.ascending !== false]); return api; },
      limit(x) { st.limit = x; return api; },
      single() { st.single = "one"; return api; },
      maybeSingle() { st.single = "maybe"; return api; },
      then(res, rej) { return Promise.resolve().then(run).then(res, rej); },
    };
    for (const m of ["not", "or", "ilike", "like", "filter", "contains", "range", "returns", "abortSignal", "throwOnError", "csv"]) api[m] = () => api;

    function run() {
      const rows = (db[table] ||= []);
      const hit = (r) => st.filters.every((f) => f(r));
      const stamp = new Date().toISOString();
      let data;
      if (st.op === "insert" || st.op === "upsert") {
        const list = (Array.isArray(st.payload) ? st.payload : [st.payload]).map((p) => ({ id: id(), user_id: USER.id, created_at: stamp, uploaded_at: stamp, ...p }));
        list.forEach((r) => { const i = rows.findIndex((x) => x.id === r.id); if (i >= 0) rows[i] = { ...rows[i], ...r }; else rows.push(r); });
        data = list; save();
      } else if (st.op === "update") {
        data = rows.filter(hit);
        data.forEach((r) => Object.assign(r, st.payload, { updated_at: stamp }));
        save();
      } else if (st.op === "delete") {
        data = rows.filter(hit);
        db[table] = rows.filter((r) => !hit(r));
        save();
      } else {
        data = rows.filter(hit).map((r) => ({ ...r }));
        for (const [k, asc] of [...st.order].reverse()) data.sort((a, b) => (a[k] == null) - (b[k] == null) || (asc ? 1 : -1) * cmp(a[k], b[k]));
        if (st.limit != null) data = data.slice(0, st.limit);
      }
      if (st.single) {
        const one = data[0] || null;
        if (!one && st.single === "one") return { data: null, error: { message: "No rows" } };
        return { data: one, error: null };
      }
      return { data, error: null, count: data.length };
    }
    return api;
  }

  const session = { access_token: "sandbox", user: USER };
  return {
    from: (t) => query(t),
    rpc: async (name, args) => {
      if (name === "my_membership") return { data: true, error: null };
      if (name === "get_trip_requirements") {
        const t = (db.trips || []).find((x) => x.id === args?.p_trip_id) || {};
        const q = new URLSearchParams({ airline: t.airline || "Any", second: t.second_airline || "Any", animal: t.animal_type || "Dog", role: t.role || "Pet", types: (args?.p_trip_types || ["domestic"]).join(",") });
        try { const r = await fetch(`/api/sandbox/requirements?${q}`); return { data: r.ok ? await r.json() : [], error: null }; } catch { return { data: [], error: null }; }
      }
      return { data: null, error: null };
    },
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      getUser: async () => ({ data: { user: USER }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null }),
      updateUser: async () => ({ data: { user: USER }, error: null }),
    },
    storage: {
      from: () => ({
        upload: async (path, file) => { try { blobs[path] = URL.createObjectURL(file); } catch {} return { data: { path }, error: null }; },
        remove: async () => ({ data: [], error: null }),
        createSignedUrl: async (path) => ({ data: { signedUrl: blobs[path] || SAMPLE_PHOTO }, error: null }),
        createSignedUrls: async (paths) => ({ data: paths.map((p) => ({ path: p, signedUrl: blobs[p] || SAMPLE_PHOTO })), error: null }),
        getPublicUrl: (path) => ({ data: { publicUrl: blobs[path] || SAMPLE_PHOTO } }),
        download: async () => ({ data: null, error: { message: "Not in practice mode" } }),
      }),
    },
    channel: () => { const c = { on: () => c, subscribe: () => c, unsubscribe() {} }; return c; },
    removeChannel: () => {},
  };
}
