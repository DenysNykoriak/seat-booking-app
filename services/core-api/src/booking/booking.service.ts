import { createHash } from "node:crypto";
import {
	ConflictException,
	Injectable,
	NotFoundException,
	UnprocessableEntityException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

const BOOK_DELAY_MS = Number(process.env.BOOK_DELAY_MS ?? 50);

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
	) {
		const fp = fingerprint(userId, eventId, seats);

		try {
			return await this.prisma.$transaction(async (tx) => {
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
					return existing;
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
				return tx.booking.create({
					data: { eventId, userId, seats, idempotencyKey, fingerprint: fp },
				});
			});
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
