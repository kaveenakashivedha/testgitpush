import { PrismaClient, UserRole, RoomStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  if ((await prisma.hotelPolicy.count()) === 0) {
    await prisma.hotelPolicy.create({ data: {} });
  }

  const hash = await bcrypt.hash("password123", 12);

  await prisma.userAccount.upsert({
    where: { email: "admin@hotel.com" },
    update: {},
    create: {
      email: "admin@hotel.com",
      passwordHash: hash,
      role: UserRole.ADMIN,
      firstName: "Hotel",
      lastName: "Admin",
    },
  });

  await prisma.userAccount.upsert({
    where: { email: "frontdesk@hotel.com" },
    update: {},
    create: {
      email: "frontdesk@hotel.com",
      passwordHash: hash,
      role: UserRole.FRONT_DESK,
      firstName: "Front",
      lastName: "Desk",
    },
  });

  await prisma.guest.upsert({
    where: { email: "guest@example.com" },
    update: {},
    create: {
      email: "guest@example.com",
      passwordHash: hash,
      firstName: "Jane",
      lastName: "Traveler",
      active: true,
    },
  });

  const amenities = await Promise.all(
    ["Wi-Fi", "Mini Bar", "Ocean View", "King Bed", "Breakfast"].map((name) =>
      prisma.amenity.upsert({
        where: { name },
        update: {},
        create: { name, description: `${name} included` },
      }),
    ),
  );

  let deluxe = await prisma.roomType.findFirst({ where: { name: "Deluxe" } });
  if (!deluxe) {
    deluxe = await prisma.roomType.create({
      data: {
        name: "Deluxe",
        description: "Spacious deluxe room with premium amenities",
        capacity: 2,
      },
    });
  }

  let suite = await prisma.roomType.findFirst({ where: { name: "Executive Suite" } });
  if (!suite) {
    suite = await prisma.roomType.create({
      data: {
        name: "Executive Suite",
        description: "Luxury suite with living area and panoramic views",
        capacity: 4,
      },
    });
  }

  const now = new Date();
  const rateCount = await prisma.rate.count();
  if (rateCount === 0) {
    await prisma.rate.createMany({
      data: [
        { roomTypeId: deluxe.id, nightlyPrice: 149.99, validFrom: now },
        { roomTypeId: suite.id, nightlyPrice: 299.99, validFrom: now },
      ],
    });
  }

  for (let i = 1; i <= 6; i++) {
    const typeId = i <= 4 ? deluxe.id : suite.id;
    const roomNumber = `10${i}`;
    const room = await prisma.room.upsert({
      where: { roomNumber },
      update: {},
      create: {
        roomNumber,
        floor: 1,
        roomTypeId: typeId,
        status: RoomStatus.AVAILABLE,
      },
    });

    const photoCount = await prisma.roomPhoto.count({ where: { roomId: room.id } });
    if (photoCount === 0) {
      await prisma.roomPhoto.create({
        data: {
          roomId: room.id,
          url: `https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=800&sig=${i}`,
          caption: `Room ${room.roomNumber}`,
          displayOrder: 0,
        },
      });
    }

    for (const am of amenities.slice(0, 3)) {
      await prisma.roomAmenity.upsert({
        where: { roomId_amenityId: { roomId: room.id, amenityId: am.id } },
        update: {},
        create: { roomId: room.id, amenityId: am.id },
      });
    }
  }

  console.log("Seed complete.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });