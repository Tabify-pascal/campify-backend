/**
 * @file checkoutToken.ts
 * @author Pascal Thomasse Mol
 * @since 2026-12-18
 */

import { randomBytes, createHash } from "node:crypto";

/**
 * Generates a cryptographically secure checkout token.
 *
 * @returns A random 256-bit token encoded as hexadecimal.
 */
export function generateCheckoutToken(): string {
    return randomBytes(32).toString("hex");
}

/**
 * Creates a SHA-256 hash of a checkout token.
 *
 * @param token - The original checkout token.
 * @returns The hexadecimal SHA-256 hash.
 */
export function hashCheckoutToken(token: string): string {
    return createHash("sha256")
        .update(token)
        .digest("hex");
}

/**
 * Checks whether a checkout token has the expected format.
 *
 * @param token - The supplied checkout token.
 * @returns Whether the token is a valid hexadecimal string.
 */
export function isValidCheckoutToken(
    token: unknown,
): token is string {
    return (
        typeof token === "string" &&
        /^[a-f0-9]{64}$/.test(token)
    );
}