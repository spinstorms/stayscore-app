// Supabase Edge Function: flight-status
// Day-of-flight status (gate, terminal, delay, estimated times) from Aviationstack's FREE plan.
// Guardrails (free plan = 100 requests a month, personal use):
//   1. Only answers from 8 h before departure until 90 min after the timetable departure.
//   2. At most 6 paid lookups per flight per day, shared by every device through flight_status_cache:
//        A 8 h → 2 h before, B 2 h → 60 min, C last 60 min (gate), D 15–90 min after departure (in the air), M halfway through the flight, E 10 min before to 1 h after landing (belt).
//   3. Atomic monthly cap via try_consume_monthly_quota (AVIATIONSTACK_MONTHLY_CAP, default 90).
//   4. No key / cap reached / outside window → { status: "estimate" } and the app keeps its free estimate.
//   5. ?mode=schedule&flight=TG917 (asked only when someone types a flight number into a trip): the usual
//      departure/arrival times, cached for everyone for 60 days, so each flight number costs ~1 request.
// Secret (added by Oliver in Supabase → Edge Functions → Secrets): AVIATIONSTACK_KEY

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const SERVICE = "aviationstack";
const MIN = 60_000;
const HOUR = 3600_000;

function json(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

// Aviationstack labels airport-local times with "+00:00"; keep them as plain local "YYYY-MM-DDTHH:MM".
function local(v: unknown): string | null {
  return typeof v === "string" && v.length >= 16 ? v.slice(0, 16) : null;
}

function normalise(f: any) {
  const d = f?.departure ?? {}, a = f?.arrival ?? {};
  return {
    flightStatus: f?.flight_status ?? null,
    // aircraft type when Aviationstack knows it (e.g. "B789", "A359"); the app shows it with the maker's logo
    aircraft: f?.aircraft?.iata ?? f?.aircraft?.icao ?? null,
    depart: {
      iata: d.iata ?? null, terminal: d.terminal ?? null, gate: d.gate ?? null,
      delay: typeof d.delay === "number" ? d.delay : null,
      scheduled: local(d.scheduled), estimated: local(d.estimated), actual: local(d.actual),
    },
    arrive: {
      iata: a.iata ?? null, terminal: a.terminal ?? null, gate: a.gate ?? null, baggage: a.baggage ?? null,
      delay: typeof a.delay === "number" ? a.delay : null,
      scheduled: local(a.scheduled), estimated: local(a.estimated),
    },
  };
}

async function rest(url: string, key: string, path: string, init: RequestInit = {}) {
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}

const hm = (v: unknown) => (typeof v === "string" && v.length >= 16 ? v.slice(11, 16) : null);

async function consume(sbUrl: string, sbKey: string): Promise<{ allowed: boolean; current_count: number } | null> {
  const rawCap = Number(Deno.env.get("AVIATIONSTACK_MONTHLY_CAP") ?? "90");
  const cap = Number.isFinite(rawCap) ? Math.min(Math.max(Math.floor(rawCap), 0), 95) : 90;
  const q = await rest(sbUrl, sbKey, "rpc/try_consume_monthly_quota", {
    method: "POST", body: JSON.stringify({ p_service: SERVICE, p_monthly_cap: cap }),
  });
  return q.ok ? (await q.json())[0] : null;
}

// Usual times for a flight number, shared by everyone (row flight_date = 1970-01-01), refreshed every 60 days.
async function schedule(flight: string): Promise<Response> {
  if (!/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(flight)) return json({ status: "bad_request" }, 400);
  const apiKey = Deno.env.get("AVIATIONSTACK_KEY");
  const sbUrl = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
  const sbKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!apiKey || !sbUrl || !sbKey) return json({ status: "estimate", reason: "not_configured" });
  const c = await rest(sbUrl, sbKey, `flight_status_cache?flight_iata=eq.${flight}&flight_date=eq.1970-01-01&select=payload,fetched_at`);
  const cached = c.ok ? (await c.json())[0] : undefined;
  // a found schedule is kept 60 days; "not found" only 6 hours (one bad answer must not hide a flight for two months)
  if (cached && Date.now() - Date.parse(cached.fetched_at) < (cached.payload ? 60 * 24 : 6) * HOUR) {
    return cached.payload ? json({ status: "schedule", ...cached.payload }) : json({ status: "estimate", reason: "not_found" });
  }
  const quota = await consume(sbUrl, sbKey);
  if (!quota?.allowed) return cached?.payload ? json({ status: "schedule", ...cached.payload }) : json({ status: "estimate", reason: "cap_reached" });
  const api = await fetch(`https://api.aviationstack.com/v1/flights?access_key=${encodeURIComponent(apiKey)}&flight_iata=${flight}&limit=5`);
  const body = api.ok ? await api.json() : null;
  const rows: any[] = Array.isArray(body?.data) ? body.data : [];
  const timed = rows.filter((x) => hm(x?.departure?.scheduled) && hm(x?.arrival?.scheduled));
  // the airline's own row first: a codeshare row (e.g. Qatar Airways selling BA800) gave the wrong airline (Oliver 10 Dec)
  const own = (x: any) => !x?.flight?.codeshared && String(x?.flight?.iata ?? "").toUpperCase() === flight;
  const sameCarrier = (x: any) => String(x?.airline?.iata ?? "").toUpperCase() === flight.slice(0, 2);
  const r = timed.find(own) ?? timed.find(sameCarrier) ?? timed[0] ?? null;
  const airline = r ? (sameCarrier(r) ? r.airline?.name : r.flight?.codeshared?.airline_name ?? r.airline?.name) ?? null : null;
  const payload = r
    ? { fromCode: r.departure?.iata ?? null, toCode: r.arrival?.iata ?? null, departTime: hm(r.departure.scheduled), arriveTime: hm(r.arrival.scheduled), airline, aircraft: r.aircraft?.iata ?? r.aircraft?.icao ?? null }
    : null;
  // only remember a real answer: an API error (or error body) must not be stored as "not found"
  if (api.ok && !body?.error) {
    await rest(sbUrl, sbKey, "flight_status_cache", {
      method: "POST", headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ flight_iata: flight, flight_date: "1970-01-01", payload, lookups: 1, fetched_at: new Date().toISOString() }),
    });
  }
  return payload ? json({ status: "schedule", ...payload }) : json({ status: "estimate", reason: api.ok && !body?.error ? "not_found" : "api_error" });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const u = new URL(req.url);
    const flight = (u.searchParams.get("flight") ?? "").toUpperCase().replace(/\s+/g, "");
    if (u.searchParams.get("mode") === "schedule") return await schedule(flight);
    const date = u.searchParams.get("date") ?? "";            // local departure date YYYY-MM-DD
    const departUtc = Date.parse(u.searchParams.get("departUtc") ?? "");
    if (!/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(flight) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !isFinite(departUtc)) {
      return json({ status: "bad_request" }, 400);
    }

    const now = Date.now();
    const toGo = departUtc - now;
    if (toGo > 8 * HOUR) return json({ status: "estimate", reason: "too_early", opensAt: new Date(departUtc - 8 * HOUR).toISOString() });
    // Four looks per flight (Oliver 11 Dec, happy to use more calls): A 8 h-2 h (times, terminal, any delay),
    // B 2 h-60 min (fresh delay), C last 60 min (the gate), D 15-90 min after the timetable departure (took off,
    // actual departure, new landing estimate). Each window answers once for every device.
    // E: from 10 min before landing to 1 h after (baggage belt, arrival terminal), when the app sends arriveUtc
    const arriveUtc = Date.parse(u.searchParams.get("arriveUtc") ?? "");
    const toLand = isFinite(arriveUtc) ? arriveUtc - now : NaN;
    const inE = isFinite(toLand) && toLand <= 10 * MIN && toLand > -60 * MIN;
    // M: halfway through the flight (40-60% of the way), still on time or late? (Oliver 11 Dec)
    const span = isFinite(arriveUtc) ? Math.max(1, arriveUtc - departUtc) : NaN;
    const flown = isFinite(span) ? (now - departUtc) / span : NaN;
    const inM = !inE && isFinite(flown) && flown >= 0.4 && flown <= 0.6;
    if (!inE && !inM && toGo <= -90 * MIN) return json({ status: "estimate", reason: "departed" });
    if (!inE && !inM && toGo <= 0 && toGo > -15 * MIN) return json({ status: "estimate", reason: "taxiing" });
    const window = inE ? "E" : inM ? "M" : toGo > 2 * HOUR ? "A" : toGo > 60 * MIN ? "B" : toGo > 0 ? "C" : "D";
    const windowStart = {
      A: departUtc - 8 * HOUR, B: departUtc - 2 * HOUR, C: departUtc - 60 * MIN, D: departUtc + 15 * MIN,
      M: departUtc + 0.4 * (isFinite(span) ? span : 0), E: (isFinite(arriveUtc) ? arriveUtc : departUtc) - 10 * MIN,
    }[window];

    const apiKey = Deno.env.get("AVIATIONSTACK_KEY");
    const sbUrl = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
    const sbKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!apiKey || !sbUrl || !sbKey) return json({ status: "estimate", reason: "not_configured" });

    // Shared cache: reuse anything fetched inside the current window.
    const cacheRes = await rest(sbUrl, sbKey,
      `flight_status_cache?flight_iata=eq.${flight}&flight_date=eq.${date}&select=payload,lookups,fetched_at`);
    const cached = cacheRes.ok ? (await cacheRes.json())[0] : undefined;
    if (cached && Date.parse(cached.fetched_at) >= windowStart) {
      return cached.payload
        ? json({ status: "live", fetchedAt: cached.fetched_at, ...cached.payload })
        : json({ status: "estimate", reason: "not_found" });
    }
    if (cached && cached.lookups >= 6) {
      return cached.payload ? json({ status: "live", fetchedAt: cached.fetched_at, ...cached.payload }) : json({ status: "estimate", reason: "not_found" });
    }

    const rawCap = Number(Deno.env.get("AVIATIONSTACK_MONTHLY_CAP") ?? "90");
    const cap = Number.isFinite(rawCap) ? Math.min(Math.max(Math.floor(rawCap), 0), 95) : 90;
    const q = await rest(sbUrl, sbKey, "rpc/try_consume_monthly_quota", {
      method: "POST", body: JSON.stringify({ p_service: SERVICE, p_monthly_cap: cap }),
    });
    const quota = q.ok ? (await q.json())[0] : null;
    if (!quota?.allowed) {
      return cached?.payload
        ? json({ status: "live", fetchedAt: cached.fetched_at, ...cached.payload })
        : json({ status: "estimate", reason: "cap_reached" });
    }

    const api = await fetch(`https://api.aviationstack.com/v1/flights?access_key=${encodeURIComponent(apiKey)}&flight_iata=${flight}&limit=10`);
    const body = api.ok ? await api.json() : null;
    const rows: any[] = Array.isArray(body?.data) ? body.data : [];
    const match = rows.find((r) => r?.flight_date === date) ?? null;
    const payload = match ? normalise(match) : null;
    const fetchedAt = new Date().toISOString();

    await rest(sbUrl, sbKey, "flight_status_cache", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ flight_iata: flight, flight_date: date, payload, lookups: (cached?.lookups ?? 0) + 1, fetched_at: fetchedAt }),
    });

    return payload
      ? json({ status: "live", fetchedAt, ...payload, used: quota.current_count, cap })
      : json({ status: "estimate", reason: api.ok ? "not_found" : "api_error" });
  } catch (e) {
    return json({ status: "estimate", reason: "error", detail: String(e).slice(0, 200) });
  }
});
