# backend load tests (k6)

TypeScript k6 scenarios. Each entry in `config.js` bundles (esbuild) to its own
runnable JS in `dist/`. Every scenario hits **`BASE_URL` only** — core-api
directly today, a load balancer / gateway later.

## Run

```bash
cd load-tests/k6
npm install
cp .env.example .env          # optional; edit knobs

# backend must be running and seeded first:
#   cd ../../services/core-api && npm run db:push && npm run db:seed && npm run start:dev

npm run test:integrity        # correctness — never oversell, never double-book
npm run test:throughput       # capacity  — max sustainable req/s
```

Override any knob without editing `.env`:

```bash
npm run build
k6 run -e TP_MODE=hold -e TP_HOLD_RPS=800 dist/scenarios/throughput.js
```

## `booking-integrity.ts` — correctness

Checks the two hard promises of a booking system:

- **A seat is never sold twice.** No matter how big the crowd, the event never
  goes over capacity.
- **One user action is never two bookings.** Retries, rage-clicks and duplicate
  tabs still leave the user with exactly one booking.

| Phase | What it does | Fails the run if |
| ----- | ------------ | ---------------- |
| `duplicateClicks` | `DUP_ACTIONS` distinct actions (one `Idempotency-Key` each), every one fired concurrently and repeatedly by many VUs | `repeat_click_bookings != DUP_ACTIONS` (a click became an extra booking) or `double_booking > 0` (one action → two booking ids) |
| `sellout` | a crowd rushes `EVENT_ID` with a fresh key each, at `SELLOUT_RATE`/s | `oversold_seats > 0`; final `seatsBooked`/`bookings` ≠ `capacity`, or `availableSeats` ≠ 0 |
| teardown guards | dedup returns the same booking id + `Idempotency-Replayed` header, reused key + different body → `422`, new key → real second booking, no key → `400`, unknown event → `404` | `guard_failures > 0` |

Thresholds split by tag: `checks{phase:correctness}` must be 100%,
`checks{phase:load}` only `> 0.80`, `http_req_failed < 0.5`. 5xx while the
pessimistic lock throttles throughput is a *capacity* problem, not a bug — see
below.

## `throughput.ts` — capacity

Answers "how many req/s can the backend take before it misses its SLO?".
Load is spread across `EVENT_COUNT` big-capacity events (`EVENT_PREFIX` + `0..N-1`,
seeded by `npm run db:seed`) so a single event's row lock is **not** the ceiling —
this measures the request pipeline, the DB pool and write throughput.

| `TP_MODE` | Behaviour |
| --------- | --------- |
| `ramp` (default) | climb `TP_START_RPS` → `TP_MAX_RPS`, `+TP_STEP_RPS` every `TP_STEP_DURATION`; **abort** the moment `p95 > SLO_P95_MS` or error rate `> SLO_ERROR_RATE`. Every request is tagged `{rps:<step>}` — the highest `{rps}` bucket that still met the SLO is roughly the ceiling. |
| `hold` | hold `TP_HOLD_RPS` for `TP_HOLD_DURATION`, pass/fail against the SLO. Use it to confirm a number the ramp suggested. |

`TP_WRITE_RATIO` (default `0.9`) splits requests between `POST /book` and
`GET /events/:id/stats` — both tagged `{op:book}` / `{op:read}` in the summary.

Read: `http_reqs` rate = throughput, `http_req_duration` = latency (by `op` and
`rps`), `http_req_failed` = error rate, `dropped_iterations` = the arrival rate
outran available VUs (raise `TP_MAX_VUS`, or you've hit the wall).

For a real number, run the backend with `BOOK_DELAY_MS=0` and a bigger DB pool
(`?connection_limit=` in `DATABASE_URL`).

## Seeding for throughput

```bash
cd ../../services/core-api
SEED_LOAD_EVENTS=50 SEED_LOAD_CAPACITY=100000 npm run db:seed
```

Keep `EVENT_COUNT` (k6) ≤ `SEED_LOAD_EVENTS` (seed).
