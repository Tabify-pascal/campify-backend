/**
 * @file customers.seed.ts
 * @author Pascal Thomasse Mol
 * @since 2026-12-10
 */

import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "../../src/utils/password.js";

export async function seedCustomers(prisma: PrismaClient) {
    const password = process.env.DEMO_CUSTOMER_PASSWORD;

    if (!password) {
        throw new Error(
            "DEMO_CUSTOMER_PASSWORD must be configured"
        );
    }

    const passwordHash = await hashPassword(password);

    const customers = [
        {
            firstName: "Jan",
            lastName: "Jansen",
            email: "jan@example.com",
            street: "Voorbeeldstraat",
            houseNumber: "12",
            postalCode: "1234 AB",
            city: "Den Bosch",
        },
        {
            firstName: "Sophie",
            lastName: "De Vries",
            email: "sophie@example.com",
            street: "Demolaan",
            houseNumber: "24A",
            postalCode: "5678 CD",
            city: "Utrecht",
        },
    ];

    for (const customer of customers) {
        const data = {
            ...customer,
            passwordHash,
            role: "CUSTOMER" as const,
            emailVerifiedAt: new Date(),
        };

        await prisma.user.upsert({
            where: {
                email: customer.email,
            },
            update: data,
            create: data,
        });
    }
}