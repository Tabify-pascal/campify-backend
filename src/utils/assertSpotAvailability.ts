/**
 * @file assertSpotAvailability.ts
 * @author Pascal Thomasse Mol
 * @since 2026-12-17
 */

import type { Prisma } from "@prisma/client";
import { ValidationError } from "../errors/ValidationError.js";

/**
 * Ensures that a camping spot is available for the selected dates.
 *
 * An existing reservation can be excluded when updating its status.
 *
 * @param tx - Prisma transaction client.
 * @param spotId - ID of the camping spot.
 * @param arrivalDate - Requested arrival date.
 * @param departureDate - Requested departure date.
 * @param excludeReservationId - Optional reservation ID to exclude.
 */
export async function assertSpotAvailability(
    tx: Prisma.TransactionClient,
    spotId: string,
    arrivalDate: Date,
    departureDate: Date,
    excludeReservationId?: string,
): Promise<void> {
    const conflictingReservation = await tx.reservation.findFirst({
        where: {
            spotId,
            status: {
                in: ["PENDING", "CONFIRMED"],
            },
            arrivalDate: {
                lt: departureDate,
            },
            departureDate: {
                gt: arrivalDate,
            },
            ...(excludeReservationId
                ? { id: { not: excludeReservationId } }
                : {}),
        },
        select: {
            id: true,
        },
    });

    if (conflictingReservation) {
        throw new ValidationError(
            "This camping spot is already reserved for the selected dates.",
        );
    }
}