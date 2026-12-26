-- ACTIVA-AI V1.0.17
-- Additive fields for Staff-Assisted Late Check-in exception governance and optional compressed image evidence.
ALTER TABLE "AttendanceRecord"
  ADD COLUMN "checkinMethod" TEXT,
  ADD COLUMN "checkinExceptionCategory" TEXT,
  ADD COLUMN "checkinExceptionReason" TEXT,
  ADD COLUMN "checkinEvidenceImageData" TEXT,
  ADD COLUMN "checkinEvidenceImageMime" TEXT,
  ADD COLUMN "checkinEvidenceImageName" TEXT,
  ADD COLUMN "checkinEvidenceImageSha256" TEXT;

ALTER TABLE "ParticipantResponse"
  ADD COLUMN "evidenceImageData" TEXT,
  ADD COLUMN "evidenceImageMime" TEXT,
  ADD COLUMN "evidenceImageName" TEXT,
  ADD COLUMN "evidenceImageSha256" TEXT;
