import {
	BadRequestException,
	Body,
	Controller,
	Headers,
	HttpStatus,
	Param,
	Post,
	Res,
} from "@nestjs/common";
import {
	ApiBadRequestResponse,
	ApiConflictResponse,
	ApiCreatedResponse,
	ApiHeader,
	ApiOkResponse,
	ApiOperation,
	ApiParam,
	ApiTags,
	ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import { Response } from "express";
import { BookingService } from "./booking.service";
import { BookDto } from "./dto/book.dto";
import { BookingEntity } from "./entities/booking.entity";

@ApiTags("booking")
@Controller("events/:eventId")
export class BookingController {
	constructor(private readonly bookingService: BookingService) {}

	@Post("book")
	@ApiOperation({
		summary: "Book seats for an event",
	})
	@ApiParam({ name: "eventId", example: "evt_demo" })
	@ApiHeader({
		name: "Idempotency-Key",
		required: true,
		description:
			"Client-generated UUID — one per user action, reused on every retry of that action.",
	})
	@ApiCreatedResponse({ type: BookingEntity, description: "Booking created." })
	@ApiOkResponse({
		type: BookingEntity,
		description:
			"Replay of an existing booking (`Idempotency-Replayed: true`).",
	})
	@ApiBadRequestResponse({ description: "Missing `Idempotency-Key` header." })
	@ApiConflictResponse({
		description:
			"Not enough seats left, or a concurrent request is already holding this key.",
	})
	@ApiUnprocessableEntityResponse({
		description:
			"`Idempotency-Key` already used with a different request body.",
	})
	async book(
		@Param("eventId") eventId: string,
		@Headers("idempotency-key") idempotencyKey: string | undefined,
		@Body() body: BookDto,
		@Res({ passthrough: true }) res: Response,
	) {
		if (!idempotencyKey?.trim()) {
			throw new BadRequestException("Idempotency-Key header is required");
		}

		const { booking, replayed } = await this.bookingService.book(
			eventId,
			body.userId,
			body.seats ?? 1,
			idempotencyKey.trim(),
		);

		// 201 = a booking was created; 200 = this request replayed an existing one
		res.status(replayed ? HttpStatus.OK : HttpStatus.CREATED);
		if (replayed) {
			res.setHeader("Idempotency-Replayed", "true");
		}
		return booking;
	}
}
