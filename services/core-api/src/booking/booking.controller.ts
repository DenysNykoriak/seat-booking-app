import { Body, Controller, Param, Post } from '@nestjs/common';
import { BookingService } from './booking.service';
import { BookDto } from './dto/book.dto';

@Controller('events/:eventId/seats/:seatId')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Post('book')
  book(@Param('seatId') seatId: string, @Body() body: BookDto) {
    return this.bookingService.book(seatId, body.userId);
  }
}
