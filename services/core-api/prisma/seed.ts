import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// evt_demo: small, for the booking-integrity test (fast, deterministic sellout).
const DEMO_CAPACITY = Number(process.env.SEED_DEMO_CAPACITY ?? 100);

// evt_load_0..N-1: big capacity, for the throughput benchmark. Load is spread
// across them so no single event row lock is the bottleneck.
const LOAD_EVENTS = Number(process.env.SEED_LOAD_EVENTS ?? 50);
const LOAD_CAPACITY = Number(process.env.SEED_LOAD_CAPACITY ?? 100_000);

async function main() {
	// Idempotent: wipe everything first (order matters for FKs).
	await prisma.booking.deleteMany();
	await prisma.event.deleteMany();

	await prisma.event.create({
		data: {
			id: "evt_demo",
			name: "Demo Show",
			capacity: DEMO_CAPACITY,
			availableSeats: DEMO_CAPACITY,
		},
	});

	if (LOAD_EVENTS > 0) {
		await prisma.event.createMany({
			data: Array.from({ length: LOAD_EVENTS }, (_, i) => ({
				id: `evt_load_${i}`,
				name: `Load Event ${i}`,
				capacity: LOAD_CAPACITY,
				availableSeats: LOAD_CAPACITY,
			})),
		});
	}

	console.log(
		`Seeded evt_demo (${DEMO_CAPACITY} seats) + ${LOAD_EVENTS} load events ` +
			`evt_load_0..${LOAD_EVENTS - 1} (${LOAD_CAPACITY} seats each).`,
	);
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
