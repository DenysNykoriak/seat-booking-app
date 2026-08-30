import { Controller, Post } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Controller("admin")
export class AdminController {
	constructor(private readonly prisma: PrismaService) {}

	// Dev only: wipe every booking and restore each event's availableSeats to its
	// capacity so the lab can be re-run from a clean slate.
	@Post("reset")
	async reset() {
		return this.prisma.$transaction(async (tx) => {
			const { count } = await tx.booking.deleteMany();
			await tx.$executeRaw`UPDATE "Event" SET "availableSeats" = "capacity"`;
			return { deletedBookings: count };
		});
	}
}
