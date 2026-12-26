import { prisma } from "../server/db.js";
// CI-only simulated research-class fixture; never publication evidence.
// This test MUTATES database fixtures and must never target Neon Production.
if(process.env.CI!=="true" || process.env.ACTIVA_TEST_DATABASE_ONLY!=="true" ||
   process.env.ALLOW_SYNTHETIC_CI!=="true" || process.env.ACTIVA_DEPLOYMENT_TIER!=="STAGING" ||
   process.env.ACTIVA_AUTH_MODE!=="DEMO_HEADER" ||
   !/^(?:postgres(?:ql)?:\/\/)[^@]+@(?:127\.0\.0\.1|localhost):\d+\//.test(process.env.DATABASE_URL||"")) {
  throw new Error("SMOKE_REQUIRES_DISPOSABLE_LOCAL_CI_POSTGRES");
}
const base = process.env.ACTIVA_BASE_URL || "http://127.0.0.1:3000";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function reqError(path, { actor, method = "GET", body } = {}) {
  const headers = { Accept: "application/json" };
  if (actor) headers["x-activa-user-id"] = actor;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, ok: res.ok, data, text };
}

async function req(path, { actor, method = "GET", body } = {}) {
  const headers = { Accept: "application/json" };
  if (actor) headers["x-activa-user-id"] = actor;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch {}

  if (!res.ok) {
    throw new Error(method + " " + path + " -> " + res.status + " " + text);
  }
  return data;
}

const health = await req("/api/health");
assert(health.ok && health.database === "connected", "health/database check failed");
assert(health.version === "1.0.15", "health version must report ACTIVA-AI 1.0.15");
assert(health.authentication?.mode === "DEMO_HEADER", "CI authentication mode must be DEMO_HEADER");
assert(health.authentication?.productionReady === false, "DEMO_HEADER must never be production-ready authentication");
assert(health.productionGoEnabled === false, "Production GO must remain disabled");

for (const path of ["/server/auth.js", "/prisma/schema.prisma", "/package.json", "/package-lock.json", "/.env", "/node_modules/express/package.json", "/scripts/bootstrap-admin.mjs"]) {
  const response = await fetch(base + path);
  assert(response.status === 404, "Backend file must not be public: " + path);
}
assert((await fetch(base + "/runtime-config.js")).status === 200, "Public runtime config must be available");

const allowedOriginHealth = await fetch(base + "/api/health", {
  headers: { Origin: "https://pilot.example.test", Accept: "application/json" },
});
assert(allowedOriginHealth.status === 200, "configured frontend origin should be allowed");
assert(
  allowedOriginHealth.headers.get("access-control-allow-origin") === "https://pilot.example.test",
  "allowed origin CORS header mismatch"
);

const blockedOriginHealth = await fetch(base + "/api/health", {
  headers: { Origin: "https://unapproved.example.test", Accept: "application/json" },
});
const blockedOriginBody = await blockedOriginHealth.json();
assert(blockedOriginHealth.status === 403, "unapproved frontend origin must be blocked");
assert(blockedOriginBody.error === "CORS_ORIGIN_NOT_ALLOWED", "blocked origin error mismatch");

const me = await req("/api/me", { actor: "ADM001" });
assert(me.user?.employeeId === "ADM001", "admin identity check failed");

const users = await req("/api/users", { actor: "ADM001" });
const p1 = users.users.find((u) => u.employeeId === "P001");
assert(p1, "P001 seed user missing");

// V0.5.0 activity permission grant/revoke
const p1CreateBefore = await reqError("/api/activities", {
  actor: "P001",
  method: "POST",
  body: {
    title: "CI permission should block",
    category: "ทดสอบ",
    location: "CI",
    startAt: new Date(Date.now()+3600000).toISOString(),
    endAt: new Date(Date.now()+7200000).toISOString(),
    policy: {}
  }
});
assert(p1CreateBefore.status === 403, "P001 should not create activity before permission grant");

const p1User = users.users.find((u) => u.employeeId === "P001");
const grantedPerms = await req("/api/users/" + encodeURIComponent(p1User.id) + "/activity-permissions", {
  actor: "ADM001",
  method: "PATCH",
  body: {
    permissions: ["CAN_CREATE_ACTIVITY","CAN_EDIT_OWN_ACTIVITY"],
    reason: "CI activity permission grant/revoke test"
  }
});
assert(grantedPerms.changes?.granted?.includes("CAN_CREATE_ACTIVITY"), "activity permission grant missing");

const p1MeWithPermission = await req("/api/me", { actor: "P001" });
assert(p1MeWithPermission.user?.activityPermissions?.includes("CAN_CREATE_ACTIVITY"), "granted activity permission not effective");

const p1Created = await req("/api/activities", {
  actor: "P001",
  method: "POST",
  body: {
    title: "CI delegated organizer activity",
    category: "ทดสอบ",
    location: "CI",
    startAt: new Date(Date.now()+3600000).toISOString(),
    endAt: new Date(Date.now()+7200000).toISOString(),
    policy: {}
  }
});
assert(p1Created.activity?.organizer?.employeeId === "P001", "creator should become primary organizer");

const revokedPerms = await req("/api/users/" + encodeURIComponent(p1User.id) + "/activity-permissions", {
  actor: "ADM001",
  method: "PATCH",
  body: {
    permissions: [],
    reason: "CI revoke after delegated organizer test"
  }
});
assert(revokedPerms.changes?.revoked?.includes("CAN_CREATE_ACTIVITY"), "activity permission revoke missing");

const p1CreateAfter = await reqError("/api/activities", {
  actor: "P001",
  method: "POST",
  body: {
    title: "CI permission should be revoked",
    category: "ทดสอบ",
    location: "CI",
    startAt: new Date(Date.now()+3600000).toISOString(),
    endAt: new Date(Date.now()+7200000).toISOString(),
    policy: {}
  }
});
assert(p1CreateAfter.status === 403, "P001 should not create activity after permission revoke");

const activities = await req("/api/activities", { actor: "ADM001" });
assert(activities.activities.length > 0, "seed activity missing");

// V1.0.15 governed activity editing: full before start, descriptive-only while active.
const editNow=Date.now();
const editableActivityCreate=await req("/api/activities",{
  actor:"ORG001",
  method:"POST",
  body:{
    title:"CI editable upcoming activity",
    category:"ทดสอบ",
    location:"CI edit A",
    startAt:new Date(editNow+4*3600000).toISOString(),
    endAt:new Date(editNow+5*3600000).toISOString(),
    checkinOpenAt:new Date(editNow+3.5*3600000).toISOString(),
    checkinCloseAt:new Date(editNow+4.25*3600000).toISOString(),
    checkoutOpenAt:new Date(editNow+4.5*3600000).toISOString(),
    checkoutCloseAt:new Date(editNow+5.25*3600000).toISOString(),
    policy:{minDurationRatio:0.75}
  }
});
const editableId=editableActivityCreate.activity.id;
const editedUpcoming=await req("/api/activities/"+encodeURIComponent(editableId),{
  actor:"ORG001",
  method:"PATCH",
  body:{
    title:"CI editable upcoming revised",
    category:"ประชุม",
    location:"CI edit B",
    startAt:new Date(editNow+4.25*3600000).toISOString(),
    endAt:new Date(editNow+5.25*3600000).toISOString(),
    checkinOpenAt:new Date(editNow+3.75*3600000).toISOString(),
    checkinCloseAt:new Date(editNow+4.5*3600000).toISOString(),
    checkoutOpenAt:new Date(editNow+4.75*3600000).toISOString(),
    checkoutCloseAt:new Date(editNow+5.5*3600000).toISOString(),
    policy:{
      qrRequired:true,identityRequired:true,checkinRequired:true,checkoutRequired:true,
      durationRequired:true,staffRequired:true,signatureRequired:false,minDurationRatio:0.8
    }
  }
});
assert(editedUpcoming.activity?.id===editableId,"activity edit must preserve Activity ID");
assert(editedUpcoming.activity?.title==="CI editable upcoming revised","upcoming activity title edit failed");
assert(editedUpcoming.activity?.location==="CI edit B","upcoming activity location edit failed");
assert(Number(editedUpcoming.activity?.policy?.minDurationRatio)===0.8,"upcoming activity policy edit failed");

const ciNow=Date.now();
const activeActivityCreate=await req("/api/activities",{
  actor:"ORG001",
  method:"POST",
  body:{
    title:"CI active check-in window",
    category:"ทดสอบ",
    location:"CI",
    startAt:new Date(ciNow-30*60000).toISOString(),
    endAt:new Date(ciNow+20*60000).toISOString(),
    checkinOpenAt:new Date(ciNow-40*60000).toISOString(),
    checkinCloseAt:new Date(ciNow+10*60000).toISOString(),
    checkoutOpenAt:new Date(ciNow-10*60000).toISOString(),
    checkoutCloseAt:new Date(ciNow+30*60000).toISOString(),
    policy:{}
  }
});
const activity=activeActivityCreate.activity;
assert(activity?.id,"active-window activity creation failed");

const activeEditWithoutReason=await reqError("/api/activities/"+encodeURIComponent(activity.id),{
  actor:"ORG001",
  method:"PATCH",
  body:{location:"CI active corrected"}
});
assert(activeEditWithoutReason.status===400 && activeEditWithoutReason.data?.error==="ACTIVITY_EDIT_REASON_REQUIRED","active descriptive edit must require reason");

const activeRestrictedEdit=await reqError("/api/activities/"+encodeURIComponent(activity.id),{
  actor:"ORG001",
  method:"PATCH",
  body:{
    startAt:new Date(ciNow-20*60000).toISOString(),
    changeReason:"CI should reject active schedule mutation"
  }
});
assert(activeRestrictedEdit.status===409 && activeRestrictedEdit.data?.error==="ACTIVITY_EDIT_RESTRICTED_DURING_ACTIVITY","active schedule edit must be blocked");

const activeDescriptiveEdit=await req("/api/activities/"+encodeURIComponent(activity.id),{
  actor:"ORG001",
  method:"PATCH",
  body:{
    location:"CI active corrected",
    changeReason:"CI active descriptive correction"
  }
});
assert(activeDescriptiveEdit.activity?.id===activity.id,"active descriptive edit must preserve Activity ID");
assert(activeDescriptiveEdit.activity?.location==="CI active corrected","active descriptive edit failed");

// V0.5.6 QR/check-in time-window enforcement
const futureActivity=await req("/api/activities",{
  actor:"ORG001",
  method:"POST",
  body:{
    title:"CI future QR window",
    category:"ทดสอบ",
    location:"CI",
    startAt:new Date(ciNow+90*60000).toISOString(),
    endAt:new Date(ciNow+180*60000).toISOString(),
    checkinOpenAt:new Date(ciNow+60*60000).toISOString(),
    checkinCloseAt:new Date(ciNow+100*60000).toISOString(),
    checkoutOpenAt:new Date(ciNow+150*60000).toISOString(),
    checkoutCloseAt:new Date(ciNow+210*60000).toISOString(),
    policy:{}
  }
});
const futureQr=await reqError("/api/activities/"+encodeURIComponent(futureActivity.activity.id)+"/qr",{
  actor:"ORG001",method:"POST"
});
assert(futureQr.status===409 && futureQr.data?.error==="QR_CHECKIN_NOT_OPEN","future QR window should block issuance");

const futureCheckoutQr=await reqError("/api/activities/"+encodeURIComponent(futureActivity.activity.id)+"/qr",{
  actor:"ORG001",method:"POST",body:{purpose:"CHECKOUT"}
});
assert(futureCheckoutQr.status===409 && futureCheckoutQr.data?.error==="QR_CHECKOUT_NOT_OPEN","future checkout QR window should block issuance");

const closedActivity=await req("/api/activities",{
  actor:"ORG001",
  method:"POST",
  body:{
    title:"CI closed QR window",
    category:"ทดสอบ",
    location:"CI",
    startAt:new Date(ciNow-60*60000).toISOString(),
    endAt:new Date(ciNow+60*60000).toISOString(),
    checkinOpenAt:new Date(ciNow-90*60000).toISOString(),
    checkinCloseAt:new Date(ciNow-30*60000).toISOString(),
    checkoutOpenAt:new Date(ciNow+30*60000).toISOString(),
    checkoutCloseAt:new Date(ciNow+90*60000).toISOString(),
    policy:{}
  }
});
const closedQr=await reqError("/api/activities/"+encodeURIComponent(closedActivity.activity.id)+"/qr",{
  actor:"ORG001",method:"POST"
});
assert(closedQr.status===409 && closedQr.data?.error==="QR_CHECKIN_CLOSED","closed QR window should block issuance");

// V0.5.2 per-activity assignments + participant scope
const activityManage = await req("/api/activities/" + encodeURIComponent(activity.id) + "/manage", {
  actor: "ORG001",
});
assert(activityManage.capabilities?.canAssignCo === true, "primary organizer should be able to assign co-organizer");
assert(activityManage.capabilities?.canAssignVerifier === true, "primary organizer should be able to assign verifier");

const assignments = await req("/api/activities/" + encodeURIComponent(activity.id) + "/assignments", {
  actor: "ORG001",
  method: "PUT",
  body: {
    coOrganizerIds: ["P002"],
    verifierIds: ["STF001"],
    changeReason: "CI active activity assignment update",
  },
});
assert(assignments.assignments.some(x => x.role === "CO_ORGANIZER" && x.user?.employeeId === "P002"), "co-organizer assignment missing");
assert(assignments.assignments.some(x => x.role === "VERIFIER" && x.user?.employeeId === "STF001"), "verifier assignment missing");

const roleConflict = await reqError("/api/activities/" + encodeURIComponent(activity.id) + "/assignments", {
  actor:"ORG001",
  method:"PUT",
  body:{
    coOrganizerIds:["P002","STF001"],
    verifierIds:["STF001"],
    changeReason:"CI must reject co-organizer and reviewer conflict"
  }
});
assert(roleConflict.status===409 && roleConflict.data?.error==="REVIEWER_CANNOT_BE_CO_ORGANIZER","co/reviewer conflict must be blocked");

const coDirectory = await req("/api/users", { actor: "P002" });
assert(coDirectory.users.some(u => u.employeeId === "P001"), "co-organizer should access personnel directory");

const roster = await req("/api/activities/" + encodeURIComponent(activity.id) + "/participants", {
  actor: "P002",
  method: "PUT",
  body: {
    mode: "ROSTER",
    userIds: ["P001","P002","STF001"],
    departmentCodes: [],
  },
});
assert(roster.activity?.participationMode === "ROSTER", "roster participation mode not saved");

const qr = await req("/api/activities/" + encodeURIComponent(activity.id) + "/qr", {
  actor: "ORG001",
  method: "POST",
  body: { purpose:"CHECKIN" },
});
assert(qr.token && qr.expiresAt && qr.purpose==="CHECKIN", "signed CHECKIN QR issuance failed");

const checkoutQr = await req("/api/activities/" + encodeURIComponent(activity.id) + "/qr", {
  actor:"ORG001",
  method:"POST",
  body:{purpose:"CHECKOUT"},
});
assert(checkoutQr.token && checkoutQr.purpose==="CHECKOUT","signed CHECKOUT QR issuance failed");

const blockedNonRoster = await reqError("/api/attendance/checkin", {
  actor: "P003",
  method: "POST",
  body: { userId: "P003", token: qr.token },
});
assert(blockedNonRoster.status === 403, "non-roster participant should be blocked");
assert(blockedNonRoster.data?.error === "ACTIVITY_PARTICIPATION_NOT_ALLOWED", "wrong non-roster error");

const checkin = await req("/api/attendance/checkin", {
  actor: "P001",
  method: "POST",
  body: { userId: "P001", token: qr.token },
});
const attendanceId = checkin.attendance?.id;
assert(attendanceId, "check-in failed");

// A Co-organizer and a Reviewer may also be participants.
const coParticipantCheckin=await req("/api/attendance/checkin",{
  actor:"P002",method:"POST",body:{userId:"P002",token:qr.token}
});
assert(coParticipantCheckin.attendance?.id,"co-organizer should be allowed to participate");

const reviewerProxyCheckin=await reqError("/api/attendance/checkin",{
  actor:"STF001",method:"POST",body:{userId:"P001",token:qr.token}
});
assert(reviewerProxyCheckin.status===403 && reviewerProxyCheckin.data?.error==="CHECKIN_SELF_ONLY","reviewer must not check in another participant");

const reviewerParticipantCheckin=await req("/api/attendance/checkin",{
  actor:"STF001",method:"POST",body:{userId:"STF001",token:qr.token}
});
const reviewerOwnAttendanceId=reviewerParticipantCheckin.attendance?.id;
assert(reviewerOwnAttendanceId,"assigned reviewer should be allowed to participate and check in as self");

const activeEvidence=await reqError("/api/evidence/"+encodeURIComponent(reviewerOwnAttendanceId)+"/evaluate",{
  actor:"ORG001",method:"POST"
});
assert(activeEvidence.status===409 && activeEvidence.data?.error==="ATTENDANCE_STILL_ACTIVE","active attendance must stay out of exception review before checkout");

const selfStaffVerify=await reqError("/api/attendance/"+encodeURIComponent(reviewerOwnAttendanceId)+"/staff-verify",{
  actor:"STF001",method:"POST"
});
assert(selfStaffVerify.status===409 && selfStaffVerify.data?.error==="SELF_REVIEW_FORBIDDEN","reviewer must not staff-verify own attendance");

const selfHumanReview=await reqError("/api/reviews/"+encodeURIComponent(reviewerOwnAttendanceId),{
  actor:"STF001",method:"POST",body:{decision:"REQUEST_EVIDENCE",reason:"CI self-review must be rejected"}
});
assert(selfHumanReview.status===409 && selfHumanReview.data?.error==="SELF_REVIEW_FORBIDDEN","reviewer must not human-review own attendance");

const checkoutWithoutQr=await reqError("/api/attendance/" + encodeURIComponent(attendanceId) + "/checkout", {
  actor:"P001",method:"POST"
});
assert(checkoutWithoutQr.status===400 && checkoutWithoutQr.data?.error==="CHECKOUT_QR_REQUIRED","checkout must require CHECKOUT QR");

const wrongPurposeCheckout=await reqError("/api/attendance/" + encodeURIComponent(attendanceId) + "/checkout", {
  actor:"P001",method:"POST",body:{token:qr.token}
});
assert(wrongPurposeCheckout.status===409 && wrongPurposeCheckout.data?.error==="QR_PURPOSE_MISMATCH","CHECKIN QR must not work for checkout");

const wrongPurposeCheckin=await reqError("/api/attendance/checkin",{
  actor:"P001",method:"POST",body:{userId:"P001",token:checkoutQr.token}
});
assert(wrongPurposeCheckin.status===409 && wrongPurposeCheckin.data?.error==="QR_PURPOSE_MISMATCH","CHECKOUT QR must not work for checkin");

const checkedOut=await req("/api/attendance/" + encodeURIComponent(attendanceId) + "/checkout", {
  actor: "P001",
  method: "POST",
  body:{token:checkoutQr.token}
});
assert(checkedOut.attendance?.checkoutQrValid===true && checkedOut.attendance?.checkoutMethod==="DYNAMIC_QR","checkout QR evidence not stored");

await req("/api/attendance/" + encodeURIComponent(attendanceId) + "/staff-verify", {
  actor: "STF001",
  method: "POST",
});

const evidence = await req("/api/evidence/" + encodeURIComponent(attendanceId) + "/evaluate", {
  actor: "STF001",
  method: "POST",
});
assert(evidence.result?.ruleVersion, "evidence evaluation failed");
assert(evidence.note?.includes("not AI"), "rule-based disclaimer missing");

const duplicateCheckin = await reqError("/api/attendance/checkin", {
  actor: "P001",
  method: "POST",
  body: { userId: "P001", token: qr.token },
});
assert(duplicateCheckin.status === 409, "duplicate active attendance should be blocked");

// V1.0.13 regression: REQUEST_EVIDENCE must auto-resolve after evidence becomes COMPLETE
const autoResolveActivity=await req("/api/activities",{
  actor:"ORG001",
  method:"POST",
  body:{
    title:"CI evidence request auto-resolve",
    category:"ทดสอบ",
    location:"CI",
    startAt:new Date(ciNow-20*60000).toISOString(),
    endAt:new Date(ciNow+20*60000).toISOString(),
    checkinOpenAt:new Date(ciNow-30*60000).toISOString(),
    checkinCloseAt:new Date(ciNow+10*60000).toISOString(),
    checkoutOpenAt:new Date(ciNow-10*60000).toISOString(),
    checkoutCloseAt:new Date(ciNow+30*60000).toISOString(),
    policy:{durationRequired:false,staffRequired:true,signatureRequired:false}
  }
});
assert(autoResolveActivity.activity?.id,"V1.0.13 auto-resolve activity creation failed");

await req("/api/activities/"+encodeURIComponent(autoResolveActivity.activity.id)+"/assignments",{
  actor:"ORG001",
  method:"PUT",
  body:{
    coOrganizerIds:[],
    verifierIds:["STF001"],
    changeReason:"CI assign reviewer for evidence auto-resolve regression"
  }
});

const autoResolveCheckinQr=await req("/api/activities/"+encodeURIComponent(autoResolveActivity.activity.id)+"/qr",{
  actor:"ORG001",method:"POST",body:{purpose:"CHECKIN"}
});
const autoResolveCheckoutQr=await req("/api/activities/"+encodeURIComponent(autoResolveActivity.activity.id)+"/qr",{
  actor:"ORG001",method:"POST",body:{purpose:"CHECKOUT"}
});
const autoResolveCheckin=await req("/api/attendance/checkin",{
  actor:"P003",method:"POST",body:{userId:"P003",token:autoResolveCheckinQr.token}
});
const autoResolveAttendanceId=autoResolveCheckin.attendance?.id;
assert(autoResolveAttendanceId,"V1.0.13 auto-resolve check-in failed");

await req("/api/attendance/"+encodeURIComponent(autoResolveAttendanceId)+"/checkout",{
  actor:"P003",method:"POST",body:{token:autoResolveCheckoutQr.token}
});

const autoResolveBefore=await req("/api/evidence/"+encodeURIComponent(autoResolveAttendanceId)+"/evaluate",{
  actor:"STF001",method:"POST"
});
assert(autoResolveBefore.result?.status==="INCOMPLETE","missing staff verification must be INCOMPLETE before request");
assert((autoResolveBefore.result?.missingCodes||[]).includes("STAFF"),"STAFF blocker missing before request");

await req("/api/reviews/"+encodeURIComponent(autoResolveAttendanceId),{
  actor:"STF001",
  method:"POST",
  body:{
    decision:"REQUEST_EVIDENCE",
    reason:"CI request staff verification evidence before final decision",
    reviewDurationSeconds:1
  }
});

await req("/api/attendance/"+encodeURIComponent(autoResolveAttendanceId)+"/staff-verify",{
  actor:"STF001",method:"POST"
});

const autoResolveAfter=await req("/api/evidence/"+encodeURIComponent(autoResolveAttendanceId)+"/evaluate",{
  actor:"STF001",method:"POST"
});
assert(autoResolveAfter.result?.status==="COMPLETE","evidence should become COMPLETE after staff verification");
assert((autoResolveAfter.result?.missingCodes||[]).length===0,"resolved evidence must have no missing required codes");
assert((autoResolveAfter.result?.reasonCodes||[]).length===0,"resolved evidence must have no blockers");
assert(autoResolveAfter.infoRequestResolvedByEvidenceUpdate===true,"V1.0.13 must mark evidence-driven request resolution");
assert(autoResolveAfter.workflowStatus==="READY_DECISION","resolved evidence request must return READY_DECISION");

const lateParticipantResponse=await reqError("/api/participant-response/"+encodeURIComponent(autoResolveAttendanceId),{
  actor:"P003",
  method:"POST",
  body:{response:"CI late response should be blocked because evidence already resolved the request"}
});
assert(lateParticipantResponse.status===409,"resolved request must reject a late participant response");
assert(
  lateParticipantResponse.data?.error==="PARTICIPANT_RESPONSE_REQUEST_ALREADY_RESOLVED",
  "wrong resolved-request participant response error"
);

const autoResolveAudit=await req("/api/audit",{actor:"ADM001"});
const autoResolveAuditEntry=autoResolveAudit.logs.find((x)=>
  x.entityType==="AttendanceRecord" &&
  x.entityId===autoResolveAttendanceId &&
  x.action==="INFO_REQUEST_RESOLVED_BY_EVIDENCE_UPDATE"
);
assert(autoResolveAuditEntry,"V1.0.13 auto-resolve audit event missing");
assert(autoResolveAuditEntry.metadata?.requestReviewId,"auto-resolve audit missing requestReviewId");
assert(autoResolveAuditEntry.metadata?.status==="COMPLETE","auto-resolve audit must record COMPLETE evidence status");

const assistActivity=await req("/api/activities",{
  actor:"ORG001",method:"POST",
  body:{
    title:"CI staff-assisted checkout",
    category:"ทดสอบ",location:"CI",
    startAt:new Date(ciNow-5*60000).toISOString(),
    endAt:new Date(ciNow+120*60000).toISOString(),
    checkinOpenAt:new Date(ciNow-10*60000).toISOString(),
    checkinCloseAt:new Date(ciNow+20*60000).toISOString(),
    checkoutOpenAt:new Date(ciNow+90*60000).toISOString(),
    checkoutCloseAt:new Date(ciNow+150*60000).toISOString(),
    policy:{}
  }
});
const assistCheckinQr=await req("/api/activities/"+encodeURIComponent(assistActivity.activity.id)+"/qr",{
  actor:"ORG001",method:"POST",body:{purpose:"CHECKIN"}
});
const assistCheckin=await req("/api/attendance/checkin",{
  actor:"P002",method:"POST",body:{userId:"P002",token:assistCheckinQr.token}
});
await req("/api/activities/"+encodeURIComponent(assistActivity.activity.id)+"/assignments",{
  actor:"ORG001",method:"PUT",body:{coOrganizerIds:["P002"],changeReason:"CI assign operational co-organizer"}
});
const assisted=await req("/api/attendance/"+encodeURIComponent(assistCheckin.attendance.id)+"/checkout-assist",{
  actor:"P002",method:"POST",body:{reason:"CI official duty early checkout exception"}
});
assert(assisted.attendance?.checkoutMethod==="STAFF_ASSISTED" && assisted.attendance?.checkoutQrValid===false,"staff-assisted checkout evidence missing");
const assistedEvidence=await req("/api/evidence/"+encodeURIComponent(assistCheckin.attendance.id)+"/evaluate",{
  actor:"STF001",method:"POST"
});
assert((assistedEvidence.result?.reasonCodes||[]).includes("STAFF_ASSISTED_CHECKOUT"),"assisted checkout must be review-required");

const lateAssistActivity=await req("/api/activities",{
  actor:"ORG001",method:"POST",body:{
    title:"CI Staff-Assisted Late Check-in",
    category:"MEETING",
    location:"CI Hall",
    startAt:new Date(ciNow-60*60000).toISOString(),
    endAt:new Date(ciNow+90*60000).toISOString(),
    checkinOpenAt:new Date(ciNow-75*60000).toISOString(),
    checkinCloseAt:new Date(ciNow-15*60000).toISOString(),
    checkoutOpenAt:new Date(ciNow+60*60000).toISOString(),
    checkoutCloseAt:new Date(ciNow+120*60000).toISOString(),
    policy:{}
  }
});
await reqError("/api/attendance/checkin-assist",{
  actor:"P001",method:"POST",body:{activityId:lateAssistActivity.activity.id,userId:"P001",reason:"CI unauthorized participant late checkin"}
},403);
await reqError("/api/attendance/checkin-assist",{
  actor:"ORG001",method:"POST",body:{activityId:assistActivity.activity.id,userId:"P001",reason:"CI rejected while checkin window still open"}
},409);
await reqError("/api/attendance/checkin-assist",{
  actor:"ORG001",method:"POST",body:{
    activityId:lateAssistActivity.activity.id,
    userId:"P001",
    category:"TEACHING",
    reason:"CI reject SVG evidence image",
    evidenceImage:{dataUrl:"data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",name:"evil.svg"}
  }
},400);
const ciTinyPng="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=";
const lateAssisted=await req("/api/attendance/checkin-assist",{
  actor:"ORG001",method:"POST",body:{
    activityId:lateAssistActivity.activity.id,
    userId:"P001",
    category:"TEACHING",
    reason:"CI teaching conflict CSAI2401 sec 101 09:00-11:00",
    evidenceImage:{dataUrl:ciTinyPng,name:"schedule.png"}
  }
});
assert(
  lateAssisted.attendance?.checkinMethod==="STAFF_ASSISTED_LATE" &&
  lateAssisted.attendance?.checkinExceptionCategory==="TEACHING" &&
  lateAssisted.attendance?.hasCheckinEvidenceImage===true &&
  lateAssisted.attendance?.checkinEvidenceImageData===undefined &&
  lateAssisted.attendance?.qrValid===false &&
  lateAssisted.attendance?.attendanceStatus==="LATE",
  "staff-assisted late check-in evidence missing"
);
await reqError("/api/attendance/"+encodeURIComponent(lateAssisted.attendance.id)+"/evidence-image?source=checkin",{
  actor:"P002",method:"GET"
},403);
const lateImg=await req("/api/attendance/"+encodeURIComponent(lateAssisted.attendance.id)+"/evidence-image?source=checkin",{
  actor:"ADM001",method:"GET"
});
assert(lateImg.ok===true && lateImg.mime==="image/png" && Boolean(lateImg.sha256),"evidence image retrieval failed");
await req("/api/attendance/"+encodeURIComponent(lateAssisted.attendance.id)+"/checkout-assist",{
  actor:"ORG001",method:"POST",body:{reason:"CI late arrival checkout assist"}
});
const lateEvidence=await req("/api/evidence/"+encodeURIComponent(lateAssisted.attendance.id)+"/evaluate",{
  actor:"ADM001",method:"POST"
});
assert((lateEvidence.result?.reasonCodes||[]).includes("STAFF_ASSISTED_LATE_CHECKIN"),"assisted late check-in must be review-required");

const selfLateReq=await req("/api/late-checkin-requests",{
  actor:"P002",method:"POST",body:{
    activityId:lateAssistActivity.activity.id,
    category:"TEACHING",
    reason:"CI self-submitted teaching late request CSAI2401 sec 201",
    evidenceImage:{dataUrl:ciTinyPng,name:"self-schedule.png"}
  }
});
assert(selfLateReq.request?.status==="PENDING" && selfLateReq.request?.hasEvidenceImage===true && selfLateReq.request?.evidenceImageData===undefined,"self late request creation failed");
await reqError("/api/late-checkin-requests/"+encodeURIComponent(selfLateReq.request.id)+"/approve",{
  actor:"P002",method:"POST",body:{}
},403);
const approvedLateReq=await req("/api/late-checkin-requests/"+encodeURIComponent(selfLateReq.request.id)+"/approve",{
  actor:"ORG001",method:"POST",body:{note:"CI organizer confirmed arrival"}
});
assert(approvedLateReq.request?.status==="APPROVED" && approvedLateReq.attendance?.attendanceStatus==="LATE" && approvedLateReq.attendance?.hasCheckinEvidenceImage===true,"late request approval failed");
const approvedReqImg=await req("/api/attendance/"+encodeURIComponent(approvedLateReq.attendance.id)+"/evidence-image?source=checkin",{
  actor:"ADM001",method:"GET"
});
assert(approvedReqImg.ok===true && approvedReqImg.name==="self-schedule.png","approved late request image copy failed");

const selfEarlyCoReq=await req("/api/early-checkout-requests",{
  actor:"P002",method:"POST",body:{
    attendanceId:approvedLateReq.attendance.id,
    category:"TEACHING",
    reason:"CI self-submitted early checkout for afternoon lecture CSAI3102",
    evidenceImage:{dataUrl:ciTinyPng,name:"self-early-co.png"}
  }
});
assert(selfEarlyCoReq.request?.status==="PENDING" && selfEarlyCoReq.request?.hasEvidenceImage===true && selfEarlyCoReq.request?.evidenceImageData===undefined,"self early checkout request creation failed");
await reqError("/api/early-checkout-requests/"+encodeURIComponent(selfEarlyCoReq.request.id)+"/approve",{
  actor:"P002",method:"POST",body:{}
},403);
const approvedEarlyCoReq=await req("/api/early-checkout-requests/"+encodeURIComponent(selfEarlyCoReq.request.id)+"/approve",{
  actor:"ORG001",method:"POST",body:{note:"CI organizer confirmed early leave"}
});
assert(
  approvedEarlyCoReq.request?.status==="APPROVED" &&
  approvedEarlyCoReq.attendance?.attendanceStatus==="EARLY_LEAVE" &&
  approvedEarlyCoReq.attendance?.checkoutMethod==="STAFF_ASSISTED" &&
  approvedEarlyCoReq.attendance?.checkoutExceptionCategory==="TEACHING" &&
  approvedEarlyCoReq.attendance?.hasCheckoutEvidenceImage===true &&
  approvedEarlyCoReq.attendance?.checkoutEvidenceImageData===undefined,
  "early checkout request approval failed"
);
await reqError("/api/attendance/"+encodeURIComponent(approvedLateReq.attendance.id)+"/evidence-image?source=checkout",{
  actor:"P001",method:"GET"
},403);
const approvedCoImg=await req("/api/attendance/"+encodeURIComponent(approvedLateReq.attendance.id)+"/evidence-image?source=checkout",{
  actor:"ADM001",method:"GET"
});
assert(approvedCoImg.ok===true && approvedCoImg.name==="self-early-co.png" && Boolean(approvedCoImg.sha256),"approved early checkout image copy failed");
const earlyCoEvidence=await req("/api/evidence/"+encodeURIComponent(approvedLateReq.attendance.id)+"/evaluate",{
  actor:"ADM001",method:"POST"
});
assert((earlyCoEvidence.result?.reasonCodes||[]).includes("STAFF_ASSISTED_CHECKOUT"),"early checkout request must trigger STAFF_ASSISTED_CHECKOUT review-required");

const queue = await req("/api/ground-truth/queue", { actor: "STF001" });
const gtRecord = queue.records.find((r) => r.id === attendanceId);
assert(gtRecord, "ground-truth queue missing record");
assert(!Object.prototype.hasOwnProperty.call(gtRecord, "aiPredictions"), "AI leakage into ground-truth queue");
assert(gtRecord.user===null && gtRecord.userId===null &&
  gtRecord.guestParticipant===null && gtRecord.guestParticipantId===null,
  "Internal blinded STAFF queue must not expose direct participant identifiers");

await req("/api/ground-truth/" + encodeURIComponent(attendanceId) + "/labels", {
  actor: "STF001",
  method: "POST",
  body: {
    target: "REVIEW_REQUIRED",
    reasonCodes: ["SHORT_DURATION"],
    notes: "CI smoke test only",
  },
});

const personalQr=await req("/api/personal-qr/me",{actor:"P001"});
assert(personalQr.token&&personalQr.reusableAcrossActivities===true,"personal QR issuance failed");

const resolvedPersonal=await req("/api/personal-qr/resolve",{
  actor:"STF001",method:"POST",body:{token:personalQr.token}
});
assert(resolvedPersonal.user?.employeeId==="P001","personal QR resolve failed");
assert((resolvedPersonal.attendance||[]).some(r=>r.id===attendanceId),"personal QR should retrieve attendance records");

const reissuedPersonal=await req("/api/personal-qr/reissue",{actor:"P001",method:"POST"});
assert(reissuedPersonal.token&&reissuedPersonal.token!==personalQr.token,"personal QR reissue failed");

const oldPersonal=await reqError("/api/personal-qr/resolve",{
  actor:"STF001",method:"POST",body:{token:personalQr.token}
});
assert(oldPersonal.status===410&&oldPersonal.data?.error==="PERSONAL_QR_REVOKED_OR_UNKNOWN","old personal QR should be revoked");

const resolvedReissued=await req("/api/personal-qr/resolve",{
  actor:"STF001",method:"POST",body:{token:reissuedPersonal.token}
});
assert(resolvedReissued.user?.employeeId==="P001","reissued personal QR should resolve");

const staffMe = await req("/api/me", { actor: "STF001" });

const oneLabelAdjudication = await reqError("/api/ground-truth/" + encodeURIComponent(attendanceId) + "/adjudicate", {
  actor: "ADM001",
  method: "POST",
  body: {
    finalTarget: "REVIEW_REQUIRED",
    reasonCodes: ["SHORT_DURATION"],
    notes: "Must be blocked with only one independent label",
  },
});
assert(oneLabelAdjudication.status === 409, "admin adjudication must be blocked with one independent label");
assert(oneLabelAdjudication.data?.error === "TWO_INDEPENDENT_LABELS_REQUIRED", "wrong one-label adjudication guard");

const unassignedGroundTruth=await reqError(
  "/api/ground-truth/"+encodeURIComponent(attendanceId)+"/labels",{
    actor:"STF002",method:"POST",
    body:{target:"REVIEW_REQUIRED",reasonCodes:["SHORT_DURATION"],
      notes:"CI must block unassigned Ground Truth reviewer"},
});
assert(unassignedGroundTruth.status===403 &&
  unassignedGroundTruth.data?.error==="GROUND_TRUTH_REVIEWER_NOT_ASSIGNED_TO_ACTIVITY",
  "unassigned STAFF labeled Ground Truth");
const temporaryReviewer=await prisma.user.findUnique({
  where:{employeeId:"STF002"},select:{id:true},
});
assert(temporaryReviewer,"CI independent reviewer missing");
// Assign the second real-user fixture only for the specific synthetic Ground Truth
// action, then revoke the temporary assignment so the later ordinary-review
// unauthorized-access regression remains meaningful.
const temporaryAssignment=await prisma.activityRoleAssignment.create({data:{
  activityId:activity.id,userId:temporaryReviewer.id,role:"VERIFIER",
}});
await req("/api/ground-truth/" + encodeURIComponent(attendanceId) + "/labels", {
  actor: "STF002",
  method: "POST",
  body: {
    target: "REVIEW_REQUIRED",
    reasonCodes: ["SHORT_DURATION"],
    notes: "Second independent CI label",
  },
});
await prisma.activityRoleAssignment.delete({where:{id:temporaryAssignment.id}});

const staffQueueAfterTwoLabels = await req("/api/ground-truth/queue", { actor: "STF001" });
const staffRecordAfterTwoLabels = staffQueueAfterTwoLabels.records.find((r) => r.id === attendanceId);
assert(
  (staffRecordAfterTwoLabels.groundTruthLabels || []).every((x) => x.reviewerId === staffMe.user.id),
  "independent label privacy failed: STAFF can see peer labels"
);
assert(
  !Object.prototype.hasOwnProperty.call(staffRecordAfterTwoLabels, "consistencyResult"),
  "rule-result leakage into blinded ground-truth queue"
);

const agreeingAdjudication = await reqError("/api/ground-truth/" + encodeURIComponent(attendanceId) + "/adjudicate", {
  actor: "ADM001",
  method: "POST",
  body: {
    finalTarget: "REVIEW_REQUIRED",
    reasonCodes: ["SHORT_DURATION"],
    notes: "Must be blocked because independent labels agree",
  },
});
assert(agreeingAdjudication.status === 409, "adjudication must be blocked when independent labels agree");
assert(agreeingAdjudication.data?.error === "ADJUDICATION_REQUIRES_DISAGREEMENT", "wrong agreement adjudication guard");

const locked = await req("/api/ground-truth/" + encodeURIComponent(attendanceId) + "/lock", {
  actor: "ADM001",
  method: "POST",
});
assert(locked.groundTruthCase?.status === "LOCKED", "ground-truth direct consensus lock failed");
assert(locked.resolutionMode === "CONSENSUS", "agreeing labels must lock as CONSENSUS without adjudication");

// This artificial CI fixture exercises the empirical-only query path without
// representing actual research. Staging dataset responses remain syntheticDemo=true.
// Production API has no post-hoc EMPIRICAL promotion endpoint.
await prisma.activity.update({
  where:{id:activity.id},
  data:{dataClassification:"EMPIRICAL",classifiedAt:new Date()},
});
// Convert the already-simulated fixture to an explicitly consented synthetic
// Guest to test research inclusion. The original registered-user operational
// path must NOT silently qualify for research without its own consent registry.
const ciAdmin=await prisma.user.findUnique({where:{employeeId:"ADM001"},select:{id:true}});
assert(ciAdmin?.id,"CI ADMIN fixture missing");
const ciConsentedGuest=await prisma.guestParticipant.create({data:{
  activityId:activity.id,studyHash:"a".repeat(64),passTokenHash:"b".repeat(64),
  consentVersion:"CI-CONSENT-V1",
  consentText:"CI-only synthetic research-scope fixture, not real consent or approval.",
  consentAt:new Date(),expiresAt:new Date(Date.now()+60*60000),issuedById:ciAdmin.id,
}});
await prisma.attendanceRecord.update({
  where:{id:attendanceId},data:{userId:null,guestParticipantId:ciConsentedGuest.id},
});
const readiness = await req("/api/ml/readiness", { actor: "ADM001" });
assert(readiness.scope === "EMPIRICAL_ONLY" && readiness.counts?.lockedCount >= 1, "ML readiness must count only CI empirical-scoped case");

const planningSummary = await req("/api/ml/planning-summary", { actor: "ADM001" });
assert(planningSummary.planningOnly === true, "Phase 3 planning summary must be planning-only");
assert(planningSummary.aggregateOnly === true, "Phase 3 planning summary must be aggregate-only");
assert(planningSummary.directIdentifiersIncluded === false, "Phase 3 planning summary must not expose direct identifiers");
assert(planningSummary.finalTestEligible === false, "planning-cohort records must not be eligible for final test");
assert(planningSummary.counts?.lockedCount >= 1, "Phase 3 planning summary missing locked cases");
assert(Number.isFinite(Number(planningSummary.counts?.anticipatedReviewRequiredPrevalence)), "Phase 3 planning prevalence missing");

const mlDataset = await req("/api/ml/dataset", { actor: "ADM001" });
const mlRecord = mlDataset.records.find((r) => r.record_id === attendanceId);
assert(mlDataset.scope==="EMPIRICAL_ONLY" && mlDataset.syntheticDemo===true, "CI dataset must expose provenance and remain synthetic");
assert(mlRecord?.data_classification==="EMPIRICAL", "locked ML dataset missing classified fixture");
assert(mlRecord.participant_hash && mlRecord.participant_hash !== "P001", "ML dataset is not de-identified");
assert(mlRecord.final_target === "REVIEW_REQUIRED", "ML final target mismatch");
assert(!Object.prototype.hasOwnProperty.call(mlRecord, "risk_probability"), "AI output leaked into training dataset");

const unassignedReviewer = await reqError("/api/reviews/" + encodeURIComponent(attendanceId), {
  actor: "STF002",
  method: "POST",
  body: {
    decision: "OVERRIDE_VERIFY",
    reason: "CI unassigned reviewer must be blocked from this activity",
    reviewDurationSeconds: 1,
  },
});
assert(unassignedReviewer.status === 403, "unassigned STAFF must not review another activity");
assert(unassignedReviewer.data?.error === "REVIEWER_NOT_ASSIGNED_TO_ACTIVITY", "wrong reviewer assignment error");

const blockedVerify = await reqError("/api/reviews/" + encodeURIComponent(attendanceId), {
  actor: "STF001",
  method: "POST",
  body: {
    decision: "VERIFY",
    reason: "CI should block ordinary verification",
    reviewDurationSeconds: 1,
  },
});
assert(blockedVerify.status === 409, "ordinary VERIFY must be blocked when evidence blockers exist");
assert(blockedVerify.data?.error === "REVIEW_BLOCKERS_PRESENT", "wrong blocker error for VERIFY");

const unauthorizedOverride = await reqError("/api/reviews/" + encodeURIComponent(attendanceId), {
  actor: "P001",
  method: "POST",
  body: {
    decision: "OVERRIDE_VERIFY",
    reason: "Participant must never be allowed to override a review blocker",
    reviewDurationSeconds: 1,
  },
});
assert(unauthorizedOverride.status === 403, "participant must not perform special-case override");

const missingReasonReview = await reqError("/api/reviews/" + encodeURIComponent(attendanceId), {
  actor: "STF001",
  method: "POST",
  body: {
    decision: "OVERRIDE_VERIFY",
    reason: "",
    reviewDurationSeconds: 1,
  },
});
assert(missingReasonReview.status === 400, "every human review decision must require a reason");
assert(missingReasonReview.data?.error === "REVIEW_REASON_REQUIRED", "wrong missing-reason review error");

const overrideReview = await req("/api/reviews/" + encodeURIComponent(attendanceId), {
  actor: "STF001",
  method: "POST",
  body: {
    decision: "OVERRIDE_VERIFY",
    reason: "CI authorized reviewer override with explicit documented justification",
    reviewDurationSeconds: 1,
  },
});
assert(overrideReview.finalEvidenceStatus === "OVERRIDE_VERIFIED", "manual override final status mismatch");

const reviewIdentityAttendance = await req("/api/attendance", { actor: "ADM001" });
const reviewIdentityRow = reviewIdentityAttendance.attendance.find((r) => r.id === attendanceId);
assert(reviewIdentityRow?.humanReviews?.[0]?.reviewer?.employeeId === "STF001", "human review response must expose reviewer employeeId for UI display");
assert(reviewIdentityRow?.humanReviews?.[0]?.reviewer?.name, "human review response must expose reviewer name for UI display");

const participantAttendance = await req("/api/attendance", { actor: "P001" });
assert(participantAttendance.attendance.every((r) => r.user?.employeeId === "P001"), "participant privacy filter failed");

const research = await req("/api/research/export", { actor: "ADM001" });
const exported = research.records.find((r) => r.record_id === attendanceId);
assert(research.scope==="EMPIRICAL_ONLY" && exported, "research export missing empirical-scoped CI fixture");
assert(exported.participant_hash && exported.participant_hash !== "P001", "research de-identification failed");

const modelImport = await req("/api/models/import-evaluation", {
  actor: "ADM001",
  method: "POST",
  body: {
    version: "ACTIVA-CI-SYNTHETIC-001",
    modelFamily: "logistic_regression",
    dataProvenance: "SYNTHETIC_CI_ONLY",
    selectedMetric: "validation_pr_auc",
    selectedMetricValue: 0.81,
    validationMetrics: { pr_auc: 0.81 },
    testMetrics: {
      precision: 0.80,
      recall_sensitivity: 0.78,
      specificity: 0.82,
      f1: 0.79,
      roc_auc: 0.84,
      pr_auc: 0.80,
      brier_score: 0.16
    },
    calibration: { method: "sigmoid", ci_only: true },
    explainability: [{ feature: "duration_ratio", mean_importance: 0.2 }],
    notes: "Synthetic CI model; software test only"
  },
});
assert(modelImport.model?.status === "EVALUATED", "model evaluation import failed");

const approvedModel = await req("/api/models/" + encodeURIComponent(modelImport.model.id) + "/approve", {
  actor: "ADM001",
  method: "POST",
});
assert(approvedModel.model?.status === "APPROVED", "model approval failed");

const deployedModel = await req("/api/models/" + encodeURIComponent(modelImport.model.id) + "/deploy", {
  actor: "ADM001",
  method: "POST",
});
assert(deployedModel.model?.status === "DEPLOYED", "model deployment gate failed in CI");

const inferenceDataset = await req("/api/ml/inference-dataset", { actor: "ADM001" });
assert(inferenceDataset.deployedModel?.version === "ACTIVA-CI-SYNTHETIC-001", "inference dataset model version mismatch");
assert(inferenceDataset.groundTruthIncluded === false, "inference dataset must exclude ground truth");
assert(inferenceDataset.records.some((r) => r.record_id === attendanceId), "unscored attendance missing from inference dataset");

const beforePrediction = await req("/api/attendance", { actor: "ADM001" });
const beforeStatus = beforePrediction.attendance.find((r) => r.id === attendanceId)?.finalEvidenceStatus;

const prediction = await req("/api/predictions/import", {
  actor: "ADM001",
  method: "POST",
  body: {
    attendanceId,
    modelVersion: "ACTIVA-CI-SYNTHETIC-001",
    riskProbability: 0.83,
    predictedLabel: "REVIEW_REQUIRED",
    explanation: [
      { feature: "duration_ratio", label: "ระยะเวลาเข้าร่วมต่ำ", contribution: 0.31 },
      { feature: "staff_verified", label: "หลักฐานจากเจ้าหน้าที่", contribution: -0.08 }
    ]
  },
});
assert(prediction.decisionSupportOnly === true, "prediction must be decision support only");

const batchPrediction = await req("/api/predictions/import-batch", {
  actor: "ADM001",
  method: "POST",
  body: {
    modelVersion: "ACTIVA-CI-SYNTHETIC-001",
    predictions: [
      {
        attendanceId,
        riskProbability: 0.84,
        predictedLabel: "REVIEW_REQUIRED",
        explanation: {
          method: "single_feature_reference_perturbation",
          causal: false,
          threshold: 0.5,
          reasons: [
            { feature: "duration_ratio", label: "สัดส่วนระยะเวลาเข้าร่วม", contribution: 0.30 }
          ]
        }
      },
      {
        attendanceId: assistCheckin.attendance.id,
        riskProbability: 0.32,
        predictedLabel: "NO_REVIEW_REQUIRED",
        explanation: {
          method: "single_feature_reference_perturbation",
          causal: false,
          threshold: 0.5,
          reasons: [
            { feature: "staff_verified", label: "หลักฐานจากเจ้าหน้าที่", contribution: -0.12 }
          ]
        }
      }
    ]
  },
});
assert(batchPrediction.importedCount === 2, "AI batch prediction import failed");

const xai = await req("/api/xai/queue", { actor: "STF001" });
assert(xai.decisionSupportOnly === true, "XAI queue must remain decision support only");
assert(xai.rankingBasis === "deployed_model_risk_probability_desc", "XAI queue ranking basis mismatch");
const xaiRecord = xai.records.find((p) => p.attendanceId === attendanceId);
const xaiLowerRisk = xai.records.find((p) => p.attendanceId === assistCheckin.attendance.id);
assert(xaiRecord && xaiLowerRisk, "XAI queue missing ranked predictions");
assert(xaiRecord.modelVersion === "ACTIVA-CI-SYNTHETIC-001", "XAI model version mismatch");
assert(Math.abs(xaiRecord.riskProbability - 0.84) < 1e-9, "XAI risk probability mismatch");
assert(xaiRecord.riskPercent === 84, "XAI riskPercent mismatch");
assert(xaiRecord.modelFlaggedForReview === true, "XAI flagged-for-review metadata mismatch");
assert(xaiLowerRisk.modelFlaggedForReview === false, "XAI no-review metadata mismatch");
assert(xaiRecord.priorityRank < xaiLowerRisk.priorityRank, "higher AI risk must receive earlier queue priority");

const afterPrediction = await req("/api/attendance", { actor: "ADM001" });
const afterStatus = afterPrediction.attendance.find((r) => r.id === attendanceId)?.finalEvidenceStatus;
assert(beforeStatus === afterStatus, "AI prediction changed final evidence status automatically");
assert(afterStatus === "OVERRIDE_VERIFIED", "manual override status was not preserved after AI prediction");

const audit = await req("/api/audit", { actor: "ADM001" });
assert(audit.logs.length > 0, "audit trail empty");
const reviewAudit = audit.logs.find((x) =>
  x.entityType === "AttendanceRecord" &&
  x.entityId === attendanceId &&
  ["HUMAN_REVIEW","MANUAL_OVERRIDE_VERIFIED"].includes(x.action)
);
assert(reviewAudit, "human review audit entry missing");
assert(reviewAudit.metadata?.reviewId, "review audit missing reviewId");
assert(Object.prototype.hasOwnProperty.call(reviewAudit.metadata || {}, "previousFinalStatus"), "review audit missing previousFinalStatus");
assert(reviewAudit.metadata?.finalEvidenceStatus === "OVERRIDE_VERIFIED", "review audit finalEvidenceStatus mismatch");
assert(reviewAudit.metadata?.systemEvidenceStatus, "review audit missing systemEvidenceStatus");
assert(String(reviewAudit.metadata?.reason || "").length >= 3, "review audit missing rationale");

const analytics = await req("/api/analytics/verified", { actor: "ADM001" });
assert(analytics.ok === true, "verified analytics endpoint failed");
assert(analytics.aggregated === true, "verified analytics must be aggregate-only");
assert(analytics.containsPII === false, "verified analytics must not expose PII");
assert(analytics.operational?.recordCount >= 2, "verified analytics record count is incomplete");
assert(analytics.operational?.finalizedCount >= 1, "verified analytics finalized count is missing");
assert(analytics.operational?.unresolvedCount >= 1, "verified analytics unresolved workload is missing");
assert(analytics.operational?.verifiedCount >= 1, "verified analytics verified outcome is missing");
assert(Array.isArray(analytics.operational?.byActivity), "verified analytics activity comparison missing");
assert(Array.isArray(analytics.operational?.exceptionPatterns), "verified analytics exception patterns missing");
assert(analytics.researchSnapshot?.lockedGroundTruthCount >= 1, "research snapshot locked ground truth missing");
assert(analytics.researchSnapshot?.comparableModelGroundTruthCount >= 1, "research snapshot model-ground-truth comparison missing");
assert(
  analytics.researchSnapshot?.modelGroundTruthAgreementRate !== null,
  "research snapshot agreement rate missing"
);

const staffAnalytics = await req("/api/analytics/verified", { actor: "STF001" });
assert(staffAnalytics.containsPII === false, "staff aggregate analytics exposed PII");

const participantAnalytics = await reqError("/api/analytics/verified", { actor: "P001" });
assert(participantAnalytics.status === 403, "participant must not access organization analytics");

const pilot = await req("/api/operations/pilot-readiness", { actor: "ADM001" });
assert(pilot.ok === true, "pilot readiness endpoint failed");
assert(pilot.aggregated === true, "pilot readiness must be aggregate-only");
assert(pilot.containsPII === false, "pilot readiness must not expose PII");
assert(["READY","WATCH","BLOCKED"].includes(pilot.pilotStatus), "invalid pilot readiness status");
assert(pilot.governance?.humanFinalDecisionRequired === true, "pilot governance lost human final decision requirement");
assert(pilot.governance?.aiAutonomousDecision === false, "pilot governance must prohibit autonomous AI personnel decisions");
assert(pilot.governance?.aiRequiredForPilot === false, "AI must not be mandatory for pilot operation");
assert(pilot.reviewMonitoring?.targetHours > 0, "review monitoring target missing");
assert(
  pilot.reviewMonitoring?.targetType === "OPERATIONAL_MONITORING_TARGET_NOT_PERSONNEL_SCORE",
  "review target must be labeled as operational, not personnel scoring"
);
assert(Array.isArray(pilot.dataQuality?.alerts), "pilot data-quality alerts missing");
assert(Array.isArray(pilot.activityClosing?.activities), "activity closing checklist missing");

const staffPilot = await req("/api/operations/pilot-readiness", { actor: "STF001" });
assert(staffPilot.containsPII === false, "staff pilot readiness exposed PII");

const participantPilot = await reqError("/api/operations/pilot-readiness", { actor: "P001" });
assert(participantPilot.status === 403, "participant must not access pilot readiness");

// V1.0 pilot release gate, immutable closure, backup and recovery verification
const releaseNow=Date.now();

// Negative closure gate: an activity that has not ended must never be immutable-closed.
const notEndedClosureActivity=await req("/api/activities",{
  actor:"ORG001",
  method:"POST",
  body:{
    title:"CI V1 closure gate negative",
    category:"ทดสอบ Release",
    location:"CI",
    startAt:new Date(releaseNow+60*60000).toISOString(),
    endAt:new Date(releaseNow+120*60000).toISOString(),
    policy:{}
  }
});
assert(notEndedClosureActivity.activity?.id,"negative closure activity creation failed");

const notEndedClosure=await reqError(
  "/api/operations/activities/"+encodeURIComponent(notEndedClosureActivity.activity.id)+"/close",
  {
    actor:"ADM001",
    method:"POST",
    body:{reason:"CI must reject immutable closure before activity end"}
  }
);
assert(notEndedClosure.status===409,"non-ended activity immutable closure must be blocked");
assert(notEndedClosure.data?.error==="ACTIVITY_NOT_CLOSE_READY","wrong non-ended closure error");
assert(
  Array.isArray(notEndedClosure.data?.checklist) &&
  notEndedClosure.data.checklist.some(x=>x.key==="ACTIVITY_ENDED" && x.passed===false),
  "closure gate must report ACTIVITY_ENDED=false"
);


const releaseActivity=await req("/api/activities",{
  actor:"ORG001",
  method:"POST",
  body:{
    title:"CI V1 immutable closure",
    category:"ทดสอบ Release",
    location:"CI",
    startAt:new Date(releaseNow-120*60000).toISOString(),
    endAt:new Date(releaseNow-60*60000).toISOString(),
    policy:{}
  }
});
assert(releaseActivity.activity?.id,"V1 closure activity creation failed");

const gateBeforeClose=await req("/api/operations/release-gate",{actor:"ADM001"});
assert(gateBeforeClose.releaseVersion==="ACTIVA-AI-1.0.15","release gate version mismatch");
assert(["GO","HOLD"].includes(gateBeforeClose.gate),"release gate status invalid");
assert(gateBeforeClose.containsPII===false,"release gate must not expose PII");
assert(Array.isArray(gateBeforeClose.scenarios),"release acceptance scenarios missing");
assert(gateBeforeClose.activityClosure?.activities?.some(x=>x.id===releaseActivity.activity.id||x.activityId===releaseActivity.activity.id),"ended activity missing from release closure gate");

const closure=await req("/api/operations/activities/"+encodeURIComponent(releaseActivity.activity.id)+"/close",{
  actor:"ADM001",
  method:"POST",
  body:{reason:"CI confirms immutable V1 operational closure"}
});
assert(closure.immutableOperationalClosure===true,"activity immutable closure failed");
assert(closure.pilotClosureHash,"activity closure hash missing");
assert(closure.pilotClosureVersion==="ACTIVA-AI-1.0.15","activity closure version mismatch");

const closureAgain=await req("/api/operations/activities/"+encodeURIComponent(releaseActivity.activity.id)+"/close",{
  actor:"ADM001",
  method:"POST",
  body:{reason:"CI idempotent closure confirmation"}
});
assert(closureAgain.idempotent===true,"activity closure must be idempotent");

const mutateClosedActivity=await reqError("/api/activities/"+encodeURIComponent(releaseActivity.activity.id)+"/participants",{
  actor:"ADM001",
  method:"PUT",
  body:{mode:"OPEN",userIds:[],departmentCodes:[]}
});
assert(mutateClosedActivity.status===423,"closed activity operational mutation must be locked");
assert(mutateClosedActivity.data?.error==="ACTIVITY_PILOT_CLOSED_IMMUTABLE","wrong closed activity mutation error");

const participantGate=await reqError("/api/operations/release-gate",{actor:"P001"});
assert(participantGate.status===403,"participant must not access V1 release gate");

const participantBackup=await reqError("/api/operations/backup",{actor:"P001"});
assert(participantBackup.status===403,"participant must not export operational backup");

const backupExport=await req("/api/operations/backup",{actor:"ADM001"});
assert(backupExport.backup?.format==="ACTIVA_AI_BACKUP_V1","backup format mismatch");
assert(backupExport.backup?.releaseVersion==="ACTIVA-AI-1.0.15","backup release version mismatch");
assert(backupExport.backup?.containsPII===true,"operational backup must explicitly declare PII");
assert(backupExport.backup?.containsSecrets===false,"operational backup must exclude secrets");
assert(backupExport.backup?.checksum,"backup checksum missing");

const recoveryCheck=await req("/api/operations/recovery-check",{
  actor:"ADM001",
  method:"POST",
  body:{backup:backupExport.backup}
});
assert(recoveryCheck.restorableStructureVerified===true,"backup recovery structure check failed");
assert(recoveryCheck.destructiveRestorePerformed===false,"recovery check must not overwrite live database");
assert(recoveryCheck.currentReleaseVersionMatch===true,"recovery check release version mismatch");

const tamperedBackup=JSON.parse(JSON.stringify(backupExport.backup));
tamperedBackup.payload.users.push({id:"tampered"});
const tamperedCheck=await reqError("/api/operations/recovery-check",{
  actor:"ADM001",
  method:"POST",
  body:{backup:tamperedBackup}
});
assert(tamperedCheck.status===422,"tampered backup must fail recovery verification");
assert(tamperedCheck.data?.error==="BACKUP_CHECKSUM_MISMATCH","tampered backup checksum error mismatch");

const gateAfterRecovery=await req("/api/operations/release-gate",{actor:"ADM001"});
assert(gateAfterRecovery.backupRecovery?.passed===true,"recent V1 recovery check must satisfy backup gate");
assert(gateAfterRecovery.deploymentTier === "STAGING", "CI release gate must expose STAGING deployment tier");
assert(
  gateAfterRecovery.gate === "HOLD" &&
  gateAfterRecovery.blockers.includes("PRODUCTION_TIER_REQUIRED") &&
  gateAfterRecovery.blockers.includes("PRODUCTION_GO_DISABLED"),
  "Staging recovery must not enable Production GO"
);
const blockedGo = await reqError("/api/operations/release-decision", {
  actor: "ADM001", method: "POST",
  body: { decision: "GO", reason: "CI must reject GO from the staging deployment tier" }
});
assert(
  blockedGo.status === 409 &&
  blockedGo.data.blockers.includes("PRODUCTION_TIER_REQUIRED") &&
  blockedGo.data.blockers.includes("PRODUCTION_GO_DISABLED"),
  "GO must be rejected by the backend on staging even if a client attempts the request"
);

const holdDecision=await req("/api/operations/release-decision",{
  actor:"ADM001",
  method:"POST",
  body:{decision:"HOLD",reason:"CI records a deliberate HOLD decision for release audit"}
});
assert(holdDecision.decision==="HOLD","release HOLD decision was not recorded");

console.log("ACTIVA-AI V1.0.15 smoke test passed");
await prisma.$disconnect();
