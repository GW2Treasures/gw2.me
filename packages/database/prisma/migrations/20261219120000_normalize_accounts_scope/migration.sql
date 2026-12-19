-- Add scope "accounts" to all application grants and authorizations that have a "gw2:*", "accounts.displayName" or "accounts.verified" scope.
-- These scopes imply "accounts" (see `normalizeScopes`), but the authorize action did not normalize scopes before storing them
-- since the previous backfill in 20250112142451_add_accounts_scope_to_authorizations.

UPDATE "ApplicationGrant" SET scope = array_append(scope, 'accounts') WHERE NOT ('accounts' = ANY(scope)) AND EXISTS (
    SELECT 1
    FROM unnest(scope) AS s
    WHERE s LIKE 'gw2:%' OR s IN ('accounts.displayName', 'accounts.verified')
);

UPDATE "Authorization" SET scope = array_append(scope, 'accounts') WHERE NOT ('accounts' = ANY(scope)) AND EXISTS (
    SELECT 1
    FROM unnest(scope) AS s
    WHERE s LIKE 'gw2:%' OR s IN ('accounts.displayName', 'accounts.verified')
);
