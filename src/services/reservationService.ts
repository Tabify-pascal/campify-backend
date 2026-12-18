/**
 * @file reservationService.ts
 * @author Pascal Thomasse Mol
 * @since 2026-07-09
 */

import { type ReservationBody } from "../schemas/reservationSchema.js";
import { prisma } from "../prisma.js";
import { NotFoundError } from "../errors/NotFoundError.js";
import { ValidationError } from "../errors/ValidationError.js";
import { sendReservationNotifications } from "./reservationNotificationService.js";
import type { PaymentStatus } from "@prisma/client";
import { calculateTotalPrice } from "../utils/calculateTotalPrice.js";
import { assertSpotAvailability } from "../utils/assertSpotAvailability.js";
import {
    generateCheckoutToken,
    hashCheckoutToken,
    isValidCheckoutToken,
} from "../utils/checkoutToken.js";

/**
 * Creates a reservation after validating the camping spot and availability.
 *
 * @param data - Validated reservation details.
 * @returns The newly created reservation and its checkout token.
 */
export async function createReservation(data: ReservationBody) {
    const checkoutToken = generateCheckoutToken();
    const checkoutTokenHash = hashCheckoutToken(checkoutToken);

    const reservation = await prisma.$transaction(async (tx) => {
        const spot = await tx.spot.findUnique({
            where: { id: data.spotId },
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
            data.spotId,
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
                spotId: data.spotId,
                firstName: data.firstName,
                lastName: data.lastName,
                email: data.email,
                phone: data.phone,

                street: data.street,
                houseNumber: data.houseNumber,
                postalCode: data.postalCode,
                city: data.city,

                guests: data.guests,
                arrivalDate: data.arrivalDate,
                departureDate: data.departureDate,

                pricePerNight: spot.pricePerNight,
                totalPrice,
                checkoutTokenHash,

                ...(data.notes ? { notes: data.notes } : {}),
            },
        });
    });

    try {
        await sendReservationNotifications(reservation.id);
    } catch (error) {
        console.error("Failed to send reservation manager notification", {
            reservationId: reservation.id,
            error,
        });
    }

    return {
        reservation,
        checkoutToken,
    };
}

/**
 * Updates the simulated payment status of a reservation
 * after validating its checkout token.
 *
 * @param reservationId - ID of the reservation to update.
 * @param paymentStatus - New payment status.
 * @param checkoutToken - Token granting access to the reservation.
 * @returns The reservation with its updated payment status.
 */
export async function updateReservationPaymentStatus(
    reservationId: string,
    paymentStatus: PaymentStatus,
    checkoutToken: unknown,
) {
    if (!isValidCheckoutToken(checkoutToken)) {
        throw new NotFoundError("Reservation");
    }

    return prisma.$transaction(async (tx) => {
        const reservation = await tx.reservation.findUnique({
            where: {
                id: reservationId,
                checkoutTokenHash: hashCheckoutToken(checkoutToken),
            },
            select: {
                id: true,
            },
        });

        if (!reservation) {
            throw new NotFoundError("Reservation");
        }

        return tx.reservation.update({
            where: {
                id: reservationId,
            },
            data: {
                paymentStatus,
            },
        });
    });
}

/**
 * Retrieves the checkout summary for a specific reservation.
 *
 * @param reservationId - ID of the requested reservation.
 * @param checkoutToken - Token granting access to the reservation.
 * @returns The reservation summary with payment, pricing and camping details.
 */
export async function getReservationCheckoutSummary(
    reservationId: string,
    checkoutToken: unknown,
) {
    if (!isValidCheckoutToken(checkoutToken)) {
        throw new NotFoundError("Reservation");
    }

    const reservation = await prisma.reservation.findUnique({
        where: {
            id: reservationId,
            checkoutTokenHash: hashCheckoutToken(checkoutToken),
        },
        select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            guests: true,
            arrivalDate: true,
            departureDate: true,
            status: true,
            paymentStatus: true,
            pricePerNight: true,
            totalPrice: true,
            spot: {
                select: {
                    id: true,
                    name: true,
                    camping: {
                        select: {
                            id: true,
                            name: true,
                        },
                    },
                },
            },
        },
    });

    if (!reservation) {
        throw new NotFoundError("Reservation");
    }

    return reservation;
}
