import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { BookingModule } from './booking/booking.module';
import { EventsModule } from './events/events.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [PrismaModule, BookingModule, EventsModule, AdminModule],
})
export class AppModule {}
