-- CreateEnum
CREATE TYPE "InterstitialType" AS ENUM ('ConfirmUsername');

-- CreateTable
CREATE TABLE "UserInterstitial" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "InterstitialType" NOT NULL,
    "blocking" BOOLEAN NOT NULL,
    "hiddenUntil" TIMESTAMP(3),
    "requestedUsername" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserInterstitial_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserInterstitial_userId_idx" ON "UserInterstitial"("userId");

-- AddForeignKey
ALTER TABLE "UserInterstitial" ADD CONSTRAINT "UserInterstitial_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Let existing users confirm usernames that break the current rules or that contain a random suffix,
-- which is added on signup if the name is already taken (`randomBytes(4).toString('base64url')`).
-- The cast to text is required to match case-sensitive, because "name" is citext.
INSERT INTO "UserInterstitial" ("id", "userId", "type", "blocking")
SELECT gen_random_uuid(), "id", 'ConfirmUsername', false FROM "User"
WHERE "name"::text !~ '^[A-Za-z0-9._-]{2,32}$'
   OR "name"::text ~ '-[A-Za-z0-9_-]{5}[AQgw]$';
