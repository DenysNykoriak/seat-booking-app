import { env } from "./env";

// The backend under test. Today this is core-api directly; later it will be a
// load balancer / gateway in front of it. Every scenario hits this and nothing
// else.
export const BASE_URL = env("BASE_URL", "http://localhost:3000");

// The single small event the booking-integrity test rushes to sell out.
export const EVENT_ID = env("EVENT_ID", "evt_demo");

// ---------------------------------------------------------------------------
// booking-integrity.ts — does the system ever sell a seat twice or turn one
// user action into two bookings?
// ---------------------------------------------------------------------------

// Duplicate-click phase: DUP_ACTIONS distinct "user actions" (one Idempotency-
// Key each), every one fired concurrently and repeatedly by ~DUP_VUS/DUP_ACTIONS
// virtual users — a rage-click / retry storm.
export const DUP_ACTIONS = Number(env("DUP_ACTIONS", "20"));
export const DUP_VUS = Number(env("DUP_VUS", "60"));
export const DUP_DURATION = env("DUP_DURATION", "30s");

// Sellout phase: fresh key per request at a constant arrival rate, driving the
// event's capacity to zero under heavy row-lock contention.
export const SELLOUT_RATE = Number(env("SELLOUT_RATE", "150"));
export const SELLOUT_DURATION = env("SELLOUT_DURATION", "40s");
export const SELLOUT_MAX_VUS = Number(env("SELLOUT_MAX_VUS", "500"));

// ---------------------------------------------------------------------------
// throughput.ts — how many requests per second can the backend sustain?
// ---------------------------------------------------------------------------

// Load is spread across a pool of big-capacity events (EVENT_PREFIX + 0..N-1,
// seeded by `npm run db:seed`) so the per-event row lock is NOT the ceiling —
// this test measures the request pipeline, connection pool and DB, not lock
// contention on one row.
export const EVENT_PREFIX = env("EVENT_PREFIX", "evt_load_");
export const EVENT_COUNT = Number(env("EVENT_COUNT", "50"));

// "ramp" = climb RPS in steps until an SLO breaks (quick ceiling scan).
// "hold" = hold one RPS for a while and pass/fail it (confirm a candidate).
export const TP_MODE = env("TP_MODE", "ramp");

export const TP_START_RPS = Number(env("TP_START_RPS", "100"));
export const TP_MAX_RPS = Number(env("TP_MAX_RPS", "3000"));
export const TP_STEP_RPS = Number(env("TP_STEP_RPS", "100"));
export const TP_STEP_DURATION = env("TP_STEP_DURATION", "15s");

export const TP_HOLD_RPS = Number(env("TP_HOLD_RPS", "500"));
export const TP_HOLD_DURATION = env("TP_HOLD_DURATION", "60s");

// Fraction of requests that are POST /book (the rest are GET .../stats).
export const TP_WRITE_RATIO = Number(env("TP_WRITE_RATIO", "0.9"));
export const TP_MAX_VUS = Number(env("TP_MAX_VUS", "2000"));

// SLO the ramp aborts on / the hold is graded against.
export const SLO_P95_MS = Number(env("SLO_P95_MS", "800"));
export const SLO_ERROR_RATE = Number(env("SLO_ERROR_RATE", "0.01"));
