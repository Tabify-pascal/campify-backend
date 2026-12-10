/**
 * @file user.ts
 * @author Pascal Thomasse Mol
 * @since 2026-08-28
 */

export type UserRole = "ADMIN" | "CUSTOMER" | "MANAGER";

export type User = {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: UserRole;

    street: string | null;
    houseNumber: string | null;
    postalCode: string | null;
    city: string | null;
};

export type AuthUser = Pick<User, "email" | "role"> & {
    userId: User["id"];
};