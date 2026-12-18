/**
 * @file canManageCamping.ts
 * @author Pascal Thomasse Mol
 * @since 2026-09-09
 */

import { prisma } from "../prisma.js";
import type { Prisma } from "@prisma/client";
import type { UserRole } from "../types/user.js";

/**
 * Checks whether a user has permission to manage a specific camping.
 *
 * @param userId - ID of the authenticated user.
 * @param role - Role of the authenticated user.
 * @param campingId - ID of the camping to check.
 * @param db - Prisma client or transaction client.
 * @returns True if the user has permission, otherwise false.
 */
export async function canManageCamping(
    userId: string,
    role: UserRole,
    campingId: string,
    db: Prisma.TransactionClient = prisma,
): Promise<boolean> {
    if (role === "ADMIN") {
        return true;
    }

    if (role !== "MANAGER") {
        return false;
    }

    const relation = await db.campingManager.findUnique({
        where: {
            userId_campingId: {
                userId,
                campingId,
            },
        },
        select: {
            userId: true,
        },
    });

    return relation !== null;
}