-- AlterTable
ALTER TABLE "UserSession" ADD COLUMN     "nextRefreshToken" TEXT,
ADD COLUMN     "refreshToken" TEXT,
ADD COLUMN     "refreshTokenRotatedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "UserSession_lastUsed_idx" ON "UserSession"("lastUsed");

