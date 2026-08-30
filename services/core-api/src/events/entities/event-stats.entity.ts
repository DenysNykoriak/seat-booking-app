import { ApiProperty } from "@nestjs/swagger";

/** Aggregate booking numbers for one event — what the load test asserts on. */
export class EventStatsEntity {
	@ApiProperty({ example: "evt_demo" })
	eventId!: string;

	@ApiProperty({ example: 100 })
	capacity!: number;

	@ApiProperty({ example: 42 })
	availableSeats!: number;

	@ApiProperty({
		example: 58,
		description: "Number of Booking rows for this event.",
	})
	bookings!: number;

	@ApiProperty({
		example: 58,
		description: "SUM(seats) across those bookings.",
	})
	seatsBooked!: number;

	@ApiProperty({
		example: 0,
		description:
			"max(0, seatsBooked - capacity). Stays 0 while the pessimistic lock holds; a positive value means the event was oversold.",
	})
	oversold!: number;
}
