/**
 * @file addressSchema.ts
 * @author Pascal Thomasse Mol
 * @since 2026-12-10
 */

import { z } from "zod";

export const addressSchema = z.object({
    street: z.string().trim().min(1),
    houseNumber: z.string().trim().min(1),
    postalCode: z.string().trim().min(1),
    city: z.string().trim().min(1),
});

export type AddressBody = z.infer<typeof addressSchema>;