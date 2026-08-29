import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const BOOK_DELAY_MS = Number(process.env.BOOK_DELAY_MS ?? 50);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

@Injectable()
export class BookingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * INTENTIONAL OVERSELL BASELINE — DO NOT "FIX".
   *
   * This check-then-act has a wide-open race: the existence check and the
   * insert are separate statements with an artificial delay between them, no
   * transaction, no row lock, no unique constraint, no version column. Under
   * concurrency two callers both pass the 409 check and both insert, so a seat
   * gets oversold. This is the baseline the scaling lab load-tests and then
   * replaces step by step.
   */
  async book(seatId: string, userId: string) {
    // 1. find the seat; 404 if missing
    const seat = await this.prisma.seat.findUnique({ where: { id: seatId } });
    if (!seat) {
      throw new NotFoundException(`Seat ${seatId} not found`);
    }

    // 2. reject if the seat already has a booking
    const existing = await this.prisma.booking.findFirst({ where: { seatId } });
    if (existing) {
      throw new ConflictException(`Seat ${seatId} is already booked`);
    }

    // 3. widen the race window
    await sleep(BOOK_DELAY_MS);

    // 4. create the booking
    return this.prisma.booking.create({
      data: { seatId, userId },
    });
  }
}
