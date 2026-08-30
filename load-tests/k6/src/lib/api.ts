import http, { RefinedResponse, ResponseType } from "k6/http";
import { BASE_URL, EVENT_ID } from "./config";

export interface EventRow {
	id: string;
	name: string;
	capacity: number;
	availableSeats: number;
}

export interface Stats {
	eventId: string;
	capacity: number;
	availableSeats: number;
	bookings: number;
	seatsBooked: number;
	oversold: number;
}

export interface Booking {
	id: string;
	eventId: string;
	userId: string;
	seats: number;
	idempotencyKey: string;
	fingerprint: string;
	createdAt: string;
}

export type Res = RefinedResponse<ResponseType | undefined>;

const JSON_CT = { "Content-Type": "application/json" };

export interface BookArgs {
	userId: string;
	idempotencyKey: string;
	seats?: number;
	eventId?: string;
	tags?: Record<string, string>;
}

export function book(args: BookArgs): Res {
	const eventId = args.eventId ?? EVENT_ID;
	return http.post(
		`${BASE_URL}/events/${eventId}/book`,
		JSON.stringify({ userId: args.userId, seats: args.seats ?? 1 }),
		{
			headers: { ...JSON_CT, "Idempotency-Key": args.idempotencyKey },
			tags: args.tags,
		},
	);
}

/** POST /book with a hand-built request — for the missing-header guard. */
export function bookRaw(
	body: string,
	headers: Record<string, string>,
	eventId: string = EVENT_ID,
): Res {
	return http.post(`${BASE_URL}/events/${eventId}/book`, body, { headers });
}

export function reset(): Res {
	return http.post(`${BASE_URL}/admin/reset`);
}

export function getEvent(eventId: string = EVENT_ID): Res {
	return http.get(`${BASE_URL}/events/${eventId}`);
}

export function getStats(
	eventId: string = EVENT_ID,
	tags?: Record<string, string>,
): Res {
	return http.get(`${BASE_URL}/events/${eventId}/stats`, { tags });
}
