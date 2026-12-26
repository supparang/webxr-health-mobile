#!/usr/bin/env node
import assert from "node:assert/strict";
import { evaluateEvidence } from "../server/evidence.js";

// 1. Unit tests for server/evidence.js
{
  const basePolicy = {
    qrRequired: true,
    identityRequired: true,
    checkinRequired: true,
    checkoutRequired: true,
    durationRequired: true,
    staffRequired: true,
    signatureRequired: false,
    minDurationRatio: 0.75,
  };
  const startAt = new Date("2026-10-01T09:00:00.000Z");
  const endAt = new Date("2026-10-01T11:00:00.000Z");

  // Late staff-assisted check-in (full duration >= 75%) still requires Human Review
  const lateFull = evaluateEvidence(
    {
      activity: { startAt, endAt },
      qrValid: false,
      identityVerified: true,
      checkinAt: new Date("2026-10-01T09:20:00.000Z"),
      checkinMethod: "STAFF_ASSISTED_LATE",
      checkoutAt: new Date("2026-10-01T11:00:00.000Z"),
      checkoutQrValid: true,
      checkoutMethod: "DYNAMIC_QR",
      signatureVerified: false,
    },
    basePolicy,
    { id: "sv-1" },
    "RULES-TEST"
  );
  assert.equal(lateFull.status, "REVIEW_REQUIRED");
  assert(lateFull.missingCodes.includes("QR"), "qrValid=false must mark QR missing when qrRequired=true");
  assert(lateFull.reasonCodes.includes("STAFF_ASSISTED_LATE_CHECKIN"), "must flag STAFF_ASSISTED_LATE_CHECKIN");

  // Even when qrRequired=false and full duration, STAFF_ASSISTED_LATE_CHECKIN must force REVIEW_REQUIRED
  const lateNoQrPolicy = evaluateEvidence(
    {
      activity: { startAt, endAt },
      qrValid: false,
      identityVerified: true,
      checkinAt: new Date("2026-10-01T09:10:00.000Z"),
      checkinMethod: "STAFF_ASSISTED_LATE",
      checkoutAt: new Date("2026-10-01T11:00:00.000Z"),
      checkoutQrValid: true,
      checkoutMethod: "DYNAMIC_QR",
      signatureVerified: false,
    },
    { ...basePolicy, qrRequired: false },
    { id: "sv-2" },
    "RULES-TEST"
  );
  assert.equal(lateNoQrPolicy.status, "REVIEW_REQUIRED");
  assert.deepEqual(lateNoQrPolicy.missingCodes, []);
  assert(lateNoQrPolicy.reasonCodes.includes("STAFF_ASSISTED_LATE_CHECKIN"));

  // Late check-in with short duration must flag both SHORT_DURATION and STAFF_ASSISTED_LATE_CHECKIN
  const lateShort = evaluateEvidence(
    {
      activity: { startAt, endAt },
      qrValid: false,
      identityVerified: true,
      checkinAt: new Date("2026-10-01T10:15:00.000Z"),
      checkinMethod: "STAFF_ASSISTED_LATE",
      checkoutAt: new Date("2026-10-01T11:00:00.000Z"),
      checkoutQrValid: true,
      checkoutMethod: "DYNAMIC_QR",
      signatureVerified: false,
    },
    basePolicy,
    { id: "sv-3" },
    "RULES-TEST"
  );
  assert.equal(lateShort.status, "REVIEW_REQUIRED");
  assert(lateShort.reasonCodes.includes("SHORT_DURATION"));
  assert(lateShort.reasonCodes.includes("STAFF_ASSISTED_LATE_CHECKIN"));

  // Normal Dynamic QR check-in remains COMPLETE
  const normal = evaluateEvidence(
    {
      activity: { startAt, endAt },
      qrValid: true,
      identityVerified: true,
      checkinAt: new Date("2026-10-01T09:00:00.000Z"),
      checkinMethod: "DYNAMIC_QR",
      checkoutAt: new Date("2026-10-01T11:00:00.000Z"),
      checkoutQrValid: true,
      checkoutMethod: "DYNAMIC_QR",
      signatureVerified: false,
    },
    basePolicy,
    { id: "sv-4" },
    "RULES-TEST"
  );
  assert.equal(normal.status, "COMPLETE");
  assert.deepEqual(normal.reasonCodes, []);
}

// 2. End-to-end workflow and guard tests via Demo API
class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
  clear() { this.map.clear(); }
}

globalThis.localStorage = new MemoryStorage();
globalThis.window = {
  addEventListener() {},
  ACTIVA_DEMO_API: null,
};

await import("../demo-api.js");
const api = globalThis.window.ACTIVA_DEMO_API;
assert(api && typeof api.request === "function", "Demo API did not initialize");
api.reset();

async function expectError(path, options, actorId, expectedStatus, expectedCode) {
  let caught = null;
  try {
    await api.request(path, options, actorId);
  } catch (err) {
    caught = err;
  }
  assert(caught, `Expected error ${expectedCode} on ${path}`);
  assert.equal(caught.status, expectedStatus, `Expected status ${expectedStatus} for ${expectedCode}, got ${caught.status} (${caught.message})`);
  assert.equal(caught.message, expectedCode, `Expected error ${expectedCode}, got ${caught.message}`);
  return caught;
}

const now = Date.now();

// Create an ongoing activity whose check-in window closed 15 minutes ago and ends in 90 minutes
const lateAct = await api.request(
  "/api/activities",
  {
    method: "POST",
    body: JSON.stringify({
      title: "ประชุมเชิงปฏิบัติการ (ทดสอบมาสายติดภารกิจ)",
      category: "MEETING",
      location: "ห้องประชุม 1",
      startAt: new Date(now - 60 * 60000).toISOString(),
      endAt: new Date(now + 90 * 60000).toISOString(),
      checkinOpenAt: new Date(now - 75 * 60000).toISOString(),
      checkinCloseAt: new Date(now - 15 * 60000).toISOString(),
      checkoutOpenAt: new Date(now + 60 * 60000).toISOString(),
      checkoutCloseAt: new Date(now + 120 * 60000).toISOString(),
      participationMode: "OPEN",
      policy: {
        qrRequired: true,
        identityRequired: true,
        checkinRequired: true,
        checkoutRequired: true,
        durationRequired: true,
        staffRequired: true,
        minDurationRatio: 0.75,
      },
    }),
  },
  "ORG001"
);
const activityId = lateAct.activity.id;

// Assign STF001 as VERIFIER (reviewer-only, NOT operational co-organizer)
await api.request(
  `/api/activities/${encodeURIComponent(activityId)}/assignments`,
  {
    method: "PUT",
    body: JSON.stringify({
      verifierIds: ["STF001"],
      changeReason: "Test assign reviewer for late check-in governance",
    }),
  },
  "ORG001"
);

// Guard 1: PARTICIPANT cannot perform checkin-assist
await expectError(
  "/api/attendance/checkin-assist",
  { method: "POST", body: JSON.stringify({ activityId, userId: "P001", reason: "ติดภารกิจราชการด่วนของหน่วยงาน" }) },
  "P001",
  403,
  "OPERATIONAL_ACTIVITY_ASSIGNMENT_REQUIRED"
);

// Guard 2: Reviewer-only STAFF cannot perform checkin-assist
await expectError(
  "/api/attendance/checkin-assist",
  { method: "POST", body: JSON.stringify({ activityId, userId: "P001", reason: "ติดภารกิจราชการด่วนของหน่วยงาน" }) },
  "STF001",
  403,
  "OPERATIONAL_ACTIVITY_ASSIGNMENT_REQUIRED"
);

// Guard 3: Short reason rejected
await expectError(
  "/api/attendance/checkin-assist",
  { method: "POST", body: JSON.stringify({ activityId, userId: "P001", reason: "มาสาย" }) },
  "ORG001",
  400,
  "CHECKIN_EXCEPTION_REASON_REQUIRED"
);

// Guard 4: Cannot use checkin-assist while normal check-in window is still open
const openAct = await api.request(
  "/api/activities",
  {
    method: "POST",
    body: JSON.stringify({
      title: "กิจกรรมยังเปิด Check-in อยู่",
      category: "TRAINING",
      location: "ห้องประชุม 2",
      startAt: new Date(now - 5 * 60000).toISOString(),
      endAt: new Date(now + 120 * 60000).toISOString(),
      checkinOpenAt: new Date(now - 30 * 60000).toISOString(),
      checkinCloseAt: new Date(now + 30 * 60000).toISOString(),
      checkoutOpenAt: new Date(now + 90 * 60000).toISOString(),
      checkoutCloseAt: new Date(now + 150 * 60000).toISOString(),
      participationMode: "OPEN",
      policy: {},
    }),
  },
  "ORG001"
);
await expectError(
  "/api/attendance/checkin-assist",
  { method: "POST", body: JSON.stringify({ activityId: openAct.activity.id, userId: "P001", reason: "ติดภารกิจราชการด่วนของหน่วยงาน" }) },
  "ORG001",
  409,
  "QR_CHECKIN_STILL_OPEN"
);

// Guard 5: Cannot use checkin-assist after activity has ended
const endedAct = await api.request(
  "/api/activities",
  {
    method: "POST",
    body: JSON.stringify({
      title: "กิจกรรมที่จบไปแล้ว",
      category: "TRAINING",
      location: "ห้องประชุม 3",
      startAt: new Date(now - 180 * 60000).toISOString(),
      endAt: new Date(now - 30 * 60000).toISOString(),
      checkinOpenAt: new Date(now - 210 * 60000).toISOString(),
      checkinCloseAt: new Date(now - 150 * 60000).toISOString(),
      checkoutOpenAt: new Date(now - 60 * 60000).toISOString(),
      checkoutCloseAt: new Date(now - 10 * 60000).toISOString(),
      participationMode: "OPEN",
      policy: {},
    }),
  },
  "ORG001"
);
await expectError(
  "/api/attendance/checkin-assist",
  { method: "POST", body: JSON.stringify({ activityId: endedAct.activity.id, userId: "P001", reason: "ติดภารกิจราชการด่วนของหน่วยงาน" }) },
  "ORG001",
  409,
  "ACTIVITY_ALREADY_ENDED"
);

// Guard 6: Roster participation mode still enforced
const rosterAct = await api.request(
  "/api/activities",
  {
    method: "POST",
    body: JSON.stringify({
      title: "กิจกรรมจำกัดรายชื่อ",
      category: "TRAINING",
      location: "ห้องประชุม 4",
      startAt: new Date(now - 60 * 60000).toISOString(),
      endAt: new Date(now + 90 * 60000).toISOString(),
      checkinOpenAt: new Date(now - 75 * 60000).toISOString(),
      checkinCloseAt: new Date(now - 15 * 60000).toISOString(),
      checkoutOpenAt: new Date(now + 60 * 60000).toISOString(),
      checkoutCloseAt: new Date(now + 120 * 60000).toISOString(),
      participationMode: "ROSTER",
      policy: {},
    }),
  },
  "ORG001"
);
await api.request(
  `/api/activities/${encodeURIComponent(rosterAct.activity.id)}/participants`,
  {
    method: "PUT",
    body: JSON.stringify({ mode: "ROSTER", userIds: ["T001"] }),
  },
  "ORG001"
);
await expectError(
  "/api/attendance/checkin-assist",
  { method: "POST", body: JSON.stringify({ activityId: rosterAct.activity.id, userId: "P001", reason: "ติดภารกิจราชการด่วนของหน่วยงาน" }) },
  "ORG001",
  403,
  "ACTIVITY_PARTICIPATION_NOT_ALLOWED"
);

// Happy path: ORG001 records Staff-Assisted Late Check-in for P001
const lateReason = "ติดภารกิจราชการด่วน คำสั่งที่ 123/2569 เข้าประชุมช่วงที่ 2";
const assisted = await api.request(
  "/api/attendance/checkin-assist",
  {
    method: "POST",
    body: JSON.stringify({ activityId, userId: "P001", reason: lateReason }),
  },
  "ORG001"
);
assert.equal(assisted.ok, true);
assert.equal(assisted.exception, true);
assert.equal(assisted.windowState, "QR_CHECKIN_CLOSED");
assert(assisted.lateMinutes >= 14, "lateMinutes should reflect delay after checkinCloseAt");
assert.equal(assisted.attendance.attendanceStatus, "LATE");
assert.equal(assisted.attendance.checkinMethod, "STAFF_ASSISTED_LATE");
assert.equal(assisted.attendance.checkinExceptionReason, lateReason);
assert.equal(assisted.attendance.qrValid, false);
assert.equal(assisted.attendance.identityVerified, true);

const attendanceId = assisted.attendance.id;

// Guard 7: Duplicate late check-in rejected
await expectError(
  "/api/attendance/checkin-assist",
  { method: "POST", body: JSON.stringify({ activityId, userId: "P001", reason: lateReason }) },
  "ORG001",
  409,
  "ALREADY_CHECKED_IN"
);

// Downstream workflow: checkout-assist -> staff-verify -> evaluate -> ordinary VERIFY blocked -> OVERRIDE_VERIFY succeeds
await api.request(
  `/api/attendance/${encodeURIComponent(attendanceId)}/checkout-assist`,
  { method: "POST", body: JSON.stringify({ reason: "จบช่วงเข้าร่วมและบันทึกออกโดยเจ้าหน้าที่" }) },
  "ORG001"
);
await api.request(
  `/api/attendance/${encodeURIComponent(attendanceId)}/staff-verify`,
  { method: "POST" },
  "STF001"
);
const evaluated = await api.request(
  `/api/evidence/${encodeURIComponent(attendanceId)}/evaluate`,
  { method: "POST" },
  "STF001"
);
assert.equal(evaluated.result.status, "REVIEW_REQUIRED");
assert(evaluated.result.reasonCodes.includes("STAFF_ASSISTED_LATE_CHECKIN"));

// Ordinary VERIFY must be blocked because blockers exist
await expectError(
  `/api/reviews/${encodeURIComponent(attendanceId)}`,
  { method: "POST", body: JSON.stringify({ decision: "VERIFY", reason: "Attempting ordinary verify on late check-in" }) },
  "STF001",
  409,
  "REVIEW_BLOCKERS_PRESENT"
);

// Special-case OVERRIDE_VERIFY succeeds with justification
const reviewed = await api.request(
  `/api/reviews/${encodeURIComponent(attendanceId)}`,
  {
    method: "POST",
    body: JSON.stringify({
      decision: "OVERRIDE_VERIFY",
      reason: "ตรวจสอบหนังสือคำสั่งราชการ 123/2569 และพบว่ามาเข้าร่วมจริงหลังเสร็จภารกิจ",
    }),
  },
  "STF001"
);
assert.equal(reviewed.ok, true);
assert.equal(reviewed.finalEvidenceStatus, "OVERRIDE_VERIFIED");
const finalList = await api.request(`/api/attendance?activityId=${encodeURIComponent(activityId)}`, { method: "GET" }, "ADM001");
const finalRow = (finalList.attendance || []).find((x) => x.id === attendanceId);
assert.equal(finalRow?.finalEvidenceStatus, "OVERRIDE_VERIFIED");
assert.equal(finalRow?.consistencyResult?.status, "REVIEW_REQUIRED");

// Audit Trail contains STAFF_ASSISTED_LATE_CHECKIN
const auditRes = await api.request("/api/audit", { method: "GET" }, "ADM001");
const lateAudit = (auditRes.logs || []).find(
  (x) => x.action === "STAFF_ASSISTED_LATE_CHECKIN" && x.entityId === attendanceId
);
assert(lateAudit, "Audit trail must record STAFF_ASSISTED_LATE_CHECKIN");
assert.equal(lateAudit.metadata?.reason, lateReason);

console.log("ACTIVA-AI V1.0.17 Staff-Assisted Late Check-in tests passed");
