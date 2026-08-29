import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  async listSeats(eventId: string) {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) {
      throw new NotFoundException(`Event ${eventId} not found`);
    }

    const seats = await this.prisma.seat.findMany({
      where: { eventId },
      include: { _count: { select: { bookings: true } } },
      orderBy: { label: 'asc' },
    });

    return seats.map((seat) => ({
      id: seat.id,
      label: seat.label,
      booked: seat._count.bookings >= 1,
    }));
  }

  async stats(eventId: string) {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) {
      throw new NotFoundException(`Event ${eventId} not found`);
    }

    const seats = await this.prisma.seat.findMany({
      where: { eventId },
      include: { _count: { select: { bookings: true } } },
    });

    const capacity = seats.length;
    const totalBookings = seats.reduce((sum, s) => sum + s._count.bookings, 0);
    const oversoldSeats = seats.filter((s) => s._count.bookings > 1).length;

    return { eventId, capacity, totalBookings, oversoldSeats };
  }
}
