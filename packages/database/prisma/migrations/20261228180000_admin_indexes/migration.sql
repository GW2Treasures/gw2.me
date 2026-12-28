-- CreateIndex
CREATE INDEX "ApplicationGrant_applicationId_usedAt_idx" ON "ApplicationGrant"("applicationId", "usedAt");

-- CreateIndex
CREATE INDEX "AuthorizationRequest_createdAt_idx" ON "AuthorizationRequest"("createdAt");

-- CreateIndex
CREATE INDEX "AuthorizationRequest_userId_createdAt_idx" ON "AuthorizationRequest"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ApiRequest_createdAt_idx" ON "ApiRequest"("createdAt");
