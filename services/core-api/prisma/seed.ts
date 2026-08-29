import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Idempotent: wipe everything first (order matters for FKs).
  await prisma.booking.deleteMany();
  await prisma.seat.deleteMany();
  await prisma.event.deleteMany();

  await prisma.event.create({
    data: {
      id: 'evt_demo',
      name: 'Demo Show',
      seats: {
        create: Array.from({ length: 100 }, (_, i) => ({
          label: `A${i + 1}`,
        })),
      },
    },
  });

  console.log('Seeded event evt_demo with 100 seats (A1..A100).');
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
