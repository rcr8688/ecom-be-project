import { SetMetadata } from '@nestjs/common';
import { Role } from '../enums/role.enum';

export const ROLES_KEY = 'roles';

/**
 * Restrict a route to one or more roles. Accepts `Role` members, variables,
 * and spreads, e.g. `@Roles(Role.Admin, Role.Vendor)` or `@Roles(...allowed)`.
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
