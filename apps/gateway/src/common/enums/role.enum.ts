/**
 * Canonical application roles. Mirrors the `enum` on `user.schema.ts`
 * and the `request.user.role` value populated by the JWT strategy.
 *
 * Declared as a const object + union type (rather than a TS `enum`) so that
 * `@Roles(Role.Admin)`, `@Roles(...someRoleArray)` and the legacy string
 * form `@Roles('admin')` all type-check against the same `Role` type.
 */
export const Role = {
  Admin: 'admin',
  Customer: 'customer',
  Vendor: 'vendor',
} as const;

export type Role = (typeof Role)[keyof typeof Role];
