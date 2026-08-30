import { Controller, Get, Param } from "@nestjs/common";
import {
	ApiNotFoundResponse,
	ApiOkResponse,
	ApiOperation,
	ApiParam,
	ApiTags,
} from "@nestjs/swagger";
import { EventEntity } from "./entities/event.entity";
import { EventStatsEntity } from "./entities/event-stats.entity";
import { EventsService } from "./events.service";

@ApiTags("events")
@ApiParam({ name: "eventId", example: "evt_demo" })
@Controller("events/:eventId")
export class EventsController {
	constructor(private readonly eventsService: EventsService) {}

	@Get()
	@ApiOperation({ summary: "Get an event" })
	@ApiOkResponse({ type: EventEntity })
	@ApiNotFoundResponse({ description: "Event not found" })
	get(@Param("eventId") eventId: string) {
		return this.eventsService.get(eventId);
	}

	@Get("stats")
	@ApiOperation({
		summary: "Booking stats for an event",
		description:
			"Capacity, seats left, booking totals, and the oversold count (0 while the pessimistic lock holds).",
	})
	@ApiOkResponse({ type: EventStatsEntity })
	@ApiNotFoundResponse({ description: "Event not found" })
	stats(@Param("eventId") eventId: string) {
		return this.eventsService.stats(eventId);
	}
}
