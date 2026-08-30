import { Type } from "class-transformer";
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from "class-validator";

export class BookDto {
	@IsString()
	@IsNotEmpty()
	userId!: string;

	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	seats?: number;
}
