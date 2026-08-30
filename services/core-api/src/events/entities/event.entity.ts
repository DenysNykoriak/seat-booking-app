import { ApiProperty } from "@nestjs/swagger";

/** An event with its seat capacity and how many seats are still available. */
export class EventEntity {
	@ApiProperty({ example: "evt_demo" })
	id!: string;

	@ApiProperty({ example: "Demo Show" })
	name!: string;

	@ApiProperty({ example: 100, description: "Total seats — immutable." })
	capacity!: number;

	@ApiProperty({
		example: 42,
		description:
			"Seats still for sale. Decremented inside the booking transaction while the event row is locked.",
	})
	availableSeats!: number;
}
