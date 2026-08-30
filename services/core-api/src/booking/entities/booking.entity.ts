import { ApiProperty } from "@nestjs/swagger";

/** A confirmed booking of one or more seats for an event. */
export class BookingEntity {
	@ApiProperty({ example: "clx0000000000booking0001" })
	id!: string;

	@ApiProperty({ example: "evt_demo" })
	eventId!: string;

	@ApiProperty({ example: "user_17" })
	userId!: string;

	@ApiProperty({ example: 2, description: "Seats bought in this booking." })
	seats!: number;

	@ApiProperty({
		example: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
		description:
			"The client-supplied Idempotency-Key this booking was created under.",
	})
	idempotencyKey!: string;

	@ApiProperty({
		example: "9f2c1e0b7a…",
		description:
			"sha256(userId | eventId | seats). Reusing the key with a different body is rejected against this.",
	})
	fingerprint!: string;

	@ApiProperty({ example: "2026-08-30T12:00:00.000Z", format: "date-time" })
	createdAt!: string;
}
