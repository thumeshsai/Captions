import { createHmac, randomUUID } from "crypto";
import { auth } from "@clerk/nextjs/server";

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const TOTAL_FREE = 3;
const RESERVATION_TTL_MS = 15 * 60 * 1000;
const SIGNING_SECRET = process.env.CREDITS_SIGNING_SECRET || process.env.CLERK_SECRET_KEY || "captionstudio-dev-secret";

function signReservationToken(userId: string, reservationId: string, createdAt: number): string {
  const payload = `${userId}.${reservationId}.${createdAt}`;
  const sig = createHmac("sha256", SIGNING_SECRET).update(payload).digest("base64url");
  return `v1.${createdAt}.${reservationId}.${sig}`;
}

function verifyReservationToken(userId: string, token: string): { reservationId: string; createdAt: number } | null {
  if (!token.startsWith("v1.")) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const createdAt = Number(parts[1]);
  const reservationId = parts[2];
  const sig = parts[3];
  if (!Number.isFinite(createdAt) || !reservationId || !sig) return null;
  const expected = createHmac("sha256", SIGNING_SECRET).update(`${userId}.${reservationId}.${createdAt}`).digest("base64url");
  if (sig !== expected) return null;
  if (Date.now() - createdAt > RESERVATION_TTL_MS) return null;
  return { reservationId, createdAt };
}

// No per-user exemption: every signed-in user gets the same free credit allowance.
async function isExemptUser(): Promise<boolean> {
  return false;
}

type CreditState = { total: number; used: number; remaining: number };
type Reservation = { id: string; userId: string; status: "reserved" | "committed" | "released"; createdAt: number };

function hasUpstash(): boolean {
  return Boolean(UPSTASH_URL && UPSTASH_TOKEN);
}

export function isCreditsStoreConfigured(): boolean {
  // Persistent store is Upstash. In-memory fallback is available for local/dev but not durable across restarts.
  return true;
}

async function upstash<T = unknown>(command: unknown[]): Promise<T> {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) throw new Error("Credits store is not configured");
  const res = await fetch(`${UPSTASH_URL}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${UPSTASH_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Upstash error (${res.status})`);
  const data = (await res.json()) as { result?: T; error?: string };
  if (data.error) throw new Error(data.error);
  return data.result as T;
}

async function upstashEval<T = unknown>(script: string, keys: string[], args: string[]): Promise<T> {
  return upstash<T>(["EVAL", script, String(keys.length), ...keys, ...args]);
}

export async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw Object.assign(new Error("AUTH_REQUIRED"), { status: 401 });
  return userId;
}

function creditsKey(userId: string) { return `captionstudio:user:${userId}:credits`; }
function reservationKey(userId: string, id: string) { return `captionstudio:user:${userId}:generation:${id}`; }

type Mem = { credits: Map<string, CreditState>; reservations: Map<string, Reservation> };
const g = globalThis as typeof globalThis & { __captionstudioCredits?: Mem };
const mem: Mem = g.__captionstudioCredits ?? (g.__captionstudioCredits = { credits: new Map(), reservations: new Map() });

function memInit(userId: string): CreditState {
  const existing = mem.credits.get(userId);
  if (existing) return existing;
  const created = { total: TOTAL_FREE, used: 0, remaining: TOTAL_FREE };
  mem.credits.set(userId, created);
  return created;
}

function normalizeState(raw: unknown): CreditState {
  if (!raw || typeof raw !== "object") return { total: TOTAL_FREE, used: 0, remaining: TOTAL_FREE };
  const r = raw as Record<string, unknown>;
  const total = TOTAL_FREE;
  const used = typeof r.used === "number" && Number.isFinite(r.used) ? Math.min(total, Math.max(0, Math.floor(r.used))) : 0;
  const remaining = typeof r.remaining === "number" && Number.isFinite(r.remaining) ? Math.min(total, Math.max(0, Math.floor(r.remaining))) : Math.max(0, total - used);
  // reconcile
  const fixedRemaining = Math.max(0, Math.min(total - used, remaining));
  const fixedUsed = Math.min(total, total - fixedRemaining);
  return { total, used: fixedUsed, remaining: fixedRemaining };
}

export async function getCredits(userId: string): Promise<CreditState> {
  if (await isExemptUser()) return { total: TOTAL_FREE, used: 0, remaining: TOTAL_FREE };
  if (!hasUpstash()) return memInit(userId);
  const raw = await upstash<string | null>(["GET", creditsKey(userId)]);
  if (!raw) {
    const initial = { total: TOTAL_FREE, used: 0, remaining: TOTAL_FREE };
    // only set if not exists
    const set = await upstash<string | null>(["SET", creditsKey(userId), JSON.stringify(initial), "NX"]);
    if (set === "OK") return initial;
    const again = await upstash<string | null>(["GET", creditsKey(userId)]);
    return again ? normalizeState(JSON.parse(again)) : initial;
  }
  return normalizeState(JSON.parse(raw));
}

export async function reserveCredit(userId: string): Promise<{ ok: true; reservationId: string; credits: CreditState } | { ok: false; credits: CreditState; code: "NO_CREDITS" }> {
  if (await isExemptUser()) {
    return { ok: true, reservationId: `exempt-${randomUUID()}`, credits: { total: TOTAL_FREE, used: 0, remaining: TOTAL_FREE } };
  }
  if (!hasUpstash()) {
    const state = memInit(userId);
    // expire stale reservations
    for (const [k, r] of mem.reservations) {
      if (r.userId === userId && r.status === "reserved" && Date.now() - r.createdAt > RESERVATION_TTL_MS) {
        r.status = "released";
        state.used = Math.max(0, state.used - 1);
        state.remaining = Math.min(state.total, state.remaining + 1);
        mem.reservations.set(k, r);
      }
    }
    if (state.remaining <= 0) return { ok: false, credits: { ...state }, code: "NO_CREDITS" };
    state.used += 1;
    state.remaining -= 1;
    const rawId = randomUUID();
    const createdAt = Date.now();
    const reservationId = signReservationToken(userId, rawId, createdAt);
    mem.reservations.set(reservationKey(userId, rawId), { id: rawId, userId, status: "reserved", createdAt });
    mem.credits.set(userId, state);
    return { ok: true, reservationId, credits: { ...state } };
  }

  const reservationId = randomUUID();
  const script = `
local creditsKey = KEYS[1]
local resKey = KEYS[2]
local total = tonumber(ARGV[1])
local reservationId = ARGV[2]
local now = ARGV[3]
local ttl = tonumber(ARGV[4])
local raw = redis.call('GET', creditsKey)
local state
if not raw then
  state = { total = total, used = 0, remaining = total }
else
  state = cjson.decode(raw)
  if type(state) ~= 'table' then state = { total = total, used = 0, remaining = total } end
  state.total = total
  state.used = math.max(0, math.min(total, tonumber(state.used) or 0))
  state.remaining = math.max(0, math.min(total - state.used, tonumber(state.remaining) or (total - state.used)))
  state.used = total - state.remaining
end
if state.remaining <= 0 then
  redis.call('SET', creditsKey, cjson.encode(state))
  return cjson.encode({ ok = 0, credits = state, code = 'NO_CREDITS' })
end
state.used = state.used + 1
state.remaining = state.remaining - 1
redis.call('SET', creditsKey, cjson.encode(state))
redis.call('SET', resKey, cjson.encode({ id = reservationId, userId = ARGV[5], status = 'reserved', createdAt = tonumber(now) }), 'PX', ttl)
return cjson.encode({ ok = 1, reservationId = reservationId, credits = state })
`;
  const result = await upstashEval<string>(script, [creditsKey(userId), reservationKey(userId, reservationId)], [String(TOTAL_FREE), reservationId, String(Date.now()), String(RESERVATION_TTL_MS), userId]);
  const parsed = JSON.parse(result) as { ok: number; reservationId?: string; credits: CreditState; code?: "NO_CREDITS" };
  if (!parsed.ok) return { ok: false, credits: normalizeState(parsed.credits), code: "NO_CREDITS" };
  return { ok: true, reservationId: parsed.reservationId as string, credits: normalizeState(parsed.credits) };
}

export async function releaseCredit(userId: string, reservationId: string): Promise<{ ok: boolean; credits: CreditState; released: boolean }> {
  if (await isExemptUser()) return { ok: true, credits: { total: TOTAL_FREE, used: 0, remaining: TOTAL_FREE }, released: false };
  if (!reservationId) return { ok: false, credits: await getCredits(userId), released: false };
  if (!hasUpstash()) {
    const state = memInit(userId);
    const signed = verifyReservationToken(userId, reservationId);
    const rawId = signed?.reservationId ?? reservationId;
    const key = reservationKey(userId, rawId);
    const res = mem.reservations.get(key);
    if (!res || res.status !== "reserved") {
      // Stateless token (serverless) or already settled: treat as idempotent success.
      return { ok: true, credits: { ...state }, released: Boolean(signed) };
    }
    res.status = "released";
    mem.reservations.set(key, res);
    state.used = Math.max(0, state.used - 1);
    state.remaining = Math.min(state.total, state.remaining + 1);
    mem.credits.set(userId, state);
    return { ok: true, credits: { ...state }, released: true };
  }
  const script = `
local creditsKey = KEYS[1]
local resKey = KEYS[2]
local total = tonumber(ARGV[1])
local rawCredits = redis.call('GET', creditsKey)
local state
if not rawCredits then state = { total = total, used = 0, remaining = total } else state = cjson.decode(rawCredits) end
state.total = total
state.used = math.max(0, math.min(total, tonumber(state.used) or 0))
state.remaining = math.max(0, math.min(total - state.used, tonumber(state.remaining) or (total - state.used)))
state.used = total - state.remaining
local rawRes = redis.call('GET', resKey)
if not rawRes then return cjson.encode({ ok = 1, credits = state, released = 0 }) end
local res = cjson.decode(rawRes)
if type(res) ~= 'table' or res.status ~= 'reserved' then return cjson.encode({ ok = 1, credits = state, released = 0 }) end
res.status = 'released'
redis.call('SET', resKey, cjson.encode(res), 'PX', 86400000)
state.used = math.max(0, state.used - 1)
state.remaining = math.min(total, state.remaining + 1)
if state.remaining + state.used ~= total then state.used = total - state.remaining end
redis.call('SET', creditsKey, cjson.encode(state))
return cjson.encode({ ok = 1, credits = state, released = 1 })
`;
  const result = await upstashEval<string>(script, [creditsKey(userId), reservationKey(userId, reservationId)], [String(TOTAL_FREE)]);
  const parsed = JSON.parse(result) as { ok: number; credits: CreditState; released: number };
  return { ok: Boolean(parsed.ok), credits: normalizeState(parsed.credits), released: Boolean(parsed.released) };
}

export async function commitCredit(userId: string, reservationId: string): Promise<{ ok: boolean; credits: CreditState; committed: boolean }> {
  if (await isExemptUser()) return { ok: true, credits: { total: TOTAL_FREE, used: 0, remaining: TOTAL_FREE }, committed: false };
  if (!reservationId) return { ok: false, credits: await getCredits(userId), committed: false };
  if (!hasUpstash()) {
    const state = memInit(userId);
    const signed = verifyReservationToken(userId, reservationId);
    const rawId = signed?.reservationId ?? reservationId;
    const key = reservationKey(userId, rawId);
    const res = mem.reservations.get(key);
    if (!res || res.status !== "reserved") {
      return { ok: true, credits: { ...state }, committed: Boolean(signed) };
    }
    res.status = "committed";
    mem.reservations.set(key, res);
    return { ok: true, credits: { ...state }, committed: true };
  }
  const script = `
local creditsKey = KEYS[1]
local resKey = KEYS[2]
local total = tonumber(ARGV[1])
local rawCredits = redis.call('GET', creditsKey)
local state
if not rawCredits then state = { total = total, used = 0, remaining = total } else state = cjson.decode(rawCredits) end
state.total = total
state.used = math.max(0, math.min(total, tonumber(state.used) or 0))
state.remaining = math.max(0, math.min(total - state.used, tonumber(state.remaining) or (total - state.used)))
state.used = total - state.remaining
local rawRes = redis.call('GET', resKey)
if not rawRes then return cjson.encode({ ok = 1, credits = state, committed = 0 }) end
local res = cjson.decode(rawRes)
if type(res) ~= 'table' or res.status ~= 'reserved' then return cjson.encode({ ok = 1, credits = state, committed = 0 }) end
res.status = 'committed'
redis.call('SET', resKey, cjson.encode(res), 'PX', 86400000)
return cjson.encode({ ok = 1, credits = state, committed = 1 })
`;
  const result = await upstashEval<string>(script, [creditsKey(userId), reservationKey(userId, reservationId)], [String(TOTAL_FREE)]);
  const parsed = JSON.parse(result) as { ok: number; credits: CreditState; committed: number };
  return { ok: Boolean(parsed.ok), credits: normalizeState(parsed.credits), committed: Boolean(parsed.committed) };
}

export async function hasValidReservation(userId: string, reservationId: string): Promise<boolean> {
  if (await isExemptUser()) return true;
  if (!reservationId) return false;
  if (!hasUpstash()) {
    // Stateless signed token works on serverless (Vercel) where memory is not shared.
    const signed = verifyReservationToken(userId, reservationId);
    if (signed) return true;
    const res = mem.reservations.get(reservationKey(userId, reservationId));
    if (!res) return false;
    if (res.status === "reserved") return (Date.now() - res.createdAt) <= RESERVATION_TTL_MS;
    if (res.status === "committed") return true;
    return false;
  }
  const raw = await upstash<string | null>(["GET", reservationKey(userId, reservationId)]);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as Reservation;
    return parsed.status === "reserved" || parsed.status === "committed";
  } catch {
    return false;
  }
}
