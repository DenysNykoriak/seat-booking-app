# core-api

Seat-booking API for a scaling lab. Bookings are counted against an event's
`availableSeats`; the book path uses **pessimistic row locking** on the Event
row so concurrent bookers are serialized and the event cannot be oversold.

## Stack

NestJS 10, TypeScript, Prisma, PostgreSQL. Node 20+, npm.

## Model

- `Event { id, name, capacity, availableSeats, bookings[] }`
- `Booking { id, eventId, userId, seats, idempotencyKey, fingerprint, createdAt }`
  — no seat model, just an event ref + a seat count. `UNIQUE(userId, idempotencyKey)`.

## Endpoints

| Method | Path | Description |
| ------ | ---- | ----------- |
| GET  | `/events/:eventId` | the event row |
| GET  | `/events/:eventId/stats` | `{ eventId, capacity, availableSeats, bookings, seatsBooked, oversold }` |
| POST | `/events/:eventId/book` | header `Idempotency-Key` (required), body `{ userId, seats? }` (default 1). `201` = booking created; `200` + `Idempotency-Replayed: true` = replay of an existing booking |
| POST | `/admin/reset` | deletes all bookings, restores `availableSeats = capacity` → `{ deletedBookings }` (dev only) |

## Run

```bash
cd services/core-api

# 1. install deps
npm install

# 2. start postgres (any Postgres works; example with Docker)
docker run --name core-api-pg -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_USER=postgres -e POSTGRES_DB=core_api \
  -p 5432:5432 -d postgres:16

# 3. config
cp .env.example .env

# 4. push schema
npm run db:push

# 5. seed (event evt_demo, capacity 100)
npm run db:seed

# 6. run
npm run start:dev
```

## API reference

Interactive [Scalar](https://scalar.com) reference, built from the
controller/DTO decorators, at **`GET /reference`** (`http://localhost:3000/reference`).
Served automatically unless `NODE_ENV=production`.

Export the raw OpenAPI spec:

```bash
npm run openapi:export            # -> ./openapi.json
npm run openapi:export -- /tmp/spec.json
```

## The booking path

`BookingService.book()` runs in one transaction:

1. look up `Booking` by `(userId, idempotencyKey)`
   - found, same fingerprint → return it as `200` + `Idempotency-Replayed: true` (replay)
   - found, different fingerprint → `422`
2. `SELECT ... FOR UPDATE` on the Event row (404 if missing)
3. `availableSeats < seats` → `409`
4. `await sleep(BOOK_DELAY_MS)` — proves the lock serializes bookers
5. decrement `availableSeats` by `seats`
6. insert `Booking` → `201`

The transaction uses `maxWait`/`timeout` of 20s (`BOOK_TX_*_MS` env) because a
queued booker can wait a long time on the row lock before Prisma's 5s default.

The row lock forces concurrent bookers for the same event to run one at a time.
A concurrent duplicate (same key, first request still in flight) both passes
step 1, then loses the race on the `UNIQUE(userId, idempotencyKey)` constraint
at step 6 → `409`.

## Idempotency

No Redis. The key is client-supplied (`Idempotency-Key` header — a UUID the
client generates once per user action and reuses on every retry). A **new**
intentional purchase (e.g. "buy 2 more seats") uses a **new** key. The server
never infers retry-vs-new-intent from the payload.

The `fingerprint` = `sha256(userId | eventId | seats)` — no timestamp — and only
guards against a key being reused for a different body.
