import {
    describe,
    test,
    expect,
    jest,
    beforeEach,
} from "@jest/globals";

import type { ReservationStatus } from "@prisma/client";

const reservation = {
    id: "reservation-1",
    spotId: "spot-1",
    status: "CANCELLED" as ReservationStatus,
    arrivalDate: new Date("2026-07-10"),
    departureDate: new Date("2026-07-14"),
    spot: {
        campingId: "camping-1",
    },
};

const findUniqueMock = jest.fn<
    (args: unknown) => Promise<typeof reservation | null>
>();

const findFirstMock = jest.fn<
    (args: unknown) => Promise<{ id: string } | null>
>();

const updateMock = jest.fn<
    (args: unknown) => Promise<typeof reservation>
>();

const transactionClient = {
    reservation: {
        findUnique: findUniqueMock,
        findFirst: findFirstMock,
        update: updateMock,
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

const assertCanManageCampingMock = jest.fn<
    (...args: unknown[]) => Promise<void>
>();

jest.unstable_mockModule(
    "../../src/utils/assertCanManageCamping.js",
    () => ({
        assertCanManageCamping: assertCanManageCampingMock,
    }),
);

const sendNotificationMock = jest.fn<
    (id: string, status: ReservationStatus) => Promise<void>
>();

jest.unstable_mockModule(
    "../../src/services/reservationNotificationService.js",
    () => ({
        sendReservationStatusNotification: sendNotificationMock,
    }),
);

const { updateAdminReservationStatus } = await import(
    "../../src/services/adminReservationService.js"
);

describe("updateAdminReservationStatus", () => {
    beforeEach(() => {
        transactionMock.mockClear();
        findUniqueMock.mockReset();
        findFirstMock.mockReset();
        updateMock.mockReset();
        assertCanManageCampingMock.mockReset();
        sendNotificationMock.mockReset();

        findUniqueMock.mockResolvedValue(reservation);
        findFirstMock.mockResolvedValue(null);
        assertCanManageCampingMock.mockResolvedValue(undefined);
        sendNotificationMock.mockResolvedValue(undefined);
    });

    test("rejects reactivation when the spot is already reserved", async () => {
        // Arrange
        findFirstMock.mockResolvedValue({
            id: "conflicting-reservation",
        });

        // Act & Assert
        await expect(
            updateAdminReservationStatus(
                "reservation-1",
                "CONFIRMED",
                "manager-1",
                "MANAGER",
            ),
        ).rejects.toThrow(
            "This camping spot is already reserved for the selected dates.",
        );

        expect(updateMock).not.toHaveBeenCalled();
        expect(sendNotificationMock).not.toHaveBeenCalled();
    });

    test("allows reactivation when the spot is available", async () => {
        // Arrange
        updateMock.mockResolvedValue({
            ...reservation,
            status: "CONFIRMED",
        });

        // Act
        const result = await updateAdminReservationStatus(
            "reservation-1",
            "CONFIRMED",
            "manager-1",
            "MANAGER",
        );

        // Assert
        expect(result?.status).toBe("CONFIRMED");

        expect(updateMock).toHaveBeenCalledTimes(1);

        expect(sendNotificationMock).toHaveBeenCalledWith(
            "reservation-1",
            "CONFIRMED",
        );
    });

    test("excludes the reservation itself from the availability check", async () => {
        // Arrange
        updateMock.mockResolvedValue({
            ...reservation,
            status: "CONFIRMED",
        });

        // Act
        await updateAdminReservationStatus(
            "reservation-1",
            "CONFIRMED",
            "manager-1",
            "MANAGER",
        );

        // Assert
        expect(findFirstMock).toHaveBeenCalledWith({
            where: {
                spotId: "spot-1",
                status: {
                    in: ["PENDING", "CONFIRMED"],
                },
                arrivalDate: {
                    lt: reservation.departureDate,
                },
                departureDate: {
                    gt: reservation.arrivalDate,
                },
                id: {
                    not: "reservation-1",
                },
            },
            select: {
                id: true,
            },
        });
    });

    test("does not check availability when cancelling a reservation", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue({
            ...reservation,
            status: "CONFIRMED",
        });

        updateMock.mockResolvedValue(reservation);

        // Act
        await updateAdminReservationStatus(
            "reservation-1",
            "CANCELLED",
            "manager-1",
            "MANAGER",
        );

        // Assert
        expect(findFirstMock).not.toHaveBeenCalled();
        expect(updateMock).toHaveBeenCalledTimes(1);
    });

    test("does not update or notify when the status is unchanged", async () => {
        // Act
        const result = await updateAdminReservationStatus(
            "reservation-1",
            "CANCELLED",
            "manager-1",
            "MANAGER",
        );

        // Assert
        expect(result).toEqual(reservation);
        expect(findFirstMock).not.toHaveBeenCalled();
        expect(updateMock).not.toHaveBeenCalled();
        expect(sendNotificationMock).not.toHaveBeenCalled();
    });

    test("rejects a status change when the manager has no permission", async () => {
        // Arrange
        assertCanManageCampingMock.mockRejectedValue(
            new Error("Forbidden"),
        );

        // Act & Assert
        await expect(
            updateAdminReservationStatus(
                "reservation-1",
                "CONFIRMED",
                "manager-1",
                "MANAGER",
            ),
        ).rejects.toThrow("Forbidden");

        expect(findFirstMock).not.toHaveBeenCalled();
        expect(updateMock).not.toHaveBeenCalled();
        expect(sendNotificationMock).not.toHaveBeenCalled();
    });

    test("checks manager permissions inside the transaction", async () => {
        // Arrange
        updateMock.mockResolvedValue({
            ...reservation,
            status: "CONFIRMED",
        });

        // Act
        await updateAdminReservationStatus(
            "reservation-1",
            "CONFIRMED",
            "manager-1",
            "MANAGER",
        );

        // Assert
        expect(transactionMock).toHaveBeenCalledTimes(1);

        expect(assertCanManageCampingMock).toHaveBeenCalledWith(
            "manager-1",
            "MANAGER",
            "camping-1",
            transactionClient,
        );
    });
});