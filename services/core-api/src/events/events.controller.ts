import { Controller, Get, Param } from "@nestjs/common";
import { EventsService } from "./events.service";

@Controller("events/:eventId")
export class EventsController {
	constructor(private readonly eventsService: EventsService) {}

	@Get()
	get(@Param("eventId") eventId: string) {
		return this.eventsService.get(eventId);
	}

	@Get("stats")
	stats(@Param("eventId") eventId: string) {
		return this.eventsService.stats(eventId);
	}
}
