import { Controller, Get, Param } from '@nestjs/common';
import { EventsService } from './events.service';

@Controller('events/:eventId')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get('seats')
  listSeats(@Param('eventId') eventId: string) {
    return this.eventsService.listSeats(eventId);
  }

  @Get('stats')
  stats(@Param('eventId') eventId: string) {
    return this.eventsService.stats(eventId);
  }
}
