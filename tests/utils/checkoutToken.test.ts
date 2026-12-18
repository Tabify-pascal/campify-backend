/**
 * @file checkoutToken.test.ts
 * @author Pascal Thomasse Mol
 * @since 2026-12-18
 */

import { describe, test, expect } from "@jest/globals";

import {
    generateCheckoutToken,
    hashCheckoutToken,
} from "../../src/utils/checkoutToken.js";

describe("generateCheckoutToken", () => {
    test("generates a 64-character hexadecimal token", () => {
        const token = generateCheckoutToken();

        expect(token).toMatch(/^[a-f0-9]{64}$/);
    });

    test("generates different tokens", () => {
        expect(generateCheckoutToken()).not.toBe(
            generateCheckoutToken(),
        );
    });
});

describe("hashCheckoutToken", () => {
    test("generates a SHA-256 hash", () => {
        const hash = hashCheckoutToken("test-token");

        expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    test("generates the same hash for the same token", () => {
        expect(hashCheckoutToken("test-token")).toBe(
            hashCheckoutToken("test-token"),
        );
    });

    test("generates different hashes for different tokens", () => {
        expect(hashCheckoutToken("token-one")).not.toBe(
            hashCheckoutToken("token-two"),
        );
    });

    test("does not return the original token", () => {
        const token = generateCheckoutToken();

        expect(hashCheckoutToken(token)).not.toBe(token);
    });
});