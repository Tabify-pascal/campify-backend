import {
    describe,
    test,
    expect,
    jest,
    beforeEach,
} from "@jest/globals";
import { NotFoundError } from "../../src/errors/NotFoundError.js";
import { ValidationError } from "../../src/errors/ValidationError.js";
import { ForbiddenError } from "../../src/errors/ForbiddenError.js";

type MockCamping = {
    id: string;
    name: string;
    slug: string;
};

type MockCampingWithSpots = MockCamping & {
    spots: { id: string }[];
};

const findManyMock = jest.fn<
    (args: unknown) => Promise<MockCamping[]>
>();

const deleteMock = jest.fn<
    (args: unknown) => Promise<MockCampingWithSpots>
>();

const findUniqueMock = jest.fn<
    (args: unknown) => Promise<MockCampingWithSpots | null>
>();

const assertCanManageCampingMock = jest.fn<
    (userId: string, role: string, campingId: string) => Promise<void>
>();

const updateMock = jest.fn<
    (args: unknown) => Promise<MockCamping>
>();

jest.unstable_mockModule("../../src/prisma.js", () => ({
    prisma: {
        camping: {
            findMany: findManyMock,
            findUnique: findUniqueMock,
            delete: deleteMock,
            update: updateMock,
        },
    },
}));

jest.unstable_mockModule(
    "../../src/utils/assertCanManageCamping.js",
    () => ({
        assertCanManageCamping: assertCanManageCampingMock,
    })
);

const { getAdminCampings, deleteAdminCamping, getAdminCampingById, updateAdminCamping } = await import(
    "../../src/services/adminCampingService.js"
);

describe("adminCampingService", () => {
    const campings = [
        {
            id: "camping-1",
            name: "Camping Het Meer",
            slug: "camping-het-meer",
        },
        {
            id: "camping-2",
            name: "Camping Boszicht",
            slug: "camping-boszicht",
        },
    ];

    beforeEach(() => {
        findManyMock.mockReset();
        findUniqueMock.mockReset();
        deleteMock.mockReset();
        assertCanManageCampingMock.mockReset();
        updateMock.mockReset();
    });

    test("returns all campings for an admin", async () => {
        // Arrange
        findManyMock.mockResolvedValue(campings);

        // Act
        const result = await getAdminCampings("user-1", "ADMIN");

        // Assert
        expect(result).toEqual(campings);

        expect(findManyMock).toHaveBeenCalledWith({
            where: {},
            orderBy: {
                name: "asc",
            },
        });
    });

    test("returns only assigned campings for a manager", async () => {
        // Arrange
        findManyMock.mockResolvedValue([campings[0]]);

        // Act
        const result = await getAdminCampings("user-2", "MANAGER");

        // Assert
        expect(result).toEqual([campings[0]]);

        expect(findManyMock).toHaveBeenCalledWith({
            where: {
                managers: {
                    some: {
                        userId: "user-2",
                    },
                },
            },
            orderBy: {
                name: "asc",
            },
        });
    });

    test("returns an empty array when a manager has no assigned campings.", async () => {
        // Arange
        findManyMock.mockResolvedValue([]);

        // Act 
        const result = await getAdminCampings("user-3", "MANAGER");

        // Assert
        expect(result).toEqual([]);

        expect(findManyMock).toHaveBeenLastCalledWith({
            where: {
                managers: {
                    some: {
                        userId: "user-3",
                    },
                },
            },
            orderBy: {
                name: "asc",
            },
        });
    });

    test("deletes a camping without spots", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue({
            ...campings[0],
            spots: [],
        });

        // Act 
        await deleteAdminCamping("camping-1");

        // Assert
        expect(deleteMock).toHaveBeenCalledWith({
            where: {
                id: "camping-1",
            },
        });
    });

    test("does not delete a non-existing camping", async () => {
        // Arange
        findUniqueMock.mockResolvedValue(null);

        // Act & Assert
        await expect(deleteAdminCamping("bad-id")).rejects.toThrow(NotFoundError);

        expect(deleteMock).not.toHaveBeenCalled();
    });

    test("does not delete a camping with existing spots", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue({
            ...campings[0],
            spots: [{ id: "spot-1" }],
        });

        // Act & Assert
        await expect(
            deleteAdminCamping("camping-1")
        ).rejects.toThrow(ValidationError);

        expect(deleteMock).not.toHaveBeenCalled();
    });

    test("returns a camping when the admin has access", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue({
            ...campings[0],
            spots: [],
        });

        assertCanManageCampingMock.mockResolvedValue(undefined);

        // Act
        const result = await getAdminCampingById(
            "camping-1",
            "user-1",
            "ADMIN"
        );

        // Assert
        expect(result).toEqual({
            ...campings[0],
            spots: [],
        });

        expect(assertCanManageCampingMock).toHaveBeenCalledWith(
            "user-1",
            "ADMIN",
            "camping-1"
        );
    });

    test("throws NotFoundError when camping does not exist", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue(null);

        // Act & Assert
        await expect(
            getAdminCampingById("bad-id", "user-1", "ADMIN")
        ).rejects.toThrow(NotFoundError);

        expect(assertCanManageCampingMock).not.toHaveBeenCalled();
    });

    test("throws ForbiddenError when manager has no access", async () => {
        // Arrange
        findUniqueMock.mockResolvedValue({
            ...campings[0],
            spots: [],
        });

        assertCanManageCampingMock.mockRejectedValue(
            new ForbiddenError()
        );

        // Act & Assert
        await expect(
            getAdminCampingById("camping-1", "user-2", "MANAGER")
        ).rejects.toThrow(ForbiddenError);

        expect(assertCanManageCampingMock).toHaveBeenCalledWith(
            "user-2",
            "MANAGER",
            "camping-1"
        );
    });

    test("updates an existing camping", async () => {
        // Arrange
        const newData = {
            name: "Test",
            slug: "test",
            description: "Testing testing",
            logoUrl: undefined,
        };

        const updatedCamping = {
            id: "camping-1",
            name: "Test",
            slug: "test",
        };

        assertCanManageCampingMock.mockResolvedValue(undefined);
        updateMock.mockResolvedValue(updatedCamping);

        // Act
        const result = await updateAdminCamping(
            "camping-1",
            newData,
            "user-1",
            "ADMIN"
        );

        // Assert
        expect(result).toEqual(updatedCamping);

        expect(assertCanManageCampingMock).toHaveBeenCalledWith(
            "user-1",
            "ADMIN",
            "camping-1"
        );

        expect(updateMock).toHaveBeenCalledWith({
            where: {
                id: "camping-1",
            },
            data: {
                name: "Test",
                slug: "test",
                description: "Testing testing",
            },
        });

    })
});
