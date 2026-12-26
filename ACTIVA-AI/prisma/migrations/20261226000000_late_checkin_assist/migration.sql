-- ACTIVA-AI V1.0.17
-- Additive fields for Staff-Assisted Late Check-in exception governance.
ALTER TABLE "AttendanceRecord"
  ADD COLUMN "checkinMethod" TEXT,
  ADD COLUMN "checkinExceptionReason" TEXT;
