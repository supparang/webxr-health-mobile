-- ACTIVA-AI V1.0.19
-- Self-submitted Early/Exception Check-out Requests with operational Organizer/Admin approval
-- and optional compressed checkout evidence image.
CREATE TYPE "EarlyCheckoutRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "AttendanceRecord"
  ADD COLUMN "checkoutExceptionCategory" TEXT,
  ADD COLUMN "checkoutEvidenceImageData" TEXT,
  ADD COLUMN "checkoutEvidenceImageMime" TEXT,
  ADD COLUMN "checkoutEvidenceImageName" TEXT,
  ADD COLUMN "checkoutEvidenceImageSha256" TEXT;

CREATE TABLE "EarlyCheckoutRequest" (
    "id" TEXT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "reason" TEXT NOT NULL,
    "evidenceImageData" TEXT,
    "evidenceImageMime" TEXT,
    "evidenceImageName" TEXT,
    "evidenceImageSha256" TEXT,
    "status" "EarlyCheckoutRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EarlyCheckoutRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EarlyCheckoutRequest_activityId_status_requestedAt_idx" ON "EarlyCheckoutRequest"("activityId", "status", "requestedAt");

CREATE INDEX "EarlyCheckoutRequest_attendanceId_status_idx" ON "EarlyCheckoutRequest"("attendanceId", "status");

CREATE INDEX "EarlyCheckoutRequest_userId_status_idx" ON "EarlyCheckoutRequest"("userId", "status");

ALTER TABLE "EarlyCheckoutRequest" ADD CONSTRAINT "EarlyCheckoutRequest_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "AttendanceRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EarlyCheckoutRequest" ADD CONSTRAINT "EarlyCheckoutRequest_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EarlyCheckoutRequest" ADD CONSTRAINT "EarlyCheckoutRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EarlyCheckoutRequest" ADD CONSTRAINT "EarlyCheckoutRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
