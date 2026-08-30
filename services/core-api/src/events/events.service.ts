import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class EventsService {
	constructor(private readonly prisma: PrismaService) {}

	async get(eventId: string) {
		const event = await this.prisma.event.findUnique({
			where: { id: eventId },
		});
		if (!event) {
			throw new NotFoundException(`Event ${eventId} not found`);
		}
		return event;
	}

	async stats(eventId: string) {
		const event = await this.prisma.event.findUnique({
			where: { id: eventId },
		});
		if (!event) {
			throw new NotFoundException(`Event ${eventId} not found`);
		}

		const agg = await this.prisma.booking.aggregate({
			where: { eventId },
			_sum: { seats: true },
			_count: true,
		});
		const seatsBooked = agg._sum.seats ?? 0;

		return {
			eventId,
			capacity: event.capacity,
			availableSeats: event.availableSeats,
			bookings: agg._count,
			seatsBooked,
			oversold: Math.max(0, seatsBooked - event.capacity),
		};
	}
}
