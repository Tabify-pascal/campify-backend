import { describe, test, expect } from "@jest/globals";
import { reservationSchema } from "../../src/schemas/reservationSchema.js";

describe("reservationSchema", () => {
    const reservation = {
        spotId: "spot-1",
        firstName: "Pascal",
        lastName: "Mol",
        email: "pascal@example.com",
        phone: "0612345678",

        street: "Voorbeeldstraat",
        houseNumber: "12A",
        postalCode: "1234 AB",
        city: "Den Bosch",

        guests: 2,
        arrivalDate: "2026-07-10",
        departureDate: "2026-07-13",
    };

    test("accepts a valid reservation", () => {
        // Act
        const result = reservationSchema.safeParse(reservation);

        // Assert
        expect(result.success).toBe(true);
    });

    test("rejects a reservation when departure is before arrival", () => {
        // Arrange
        const invalidReservation = {
            ...reservation,
            departureDate: "2026-07-09",
        };

        // Act
        const result = reservationSchema.safeParse(invalidReservation);

        // Assert
        expect(result.success).toBe(false);

        if (!result.success) {
            expect(result.error.issues).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        path: ["departureDate"],
                        message: "Departure date must be after arrival date",
                    }),
                ]),
            );
        }
    });

    test("rejects a reservation without a valid address", () => {
        // Arrange
        const invalidReservation = {
            ...reservation,
            street: "",
        };

        // Act
        const result = reservationSchema.safeParse(invalidReservation);

        // Assert
        expect(result.success).toBe(false);

        if (!result.success) {
            expect(result.error.issues).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        path: ["street"],
                    }),
                ]),
            );
        }
    });
});