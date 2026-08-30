import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const CAPACITY = 100;

async function main() {
	// Idempotent: wipe everything first (order matters for FKs).
	await prisma.booking.deleteMany();
	await prisma.event.deleteMany();

	await prisma.event.create({
		data: {
			id: "evt_demo",
			name: "Demo Show",
			capacity: CAPACITY,
			availableSeats: CAPACITY,
		},
	});

	console.log(`Seeded event evt_demo with ${CAPACITY} available seats.`);
}

main()
	.then(async () => {
		await prisma.$disconnect();
	})
	.catch(async (err) => {
		console.error(err);
		await prisma.$disconnect();
		process.exit(1);
	});
