import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from "class-validator";

export class BookDto {
	@ApiProperty({ example: "user_17", description: "Who the booking is for." })
	@IsString()
	@IsNotEmpty()
	userId!: string;

	@ApiPropertyOptional({
		example: 1,
		minimum: 1,
		default: 1,
		description: "Seats to buy. Part of the idempotency fingerprint.",
	})
	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	seats?: number;
}
