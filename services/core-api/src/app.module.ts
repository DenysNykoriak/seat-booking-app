import { Module } from "@nestjs/common";
import { AdminModule } from "./admin/admin.module";
import { BookingModule } from "./booking/booking.module";
import { EventsModule } from "./events/events.module";
import { PrismaModule } from "./prisma/prisma.module";

@Module({
	imports: [PrismaModule, BookingModule, EventsModule, AdminModule],
})
export class AppModule {}
