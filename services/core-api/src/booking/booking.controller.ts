import {
	BadRequestException,
	Body,
	Controller,
	Headers,
	Param,
	Post,
} from "@nestjs/common";
import { BookingService } from "./booking.service";
import { BookDto } from "./dto/book.dto";

@Controller("events/:eventId")
export class BookingController {
	constructor(private readonly bookingService: BookingService) {}

	@Post("book")
	book(
		@Param("eventId") eventId: string,
		@Headers("idempotency-key") idempotencyKey: string | undefined,
		@Body() body: BookDto,
	) {
		if (!idempotencyKey?.trim()) {
			throw new BadRequestException("Idempotency-Key header is required");
		}
		return this.bookingService.book(
			eventId,
			body.userId,
			body.seats ?? 1,
			idempotencyKey.trim(),
		);
	}
}
