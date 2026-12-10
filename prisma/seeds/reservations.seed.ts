import type { PrismaClient } from "@prisma/client";
import type { SeedSpots } from "./spots.seed.js";

export async function seedReservations(
    prisma: PrismaClient,
    spots: SeedSpots
) {
    function daysFromNow(days: number): Date {
        const date = new Date();
        date.setUTCHours(0, 0, 0, 0);
        date.setUTCDate(date.getUTCDate() + days);

        return date;
    }

    await prisma.reservation.create({
        data: {
            spotId: spots.bosSpot.id,

            firstName: "Jan",
            lastName: "Jansen",
            email: "jan@example.com",
            phone: "0612345678",

            street: "Voorbeeldstraat",
            houseNumber: "12",
            postalCode: "1234 AB",
            city: "Den Bosch",

            guests: 2,
            arrivalDate: daysFromNow(7),
            departureDate: daysFromNow(11),

            notes: "Graag een rustige plek.",
            pricePerNight: 35,
            totalPrice: 140,

            status: "PENDING",
            paymentStatus: "UNPAID",
            source: "CAMPIFY",
        },
    });

    await prisma.reservation.create({
        data: {
            spotId: spots.meerSpot.id,

            firstName: "Sophie",
            lastName: "De Vries",
            email: "sophie@example.com",
            phone: "0687654321",

            guests: 3,
            arrivalDate: daysFromNow(14),
            departureDate: daysFromNow(18),

            notes: "Reservering via Blookers.",
            pricePerNight: 42,
            totalPrice: 168,

            status: "CONFIRMED",
            paymentStatus: "PAID",
            source: "BLOOKERS",
            externalReservationId: "BLK-DEMO-1001",
        },
    });
}