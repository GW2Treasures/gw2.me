import { Permission } from '@gw2api/types/data/tokeninfo';
import { Scope } from '@gw2me/client';

const validScopes = new Set<string>(Object.values(Scope));

/** Returns true if the value is a known scope */
export function isScope(value: unknown): value is Scope {
  return typeof value === 'string' && validScopes.has(value);
}

/** Returns true if all values are known scopes */
export function areScopes(values: unknown[]): values is Scope[] {
  return values.every(isScope);
}

export function hasGW2Scopes(scopes: Scope[]): boolean {
  return scopes.some((scope) => scope.startsWith('gw2:'));
}

export function scopeToPermissions(scopes: Scope[]): Permission[] {
  return scopes
    .filter((scope) => scope.startsWith('gw2:'))
    .map((permission) => permission.substring(4) as Permission);
}
