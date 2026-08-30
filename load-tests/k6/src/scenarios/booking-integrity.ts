import { check, sleep } from "k6";
import exec from "k6/execution";
import http from "k6/http";
import { Counter, Trend } from "k6/metrics";
import { Options } from "k6/options";
import {
	BookArgs,
	Booking,
	book,
	bookRaw,
	EventRow,
	getEvent,
	getStats,
	Res,
	reset,
	Stats,
} from "../lib/api";
import {
	BASE_URL,
	DUP_ACTIONS,
	DUP_DURATION,
	DUP_VUS,
	EVENT_ID,
	SELLOUT_DURATION,
	SELLOUT_MAX_VUS,
	SELLOUT_RATE,
} from "../lib/config";
import { durationToSeconds } from "../lib/util";

/**
 * Does the seat-booking system ever break its two hard promises?
 *
 *   A. A seat is never sold twice — the event cannot go over capacity, no
 *      matter how many people rush it at once.
 *   B. One user action is never charged as two bookings — if the client
 *      retries, rage-clicks, or fires the same request from three tabs, the
 *      user still ends up with exactly one booking.
 *
 * Two phases against one small event:
 *
 *   1. duplicateClicks (0 .. DUP_DURATION)
 *      DUP_ACTIONS distinct "user actions" (one Idempotency-Key each). Every
 *      action is hammered concurrently and repeatedly by several VUs. Promise B:
 *      exactly DUP_ACTIONS bookings get created, and every response for a given
 *      action points at that one booking id.
 *
 *   2. sellout (starts after phase 1)
 *      A crowd rushes the event with a fresh key each, at a constant arrival
 *      rate, under heavy row-lock contention. Promise A: seats sell out at
 *      exactly capacity, `oversold` stays 0.
 *
 * teardown then wipes and runs behavioural guards (dedup returns the same
 * booking, a reused key with a different body is refused, a new key books
 * again, a missing key is refused).
 *
 * `checks{phase:correctness}` must be 100% and the domain counters must be
 * exact — any breach fails the run. `checks{phase:load}` is lenient: 5xx while
 * the pessimistic lock + BOOK_DELAY_MS throttle throughput below the offered
 * load is a capacity issue, not a correctness bug (that is what throughput.ts
 * is for).
 */

http.setResponseCallback(http.expectedStatuses(200, 201, 400, 404, 409, 422));

// --- domain counters (must be exact) ---
const doubleBooking = new Counter("double_booking"); // one action -> two booking ids
const oversoldSeats = new Counter("oversold_seats"); // seats sold beyond capacity
const guardFailures = new Counter("guard_failures");
const repeatClickBookings = new Counter("repeat_click_bookings"); // 201s in phase 1
const selloutBookings = new Counter("sellout_bookings"); // 201s in phase 2

// --- informational ---
const duplicatesDeduped = new Counter("duplicates_deduped"); // 200 replays
const duplicatesRejectedInflight = new Counter("duplicates_rejected_inflight"); // 409s
const sellout5xx = new Counter("sellout_5xx");
const bookLatency = new Trend("book_latency_ms", true);

export const options: Options = {
	scenarios: {
		duplicateClicks: {
			executor: "constant-vus",
			exec: "duplicateClicks",
			vus: DUP_VUS,
			duration: DUP_DURATION,
			gracefulStop: "10s",
		},
		sellout: {
			executor: "constant-arrival-rate",
			exec: "sellout",
			rate: SELLOUT_RATE,
			timeUnit: "1s",
			duration: SELLOUT_DURATION,
			preAllocatedVUs: Math.min(100, SELLOUT_MAX_VUS),
			maxVUs: SELLOUT_MAX_VUS,
			startTime: `${durationToSeconds(DUP_DURATION) + 15}s`,
			gracefulStop: "15s",
		},
	},
	thresholds: {
		// correctness — any breach fails the run
		double_booking: ["count == 0"],
		oversold_seats: ["count == 0"],
		guard_failures: ["count == 0"],
		repeat_click_bookings: [`count == ${DUP_ACTIONS}`],
		"checks{phase:correctness}": ["rate == 1.0"],
		// load — lenient, saturation is expected here
		"checks{phase:load}": ["rate > 0.80"],
		http_req_failed: ["rate < 0.5"],
	},
};

interface SetupData {
	capacity: number;
}

export function setup(): SetupData {
	const r = reset();
	if (r.status !== 200 && r.status !== 201) {
		throw new Error(`POST /admin/reset -> ${r.status}. Is the backend up?`);
	}
	const e = getEvent(EVENT_ID);
	if (e.status !== 200) {
		throw new Error(`GET /events/${EVENT_ID} -> ${e.status}`);
	}
	const row = e.json() as unknown as EventRow;
	console.log(
		`event=${EVENT_ID} capacity=${row.capacity} dupActions=${DUP_ACTIONS} dupVUs=${DUP_VUS} selloutRate=${SELLOUT_RATE}/s`,
	);
	if (row.capacity < DUP_ACTIONS) {
		throw new Error(
			`capacity ${row.capacity} < DUP_ACTIONS ${DUP_ACTIONS}; lower DUP_ACTIONS`,
		);
	}
	return { capacity: row.capacity };
}

// --- phase 1: the same user action, fired many times at once ----------------

// module scope = per-VU state that survives across this VU's iterations
const bookingIdForAction: Record<string, string> = {};

function bookRetrying(args: BookArgs): Res {
	let res = book(args);
	let tries = 0;
	// 409 here = another copy of this exact action is mid-transaction; 5xx =
	// lock queue / pool saturation. A real client retries both.
	while ((res.status === 409 || res.status >= 500) && tries < 15) {
		if (res.status === 409) {
			duplicatesRejectedInflight.add(1);
		}
		sleep(0.05 + 0.03 * tries);
		res = book(args);
		tries += 1;
	}
	return res;
}

export function duplicateClicks(): void {
	const n = exec.vu.idInTest % DUP_ACTIONS;
	const action = `action_${n}`;
	const args: BookArgs = {
		userId: `dup_user_${n}`,
		seats: 1,
		idempotencyKey: action,
	};

	const res = bookRetrying(args);
	bookLatency.add(res.timings.duration);

	const settled = check(
		res,
		{
			"dup: request settled (200 or 201)": (r) =>
				r.status === 200 || r.status === 201,
		},
		{ phase: "correctness" },
	);
	if (!settled) {
		return;
	}

	const body = res.json() as unknown as Booking;

	if (res.status === 201) {
		repeatClickBookings.add(1, { action });
	} else {
		duplicatesDeduped.add(1, { action });
	}

	check(
		body,
		{
			"dup: booking is for this action": (b) => b.idempotencyKey === action,
			"dup: booking is 1 seat": (b) => b.seats === 1,
			"dup: 200 means replay, 201 means fresh": () =>
				(res.status === 200) ===
				(res.headers["Idempotency-Replayed"] === "true"),
		},
		{ phase: "correctness" },
	);

	// Promise B: this action must always resolve to the same booking row
	const known = bookingIdForAction[action];
	if (known === undefined) {
		bookingIdForAction[action] = body.id;
	} else if (known !== body.id) {
		doubleBooking.add(1, { action });
		console.error(
			`DOUBLE BOOKING: action ${action} produced booking ${known} AND ${body.id}`,
		);
	}

	sleep(0.1);
}

// --- phase 2: a crowd rushes a scarce event --------------------------------

export function sellout(): void {
	const key = `rush_${exec.vu.idInTest}_${exec.scenario.iterationInTest}`;
	const res = book({
		userId: `rush_user_${exec.vu.idInTest}`,
		seats: 1,
		idempotencyKey: key,
	});
	bookLatency.add(res.timings.duration);

	if (res.status >= 500) {
		sellout5xx.add(1);
	}

	check(
		res,
		{
			"rush: got a seat (201) / sold out (409) / shed (5xx)": (r) =>
				r.status === 201 || r.status === 409 || r.status >= 500,
		},
		{ phase: "load" },
	);
	// a fresh unique key must never dedup (200) or trip the fingerprint (422)
	check(
		res,
		{
			"rush: fresh key never 200/422": (r) =>
				r.status !== 200 && r.status !== 422,
		},
		{ phase: "correctness" },
	);

	if (res.status === 201) {
		selloutBookings.add(1);
	}
}

// --- teardown: final invariants + behavioural guards ----------------------

export function teardown(data: SetupData): void {
	const s = getStats(EVENT_ID);
	if (s.status !== 200) {
		console.error(`GET /events/${EVENT_ID}/stats -> ${s.status}`);
		guardFailures.add(1);
		return;
	}
	const stats = s.json() as unknown as Stats;
	console.log(`--- final stats --- ${JSON.stringify(stats)}`);

	if (stats.oversold > 0) {
		oversoldSeats.add(stats.oversold);
	}

	check(
		stats,
		{
			"final: event not oversold": (x) => x.oversold === 0,
			"final: availableSeats never negative": (x) => x.availableSeats >= 0,
			"final: capacity unchanged": (x) => x.capacity === data.capacity,
			"final: seats math balances": (x) =>
				x.availableSeats === x.capacity - x.seatsBooked,
			"final: bookings never exceed capacity": (x) => x.bookings <= x.capacity,
			"final: sold out": (x) => x.availableSeats === 0,
			"final: every seat sold exactly once": (x) =>
				x.seatsBooked === x.capacity && x.bookings === x.capacity,
		},
		{ phase: "correctness" },
	);

	reset();
	runGuards();
}

function pass(name: string, ok: boolean): void {
	const success = check(null, { [name]: () => ok }, { phase: "correctness" });
	if (!success) {
		guardFailures.add(1);
	}
}

function runGuards(): void {
	const key = `guard_${Date.now()}`;

	const first = book({ userId: "guard_user", seats: 2, idempotencyKey: key });
	pass("guard: first booking -> 201", first.status === 201);

	const again = book({ userId: "guard_user", seats: 2, idempotencyKey: key });
	pass("guard: identical repeat -> 200 (deduped)", again.status === 200);
	pass(
		"guard: dedup response carries Idempotency-Replayed header",
		again.headers["Idempotency-Replayed"] === "true",
	);
	if (first.status === 201 && again.status === 200) {
		const a = first.json() as unknown as Booking;
		const b = again.json() as unknown as Booking;
		pass("guard: dedup returns the SAME booking id", a.id === b.id);
	}

	const changed = book({ userId: "guard_user", seats: 5, idempotencyKey: key });
	pass("guard: same key, different seats -> 422", changed.status === 422);

	const newAction = book({
		userId: "guard_user",
		seats: 2,
		idempotencyKey: `guard2_${Date.now()}`,
	});
	pass(
		"guard: new key -> a real second booking (201)",
		newAction.status === 201,
	);

	const noKey = bookRaw(JSON.stringify({ userId: "guard_user", seats: 1 }), {
		"Content-Type": "application/json",
	});
	pass("guard: no Idempotency-Key -> 400", noKey.status === 400);

	const unknownEvent = http.get(`${BASE_URL}/events/does-not-exist`);
	pass("guard: unknown event -> 404", unknownEvent.status === 404);
}
