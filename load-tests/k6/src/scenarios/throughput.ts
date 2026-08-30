import { check } from "k6";
import exec from "k6/execution";
import http from "k6/http";
import { Counter } from "k6/metrics";
import { Options, Stage } from "k6/options";
import { book, EventRow, getEvent, getStats, reset } from "../lib/api";
import {
	EVENT_COUNT,
	EVENT_PREFIX,
	SLO_ERROR_RATE,
	SLO_P95_MS,
	TP_HOLD_DURATION,
	TP_HOLD_RPS,
	TP_MAX_RPS,
	TP_MAX_VUS,
	TP_MODE,
	TP_START_RPS,
	TP_STEP_DURATION,
	TP_STEP_RPS,
	TP_WRITE_RATIO,
} from "../lib/config";
import { durationToSeconds } from "../lib/util";

/**
 * How many requests per second can the backend sustain?
 *
 * Hits BASE_URL only — today that is core-api directly, later a load balancer /
 * gateway. Load is spread across EVENT_COUNT big-capacity events (EVENT_PREFIX +
 * 0..N-1, seeded by `npm run db:seed`) so no single event row lock is the
 * ceiling: this measures the request pipeline, the DB connection pool and write
 * throughput, not contention on one row.
 *
 *   TP_MODE=ramp (default)  climb RPS in TP_STEP_RPS steps from TP_START_RPS to
 *                           TP_MAX_RPS; abort the moment p95 > SLO_P95_MS or the
 *                           error rate > SLO_ERROR_RATE. The last step's RPS
 *                           before the abort is roughly the ceiling. Every
 *                           request is tagged {rps:<step target>} so the summary
 *                           shows exactly where latency/errors broke.
 *
 *   TP_MODE=hold            hold TP_HOLD_RPS for TP_HOLD_DURATION and pass/fail
 *                           it against the SLO. Use this to confirm a candidate
 *                           number the ramp suggested.
 *
 * For a real throughput number set BOOK_DELAY_MS=0 on core-api and give it a
 * bigger DB pool (`?connection_limit=` in DATABASE_URL).
 */

http.setResponseCallback(http.expectedStatuses(200, 201, 400, 404, 409, 422));

const ABORTING = TP_MODE === "ramp";
const STEP_SECONDS = durationToSeconds(TP_STEP_DURATION);
const WRITE_PERCENT = Math.round(TP_WRITE_RATIO * 100);

const soldOut = new Counter("book_sold_out_409");

function stepTargets(): number[] {
	const targets = [TP_START_RPS];
	for (let r = TP_START_RPS + TP_STEP_RPS; r <= TP_MAX_RPS; r += TP_STEP_RPS) {
		targets.push(r);
	}
	return targets;
}

function rampStages(): Stage[] {
	const [first, ...rest] = stepTargets();
	return [
		{ duration: "10s", target: first },
		...rest.map((target) => ({ duration: TP_STEP_DURATION, target })),
	];
}

/**
 * Always-pass thresholds on tagged sub-metrics, purely to force k6 to break
 * them out in the text summary — this is how you see the per-step latency climb
 * and the throughput plateau.
 */
function breakoutThresholds(): Record<string, string[]> {
	const out: Record<string, string[]> = {
		"http_req_duration{op:book}": ["p(95)>=0"],
		"http_req_duration{op:read}": ["p(95)>=0"],
		"http_reqs{op:book}": ["count>=0"],
		"http_reqs{op:read}": ["count>=0"],
	};
	if (ABORTING) {
		for (const rps of stepTargets()) {
			out[`http_req_duration{rps:${rps}}`] = ["p(95)>=0", "p(99)>=0"];
			out[`http_reqs{rps:${rps}}`] = ["count>=0"];
			out[`http_req_failed{rps:${rps}}`] = ["rate>=0"];
		}
	}
	return out;
}

export const options: Options = {
	scenarios:
		TP_MODE === "hold"
			? {
					hold: {
						executor: "constant-arrival-rate",
						rate: TP_HOLD_RPS,
						timeUnit: "1s",
						duration: TP_HOLD_DURATION,
						preAllocatedVUs: Math.min(200, TP_MAX_VUS),
						maxVUs: TP_MAX_VUS,
					},
				}
			: {
					ramp: {
						executor: "ramping-arrival-rate",
						startRate: TP_START_RPS,
						timeUnit: "1s",
						stages: rampStages(),
						preAllocatedVUs: Math.min(200, TP_MAX_VUS),
						maxVUs: TP_MAX_VUS,
					},
				},
	thresholds: {
		http_req_failed: [
			{
				threshold: `rate < ${SLO_ERROR_RATE}`,
				abortOnFail: ABORTING,
				delayAbortEval: "20s",
			},
		],
		http_req_duration: [
			{
				threshold: `p(95) < ${SLO_P95_MS}`,
				abortOnFail: ABORTING,
				delayAbortEval: "20s",
			},
		],
		...breakoutThresholds(),
	},
};

interface SetupData {
	eventCount: number;
}

export function setup(): SetupData {
	const r = reset();
	if (r.status !== 200 && r.status !== 201) {
		throw new Error(`POST /admin/reset -> ${r.status}. Is the backend up?`);
	}

	const lastId = `${EVENT_PREFIX}${EVENT_COUNT - 1}`;
	const probe = getEvent(lastId);
	if (probe.status !== 200) {
		throw new Error(
			`GET /events/${lastId} -> ${probe.status}. Seed the load events first: ` +
				`cd services/core-api && SEED_LOAD_EVENTS=${EVENT_COUNT} npm run db:seed`,
		);
	}
	const row = probe.json() as unknown as EventRow;
	console.log(
		`mode=${TP_MODE} events=${EVENT_COUNT} (capacity ${row.capacity} each) ` +
			`write=${WRITE_PERCENT}% SLO(p95<${SLO_P95_MS}ms, err<${SLO_ERROR_RATE})`,
	);
	if (ABORTING) {
		console.log(
			`ramp: ${TP_START_RPS} -> ${TP_MAX_RPS} rps, +${TP_STEP_RPS} every ${TP_STEP_DURATION}`,
		);
	} else {
		console.log(`hold: ${TP_HOLD_RPS} rps for ${TP_HOLD_DURATION}`);
	}
	return { eventCount: EVENT_COUNT };
}

/** The step target RPS in effect right now — used only as a tag for the summary. */
function currentTargetRps(): number {
	if (!ABORTING) {
		return TP_HOLD_RPS;
	}
	const elapsed = exec.instance.currentTestRunDuration / 1000;
	const step = Math.max(0, Math.ceil((elapsed - 10) / STEP_SECONDS));
	return Math.min(TP_START_RPS + step * TP_STEP_RPS, TP_MAX_RPS);
}

export default function (): void {
	const rps = String(currentTargetRps());
	const eventId = `${EVENT_PREFIX}${exec.scenario.iterationInTest % EVENT_COUNT}`;
	const isWrite = exec.scenario.iterationInTest % 100 < WRITE_PERCENT;

	if (isWrite) {
		const res = book({
			eventId,
			userId: `tp_${exec.vu.idInTest}`,
			seats: 1,
			idempotencyKey: `tp_${exec.vu.idInTest}_${exec.scenario.iterationInTest}`,
			tags: { op: "book", rps },
		});
		if (res.status === 409) {
			soldOut.add(1);
		}
		check(
			res,
			{ "book -> 201 or 409": (r) => r.status === 201 || r.status === 409 },
			{ op: "book", rps },
		);
	} else {
		const res = getStats(eventId, { op: "read", rps });
		check(res, { "read -> 200": (r) => r.status === 200 }, { op: "read", rps });
	}
}

export function teardown(): void {
	console.log("");
	console.log("read the numbers:");
	console.log("  http_reqs (rate) ..... sustained throughput, req/s");
	console.log(
		"  http_req_duration .... latency; split by {op:book} / {op:read} / {rps:<step>}",
	);
	console.log(
		"  http_req_failed ...... error rate (5xx, timeouts, refused connections)",
	);
	console.log(
		"  dropped_iterations ... arrival rate could not get a free VU -> the backend",
	);
	console.log(
		"                         is not keeping up (raise TP_MAX_VUS, or this is the ceiling)",
	);
	if (ABORTING) {
		console.log(
			"  ramp aborted early => ceiling ~ the highest {rps:<step>} bucket that still met the SLO",
		);
	}
	if (Number(TP_WRITE_RATIO) > 0) {
		console.log(
			"  book_sold_out_409 .... raise event capacity via SEED_LOAD_CAPACITY if this is non-zero",
		);
	}
}
