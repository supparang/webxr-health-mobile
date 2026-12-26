-- ACTIVA-AI V1.0.18
-- Self-submitted Late Check-in Requests with operational Organizer/Admin approval.
CREATE TYPE "LateCheckinRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "LateCheckinRequest" (
    "id" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "reason" TEXT NOT NULL,
    "evidenceImageData" TEXT,
    "evidenceImageMime" TEXT,
    "evidenceImageName" TEXT,
    "evidenceImageSha256" TEXT,
    "status" "LateCheckinRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "approvedAttendanceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LateCheckinRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LateCheckinRequest_activityId_status_requestedAt_idx" ON "LateCheckinRequest"("activityId", "status", "requestedAt");

CREATE INDEX "LateCheckinRequest_userId_activityId_status_idx" ON "LateCheckinRequest"("userId", "activityId", "status");

ALTER TABLE "LateCheckinRequest" ADD CONSTRAINT "LateCheckinRequest_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LateCheckinRequest" ADD CONSTRAINT "LateCheckinRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LateCheckinRequest" ADD CONSTRAINT "LateCheckinRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
