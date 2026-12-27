-- DropIndex
DROP INDEX "Authorization_userId_type_clientId_dpopJkt_key";

-- AlterTable
ALTER TABLE "ApplicationGrant" ADD COLUMN     "usedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Authorization" ADD COLUMN     "parentAuthorizationId" TEXT;

-- Link existing access tokens to the refresh token of the same user and client.
-- The dropped unique index guaranteed that there is at most one.
UPDATE "Authorization" AS access
SET "parentAuthorizationId" = refresh."id"
FROM "Authorization" AS refresh
WHERE access."type" = 'AccessToken'
  AND refresh."type" = 'RefreshToken'
  AND refresh."userId" = access."userId"
  AND refresh."clientId" = access."clientId";

-- Copy last usage from authorizations to application grants
UPDATE "ApplicationGrant" AS applicationGrant
SET "usedAt" = used."usedAt"
FROM (
    SELECT "applicationId", "userId", MAX("usedAt") AS "usedAt"
    FROM "Authorization"
    GROUP BY "applicationId", "userId"
) AS used
WHERE used."applicationId" = applicationGrant."applicationId" AND used."userId" = applicationGrant."userId";

-- CreateIndex
CREATE INDEX "Authorization_userId_clientId_idx" ON "Authorization"("userId", "clientId");

-- CreateIndex
CREATE INDEX "Authorization_parentAuthorizationId_idx" ON "Authorization"("parentAuthorizationId");

-- CreateIndex
CREATE INDEX "Authorization_expiresAt_idx" ON "Authorization"("expiresAt");

-- AddForeignKey
ALTER TABLE "Authorization" ADD CONSTRAINT "Authorization_parentAuthorizationId_fkey" FOREIGN KEY ("parentAuthorizationId") REFERENCES "Authorization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
