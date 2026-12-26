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

// Guard 6b: Invalid category rejected
await expectError(
  "/api/attendance/checkin-assist",
  { method: "POST", body: JSON.stringify({ activityId, userId: "P001", category: "UNKNOWN_TYPE", reason: "ติดงานสอนรายวิชา CSAI2401 หมู่ 101" }) },
  "ORG001",
  400,
  "INVALID_CHECKIN_EXCEPTION_CATEGORY"
);

// Guard 6c: SVG image rejected (XSS guard) and oversized image rejected
await expectError(
  "/api/attendance/checkin-assist",
  {
    method: "POST",
    body: JSON.stringify({
      activityId,
      userId: "P001",
      category: "TEACHING",
      reason: "ติดงานสอนรายวิชา CSAI2401 หมู่ 101 เวลา 09.00-11.00",
      evidenceImage: { dataUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=", name: "evil.svg" },
    }),
  },
  "ORG001",
  400,
  "INVALID_EVIDENCE_IMAGE"
);

await expectError(
  "/api/attendance/checkin-assist",
  {
    method: "POST",
    body: JSON.stringify({
      activityId,
      userId: "P001",
      category: "TEACHING",
      reason: "ติดงานสอนรายวิชา CSAI2401 หมู่ 101 เวลา 09.00-11.00",
      evidenceImage: { dataUrl: "data:image/jpeg;base64," + "A".repeat(720000), name: "huge.jpg" },
    }),
  },
  "ORG001",
  400,
  "EVIDENCE_IMAGE_TOO_LARGE"
);

// 1x1 valid PNG pixel for synthetic attachment test
const tinyPngDataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=";

// Happy path: ORG001 records Staff-Assisted Late Check-in (TEACHING + optional schedule screenshot) for P001
const lateReason = "ติดงานสอน/คุมสอบ: วิชา CSAI2401 หมู่ 101 • เวลา/ห้อง 09.00–11.00 น. ห้อง 15302";
const assisted = await api.request(
  "/api/attendance/checkin-assist",
  {
    method: "POST",
    body: JSON.stringify({
      activityId,
      userId: "P001",
      category: "TEACHING",
      reason: lateReason,
      evidenceImage: { dataUrl: tinyPngDataUrl, name: "timetable-csai2401.png" },
    }),
  },
  "ORG001"
);
assert.equal(assisted.ok, true);
assert.equal(assisted.exception, true);
assert.equal(assisted.windowState, "QR_CHECKIN_CLOSED");
assert(assisted.lateMinutes >= 14, "lateMinutes should reflect delay after checkinCloseAt");
assert.equal(assisted.attendance.attendanceStatus, "LATE");
assert.equal(assisted.attendance.checkinMethod, "STAFF_ASSISTED_LATE");
assert.equal(assisted.attendance.checkinExceptionCategory, "TEACHING");
assert.equal(assisted.attendance.checkinExceptionReason, lateReason);
assert.equal(assisted.attendance.hasCheckinEvidenceImage, true);
assert.equal(assisted.attendance.checkinEvidenceImageData, undefined, "Raw base64 must not leak in attendance list/summary payload");
assert.equal(assisted.attendance.qrValid, false);
assert.equal(assisted.attendance.identityVerified, true);

const attendanceId = assisted.attendance.id;

// Guard 6d: Access control on GET /api/attendance/:id/evidence-image
await expectError(
  `/api/attendance/${encodeURIComponent(attendanceId)}/evidence-image?source=checkin`,
  { method: "GET" },
  "T001",
  403,
  "EVIDENCE_IMAGE_FORBIDDEN"
);
const fetchedCheckinImg = await api.request(
  `/api/attendance/${encodeURIComponent(attendanceId)}/evidence-image?source=checkin`,
  { method: "GET" },
  "STF001"
);
assert.equal(fetchedCheckinImg.ok, true);
assert.equal(fetchedCheckinImg.mime, "image/png");
assert.equal(fetchedCheckinImg.name, "timetable-csai2401.png");
assert(fetchedCheckinImg.dataUrl.startsWith("data:image/png;base64,"));

// Guard 7: Duplicate late check-in rejected
await expectError(
  "/api/attendance/checkin-assist",
  { method: "POST", body: JSON.stringify({ activityId, userId: "P001", category: "TEACHING", reason: lateReason }) },
  "ORG001",
  409,
  "ALREADY_CHECKED_IN"
);

// Downstream workflow: checkout-assist -> staff-verify -> evaluate -> ordinary VERIFY blocked -> REQUEST_EVIDENCE -> ParticipantResponse with photo -> OVERRIDE_VERIFY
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

// Reviewer requests evidence, participant replies with teaching details + compressed screenshot
await api.request(
  `/api/reviews/${encodeURIComponent(attendanceId)}`,
  { method: "POST", body: JSON.stringify({ decision: "REQUEST_EVIDENCE", reason: "ขอภาพตารางสอนรายวิชา CSAI2401 ประกอบการพิจารณา" }) },
  "STF001"
);
const prRes = await api.request(
  `/api/participant-response/${encodeURIComponent(attendanceId)}`,
  {
    method: "POST",
    body: JSON.stringify({
      response: "แนบภาพหน้าจอตารางสอนวิชา CSAI2401 หมู่ 101 เวลา 09.00-11.00 น. เรียบร้อยครับ",
      evidenceImage: { dataUrl: tinyPngDataUrl, name: "reg-schedule.png" },
    }),
  },
  "P001"
);
assert.equal(prRes.ok, true);
assert.equal(prRes.participantResponse.hasEvidenceImage, true);
assert.equal(prRes.participantResponse.evidenceImageData, undefined);

const fetchedRespImg = await api.request(
  `/api/attendance/${encodeURIComponent(attendanceId)}/evidence-image?source=response`,
  { method: "GET" },
  "STF001"
);
assert.equal(fetchedRespImg.ok, true);
assert.equal(fetchedRespImg.name, "reg-schedule.png");

// Special-case OVERRIDE_VERIFY succeeds with justification
const reviewed = await api.request(
  `/api/reviews/${encodeURIComponent(attendanceId)}`,
  {
    method: "POST",
    body: JSON.stringify({
      decision: "OVERRIDE_VERIFY",
      reason: "ตรวจสอบตารางสอนวิชา CSAI2401 หมู่ 101 และภาพหลักฐานแนบแล้ว พบว่าติดสอนจริง",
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
assert.equal(finalRow?.checkinExceptionCategory, "TEACHING");
assert.equal(finalRow?.hasCheckinEvidenceImage, true);

// Audit Trail contains STAFF_ASSISTED_LATE_CHECKIN with hash and no raw base64 image
const auditRes = await api.request("/api/audit", { method: "GET" }, "ADM001");
const lateAudit = (auditRes.logs || []).find(
  (x) => x.action === "STAFF_ASSISTED_LATE_CHECKIN" && x.entityId === attendanceId
);
assert(lateAudit, "Audit trail must record STAFF_ASSISTED_LATE_CHECKIN");
assert.equal(lateAudit.metadata?.category, "TEACHING");
assert.equal(lateAudit.metadata?.reason, lateReason);
assert.equal(lateAudit.metadata?.hasEvidenceImage, true);
assert(Boolean(lateAudit.metadata?.evidenceImageSha256));
assert.equal(lateAudit.metadata?.evidenceImageData, undefined);

// 3. Self-Request + Organizer 1-Click Approve / Reject workflow
const reqReason = "ติดงานสอน/คุมสอบ: วิชา CSAI2401 หมู่ 201 • เวลา/ห้อง 09.00–11.00 น. ห้อง 15401";
const reqCreated = await api.request(
  "/api/late-checkin-requests",
  {
    method: "POST",
    body: JSON.stringify({
      activityId,
      category: "TEACHING",
      reason: reqReason,
      evidenceImage: { dataUrl: tinyPngDataUrl, name: "t001-timetable.png" },
    }),
  },
  "T001"
);
assert.equal(reqCreated.ok, true);
assert.equal(reqCreated.request.status, "PENDING");
assert.equal(reqCreated.request.category, "TEACHING");
assert.equal(reqCreated.request.hasEvidenceImage, true);
assert.equal(reqCreated.request.evidenceImageData, undefined);

const reqId = reqCreated.request.id;

// Duplicate pending request blocked
await expectError(
  "/api/late-checkin-requests",
  { method: "POST", body: JSON.stringify({ activityId, category: "TEACHING", reason: reqReason }) },
  "T001",
  409,
  "LATE_CHECKIN_REQUEST_ALREADY_PENDING"
);

// Privacy scoping: T002 cannot view T001's request or image
const t002List = await api.request("/api/late-checkin-requests", { method: "GET" }, "T002");
assert(!(t002List.requests || []).some((x) => x.id === reqId), "Unrelated participant must not see another user's late request");
await expectError(
  `/api/late-checkin-requests/${encodeURIComponent(reqId)}/evidence-image`,
  { method: "GET" },
  "T002",
  403,
  "EVIDENCE_IMAGE_FORBIDDEN"
);

// Organizer can view the pending request and attached schedule screenshot
const orgList = await api.request(`/api/late-checkin-requests?activityId=${encodeURIComponent(activityId)}`, { method: "GET" }, "ORG001");
const pendingForOrg = (orgList.requests || []).find((x) => x.id === reqId);
assert(pendingForOrg && pendingForOrg.canDecide === true, "Organizer must see pending request with canDecide=true");
const reqImg = await api.request(
  `/api/late-checkin-requests/${encodeURIComponent(reqId)}/evidence-image`,
  { method: "GET" },
  "ORG001"
);
assert.equal(reqImg.ok, true);
assert.equal(reqImg.name, "t001-timetable.png");

// RBAC: Participant and Reviewer-only STAFF cannot approve
await expectError(
  `/api/late-checkin-requests/${encodeURIComponent(reqId)}/approve`,
  { method: "POST", body: JSON.stringify({}) },
  "T001",
  403,
  "OPERATIONAL_ACTIVITY_ASSIGNMENT_REQUIRED"
);
await expectError(
  `/api/late-checkin-requests/${encodeURIComponent(reqId)}/approve`,
  { method: "POST", body: JSON.stringify({}) },
  "STF001",
  403,
  "OPERATIONAL_ACTIVITY_ASSIGNMENT_REQUIRED"
);

// Self-approval guard: Organizer cannot self-approve own late check-in request
const orgSelfReq = await api.request(
  "/api/late-checkin-requests",
  {
    method: "POST",
    body: JSON.stringify({
      activityId,
      category: "OFFICIAL_DUTY",
      reason: "ติดประชุมด่วนของคณะกรรมการบริหารคณะ",
    }),
  },
  "ORG001"
);
await expectError(
  `/api/late-checkin-requests/${encodeURIComponent(orgSelfReq.request.id)}/approve`,
  { method: "POST", body: JSON.stringify({}) },
  "ORG001",
  409,
  "SELF_APPROVAL_FORBIDDEN"
);

// Happy path: ORG001 approves T001's request -> AttendanceRecord created with copied image & LATE status
const approved = await api.request(
  `/api/late-checkin-requests/${encodeURIComponent(reqId)}/approve`,
  { method: "POST", body: JSON.stringify({ note: "พบอาจารย์มาถึงห้องประชุมแล้ว" }) },
  "ORG001"
);
assert.equal(approved.ok, true);
assert.equal(approved.request.status, "APPROVED");
assert.equal(approved.attendance.attendanceStatus, "LATE");
assert.equal(approved.attendance.checkinMethod, "STAFF_ASSISTED_LATE");
assert.equal(approved.attendance.checkinExceptionCategory, "TEACHING");
assert.equal(approved.attendance.hasCheckinEvidenceImage, true);

// Copied image is immediately viewable by Reviewer on the created AttendanceRecord
const copiedImg = await api.request(
  `/api/attendance/${encodeURIComponent(approved.attendance.id)}/evidence-image?source=checkin`,
  { method: "GET" },
  "STF001"
);
assert.equal(copiedImg.ok, true);
assert.equal(copiedImg.name, "t001-timetable.png");

// Reject path: T002 submits request -> ORG001 rejects -> no AttendanceRecord created
const t002Req = await api.request(
  "/api/late-checkin-requests",
  {
    method: "POST",
    body: JSON.stringify({
      activityId,
      category: "OTHER",
      reason: "ขอเข้าประชุมช้าเนื่องจากธุระส่วนตัวนอกพื้นที่",
    }),
  },
  "T002"
);
const rejected = await api.request(
  `/api/late-checkin-requests/${encodeURIComponent(t002Req.request.id)}/reject`,
  { method: "POST", body: JSON.stringify({ reason: "ไม่พบตัวจริงเข้าร่วมในห้องกิจกรรม" }) },
  "ORG001"
);
assert.equal(rejected.ok, true);
assert.equal(rejected.request.status, "REJECTED");
assert.equal(rejected.request.decisionNote, "ไม่พบตัวจริงเข้าร่วมในห้องกิจกรรม");

const attCheck = await api.request(`/api/attendance?activityId=${encodeURIComponent(activityId)}`, { method: "GET" }, "ADM001");
assert(!(attCheck.attendance || []).some((x) => x.user?.employeeId === "T002"), "Rejected late request must not create AttendanceRecord");

// Audit Trail records request, approval, and rejection
const finalAudit = await api.request("/api/audit", { method: "GET" }, "ADM001");
assert((finalAudit.logs || []).some((x) => x.action === "LATE_CHECKIN_REQUESTED" && x.entityId === reqId));
assert((finalAudit.logs || []).some((x) => x.action === "LATE_CHECKIN_REQUEST_APPROVED" && x.entityId === reqId));
assert((finalAudit.logs || []).some((x) => x.action === "LATE_CHECKIN_REQUEST_REJECTED" && x.entityId === t002Req.request.id));

// 4. Self-Request Early Check-out + Organizer 1-Click Approve / Reject workflow
const t001AttId = approved.attendance.id;
const earlyCoReason = "ติดงานสอน/คุมสอบ: วิชา CSAI3102 หมู่ 101 • เวลา/ห้อง 13.00–15.00 น. ห้อง 15305";

// Guard: Cannot submit early checkout request on behalf of another participant
await expectError(
  "/api/early-checkout-requests",
  {
    method: "POST",
    body: JSON.stringify({
      attendanceId: t001AttId,
      category: "TEACHING",
      reason: earlyCoReason,
    }),
  },
  "T002",
  403,
  "CHECKOUT_SELF_ONLY"
);

// Guard: Cannot submit early checkout request while normal Check-out QR window is open
const openCoAct = await api.request(
  "/api/activities",
  {
    method: "POST",
    body: JSON.stringify({
      title: "กิจกรรมที่เปิด Check-out QR อยู่",
      category: "TRAINING",
      location: "ห้องประชุม 5",
      startAt: new Date(now - 90 * 60000).toISOString(),
      endAt: new Date(now + 15 * 60000).toISOString(),
      checkinOpenAt: new Date(now - 105 * 60000).toISOString(),
      checkinCloseAt: new Date(now - 60 * 60000).toISOString(),
      checkoutOpenAt: new Date(now - 10 * 60000).toISOString(),
      checkoutCloseAt: new Date(now + 20 * 60000).toISOString(),
      participationMode: "OPEN",
      policy: {},
    }),
  },
  "ORG001"
);
const openCoAtt = await api.request(
  "/api/attendance/checkin-assist",
  {
    method: "POST",
    body: JSON.stringify({
      activityId: openCoAct.activity.id,
      userId: "T001",
      category: "TEACHING",
      reason: "ติดงานสอนคาบเช้า 09.00-10.30 น. ห้อง 15201",
    }),
  },
  "ORG001"
);
await expectError(
  "/api/early-checkout-requests",
  {
    method: "POST",
    body: JSON.stringify({
      attendanceId: openCoAtt.attendance.id,
      category: "TEACHING",
      reason: earlyCoReason,
    }),
  },
  "T001",
  409,
  "QR_CHECKOUT_STILL_OPEN"
);

// Happy path: T001 submits Early Check-out Request before checkoutOpenAt with attached timetable image
const earlyReqCreated = await api.request(
  "/api/early-checkout-requests",
  {
    method: "POST",
    body: JSON.stringify({
      attendanceId: t001AttId,
      category: "TEACHING",
      reason: earlyCoReason,
      evidenceImage: { dataUrl: tinyPngDataUrl, name: "t001-afternoon-class.png" },
    }),
  },
  "T001"
);
assert.equal(earlyReqCreated.ok, true);
assert.equal(earlyReqCreated.request.status, "PENDING");
assert.equal(earlyReqCreated.request.category, "TEACHING");
assert.equal(earlyReqCreated.request.hasEvidenceImage, true);
assert.equal(earlyReqCreated.request.evidenceImageData, undefined);
const earlyReqId = earlyReqCreated.request.id;

// Duplicate pending early checkout request blocked
await expectError(
  "/api/early-checkout-requests",
  {
    method: "POST",
    body: JSON.stringify({
      attendanceId: t001AttId,
      category: "TEACHING",
      reason: earlyCoReason,
    }),
  },
  "T001",
  409,
  "EARLY_CHECKOUT_REQUEST_ALREADY_PENDING"
);

// Privacy scoping: T002 cannot see T001's early checkout request or image
const t002EarlyList = await api.request("/api/early-checkout-requests", { method: "GET" }, "T002");
assert(!(t002EarlyList.requests || []).some((x) => x.id === earlyReqId), "Unrelated participant must not see another user's early checkout request");
await expectError(
  `/api/early-checkout-requests/${encodeURIComponent(earlyReqId)}/evidence-image`,
  { method: "GET" },
  "T002",
  403,
  "EVIDENCE_IMAGE_FORBIDDEN"
);

// Organizer can view pending request and image
const orgEarlyList = await api.request(`/api/early-checkout-requests?activityId=${encodeURIComponent(activityId)}`, { method: "GET" }, "ORG001");
const pendingEarlyForOrg = (orgEarlyList.requests || []).find((x) => x.id === earlyReqId);
assert(pendingEarlyForOrg && pendingEarlyForOrg.canDecide === true, "Organizer must see pending early checkout request with canDecide=true");
const earlyReqImg = await api.request(
  `/api/early-checkout-requests/${encodeURIComponent(earlyReqId)}/evidence-image`,
  { method: "GET" },
  "ORG001"
);
assert.equal(earlyReqImg.ok, true);
assert.equal(earlyReqImg.name, "t001-afternoon-class.png");

// RBAC: Participant and Reviewer-only STAFF cannot approve
await expectError(
  `/api/early-checkout-requests/${encodeURIComponent(earlyReqId)}/approve`,
  { method: "POST", body: JSON.stringify({}) },
  "T001",
  403,
  "OPERATIONAL_ACTIVITY_ASSIGNMENT_REQUIRED"
);
await expectError(
  `/api/early-checkout-requests/${encodeURIComponent(earlyReqId)}/approve`,
  { method: "POST", body: JSON.stringify({}) },
  "STF001",
  403,
  "OPERATIONAL_ACTIVITY_ASSIGNMENT_REQUIRED"
);

// Approve path: ORG001 approves T001's early checkout request -> AttendanceRecord gets EARLY_LEAVE + STAFF_ASSISTED + copied checkout image
const approvedEarly = await api.request(
  `/api/early-checkout-requests/${encodeURIComponent(earlyReqId)}/approve`,
  { method: "POST", body: JSON.stringify({ note: "ยืนยันอาจารย์แจ้งขอออกก่อนเวลาไปสอนจริง" }) },
  "ORG001"
);
assert.equal(approvedEarly.ok, true);
assert.equal(approvedEarly.request.status, "APPROVED");
assert.equal(approvedEarly.attendance.attendanceStatus, "EARLY_LEAVE");
assert.equal(approvedEarly.attendance.checkoutMethod, "STAFF_ASSISTED");
assert.equal(approvedEarly.attendance.checkoutQrValid, false);
assert.equal(approvedEarly.attendance.checkoutExceptionCategory, "TEACHING");
assert.equal(approvedEarly.attendance.checkoutExceptionReason, earlyCoReason);
assert.equal(approvedEarly.attendance.hasCheckoutEvidenceImage, true);
assert.equal(approvedEarly.attendance.checkoutEvidenceImageData, undefined);

// Copied checkout evidence image is viewable by Reviewer and blocked for unrelated user
await expectError(
  `/api/attendance/${encodeURIComponent(t001AttId)}/evidence-image?source=checkout`,
  { method: "GET" },
  "T002",
  403,
  "EVIDENCE_IMAGE_FORBIDDEN"
);
const copiedCheckoutImg = await api.request(
  `/api/attendance/${encodeURIComponent(t001AttId)}/evidence-image?source=checkout`,
  { method: "GET" },
  "STF001"
);
assert.equal(copiedCheckoutImg.ok, true);
assert.equal(copiedCheckoutImg.name, "t001-afternoon-class.png");

// Evidence evaluation flags STAFF_ASSISTED_CHECKOUT -> REVIEW_REQUIRED
const earlyEval = await api.request(
  `/api/evidence/${encodeURIComponent(t001AttId)}/evaluate`,
  { method: "POST" },
  "STF001"
);
assert.equal(earlyEval.result.status, "REVIEW_REQUIRED");
assert(earlyEval.result.reasonCodes.includes("STAFF_ASSISTED_CHECKOUT"));

// Self-approval guard & Reject path: ADM001 approves ORG001's late request -> ORG001 submits own early checkout request
const orgApprovedLate = await api.request(
  `/api/late-checkin-requests/${encodeURIComponent(orgSelfReq.request.id)}/approve`,
  { method: "POST", body: JSON.stringify({ note: "แอดมินยืนยันผู้จัดมาถึงแล้ว" }) },
  "ADM001"
);
const orgAttId = orgApprovedLate.attendance.id;
const orgSelfEarly = await api.request(
  "/api/early-checkout-requests",
  {
    method: "POST",
    body: JSON.stringify({
      attendanceId: orgAttId,
      category: "OFFICIAL_DUTY",
      reason: "ติดประชุมด่วนคณะกรรมการวิชาการเวลา 13.00 น.",
    }),
  },
  "ORG001"
);
await expectError(
  `/api/early-checkout-requests/${encodeURIComponent(orgSelfEarly.request.id)}/approve`,
  { method: "POST", body: JSON.stringify({}) },
  "ORG001",
  409,
  "SELF_APPROVAL_FORBIDDEN"
);

// Reject path: ADM001 rejects ORG001's early checkout request -> checkoutAt remains null
const rejectedEarly = await api.request(
  `/api/early-checkout-requests/${encodeURIComponent(orgSelfEarly.request.id)}/reject`,
  { method: "POST", body: JSON.stringify({ reason: "รอสแกน Check-out QR ตามรอบปกติของกิจกรรม" }) },
  "ADM001"
);
assert.equal(rejectedEarly.ok, true);
assert.equal(rejectedEarly.request.status, "REJECTED");
const orgAttAfterReject = (await api.request(`/api/attendance?activityId=${encodeURIComponent(activityId)}`, { method: "GET" }, "ADM001"))
  .attendance.find((x) => x.id === orgAttId);
assert.equal(orgAttAfterReject?.checkoutAt || null, null, "Rejected early checkout request must not set checkoutAt");

// Audit Trail contains Early Check-out actions without raw image data
const earlyAuditRes = await api.request("/api/audit", { method: "GET" }, "ADM001");
const earlyReqAudit = (earlyAuditRes.logs || []).find(
  (x) => x.action === "EARLY_CHECKOUT_REQUESTED" && x.entityId === earlyReqId
);
assert(earlyReqAudit, "Audit trail must record EARLY_CHECKOUT_REQUESTED");
assert.equal(earlyReqAudit.metadata?.evidenceImageData, undefined);
assert((earlyAuditRes.logs || []).some((x) => x.action === "EARLY_CHECKOUT_REQUEST_APPROVED" && x.entityId === earlyReqId));
assert((earlyAuditRes.logs || []).some((x) => x.action === "EARLY_CHECKOUT_REQUEST_REJECTED" && x.entityId === orgSelfEarly.request.id));

console.log("ACTIVA-AI V1.0.19 Staff-Assisted Late Check-in & Self-Request Early Check-out tests passed");
