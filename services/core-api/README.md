# core-api

Deliberately **naive** seat-booking API for a scaling lab. It oversells seats
under concurrency on purpose — this is the baseline to load-test and then fix
step by step. Do not add concurrency control here.

## Stack

NestJS 10, TypeScript, Prisma, PostgreSQL. Node 20+, npm.

## Endpoints

| Method | Path | Description |
| ------ | ---- | ----------- |
| GET  | `/events/:eventId/seats` | `[{ id, label, booked }]` |
| GET  | `/events/:eventId/stats` | `{ eventId, capacity, totalBookings, oversoldSeats }` |
| POST | `/events/:eventId/seats/:seatId/book` | body `{ userId }` → creates a booking |
| POST | `/admin/reset` | deletes all bookings → `{ deletedBookings }` (dev only) |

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

# 5. seed (event evt_demo + seats A1..A100)
npm run db:seed

# 6. run
npm run start:dev
```

## The naive booking path

`BookingService.book()` does: find seat → check for existing booking (409 if
found) → `await sleep(BOOK_DELAY_MS)` → insert. No transaction, no lock, no
unique constraint. `Booking.seatId` is intentionally not unique.
