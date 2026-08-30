import { Controller, Post } from "@nestjs/common";
import { ApiCreatedResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../prisma/prisma.service";
import { ResetResultEntity } from "./entities/reset-result.entity";

@ApiTags("admin")
@Controller("admin")
export class AdminController {
	constructor(private readonly prisma: PrismaService) {}

	@Post("reset")
	@ApiOperation({
		summary: "Reset the lab",
		description:
			"Deletes every booking and restores each event's availableSeats to its capacity so the lab can be re-run from a clean slate. Dev only.",
	})
	@ApiCreatedResponse({ type: ResetResultEntity })
	async reset() {
		return this.prisma.$transaction(async (tx) => {
			const { count } = await tx.booking.deleteMany();
			await tx.$executeRaw`UPDATE "Event" SET "availableSeats" = "capacity"`;
			return { deletedBookings: count };
		});
	}
}
