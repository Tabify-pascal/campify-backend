import { describe, test, expect } from "@jest/globals";
import { reservationStatusSchema } from "../../src/schemas/reservationStatusSchema.js";

describe("reservationStatusSchema", () => {
    test.each([
        "PENDING",
        "CONFIRMED",
        "CANCELLED",
        "COMPLETED",
    ])("accepts status %s", (status) => {
        const result = reservationStatusSchema.safeParse({ status });

        expect(result.success).toBe(true);
    });

    test("rejects an invalid status", () => {
        const result = reservationStatusSchema.safeParse({
            status: "INVALID",
        });

        expect(result.success).toBe(false);
    });
});