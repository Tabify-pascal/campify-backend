/**
 * @file reservationConcurrency.test.ts
 * @author Pascal Thomasse Mol
 * @since 2026-12-17
 */

import {
    describe,
    test,
    expect,
    jest,
    beforeAll,
    beforeEach,
    afterAll,
} from "@jest/globals";

import { PrismaClient } from "@prisma/client";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { ReservationBody } from "../../src/schemas/reservationSchema.js";
import type { BlookersReservationBody } from "../../src/schemas/blookersReservationSchema.js";
import { ValidationError } from "../../src/errors/ValidationError.js";

// Create an isolated SQLite test database.
const tempDirectory = mkdtempSync(
    join(tmpdir(), "campify-integration-"),
);

const databaseUrl = `file:${join(tempDirectory, "test.db")}`;

const prisma = new PrismaClient({
    datasources: {
        db: {
            url: databaseUrl,
        },
    },
    omit: {
        reservation: {
            checkoutTokenHash: true,
        },
    },
});

// Use the real Prisma client connected to the test database.
jest.unstable_mockModule("../../src/prisma.js", () => ({
    prisma,
}));

// Prevent actual emails from being sent.
jest.unstable_mockModule(
    "../../src/services/reservationNotificationService.js",
    () => ({
        sendReservationNotifications: jest.fn(async () => { }),
        sendReservationStatusNotification: jest.fn(async () => { }),
    }),
);

const { createReservation } = await import(
    "../../src/services/reservationService.js"
);

const { createBlookersReservation } = await import(
    "../../src/services/blookersReservationService.js"
);

const { updateAdminReservationStatus } = await import(
    "../../src/services/adminReservationService.js"
);

const reservationData: ReservationBody = {
    spotId: "test-spot",
    firstName: "Jan",
    lastName: "Jansen",
    email: "jan@example.com",
    phone: "0612345678",
    street: "Voorbeeldstraat",
    houseNumber: "12",
    postalCode: "1234 AB",
    city: "Den Bosch",
    guests: 2,
    arrivalDate: new Date("2027-07-10"),
    departureDate: new Date("2027-07-14"),
};

const blookersData: BlookersReservationBody = {
    reservationId: "blookers-1",
    externalSpotId: "external-test-spot",
    firstName: "Sophie",
    lastName: "Jansen",
    email: "sophie@example.com",
    phone: "0612345678",
    guests: 2,
    arrivalDate: reservationData.arrivalDate,
    departureDate: reservationData.departureDate,
};

/**
 * Ensures that exactly one concurrent operation succeeds
 * and only one active reservation exists.
 */
async function assertSingleReservation(
    requests: Promise<unknown>[],
) {
    const results = await Promise.allSettled(requests);

    const successful = results.filter(
        (result) => result.status === "fulfilled",
    );

    const failed = results.filter(
        (result) => result.status === "rejected",
    );

    expect(successful).toHaveLength(1);
    expect(failed).toHaveLength(1);

    for (const result of failed) {
        if (result.status === "rejected") {
            expect(result.reason).toBeInstanceOf(ValidationError);

            expect(result.reason).toMatchObject({
                statusCode: 400,
                message:
                    "This camping spot is already reserved for the selected dates.",
            });
        }
    }

    const activeReservations = await prisma.reservation.count({
        where: {
            spotId: "test-spot",
            status: {
                in: ["PENDING", "CONFIRMED"],
            },
        },
    });

    expect(activeReservations).toBe(1);
}

describe("Concurrent reservations", () => {
    beforeAll(async () => {
        // Apply the existing migrations to the temporary database.
        execFileSync(
            "npx",
            ["prisma", "migrate", "deploy"],
            {
                env: {
                    ...process.env,
                    DATABASE_URL: databaseUrl,
                },
                stdio: "pipe",
            },
        );

        await prisma.camping.create({
            data: {
                id: "test-camping",
                name: "Test Camping",
                slug: "test-camping",
            },
        });

        await prisma.spot.create({
            data: {
                id: "test-spot",
                campingId: "test-camping",
                externalBookingId: "external-test-spot",
                name: "Test Spot",
                description: "Integration test spot",
                capacity: 4,
                pricePerNight: 35,
                imageUrl: "/test.jpg",
                size: 100,
                electricity: true,
                waterConnection: true,
            },
        });
    }, 60_000);

    beforeEach(async () => {
        await prisma.reservation.deleteMany();
    });

    afterAll(async () => {
        await prisma.$disconnect();

        rmSync(tempDirectory, {
            recursive: true,
            force: true,
        });
    });

    test("prevents two concurrent Campify reservations", async () => {
        await assertSingleReservation([
            createReservation(reservationData),
            createReservation({
                ...reservationData,
                email: "other@example.com",
            }),
        ]);
    }, 30_000);

    test("prevents two concurrent Blookers reservations", async () => {
        await assertSingleReservation([
            createBlookersReservation(blookersData),
            createBlookersReservation({
                ...blookersData,
                reservationId: "blookers-2",
            }),
        ]);
    }, 30_000);

    test("prevents concurrent Campify and Blookers reservations", async () => {
        await assertSingleReservation([
            createReservation(reservationData),
            createBlookersReservation(blookersData),
        ]);
    }, 30_000);

    test("prevents concurrent booking and reservation reactivation", async () => {
        const { notes, ...bookingData } = reservationData;

        const cancelledReservation = await prisma.reservation.create({
            data: {
                ...bookingData,
                ...(notes !== undefined ? { notes } : {}),
                status: "CANCELLED",
                pricePerNight: 35,
                totalPrice: 140,
            },
        });

        await assertSingleReservation([
            createReservation(reservationData),
            updateAdminReservationStatus(
                cancelledReservation.id,
                "CONFIRMED",
                "test-admin",
                "ADMIN",
            ),
        ]);
    }, 30_000);
});