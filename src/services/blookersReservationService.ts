/**
 * @file blookersReservationService.ts
 * @author Pascal Thomasse Mol
 * @since 2026-10-05
 */

import { prisma } from "../prisma.js";
import { NotFoundError } from "../errors/NotFoundError.js";
import { ValidationError } from "../errors/ValidationError.js";

import type { BlookersReservationBody } from "../schemas/blookersReservationSchema.js";

import { sendReservationNotifications } from "./reservationNotificationService.js";
import { calculateTotalPrice } from "../utils/calculateTotalPrice.js";
import { assertSpotAvailability } from "../utils/assertSpotAvailability.js";

/**
 * Creates a reservation received from Blookers after validating availability.
 *
 * @param data - Validated reservation details received from Blookers.
 * @returns The created reservation with its external booking reference.
 */
export async function createBlookersReservation(data: BlookersReservationBody) {
    const reservation = await prisma.$transaction(async (tx) => {
        const existingExternalReservation = await tx.reservation.findUnique({
            where: {
                source_externalReservationId: {
                    source: "BLOOKERS",
                    externalReservationId: data.reservationId,
                },
            },
        });

        if (existingExternalReservation) {
            throw new ValidationError(
                "This Blookers reservation already exists",
            );
        }

        const spot = await tx.spot.findUnique({
            where: {
                externalBookingId: data.externalSpotId,
            },
        });

        if (!spot) {
            throw new NotFoundError("Spot");
        }

        if (data.guests > spot.capacity) {
            throw new ValidationError(
                "Too many guests for this camping spot",
            );
        }

        await assertSpotAvailability(
            tx,
            spot.id,
            data.arrivalDate,
            data.departureDate,
        );

        const totalPrice = calculateTotalPrice(
            data.arrivalDate,
            data.departureDate,
            spot.pricePerNight,
        );

        return tx.reservation.create({
            data: {
                spotId: spot.id,

                firstName: data.firstName,
                lastName: data.lastName,
                email: data.email,
                phone: data.phone,

                guests: data.guests,
                arrivalDate: data.arrivalDate,
                departureDate: data.departureDate,

                pricePerNight: spot.pricePerNight,
                totalPrice,

                ...(data.notes ? { notes: data.notes } : {}),

                source: "BLOOKERS",
                externalReservationId: data.reservationId,
                status: "PENDING",
            },
        });
    });

    try {
        await sendReservationNotifications(reservation.id);
    } catch (error) {
        console.error("Failed to send Blookers reservation notifications", {
            reservationId: reservation.id,
            externalReservationId: data.reservationId,
            error,
        });
    }

    return reservation;
}
