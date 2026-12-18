import {
    describe,
    test,
    expect,
    jest,
    beforeEach,
} from "@jest/globals";

import type { BlookersReservationBody } from "../../src/schemas/blookersReservationSchema.js";

const spot = {
    id: "spot-1",
    capacity: 4,
    pricePerNight: 35,
};

const reservationData: BlookersReservationBody = {
    reservationId: "blookers-123",
    externalSpotId: "external-spot-1",
    firstName: "Jan",
    lastName: "Jansen",
    email: "jan@example.com",
    phone: "0612345678",
    guests: 2,
    arrivalDate: new Date("2026-07-10"),
    departureDate: new Date("2026-07-13"),
};

const findExternalReservationMock = jest.fn<
    (args: unknown) => Promise<{ id: string } | null>
>();

const findSpotMock = jest.fn<
    (args: unknown) => Promise<typeof spot | null>
>();

const findFirstMock = jest.fn<
    (args: unknown) => Promise<{ id: string } | null>
>();

const createMock = jest.fn<
    (args: unknown) => Promise<{
        id: string;
        totalPrice: number;
    }>
>();

const transactionClient = {
    spot: {
        findUnique: findSpotMock,
    },
    reservation: {
        findUnique: findExternalReservationMock,
        findFirst: findFirstMock,
        create: createMock,
    },
};

const transactionMock = jest.fn(
    async (
        callback: (tx: typeof transactionClient) => Promise<unknown>,
    ) => callback(transactionClient),
);

jest.unstable_mockModule("../../src/prisma.js", () => ({
    prisma: {
        ...transactionClient,
        $transaction: transactionMock,
    },
}));

const sendNotificationMock = jest.fn<
    (id: string) => Promise<void>
>();

jest.unstable_mockModule(
    "../../src/services/reservationNotificationService.js",
    () => ({
        sendReservationNotifications: sendNotificationMock,
    }),
);

const { createBlookersReservation } = await import(
    "../../src/services/blookersReservationService.js"
);

describe("createBlookersReservation", () => {
    beforeEach(() => {
        transactionMock.mockClear();
        findExternalReservationMock.mockReset();
        findSpotMock.mockReset();
        findFirstMock.mockReset();
        createMock.mockReset();
        sendNotificationMock.mockReset();

        findExternalReservationMock.mockResolvedValue(null);
        findSpotMock.mockResolvedValue(spot);
        findFirstMock.mockResolvedValue(null);
        sendNotificationMock.mockResolvedValue(undefined);
    });

    test("rejects an existing external reservation", async () => {
        // Arrange
        findExternalReservationMock.mockResolvedValue({
            id: "existing-reservation",
        });

        // Act & Assert
        await expect(
            createBlookersReservation(reservationData),
        ).rejects.toThrow(
            "This Blookers reservation already exists",
        );

        expect(findSpotMock).not.toHaveBeenCalled();
        expect(createMock).not.toHaveBeenCalled();
        expect(sendNotificationMock).not.toHaveBeenCalled();
    });

    test("rejects an unknown external camping spot", async () => {
        // Arrange
        findSpotMock.mockResolvedValue(null);

        // Act & Assert
        await expect(
            createBlookersReservation(reservationData),
        ).rejects.toThrow("Spot");

        expect(createMock).not.toHaveBeenCalled();
        expect(sendNotificationMock).not.toHaveBeenCalled();
    });

    test("rejects a reservation when capacity is exceeded", async () => {
        // Act & Assert
        await expect(
            createBlookersReservation({
                ...reservationData,
                guests: 5,
            }),
        ).rejects.toThrow(
            "Too many guests for this camping spot",
        );

        expect(createMock).not.toHaveBeenCalled();
        expect(sendNotificationMock).not.toHaveBeenCalled();
    });

    test("rejects overlapping reservations", async () => {
        // Arrange
        findFirstMock.mockResolvedValue({
            id: "conflicting-reservation",
        });

        // Act & Assert
        await expect(
            createBlookersReservation(reservationData),
        ).rejects.toThrow(
            "This camping spot is already reserved for the selected dates.",
        );

        expect(createMock).not.toHaveBeenCalled();
        expect(sendNotificationMock).not.toHaveBeenCalled();
    });

    test("creates a valid Blookers reservation inside a transaction", async () => {
        // Arrange
        const createdReservation = {
            id: "reservation-1",
            totalPrice: 105,
        };

        createMock.mockResolvedValue(createdReservation);

        // Act
        const result = await createBlookersReservation(
            reservationData,
        );

        // Assert
        expect(result).toEqual(createdReservation);

        expect(transactionMock).toHaveBeenCalledTimes(1);

        expect(findExternalReservationMock).toHaveBeenCalledWith({
            where: {
                source_externalReservationId: {
                    source: "BLOOKERS",
                    externalReservationId: "blookers-123",
                },
            },
        });

        expect(findSpotMock).toHaveBeenCalledWith({
            where: {
                externalBookingId: "external-spot-1",
            },
        });

        expect(createMock).toHaveBeenCalledWith({
            data: {
                spotId: "spot-1",
                firstName: reservationData.firstName,
                lastName: reservationData.lastName,
                email: reservationData.email,
                phone: reservationData.phone,
                guests: reservationData.guests,
                arrivalDate: reservationData.arrivalDate,
                departureDate: reservationData.departureDate,
                pricePerNight: 35,
                totalPrice: 105,
                source: "BLOOKERS",
                externalReservationId: "blookers-123",
                status: "PENDING",
            },
        });

        expect(sendNotificationMock).toHaveBeenCalledWith(
            "reservation-1",
        );
    });
});