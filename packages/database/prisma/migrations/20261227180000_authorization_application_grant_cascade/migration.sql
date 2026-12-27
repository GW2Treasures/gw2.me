-- DropForeignKey
ALTER TABLE "Authorization" DROP CONSTRAINT "Authorization_applicationId_userId_fkey";

-- AddForeignKey
ALTER TABLE "Authorization" ADD CONSTRAINT "Authorization_applicationId_userId_fkey" FOREIGN KEY ("applicationId", "userId") REFERENCES "ApplicationGrant"("applicationId", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
