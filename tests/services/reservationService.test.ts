import {
    describe,
    test,
    expect,
    jest,
    beforeEach,
} from "@jest/globals";

const findFirstMock = jest.fn<
    (args: unknown) => Promise<{ id: string } | null>
>();

// Arrange: create a mock for Prisma
type MockSpot = {
    id: string;
    capacity: number;
    pricePerNight: number;
};

const findUniqueMock = jest.fn<
    (args: unknown) => Promise<MockSpot | null>
>();

const createMock = jest.fn<
    (args: unknown) => Promise<{
        id: string;
        totalPrice: number;
    }>
>();

const transactionClient = {
    spot: {
        findUnique: findUniqueMock,
    },
    reservation: {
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

const sendReservationNotificationsMock = jest.fn<
    (reservationId: string) => Promise<void>
>();

jest.unstable_mockModule(
    "../../src/services/reservationNotificationService.js",
    () => ({
        sendReservationNotifications:
            sendReservationNotificationsMock,
    })
);

const { createReservation } = await import(
    "../../src/services/reservationService.js"
);

describe("createReservation", () => {
    const spot = {
        id: "spot-1",
        capacity: 4,
        pricePerNight: 35,
    };

    const reservationData = {
        spotId: "spot-1",
        firstName: "Pascal",
        lastName: "Mol",
        street: "Voorbeeldstraat",
        houseNumber: "12A",
        postalCode: "1234 AB",
        city: "Den Bosch",
        email: "pascal@example.com",
        phone: "0612345678",
        guests: 2,
        arrivalDate: new Date("2026-07-10"),
        departureDate: new Date("2026-07-13"),
    };
    beforeEach(() => {
        findUniqueMock.mockReset();
        findFirstMock.mockReset();
        createMock.mockReset();
        sendReservationNotificationsMock.mockReset();
        sendReservationNotificationsMock.mockResolvedValue(undefined);
        transactionMock.mockClear();
    });
    test("throws NotFoundError when spot does not exist", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(null);

        const reservation = {
            ...reservationData,
            spotId: "non-existing-spot",
        };

        // Act & Assert
        await expect(
            createReservation(reservation)
        ).rejects.toThrow("Spot");

        expect(findUniqueMock).toHaveBeenCalledWith({
            where: {
                id: "non-existing-spot",
            },
        });
        expect(createMock).not.toHaveBeenCalled();
    });

    test("rejects a reservation when capacity is exceeded", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue({
            id: "spot-1",
            capacity: 2,
            pricePerNight: 35,
        });

        const reservation = {
            ...reservationData,
            guests: 3,
        };

        // Act & Assert
        await expect(
            createReservation(reservation)
        ).rejects.toThrow("Too many guests for this camping spot");

        expect(findUniqueMock).toHaveBeenCalledWith({
            where: {
                id: "spot-1",
            },
        });
        expect(createMock).not.toHaveBeenCalled();
    });

    test("rejects overlapping reservations", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(spot);

        findFirstMock.mockResolvedValue({
            id: "existing-reservation-1",
        });

        // Act & Assert
        await expect(
            createReservation(reservationData)
        ).rejects.toThrow(
            "This camping spot is already reserved for the selected dates."
        );

        expect(findFirstMock).toHaveBeenCalledWith({
            where: {
                spotId: "spot-1",
                status: {
                    in: ["PENDING", "CONFIRMED"],
                },
                arrivalDate: {
                    lt: reservationData.departureDate,
                },
                departureDate: {
                    gt: reservationData.arrivalDate,
                },
            },
            select: {
                id: true,
            },
        });

        expect(createMock).not.toHaveBeenCalled();
        expect(
            sendReservationNotificationsMock
        ).not.toHaveBeenCalled();
    });

    test("creates a reservation when the spot is available", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(spot);
        findFirstMock.mockResolvedValue(null);

        const createdReservation = {
            id: "reservation-1",
            totalPrice: 105,
        };

        createMock.mockResolvedValue(createdReservation);

        // Act
        const result = await createReservation(reservationData);

        // Assert
        expect(result).toEqual(createdReservation);

        expect(createMock).toHaveBeenCalledWith({
            data: {
                ...reservationData,
                pricePerNight: 35,
                totalPrice: 105,
            },
        });

        expect(
            sendReservationNotificationsMock
        ).toHaveBeenCalledWith("reservation-1");
    });

    test("returns the reservation even when notification fails", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(spot);
        findFirstMock.mockResolvedValue(null);

        const createdReservation = {
            id: "reservation-1",
            totalPrice: 105,
        };

        createMock.mockResolvedValue(createdReservation);

        sendReservationNotificationsMock.mockRejectedValue(
            new Error("Email service unavailable")
        );

        const consoleErrorMock = jest
            .spyOn(console, "error")
            .mockImplementation(() => { });

        try {
            // Act
            const result = await createReservation(reservationData);

            // Assert
            expect(result).toEqual(createdReservation);
            expect(consoleErrorMock).toHaveBeenCalled();
        } finally {
            consoleErrorMock.mockRestore();
        }
    });

    test("creates the reservation inside a transaction", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(spot);
        findFirstMock.mockResolvedValue(null);

        createMock.mockResolvedValue({
            id: "reservation-1",
            totalPrice: 105,
        });

        // Act
        await createReservation(reservationData);

        // Assert
        expect(transactionMock).toHaveBeenCalledTimes(1);

        expect(transactionMock).toHaveBeenCalledWith(
            expect.any(Function),
        );
    });
});