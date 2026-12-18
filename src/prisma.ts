/**
 * @file prisma.ts
 * @author Pascal Thomasse Mol
 * @since 2026-07-09
 */

import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient({
    omit: {
        reservation: {
            checkoutTokenHash: true,
        },
    },
});