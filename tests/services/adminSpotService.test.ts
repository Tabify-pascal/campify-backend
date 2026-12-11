import {
    describe,
    test,
    expect,
    jest,
    beforeEach,
} from "@jest/globals";

import { NotFoundError } from "../../src/errors/NotFoundError.js";
import { ForbiddenError } from "../../src/errors/ForbiddenError.js";

type MockSpot = {
    id: string;
    campingId: string;
    name: string;
    imageUrl: string;
};

const findManyMock = jest.fn<
    (args: unknown) => Promise<MockSpot[]>
>();

const findUniqueMock = jest.fn<
    (args: unknown) => Promise<MockSpot | null>
>();

const createMock = jest.fn<
    (args: unknown) => Promise<MockSpot>
>();

const updateMock = jest.fn<
    (args: unknown) => Promise<MockSpot>
>();

const deleteMock = jest.fn<
    (args: unknown) => Promise<MockSpot>
>();

const deleteManyFeaturesMock = jest.fn<
    (args: unknown) => Promise<{ count: number }>
>();

const assertCanManageCampingMock = jest.fn<
    (
        userId: string,
        role: string,
        campingId: string
    ) => Promise<void>
>();

const transactionMock = jest.fn<
    (callback: (tx: unknown) => Promise<MockSpot>) => Promise<MockSpot>
>();

const transactionClient = {
    spotFeature: {
        deleteMany: deleteManyFeaturesMock,
    },
    spot: {
        update: updateMock,
    },
};

jest.unstable_mockModule("../../src/prisma.js", () => ({
    prisma: {
        spot: {
            findMany: findManyMock,
            findUnique: findUniqueMock,
            create: createMock,
            delete: deleteMock,
        },
        $transaction: transactionMock,
    },
}));

jest.unstable_mockModule(
    "../../src/utils/assertCanManageCamping.js",
    () => ({
        assertCanManageCamping: assertCanManageCampingMock,
    })
);

const {
    getAdminSpots,
    getAdminSpotById,
    createAdminSpot,
    updateAdminSpot,
    deleteAdminSpot,
} = await import(
    "../../src/services/adminSpotService.js"
);

describe("adminSpotService", () => {
    const spot = {
        id: "spot-1",
        campingId: "camping-1",
        name: "Boszicht",
        imageUrl: "/boszicht.jpg",
    };

    const spotData = {
        campingId: "camping-1",
        name: "Boszicht",
        description: "A beautiful camping spot",
        capacity: 4,
        pricePerNight: 25,
        imageUrl: "/boszicht.jpg",
        size: 80,
        electricity: true,
        waterConnection: true,
        features: ["Shade", "WiFi"],
    };

    beforeEach(() => {
        findManyMock.mockReset();
        findUniqueMock.mockReset();
        createMock.mockReset();
        updateMock.mockReset();
        deleteMock.mockReset();
        deleteManyFeaturesMock.mockReset();
        assertCanManageCampingMock.mockReset();
        transactionMock.mockReset();

        assertCanManageCampingMock.mockResolvedValue(undefined);

        transactionMock.mockImplementation(
            async (callback) => callback(transactionClient)
        );
    });

    test("returns all spots for an admin", async () => {
        const spots = [
            {
                id: "spot-1",
                campingId: "camping-1",
                name: "Boszicht",
                imageUrl: "/boszicht.jpg",
            },
        ];

        findManyMock.mockResolvedValue(spots);

        const result = await getAdminSpots("user-1", "ADMIN");

        expect(result).toEqual(spots);

        expect(findManyMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {},
                orderBy: { name: "asc" },
            })
        );
    });

    test("filters spots by assigned camping for a manager", async () => {
        findManyMock.mockResolvedValue([]);

        await getAdminSpots("user-2", "MANAGER");

        expect(findManyMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    camping: {
                        managers: {
                            some: {
                                userId: "user-2",
                            },
                        },
                    },
                },
            })
        );
    });

    test("returns a spot when the user has permission", async () => {
        findUniqueMock.mockResolvedValue(spot);

        const result = await getAdminSpotById(
            "spot-1",
            "user-2",
            "MANAGER"
        );

        expect(result).toEqual(spot);

        expect(assertCanManageCampingMock).toHaveBeenCalledWith(
            "user-2",
            "MANAGER",
            "camping-1"
        );
    });

    test("throws NotFoundError when spot does not exist", async () => {
        findUniqueMock.mockResolvedValue(null);

        await expect(
            getAdminSpotById("bad-id", "user-1", "ADMIN")
        ).rejects.toThrow(NotFoundError);

        expect(assertCanManageCampingMock).not.toHaveBeenCalled();
    });

    test("denies access to a spot without permission", async () => {
        findUniqueMock.mockResolvedValue({
            id: "spot-1",
            campingId: "camping-1",
            name: "Boszicht",
            imageUrl: "/boszicht.jpg",
        });

        assertCanManageCampingMock.mockRejectedValue(
            new ForbiddenError()
        );

        await expect(
            getAdminSpotById("spot-1", "user-2", "MANAGER")
        ).rejects.toThrow(ForbiddenError);
    });

    test("creates a spot with its features", async () => {
        // Arrange
        createMock.mockResolvedValue(spot);

        // Act
        const result = await createAdminSpot(
            spotData,
            "user-1",
            "ADMIN"
        );

        // Assert
        expect(result).toEqual(spot);

        expect(assertCanManageCampingMock).toHaveBeenCalledWith(
            "user-1",
            "ADMIN",
            "camping-1"
        );

        expect(createMock).toHaveBeenCalledWith({
            data: {
                ...spotData,
                features: {
                    create: [
                        { name: "Shade" },
                        { name: "WiFi" },
                    ],
                },
            },
            include: {
                features: true,
                camping: {
                    select: {
                        id: true,
                        name: true,
                        slug: true,
                    },
                },
            },
        });
    });

    test("does not create a spot without permission", async () => {
        // Arrange
        assertCanManageCampingMock.mockRejectedValue(
            new ForbiddenError()
        );

        // Act & Assert
        await expect(
            createAdminSpot(spotData, "user-2", "MANAGER")
        ).rejects.toThrow(ForbiddenError);

        expect(createMock).not.toHaveBeenCalled();
    });

    test("updates a spot and replaces its features within a transaction", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(spot);

        const newData = {
            ...spotData,
            name: "Meerzicht",
            features: ["Waterfront"],
        };

        const updatedSpot = {
            ...spot,
            name: "Meerzicht",
        };

        deleteManyFeaturesMock.mockResolvedValue({ count: 2 });
        updateMock.mockResolvedValue(updatedSpot);

        // Act
        const result = await updateAdminSpot(
            "spot-1",
            newData,
            "user-1",
            "ADMIN"
        );

        // Assert
        expect(result).toEqual(updatedSpot);

        expect(assertCanManageCampingMock).toHaveBeenCalledTimes(2);

        expect(assertCanManageCampingMock).toHaveBeenCalledWith(
            "user-1",
            "ADMIN",
            "camping-1"
        );

        expect(transactionMock).toHaveBeenCalledTimes(1);

        expect(deleteManyFeaturesMock).toHaveBeenCalledWith({
            where: {
                spotId: "spot-1",
            },
        });

        expect(updateMock).toHaveBeenCalledWith({
            where: {
                id: "spot-1",
            },
            data: {
                ...newData,
                features: {
                    create: [
                        { name: "Waterfront" },
                    ],
                },
            },
            include: {
                features: true,
                camping: {
                    select: {
                        id: true,
                        name: true,
                        slug: true,
                    },
                },
            },
        });
    });

    test("does not update a spot without permission", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(spot);

        assertCanManageCampingMock.mockRejectedValue(
            new ForbiddenError()
        );

        // Act & Assert
        await expect(
            updateAdminSpot(
                "spot-1",
                spotData,
                "user-2",
                "MANAGER"
            )
        ).rejects.toThrow(ForbiddenError);

        expect(transactionMock).not.toHaveBeenCalled();
        expect(updateMock).not.toHaveBeenCalled();
        expect(deleteManyFeaturesMock).not.toHaveBeenCalled();
    });

    test("does not move a spot to an unauthorized camping", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(spot);

        const newData = {
            ...spotData,
            campingId: "camping-2",
        };

        assertCanManageCampingMock
            .mockResolvedValueOnce(undefined)
            .mockRejectedValueOnce(new ForbiddenError());

        // Act & Assert
        await expect(
            updateAdminSpot(
                "spot-1",
                newData,
                "user-2",
                "MANAGER"
            )
        ).rejects.toThrow(ForbiddenError);

        expect(assertCanManageCampingMock).toHaveBeenNthCalledWith(
            1,
            "user-2",
            "MANAGER",
            "camping-1"
        );

        expect(assertCanManageCampingMock).toHaveBeenNthCalledWith(
            2,
            "user-2",
            "MANAGER",
            "camping-2"
        );

        expect(transactionMock).not.toHaveBeenCalled();
        expect(updateMock).not.toHaveBeenCalled();
        expect(deleteManyFeaturesMock).not.toHaveBeenCalled();
    });

    test("deletes an existing spot when the user has permission", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(spot);
        deleteMock.mockResolvedValue(spot);

        // Act
        await deleteAdminSpot(
            "spot-1",
            "user-1",
            "ADMIN"
        );

        // Assert
        expect(assertCanManageCampingMock).toHaveBeenCalledWith(
            "user-1",
            "ADMIN",
            "camping-1"
        );

        expect(deleteMock).toHaveBeenCalledWith({
            where: {
                id: "spot-1",
            },
        });
    });

    test("does not delete a non-existing spot", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(null);

        // Act & Assert
        await expect(
            deleteAdminSpot("bad-id", "user-1", "ADMIN")
        ).rejects.toThrow(NotFoundError);

        expect(assertCanManageCampingMock).not.toHaveBeenCalled();
        expect(deleteMock).not.toHaveBeenCalled();
    });

    test("does not delete a spot without permission", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(spot);

        assertCanManageCampingMock.mockRejectedValue(
            new ForbiddenError()
        );

        // Act & Assert
        await expect(
            deleteAdminSpot("spot-1", "user-2", "MANAGER")
        ).rejects.toThrow(ForbiddenError);

        expect(deleteMock).not.toHaveBeenCalled();
    });
});
