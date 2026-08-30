import { createHash } from "node:crypto";
import {
	ConflictException,
	Injectable,
	NotFoundException,
	UnprocessableEntityException,
} from "@nestjs/common";
import { Booking, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export interface BookResult {
	booking: Booking;
	// true => this request matched an existing booking and created nothing
	replayed: boolean;
}

const BOOK_DELAY_MS = Number(process.env.BOOK_DELAY_MS ?? 50);

// Bookers serialize on the Event row lock, so a queued transaction can wait far
// longer than Prisma's 5s default before it even starts its own work.
const TX_OPTIONS = {
	maxWait: Number(process.env.BOOK_TX_MAX_WAIT_MS ?? 20_000),
	timeout: Number(process.env.BOOK_TX_TIMEOUT_MS ?? 20_000),
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function fingerprint(userId: string, eventId: string, seats: number): string {
	return createHash("sha256")
		.update(`${userId}|${eventId}|${seats}`)
		.digest("hex");
}

@Injectable()
export class BookingService {
	constructor(private readonly prisma: PrismaService) {}

	async book(
		eventId: string,
		userId: string,
		seats: number,
		idempotencyKey: string,
	): Promise<BookResult> {
		const fp = fingerprint(userId, eventId, seats);

		try {
			return await this.prisma.$transaction(async (tx): Promise<BookResult> => {
				// 1. idempotency: has this (user, key) already been booked?
				const existing = await tx.booking.findUnique({
					where: { userId_idempotencyKey: { userId, idempotencyKey } },
				});
				if (existing) {
					if (existing.fingerprint !== fp) {
						throw new UnprocessableEntityException(
							"Idempotency-Key already used with a different request body",
						);
					}
					return { booking: existing, replayed: true };
				}

				// 2. lock the event row for the rest of the transaction
				const rows = await tx.$queryRaw<
					{ id: string; availableSeats: number }[]
				>`SELECT "id", "availableSeats" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;

				if (rows.length === 0) {
					throw new NotFoundException(`Event ${eventId} not found`);
				}

				const { availableSeats } = rows[0];

				// 3. reject if not enough seats left
				if (availableSeats < seats) {
					throw new ConflictException(
						`Event ${eventId} has only ${availableSeats} seat(s) left`,
					);
				}

				// 4. artificial delay — proves the lock actually serializes bookers
				await sleep(BOOK_DELAY_MS);

				// 5. consume the seats
				await tx.event.update({
					where: { id: eventId },
					data: { availableSeats: { decrement: seats } },
				});

				// 6. create the booking
				const booking = await tx.booking.create({
					data: { eventId, userId, seats, idempotencyKey, fingerprint: fp },
				});
				return { booking, replayed: false };
			}, TX_OPTIONS);
		} catch (err) {
			// concurrent duplicate lost the race to the UNIQUE constraint
			if (
				err instanceof Prisma.PrismaClientKnownRequestError &&
				err.code === "P2002"
			) {
				throw new ConflictException(
					"A booking with this Idempotency-Key is already in progress",
				);
			}
			throw err;
		}
	}
}
