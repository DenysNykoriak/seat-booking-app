import { ApiProperty } from "@nestjs/swagger";

export class ResetResultEntity {
	@ApiProperty({
		example: 58,
		description: "How many Booking rows were deleted.",
	})
	deletedBookings!: number;
}
