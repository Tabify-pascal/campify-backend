import {
    describe,
    test,
    expect,
    jest,
    beforeEach,
} from "@jest/globals";

const findUniqueMock = jest.fn<
    (args: unknown) => Promise<{ userId: string } | null>
>();

jest.unstable_mockModule("../../src/prisma.js", () => ({
    prisma: {
        campingManager: {
            findUnique: findUniqueMock,
        },
    },
}));

const { canManageCamping } = await import(
    "../../src/utils/canManageCamping.js"
);

describe("canManageCamping", () => {
    beforeEach(() => {
        findUniqueMock.mockReset();
    });

    test("allows an admin without checking the database", async () => {
        const result = await canManageCamping(
            "user-1",
            "ADMIN",
            "camping-1"
        );

        expect(result).toBe(true);
        expect(findUniqueMock).not.toHaveBeenCalled();
    });

    test("allows a manager assigned to the camping", async () => {
        findUniqueMock.mockResolvedValue({
            userId: "user-2",
        });

        const result = await canManageCamping(
            "user-2",
            "MANAGER",
            "camping-1"
        );

        expect(result).toBe(true);

        expect(findUniqueMock).toHaveBeenCalledWith({
            where: {
                userId_campingId: {
                    userId: "user-2",
                    campingId: "camping-1",
                },
            },
            select: {
                userId: true,
            },
        });
    });

    test("denies a manager not assigned to the camping", async () => {
        findUniqueMock.mockResolvedValue(null);

        const result = await canManageCamping(
            "user-3",
            "MANAGER",
            "camping-1"
        );

        expect(result).toBe(false);
    });

    test("denies users without admin or manager role", async () => {
        const result = await canManageCamping(
            "user-4",
            "CUSTOMER",
            "camping-1"
        );

        expect(result).toBe(false);
        expect(findUniqueMock).not.toHaveBeenCalled();
    });
});