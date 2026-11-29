/* =========================================================
 * CSAI2601 UX Quest • Complete Backend (Receiver + Restore + Teacher Dashboard)
 * เทอม 2/2569 • Section 101
 * =========================================================
 * วิธีติดตั้งใน Google Sheets:
 * 1. ใน Google Sheet ไปที่ Extensions (ส่วนขยาย) > Apps Script
 * 2. วางโค้ดนี้ทั้งหมดลงใน Code.gs
 * 3. สร้างไฟล์ HTML ชื่อ 'UXQuestIndividualProgressDashboard-v1' และวางโค้ดจากไฟล์ HTML
 * 4. เลือกฟังก์ชัน setupAllSheets แล้วกด Run (เพื่อสร้างแท็บ UXQuest_Roster 23 คน และหัวตารางอัตโนมัติ)
 * 5. กด Deploy > New deployment > Web app:
 *    - Execute as: Me (ฉัน)
 *    - Who has access: Anyone (ทุกคน)
 * ========================================================= */

function setupAllSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // 1. ตั้งค่าชีต UXQuest_Roster (รายชื่อนักศึกษา 23 คน)
  let rosterSheet = ss.getSheetByName('UXQuest_Roster');
  if (!rosterSheet) {
    rosterSheet = ss.insertSheet('UXQuest_Roster');
  }
  if (rosterSheet.getLastRow() < 1) {
    rosterSheet.appendRow(['studentId', 'studentName', 'section']);
    rosterSheet.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground('#d9e1f2');
    rosterSheet.setFrozenRows(1);
  }
  if (rosterSheet.getLastRow() === 1) {
    const rosterData = [
      ['6811500542', 'นายรณชัย ตู้โภค', '101'],
      ['6811501326', 'นายกานต์กวิน สมนาม', '101'],
      ['6811503355', 'นางสาวณัฐธยาน์ จุ่นสำราญ', '101'],
      ['6811503751', 'นายดิฐวัต คำประเสริฐ', '101'],
      ['6811503769', 'นายอนรรฆ ใจฟู', '101'],
      ['6811504460', 'นายสุวพิชญ์ บรรจง', '101'],
      ['6811505848', 'นายสรวิชญ์ สร้อยทอง', '101'],
      ['6811507679', 'นางสาวดลญชนก สุขทั่วญาติ', '101'],
      ['6811507935', 'นายปัณณวัฒน์ ไชยวรรัตน์', '101'],
      ['6811509436', 'นายเวทพิสิฐ วงศ์ทิพย์สถาน', '101'],
      ['6811510186', 'นายสถาพร บุญชู', '101'],
      ['6811511408', 'นายพีรพล บุญส่ง', '101'],
      ['6811511424', 'นายณัฐรัตน์ เศรษฐี', '101'],
      ['6811511465', 'นายปัณณธร สงหลำ', '101'],
      ['6811511473', 'นายปัณณวัฒน์ วรรณสา', '101'],
      ['6811512109', 'นายศิณะ ม่วงเกตุ', '101'],
      ['6811512117', 'นายโดมทอง เพิ่มทองคำ', '101'],
      ['6811512125', 'นายภูริภัทร์ ยศวิมล', '101'],
      ['6811512414', 'นางสาวญาศินันท์ ทรัพย์สมาน', '101'],
      ['6811512653', 'นายบุญญฤทธิ์ แสงธนู', '101'],
      ['6811512927', 'นายอกนิษฐ์ นิลดำ', '101'],
      ['6811513297', 'นายมูฮัมมัดซาฟีรีน ขันสู้การ', '101'],
      ['6811513669', 'นางสาวเนตรชนก ลำธาร', '101']
    ];
    rosterSheet.getRange(2, 1, rosterData.length, 3).setValues(rosterData);
  }

  // 2. ตั้งค่าชีต UXQuest_Attempts (ตารางบันทึกการเล่นและงาน 48 คอลัมน์)
  let attemptsSheet = ss.getSheetByName('UXQuest_Attempts');
  if (!attemptsSheet) {
    attemptsSheet = ss.insertSheet('UXQuest_Attempts');
  }
  if (attemptsSheet.getLastRow() < 1) {
    attemptsSheet.appendRow(UXQ_ATTEMPTS_HEADERS);
    attemptsSheet.getRange(1, 1, 1, UXQ_ATTEMPTS_HEADERS.length).setFontWeight('bold').setBackground('#d9e1f2');
    attemptsSheet.setFrozenRows(1);
  }

  // 3. ตั้งค่าชีต UXQuest_Studio_Reviews (ตารางคะแนนตรวจของอาจารย์)
  let reviewSheet = ss.getSheetByName('UXQuest_Studio_Reviews');
  if (!reviewSheet) {
    reviewSheet = ss.insertSheet('UXQuest_Studio_Reviews');
  }
  if (reviewSheet.getLastRow() < 1) {
    reviewSheet.appendRow(UXQ_STUDIO_REVIEW_HEADERS);
    reviewSheet.getRange(1, 1, 1, UXQ_STUDIO_REVIEW_HEADERS.length).setFontWeight('bold').setBackground('#fce4d6');
    reviewSheet.setFrozenRows(1);
  }

  return 'ตั้งค่าชีตสำเร็จเรียบร้อย: UXQuest_Roster (23 คน), UXQuest_Attempts, UXQuest_Studio_Reviews';
}

function doPost(e) {
  return UXQ_receivePost_(e);
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  const action = String(p.action || '').trim().toLowerCase();
  
  // 1. ตอบสนองคำขอ Restore ความก้าวหน้าเกมของนักศึกษา (JSONP)
  if (action === 'uxq_student_progress') {
    return UXQ_getStudentProgress_(e);
  }
  if (action === 'uxq_student_studio_progress') {
    const payload = UXQ_getStudentStudioProgress_(e);
    return UXQ_studioJsonp_(payload, p.callback);
  }
  
  // 2. เปิดหน้า Teacher Dashboard สำหรับอาจารย์
  return HtmlService.createHtmlOutputFromFile('UXQuestIndividualProgressDashboard-v1')
    .setTitle('CSAI2601 • แดชบอร์ดอาจารย์ผู้สอน (Section 101)')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function UXQ_studioJsonp_(payload, callback) {
  const safe = String(callback || '').trim();
  const json = JSON.stringify(payload == null ? {} : payload);
  if (/^[A-Za-z_$][0-9A-Za-z_$\.]{0,100}$/.test(safe)) {
    return ContentService.createTextOutput(safe + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}


/* --- MODULE 1: STUDENT RECEIVER --- */
/* =========================================================
 * UX Quest • Write-only Classroom Receiver v4
 * Adds artifact_submitted rows for CSAI2601 post-game 3-minute debrief.
 * Paste this file into the deployed Apps Script project, then redeploy.
 * ========================================================= */

const UXQ_RECEIVER_SPREADSHEET_ID = ''; // Set only inside the deployed Apps Script project if standalone.
const UXQ_ATTEMPTS_SHEET = 'UXQuest_Attempts';
const UXQ_TIMEZONE = 'Asia/Bangkok';
const UXQ_ALLOWED_SECTIONS = []; // [] = allow all
const UXQ_ALLOWED_COURSE_IDS = ['UXQ-ACT1-2026'];

const UXQ_SUPPORTED_EVENT_TYPES = [
  'mission_completed',
  'reason_retry_submitted',
  'artifact_submitted'
];

const UXQ_ATTEMPTS_HEADERS = [
  'receivedAt','receivedDate','receivedTime','eventId','attemptId','courseId','courseLabel',
  'studentId','studentName','section','missionId','missionTitle','passed','score','stars',
  'accuracy','correct','total','hints','durationSec','maxCombo','attemptNo','badge','caseIds',
  'startedAt','completedAt','clientTimezone','pageUrl','schema','rawJson',
  'verifiedCorrect','verifiedTotal','verifiedAccuracy','guessRisk','rapidAttemptFlag','learningFocus',
  'eventType','linkedAttemptId','reasonRetryResponse','reasonRetryVerifiedAccuracy',
  'reasonRetryFocus','reasonRetrySubmittedAt',
  'artifactSubmitted','artifactType','problemSeen','uxReason','fixAndTest','reflection','learnedPoint','artifactFields','artifactSubmittedAt'
];



function UXQ_receivePost_(e) {
  try {
    const payload = UXQ_parsePayload_(e);
    if (!payload || payload.app !== 'ux-quest' || UXQ_SUPPORTED_EVENT_TYPES.indexOf(String(payload.eventType || '')) === -1) {
      return UXQ_json_({ ok:false, error:'unsupported_payload', eventType: payload && payload.eventType ? String(payload.eventType) : '' });
    }

    const row = UXQ_normalizeEvent_(payload);
    const missing = UXQ_validateRequired_(row);
    if (missing) return UXQ_json_({ ok:false, error:'missing_required_fields', field:missing });

    if (UXQ_ALLOWED_COURSE_IDS.length && UXQ_ALLOWED_COURSE_IDS.indexOf(row.courseId) === -1) {
      return UXQ_json_({ ok:false, error:'course_not_allowed' });
    }
    if (UXQ_ALLOWED_SECTIONS.length && UXQ_ALLOWED_SECTIONS.indexOf(row.section) === -1) {
      return UXQ_json_({ ok:false, error:'section_not_allowed' });
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const cache = CacheService.getScriptCache();
      const cacheKey = 'uxq-event-' + row.eventId;
      if (cache.get(cacheKey)) return UXQ_response_(row, true);

      const sheet = UXQ_getAttemptsSheet_();
      if (UXQ_hasEvent_(sheet, row.eventId)) return UXQ_response_(row, true);

      UXQ_appendRow_(sheet, row);
      cache.put(cacheKey, '1', 21600);
      return UXQ_response_(row, false);
    } finally {
      lock.releaseLock();
    }
  } catch (error) {
    console.error(error);
    return UXQ_json_({ ok:false, error:String(error && error.message ? error.message : error) });
  }
}

function UXQ_response_(row, duplicate) {
  return UXQ_json_({
    ok:true,
    duplicate:Boolean(duplicate),
    eventType:row.eventType,
    eventId:row.eventId,
    attemptId:row.attemptId,
    linkedAttemptId:row.linkedAttemptId || ''
  });
}

function UXQ_validateRequired_(row) {
  const common = ['eventId','studentId','studentName','section','courseId','missionId'];
  for (let i = 0; i < common.length; i += 1) if (!row[common[i]]) return common[i];
  if (row.eventType === 'mission_completed') return row.attemptId ? '' : 'attemptId';
  if (row.eventType === 'reason_retry_submitted') {
    if (!row.attemptId) return 'attemptId';
    if (!row.linkedAttemptId) return 'linkedAttemptId';
    if (!row.reasonRetryResponse) return 'reasonRetry.response';
    return '';
  }
  if (row.eventType === 'artifact_submitted') {
    if (!row.attemptId) return 'attemptId';
    if (!row.problemSeen && !row.uxReason && !row.fixAndTest && !row.reflection) return 'artifact.fields';
    return '';
  }
  return 'eventType';
}

function UXQ_parsePayload_(e) {
  const raw = e && e.postData && e.postData.contents ? e.postData.contents : '';
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (error) { return null; }
}

function UXQ_getSpreadsheet_() {
  if (UXQ_RECEIVER_SPREADSHEET_ID) return SpreadsheetApp.openById(UXQ_RECEIVER_SPREADSHEET_ID);
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  throw new Error('Set UXQ_RECEIVER_SPREADSHEET_ID before deploying a standalone receiver.');
}

function UXQ_getAttemptsSheet_() {
  const ss = UXQ_getSpreadsheet_();
  let sheet = ss.getSheetByName(UXQ_ATTEMPTS_SHEET);
  if (!sheet) sheet = ss.insertSheet(UXQ_ATTEMPTS_SHEET);
  UXQ_ensureAttemptHeaders_(sheet);
  return sheet;
}

function UXQ_ensureAttemptHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, UXQ_ATTEMPTS_HEADERS.length).setValues([UXQ_ATTEMPTS_HEADERS]);
    sheet.setFrozenRows(1);
    return;
  }
  const currentLastColumn = Math.max(1, sheet.getLastColumn());
  const existing = sheet.getRange(1, 1, 1, currentLastColumn).getDisplayValues()[0];
  const existingKeys = {};
  existing.forEach(function(header) { existingKeys[UXQ_headerKey_(header)] = true; });
  const missing = UXQ_ATTEMPTS_HEADERS.filter(function(header) { return !existingKeys[UXQ_headerKey_(header)]; });
  if (!missing.length) return;
  sheet.getRange(1, currentLastColumn + 1, 1, missing.length).setValues([missing]);
  sheet.setFrozenRows(1);
}

function UXQ_headerKey_(value) { return String(value == null ? '' : value).trim().toLowerCase().replace(/[^a-z0-9ก-๙]+/g, ''); }

function UXQ_hasEvent_(sheet, eventId) {
  if (sheet.getLastRow() < 2) return false;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const eventColumn = headers.map(UXQ_headerKey_).indexOf(UXQ_headerKey_('eventId')) + 1;
  if (eventColumn < 1) return false;
  const finder = sheet.getRange(2, eventColumn, sheet.getLastRow() - 1, 1).createTextFinder(String(eventId)).matchEntireCell(true).findNext();
  return Boolean(finder);
}

function UXQ_appendRow_(sheet, row) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const values = UXQ_rowValues_(row, headers);
  sheet.getRange(sheet.getLastRow() + 1, 1, 1, values.length).setValues([values]);
}

function UXQ_text_(value, max) {
  let text = String(value == null ? '' : value).trim();
  if (max && text.length > max) text = text.slice(0, max);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}
function UXQ_plainText_(value, max) {
  let text = String(value == null ? '' : value).trim();
  if (max && text.length > max) text = text.slice(0, max);
  return text;
}
function UXQ_num_(value) { const number = Number(value); return Number.isFinite(number) ? number : 0; }
function UXQ_numOrNull_(value) { if (value === null || value === undefined || String(value).trim() === '') return null; const number = Number(value); return Number.isFinite(number) ? number : null; }
function UXQ_clamp_(value, min, max) { return Math.max(min, Math.min(max, value)); }
function UXQ_bool_(value) { return value === true || value === 1 || String(value).toLowerCase() === 'true' || String(value) === '1'; }
function UXQ_jsonString_(value, max) { try { return UXQ_text_(JSON.stringify(value == null ? '' : value), max || 5000); } catch (error) { return ''; } }

function UXQ_safeAnswers_(items) {
  const source = Array.isArray(items) ? items.slice(0, 32) : [];
  return source.map(function(item) {
    const answer = item || {};
    return {
      questionId: UXQ_plainText_(answer.questionId, 160), caseId: UXQ_plainText_(answer.caseId, 100),
      caseName: UXQ_plainText_(answer.caseName, 160), stageKey: UXQ_plainText_(answer.stageKey, 80),
      correct: UXQ_bool_(answer.correct), verified: UXQ_bool_(answer.verified), reasonCorrect: UXQ_bool_(answer.reasonCorrect),
      selected: UXQ_plainText_(answer.selected, 420), reasonSelected: UXQ_plainText_(answer.reasonSelected, 520), earned: UXQ_num_(answer.earned)
    };
  });
}

function UXQ_safeReasonFocus_(items) {
  const source = Array.isArray(items) ? items.slice(0, 6) : [];
  return source.map(function(item) {
    if (item && typeof item === 'object') return { stageKey: UXQ_plainText_(item.stageKey || item.stage || '', 80), count: UXQ_num_(item.count), mainCorrect: UXQ_bool_(item.mainCorrect) };
    return { stageKey: UXQ_plainText_(item, 80), count: 0, mainCorrect: false };
  });
}
function UXQ_reasonFocusText_(focus) {
  const items = Array.isArray(focus) ? focus : [];
  return items.map(function(item) { const stage = UXQ_plainText_(item.stageKey || item.stage || 'reasoning', 80); const count = UXQ_num_(item.count); return count ? stage + ' • ' + count : stage; }).join(', ');
}
function UXQ_guessRisk_(verifiedAccuracy, rapidAttemptFlag) { if (rapidAttemptFlag || verifiedAccuracy < 55) return 'high'; if (verifiedAccuracy < 70) return 'medium'; return 'low'; }
function UXQ_learningFocus_(answers) {
  const groups = {};
  answers.filter(function(answer) { return !answer.verified; }).forEach(function(answer) {
    const stage = answer.stageKey || 'reasoning';
    if (!groups[stage]) groups[stage] = { count: 0, mainCorrect: true };
    groups[stage].count += 1;
    groups[stage].mainCorrect = groups[stage].mainCorrect && Boolean(answer.correct);
  });
  const focus = Object.keys(groups).map(function(stage) { return { stage: stage, count: groups[stage].count, mainCorrect: groups[stage].mainCorrect }; }).sort(function(a, b) { return b.count - a.count || a.stage.localeCompare(b.stage); }).slice(0, 3);
  if (!focus.length) return 'Reason Check complete';
  return focus.map(function(item) { return item.stage + ' • ' + item.count + ' ' + (item.mainCorrect ? 'reason' : 'answer + reason'); }).join(', ');
}

function UXQ_normalizeEvent_(payload) {
  if (String(payload.eventType || '') === 'reason_retry_submitted') return UXQ_normalizeReasonRetry_(payload);
  if (String(payload.eventType || '') === 'artifact_submitted') return UXQ_normalizeArtifact_(payload);
  return UXQ_normalizeMissionCompleted_(payload);
}

function UXQ_baseRow_(payload, now) {
  return {
    receivedAt: Utilities.formatDate(now, UXQ_TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX"), receivedDate: Utilities.formatDate(now, UXQ_TIMEZONE, 'yyyy-MM-dd'), receivedTime: Utilities.formatDate(now, UXQ_TIMEZONE, 'HH:mm:ss'),
    eventId: UXQ_text_(payload.eventId, 160), attemptId: UXQ_text_(payload.attemptId, 160), courseId: UXQ_text_(payload.courseId, 120), courseLabel: UXQ_text_(payload.courseLabel, 160),
    studentId: UXQ_text_(payload.studentId, 80), studentName: UXQ_text_(payload.studentName, 120), section: UXQ_text_(payload.section, 80),
    missionId: UXQ_text_(payload.missionId || payload.nodeId, 24), missionTitle: UXQ_text_(payload.missionTitle, 180),
    startedAt: UXQ_text_(payload.startedAt, 80), completedAt: UXQ_text_(payload.completedAt, 80), clientTimezone: UXQ_text_(payload.timezone, 80), pageUrl: UXQ_text_(payload.pageUrl, 500), schema: UXQ_text_(payload.schema, 80),
    eventType: UXQ_text_(payload.eventType, 80), linkedAttemptId: UXQ_text_(payload.linkedAttemptId, 160),
    reasonRetryResponse: '', reasonRetryVerifiedAccuracy: '', reasonRetryFocus: '', reasonRetrySubmittedAt: '',
    artifactSubmitted: '', artifactType: '', problemSeen: '', uxReason: '', fixAndTest: '', reflection: '', learnedPoint: '', artifactFields: '', artifactSubmittedAt: ''
  };
}

function UXQ_normalizeMissionCompleted_(payload) {
  const now = new Date(); const answers = UXQ_safeAnswers_(payload.answers);
  const total = UXQ_num_(payload.total) || answers.length;
  const correct = UXQ_numOrNull_(payload.correct) === null ? answers.filter(function(answer) { return answer.correct; }).length : UXQ_num_(payload.correct);
  const payloadVerifiedCorrect = UXQ_numOrNull_(payload.verifiedCorrect); const payloadVerifiedTotal = UXQ_numOrNull_(payload.verifiedTotal); const payloadVerifiedAccuracy = UXQ_numOrNull_(payload.verifiedAccuracy);
  const verifiedCorrect = UXQ_clamp_(payloadVerifiedCorrect === null ? answers.filter(function(answer) { return answer.verified; }).length : payloadVerifiedCorrect, 0, Math.max(total, answers.length));
  const verifiedTotal = Math.max(0, payloadVerifiedTotal === null ? total || answers.length : payloadVerifiedTotal);
  const verifiedAccuracy = UXQ_clamp_(payloadVerifiedAccuracy === null ? (verifiedTotal ? Math.round((verifiedCorrect / verifiedTotal) * 100) : 0) : payloadVerifiedAccuracy, 0, 100);
  const durationSec = Math.max(0, UXQ_num_(payload.durationSec));
  const calculatedRapid = durationSec > 0 && durationSec < Math.max(18, Math.max(total, 1) * 5);
  const rapidAttemptFlag = UXQ_bool_(payload.rapidAttemptFlag) || calculatedRapid;
  const sentRisk = String(payload.guessRisk || '').trim().toLowerCase();
  const guessRisk = ['low','medium','high'].indexOf(sentRisk) >= 0 ? sentRisk : UXQ_guessRisk_(verifiedAccuracy, rapidAttemptFlag);
  const learningFocus = UXQ_learningFocus_(answers); const base = UXQ_baseRow_(payload, now);
  return Object.assign(base, {
    passed: UXQ_bool_(payload.passed), score: UXQ_num_(payload.score), stars: UXQ_clamp_(UXQ_num_(payload.stars), 0, 3), accuracy: UXQ_clamp_(UXQ_num_(payload.accuracy), 0, 100), correct: correct, total: total,
    hints: UXQ_num_(payload.hints), durationSec: durationSec, maxCombo: UXQ_num_(payload.maxCombo), attemptNo: UXQ_num_(payload.attemptNo), badge: UXQ_text_(payload.badge, 120), caseIds: JSON.stringify((Array.isArray(payload.caseIds) ? payload.caseIds : []).slice(0, 8)),
    rawJson: UXQ_jsonString_({ eventType:'mission_completed', answers:answers, verifiedCorrect:verifiedCorrect, verifiedTotal:verifiedTotal, verifiedAccuracy:verifiedAccuracy, guessRisk:guessRisk, rapidAttemptFlag:rapidAttemptFlag, learningFocus:learningFocus, version:UXQ_text_(payload.schema, 80), client:{ pageUrl:UXQ_text_(payload.pageUrl, 500), timezone:UXQ_text_(payload.timezone, 80) } }, 5000),
    verifiedCorrect: verifiedCorrect, verifiedTotal: verifiedTotal, verifiedAccuracy: verifiedAccuracy, guessRisk: guessRisk, rapidAttemptFlag: rapidAttemptFlag, learningFocus: UXQ_text_(learningFocus, 240)
  });
}

function UXQ_normalizeReasonRetry_(payload) {
  const now = new Date(); const retry = payload.reasonRetry || {}; const focus = UXQ_safeReasonFocus_(retry.focus); const responsePlain = UXQ_plainText_(retry.response, 420);
  const retryAccuracy = UXQ_clamp_(UXQ_numOrNull_(retry.verifiedAccuracy) === null ? 0 : UXQ_num_(retry.verifiedAccuracy), 0, 100);
  const base = UXQ_baseRow_(payload, now); const submittedAt = UXQ_text_(retry.submittedAt || payload.occurredAt || new Date().toISOString(), 80);
  return Object.assign(base, {
    passed: '', score: '', stars: '', accuracy: '', correct: '', total: '', hints: '', durationSec: '', maxCombo: '', attemptNo: '', badge: '', caseIds: '[]', startedAt: '', completedAt: UXQ_text_(payload.occurredAt, 80),
    rawJson: UXQ_jsonString_({ app:'ux-quest', schema:UXQ_plainText_(payload.schema || 'uxq.reason-retry.v1', 80), eventType:'reason_retry_submitted', eventId:UXQ_plainText_(payload.eventId, 160), attemptId:UXQ_plainText_(payload.attemptId, 160), linkedAttemptId:UXQ_plainText_(payload.linkedAttemptId, 160), occurredAt:UXQ_plainText_(payload.occurredAt, 80), timezone:UXQ_plainText_(payload.timezone, 80), pageUrl:UXQ_plainText_(payload.pageUrl, 500), courseId:UXQ_plainText_(payload.courseId, 120), courseLabel:UXQ_plainText_(payload.courseLabel, 160), studentId:UXQ_plainText_(payload.studentId, 80), studentName:UXQ_plainText_(payload.studentName, 120), section:UXQ_plainText_(payload.section, 80), missionId:UXQ_plainText_(payload.missionId, 24), missionTitle:UXQ_plainText_(payload.missionTitle, 180), reasonRetry:{ response:responsePlain, verifiedAccuracy:retryAccuracy, focus:focus, submittedAt:UXQ_plainText_(retry.submittedAt || payload.occurredAt || '', 80) } }, 5000),
    verifiedCorrect: '', verifiedTotal: '', verifiedAccuracy: '', guessRisk: '', rapidAttemptFlag: '', learningFocus: '', linkedAttemptId: UXQ_text_(payload.linkedAttemptId, 160), reasonRetryResponse: UXQ_text_(responsePlain, 420), reasonRetryVerifiedAccuracy: retryAccuracy, reasonRetryFocus: UXQ_text_(UXQ_reasonFocusText_(focus), 240), reasonRetrySubmittedAt: submittedAt
  });
}

function UXQ_normalizeArtifact_(payload) {
  const now = new Date(); const base = UXQ_baseRow_(payload, now);
  const fields = Array.isArray(payload.artifactFields) ? payload.artifactFields.slice(0, 8) : [];
  const problem = UXQ_plainText_(payload.problemSeen, 1500);
  const reason = UXQ_plainText_(payload.uxReason, 1500);
  const fix = UXQ_plainText_(payload.fixAndTest, 1500);
  const reflection = UXQ_plainText_(payload.reflection || [problem, reason, fix].filter(Boolean).join(' | '), 3000);
  const learned = UXQ_plainText_(payload.learnedPoint || reason, 1500);
  return Object.assign(base, {
    passed: UXQ_bool_(payload.passed), score: UXQ_num_(payload.score), stars: UXQ_clamp_(UXQ_num_(payload.stars), 0, 3), accuracy: UXQ_clamp_(UXQ_num_(payload.accuracy), 0, 100), correct: UXQ_num_(payload.correct), total: UXQ_num_(payload.total), hints: UXQ_num_(payload.hints), durationSec: UXQ_num_(payload.durationSec),
    maxCombo: '', attemptNo: '', badge: 'postgame debrief', caseIds: UXQ_jsonString_(payload.caseId ? [payload.caseId] : [], 800), completedAt: UXQ_text_(payload.completedAt || payload.occurredAt, 80),
    rawJson: UXQ_jsonString_({ app:'ux-quest', schema:UXQ_plainText_(payload.schema || 'uxq.artifact.v1', 80), eventType:'artifact_submitted', eventId:UXQ_plainText_(payload.eventId, 160), attemptId:UXQ_plainText_(payload.attemptId, 160), occurredAt:UXQ_plainText_(payload.occurredAt, 80), missionId:UXQ_plainText_(payload.missionId || payload.nodeId, 24), missionTitle:UXQ_plainText_(payload.missionTitle, 180), caseId:UXQ_plainText_(payload.caseId, 100), artifactType:UXQ_plainText_(payload.artifactType, 120), problemSeen:problem, uxReason:reason, fixAndTest:fix, reflection:reflection, learnedPoint:learned, artifactFields:fields }, 8000),
    verifiedCorrect: '', verifiedTotal: '', verifiedAccuracy: '', guessRisk: '', rapidAttemptFlag: '', learningFocus: UXQ_text_('Artifact submitted', 240),
    artifactSubmitted: true, artifactType: UXQ_text_(payload.artifactType || 'postgame_debrief_3min', 120), problemSeen: UXQ_text_(problem, 1500), uxReason: UXQ_text_(reason, 1500), fixAndTest: UXQ_text_(fix, 1500), reflection: UXQ_text_(reflection, 3000), learnedPoint: UXQ_text_(learned, 1500), artifactFields: UXQ_jsonString_(fields, 5000), artifactSubmittedAt: UXQ_text_(payload.occurredAt || new Date().toISOString(), 80)
  });
}

function UXQ_rowValues_(row, actualHeaders) {
  const canonicalByKey = {}; UXQ_ATTEMPTS_HEADERS.forEach(function(header) { canonicalByKey[UXQ_headerKey_(header)] = header; });
  return actualHeaders.map(function(actualHeader) { const canonical = canonicalByKey[UXQ_headerKey_(actualHeader)]; if (!canonical) return ''; const value = row[canonical]; return value === null || value === undefined ? '' : value; });
}

function UXQ_json_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }


/* --- MODULE 2: STUDENT PROGRESS RESTORE --- */
/* =========================================================
 * UX Quest • Cross-device Progress Restore v1.5 STRICT SECTION
 * Google Sheet is the sole source of truth.
 *
 * Official identity policy:
 * - studentId + section + courseId must match exactly.
 * - Historical section aliases are NOT merged automatically.
 * - Only eventType = mission_completed can unlock missions.
 * - Progress is the contiguous canonical path from W1.
 * ========================================================= */

const UXQ_PROGRESS_SECTION_ALIASES = {}; // v1.5: strict section; no automatic cross-section merge

const UXQ_PROGRESS_ORDER = [
  'w1','w2','w3','b1','w4','w5','w6','w7','b2',
  'w8','w9','w10','w11','b3','w12','w13','w14','b4','w15'
];

function UXQ_getStudentProgress_(e) {
  let callback = '';
  try {
    const p = (e && e.parameter) || {};
    const studentId = UXQ_restoreIdentity_(p.studentId, 80);
    const section = UXQ_restoreIdentity_(p.section, 80);
    const courseId = UXQ_restoreText_(p.courseId || 'UXQ-ACT1-2026', 120);
    callback = UXQ_restoreCallback_(p.callback);

    if (!studentId || !section || !courseId) {
      return UXQ_restoreOutput_({
        ok:false,
        error:'missing_identity',
        required:['studentId','section','courseId']
      }, callback);
    }

    const allowedSections = [section];
    const sheet = UXQ_restoreAttemptsSheet_();
    if (!sheet || sheet.getLastRow() < 2) {
      return UXQ_restoreOutput_(UXQ_restoreEmpty_(studentId, section, courseId, {
        sheetName:sheet ? sheet.getName() : '',
        lastRow:sheet ? sheet.getLastRow() : 0,
        allowedSections:allowedSections
      }), callback);
    }

    const values = sheet.getDataRange().getDisplayValues();
    const headers = values.shift().map(UXQ_restoreKey_);
    const col = {};
    headers.forEach(function(key, index) {
      if (key && col[key] === undefined) col[key] = index;
    });

    ['studentid','section','missionid','eventtype'].forEach(function(required) {
      if (col[required] === undefined) throw new Error('missing_sheet_column:' + required);
    });

    const missions = {};
    const seenSections = {};
    const seenCourses = {};
    const seenEvents = {};
    const rejectedEvents = {};
    const missionEventCounts = {};
    let matchingStudentRows = 0;
    let matchingIdentityRows = 0;
    let matchingCourseRows = 0;
    let missionCompletedRows = 0;
    let acceptedRows = 0;
    let rejectedSectionRows = 0;

    values.forEach(function(row) {
      const rowStudentId = UXQ_restoreIdentity_(row[col.studentid], 80);
      const rowSection = UXQ_restoreIdentity_(row[col.section], 80);
      if (rowStudentId !== studentId) return;

      matchingStudentRows += 1;
      seenSections[rowSection || '(blank)'] = true;

      // Strict identity: never merge another section automatically.
      if (rowSection !== section) {
        rejectedSectionRows += 1;
        return;
      }
      matchingIdentityRows += 1;

      const rowCourseId = col.courseid === undefined ? '' : UXQ_restoreText_(row[col.courseid], 120);
      seenCourses[rowCourseId || '(blank)'] = true;
      if (rowCourseId && rowCourseId !== courseId) return;
      matchingCourseRows += 1;

      const eventType = String(row[col.eventtype] || '').trim().toLowerCase();
      seenEvents[eventType || '(blank)'] = (seenEvents[eventType || '(blank)'] || 0) + 1;
      if (eventType !== 'mission_completed') {
        rejectedEvents[eventType || '(blank)'] = (rejectedEvents[eventType || '(blank)'] || 0) + 1;
        return;
      }
      missionCompletedRows += 1;

      const id = UXQ_restoreMissionId_(row[col.missionid]);
      if (!id || UXQ_PROGRESS_ORDER.indexOf(id) === -1) return;
      missionEventCounts[id] = (missionEventCounts[id] || 0) + 1;

      const score = UXQ_restoreColNum_(row, col, 'score');
      const stars = UXQ_restoreColNum_(row, col, 'stars');
      const accuracy = UXQ_restoreColNum_(row, col, 'accuracy');
      const correct = UXQ_restoreColNum_(row, col, 'correct');
      const total = UXQ_restoreColNum_(row, col, 'total');
      const hints = UXQ_restoreColNum_(row, col, 'hints');
      const durationSec = UXQ_restoreColNum_(row, col, 'durationsec');
      const passedCell = col.passed === undefined ? '' : row[col.passed];
      const passed = UXQ_restoreBool_(passedCell) || stars >= 2;
      const completedAt = UXQ_restoreText_(
        (col.completedat === undefined ? '' : row[col.completedat]) ||
        (col.receivedat === undefined ? '' : row[col.receivedat]), 80
      );
      const badge = UXQ_restoreText_(col.badge === undefined ? '' : row[col.badge], 120);

      const previous = missions[id] || {
        id:id, attempts:0, completed:false, bestScore:0, bestStars:0,
        bestAccuracy:0, bestCorrect:0, total:0, hints:0,
        durationSec:0, lastCompletedAt:'', badge:''
      };

      previous.attempts += 1;
      previous.completed = previous.completed || passed;
      previous.bestScore = Math.max(previous.bestScore, score);
      previous.bestStars = Math.max(previous.bestStars, stars);
      previous.bestAccuracy = Math.max(previous.bestAccuracy, accuracy);
      previous.bestCorrect = Math.max(previous.bestCorrect, correct);
      previous.total = Math.max(previous.total, total);
      if (!previous.lastCompletedAt || completedAt >= previous.lastCompletedAt) {
        previous.lastCompletedAt = completedAt;
        previous.hints = hints;
        previous.durationSec = durationSec;
        previous.badge = badge;
      }
      missions[id] = previous;
      acceptedRows += 1;
    });

    function isPassed(id) {
      const mission = missions[id];
      return Boolean(mission && (mission.completed || Number(mission.bestStars || 0) >= 2));
    }

    let completedNodes = 0;
    while (completedNodes < UXQ_PROGRESS_ORDER.length && isPassed(UXQ_PROGRESS_ORDER[completedNodes])) {
      completedNodes += 1;
    }
    const nextMission = UXQ_PROGRESS_ORDER[completedNodes] || '';

    const canonicalMissions = {};
    UXQ_PROGRESS_ORDER.slice(0, completedNodes).forEach(function(id) {
      if (missions[id]) canonicalMissions[id] = missions[id];
    });

    return UXQ_restoreOutput_({
      ok:true,
      found:acceptedRows > 0,
      studentId:studentId,
      section:section,
      canonicalSection:section,
      courseId:courseId,
      matchingRows:acceptedRows,
      completedNodes:completedNodes,
      nextMission:nextMission,
      missions:canonicalMissions,
      diagnostics:{
        version:'uxq-progress-restore-v1.5-strict-section',
        policy:'sheet_only_exact_identity_mission_completed_contiguous',
        sheetName:sheet.getName(),
        lastRow:sheet.getLastRow(),
        matchingStudentRows:matchingStudentRows,
        matchingIdentityRows:matchingIdentityRows,
        matchingCourseRows:matchingCourseRows,
        rejectedSectionRows:rejectedSectionRows,
        missionCompletedRows:missionCompletedRows,
        acceptedRows:acceptedRows,
        allowedSections:allowedSections,
        aliasRowsUsed:0,
        aliasesDisabled:true,
        seenSections:Object.keys(seenSections),
        seenCourses:Object.keys(seenCourses),
        seenEvents:seenEvents,
        rejectedEvents:rejectedEvents,
        missionEventCounts:missionEventCounts,
        rawPassedMissionIds:UXQ_PROGRESS_ORDER.filter(isPassed),
        canonicalPassedMissionIds:UXQ_PROGRESS_ORDER.slice(0, completedNodes)
      },
      restoredAt:new Date().toISOString()
    }, callback);
  } catch (error) {
    return UXQ_restoreOutput_({
      ok:false,
      error:String(error && error.message ? error.message : error),
      restoredAt:new Date().toISOString()
    }, callback);
  }
}

function UXQ_restoreAllowedSections_(studentId, canonicalSection) {
  return [UXQ_restoreIdentity_(canonicalSection, 80)].filter(Boolean);
}

function UXQ_restoreAttemptsSheet_() {
  const sheetName = (typeof UXQ_ATTEMPTS_SHEET !== 'undefined' && UXQ_ATTEMPTS_SHEET)
    ? String(UXQ_ATTEMPTS_SHEET) : 'UXQuest_Attempts';
  let spreadsheetId = '';
  try {
    if (typeof UXQ_RECEIVER_SPREADSHEET_ID !== 'undefined' && UXQ_RECEIVER_SPREADSHEET_ID) {
      spreadsheetId = String(UXQ_RECEIVER_SPREADSHEET_ID).trim();
    }
  } catch (error) {}
  if (!spreadsheetId) {
    try {
      spreadsheetId = String(PropertiesService.getScriptProperties().getProperty('UXQ_RECEIVER_SPREADSHEET_ID') || '').trim();
    } catch (error) {}
  }
  const ss = spreadsheetId ? SpreadsheetApp.openById(spreadsheetId) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('ไม่พบ Spreadsheet: ตั้ง UXQ_RECEIVER_SPREADSHEET_ID');
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('ไม่พบชีต ' + sheetName);
  return sheet;
}

function UXQ_restoreEmpty_(studentId, section, courseId, diagnostics) {
  return {
    ok:true, found:false, studentId:studentId, section:section,
    canonicalSection:section, courseId:courseId, matchingRows:0,
    completedNodes:0, nextMission:'w1', missions:{},
    diagnostics:Object.assign({
      version:'uxq-progress-restore-v1.5-strict-section',
      policy:'sheet_only_exact_identity_mission_completed_contiguous',
      aliasesDisabled:true
    }, diagnostics || {}),
    restoredAt:new Date().toISOString()
  };
}

function UXQ_restoreMissionId_(value) {
  const text = String(value == null ? '' : value).trim().toLowerCase().replace(/\s+/g, '');
  const match = text.match(/(?:^|[^a-z0-9])(w(?:[1-9]|1[0-5])|b[1-4])(?:$|[^a-z0-9])/i) ||
    text.match(/^(w(?:[1-9]|1[0-5])|b[1-4])$/i);
  return match ? String(match[1]).toLowerCase() : '';
}
function UXQ_restoreColNum_(row, col, key) {
  return col[key] === undefined ? 0 : UXQ_restoreNum_(row[col[key]]);
}
function UXQ_restoreKey_(value) {
  return String(value == null ? '' : value).trim().toLowerCase().replace(/[^a-z0-9ก-๙]+/g, '');
}
function UXQ_restoreIdentity_(value, max) {
  let text = String(value == null ? '' : value).trim();
  if (/^\d+\.0+$/.test(text)) text = text.replace(/\.0+$/, '');
  return max && text.length > max ? text.slice(0, max) : text;
}
function UXQ_restoreText_(value, max) {
  const text = String(value == null ? '' : value).trim();
  return max && text.length > max ? text.slice(0, max) : text;
}
function UXQ_restoreNum_(value) {
  const number = Number(String(value == null ? '' : value).replace(/,/g, '').trim());
  return Number.isFinite(number) ? number : 0;
}
function UXQ_restoreBool_(value) {
  const text = String(value == null ? '' : value).trim().toLowerCase();
  return value === true || value === 1 || text === 'true' || text === '1' ||
    text === 'yes' || text === 'passed' || text === 'ผ่าน';
}
function UXQ_restoreCallback_(value) {
  const callback = String(value || '').trim();
  return /^[A-Za-z_$][0-9A-Za-z_$\.]{0,120}$/.test(callback) ? callback : '';
}
function UXQ_restoreOutput_(value, callback) {
  const json = JSON.stringify(value);
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

/* --- MODULE 3: STUDIO WORKFLOW --- */
/* =========================================================
 * CSAI2601 UX Quest • Studio Workflow v1
 * No doGet/doPost declarations in this file.
 * Google Sheet is the sole source of truth for studio status,
 * teacher review, revision and portfolio readiness.
 * ========================================================= */

const UXQ_STUDIO_VERSION = '20260721-STUDIO-WORKFLOW-V1';
const UXQ_STUDIO_NODES = ['w1','w2','w3','b1','w4','w5','w6','w7','b2','w8','w9','w10','w11','b3','w12','w13','w14','b4','w15'];
const UXQ_STUDIO_REVIEW_SHEET = 'UXQuest_Studio_Reviews';
const UXQ_STUDIO_AUDIT_SHEET = 'UXQuest_Studio_Audit';

const UXQ_STUDIO_REVIEW_HEADERS = [
  'reviewId','receivedAt','courseId','section','studentId','studentName','projectId','missionId',
  'artifactEventId','linkedAttemptId','reviewStatus','evidenceScore','reasoningScore','artifactScore',
  'validationScore','reflectionScore','totalScore','teacherComment','revisionRequired','reviewedBy',
  'reviewedAt','revisionNo','previousReviewId'
];

const UXQ_STUDIO_AUDIT_HEADERS = [
  'auditId','receivedAt','actor','action','studentId','section','missionId','projectId','reviewId','detailJson'
];

function UXQ_setupStudioWorkflow() {
  const ss = UXQ_studioSpreadsheet_();
  UXQ_studioEnsureSheet_(ss, UXQ_STUDIO_REVIEW_SHEET, UXQ_STUDIO_REVIEW_HEADERS);
  UXQ_studioEnsureSheet_(ss, UXQ_STUDIO_AUDIT_SHEET, UXQ_STUDIO_AUDIT_HEADERS);
  return { ok:true, version:UXQ_STUDIO_VERSION, sheets:[UXQ_STUDIO_REVIEW_SHEET, UXQ_STUDIO_AUDIT_SHEET] };
}

function UXQ_getStudentStudioProgress_(e) {
  const p = (e && e.parameter) || e || {};
  const studentId = UXQ_studioText_(p.studentId, 80);
  const section = UXQ_studioText_(p.section, 80);
  const courseId = UXQ_studioText_(p.courseId || 'UXQ-ACT1-2026', 120);
  if (!studentId || !section) return { ok:false, error:'missing_identity' };

  const rows = UXQ_studioArtifactRows_().filter(function(row) {
    return row.studentId === studentId && row.section === section && (!row.courseId || row.courseId === courseId);
  });
  const reviews = UXQ_studioReviewRows_().filter(function(row) {
    return row.studentId === studentId && row.section === section && (!row.courseId || row.courseId === courseId);
  });

  const latestReview = {};
  reviews.forEach(function(row) {
    const id = row.missionId;
    if (!id) return;
    if (!latestReview[id] || String(row.reviewedAt || row.receivedAt) >= String(latestReview[id].reviewedAt || latestReview[id].receivedAt)) latestReview[id] = row;
  });

  const nodes = {};
  rows.forEach(function(row) {
    const id = row.missionId;
    if (UXQ_STUDIO_NODES.indexOf(id) < 0) return;
    if (!nodes[id]) nodes[id] = { missionId:id, submitted:false, submissions:0, latestSubmittedAt:'', projectId:'', figmaUrl:'', reflection:'', reviewStatus:'not_reviewed', totalScore:'', teacherComment:'', revisionRequired:false };
    const node = nodes[id];
    node.submitted = true;
    node.submissions += 1;
    if (!node.latestSubmittedAt || row.artifactSubmittedAt >= node.latestSubmittedAt) {
      node.latestSubmittedAt = row.artifactSubmittedAt;
      node.projectId = row.projectId;
      node.figmaUrl = row.figmaUrl;
      node.reflection = row.reflection;
      node.artifactEventId = row.eventId;
      node.linkedAttemptId = row.linkedAttemptId;
    }
  });

  UXQ_STUDIO_NODES.forEach(function(id) {
    if (!nodes[id]) nodes[id] = { missionId:id, submitted:false, submissions:0, latestSubmittedAt:'', projectId:'', figmaUrl:'', reflection:'', reviewStatus:'not_submitted', totalScore:'', teacherComment:'', revisionRequired:false };
    const review = latestReview[id];
    if (review) {
      nodes[id].reviewStatus = review.reviewStatus || 'reviewing';
      nodes[id].totalScore = review.totalScore;
      nodes[id].teacherComment = review.teacherComment;
      nodes[id].revisionRequired = UXQ_studioBool_(review.revisionRequired);
      nodes[id].reviewedAt = review.reviewedAt;
    } else if (nodes[id].submitted) nodes[id].reviewStatus = 'submitted';
  });

  const submittedCount = UXQ_STUDIO_NODES.filter(function(id){ return nodes[id].submitted; }).length;
  const approvedCount = UXQ_STUDIO_NODES.filter(function(id){ return nodes[id].reviewStatus === 'approved'; }).length;
  const revisionCount = UXQ_STUDIO_NODES.filter(function(id){ return nodes[id].reviewStatus === 'need_revision'; }).length;
  const projectIds = {};
  UXQ_STUDIO_NODES.forEach(function(id){ if (nodes[id].projectId) projectIds[nodes[id].projectId] = true; });

  return {
    ok:true, version:UXQ_STUDIO_VERSION, studentId:studentId, section:section, courseId:courseId,
    nodes:nodes, summary:{ submittedCount:submittedCount, approvedCount:approvedCount, revisionCount:revisionCount, totalNodes:UXQ_STUDIO_NODES.length, projectIds:Object.keys(projectIds), continuityOk:Object.keys(projectIds).length <= 1 },
    portfolioReady:submittedCount === UXQ_STUDIO_NODES.length && revisionCount === 0,
    generatedAt:new Date().toISOString()
  };
}

function UXQ_teacherStudioOverview(filters) {
  filters = filters || {};
  const section = UXQ_studioText_(filters.section, 80);
  const query = UXQ_studioText_(filters.query, 120).toLowerCase();
  const artifacts = UXQ_studioArtifactRows_().filter(function(row) {
    if (section && row.section !== section) return false;
    if (query && [row.studentId,row.studentName,row.projectId,row.missionId].join(' ').toLowerCase().indexOf(query) < 0) return false;
    return true;
  });
  const reviews = UXQ_studioReviewRows_();
  const reviewByArtifact = {};
  reviews.forEach(function(row) {
    const key = row.artifactEventId || [row.studentId,row.section,row.missionId].join('|');
    if (!reviewByArtifact[key] || String(row.reviewedAt || row.receivedAt) >= String(reviewByArtifact[key].reviewedAt || reviewByArtifact[key].receivedAt)) reviewByArtifact[key] = row;
  });

  const records = artifacts.map(function(row) {
    const key = row.eventId || [row.studentId,row.section,row.missionId].join('|');
    const review = reviewByArtifact[key] || {};
    return Object.assign({}, row, {
      reviewStatus:review.reviewStatus || 'submitted', totalScore:review.totalScore || '', teacherComment:review.teacherComment || '', revisionRequired:UXQ_studioBool_(review.revisionRequired), reviewedAt:review.reviewedAt || ''
    });
  }).sort(function(a,b){ return String(b.artifactSubmittedAt).localeCompare(String(a.artifactSubmittedAt)); });

  const students = {};
  records.forEach(function(row) {
    const key = row.section + '|' + row.studentId;
    if (!students[key]) students[key] = { studentId:row.studentId, studentName:row.studentName, section:row.section, projectIds:{}, submitted:0, approved:0, needRevision:0, latest:'' };
    const s = students[key];
    s.submitted += 1;
    if (row.projectId) s.projectIds[row.projectId] = true;
    if (row.reviewStatus === 'approved') s.approved += 1;
    if (row.reviewStatus === 'need_revision') s.needRevision += 1;
    if (row.artifactSubmittedAt > s.latest) s.latest = row.artifactSubmittedAt;
  });

  return { ok:true, version:UXQ_STUDIO_VERSION, records:records, students:Object.keys(students).map(function(key){ const s=students[key]; s.projectIds=Object.keys(s.projectIds); s.continuityOk=s.projectIds.length<=1; return s; }), generatedAt:new Date().toISOString() };
}

function UXQ_teacherReviewStudio(input) {
  input = input || {};
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const status = UXQ_studioText_(input.reviewStatus, 40).toLowerCase();
    if (['reviewing','need_revision','approved'].indexOf(status) < 0) throw new Error('invalid_review_status');
    const scores = ['evidenceScore','reasoningScore','artifactScore','validationScore','reflectionScore'].map(function(key){ return UXQ_studioClamp_(Number(input[key] || 0),0,4); });
    const total = Math.round((scores[0]*25 + scores[1]*25 + scores[2]*25 + scores[3]*15 + scores[4]*10) / 4);
    const row = {
      reviewId:Utilities.getUuid(), receivedAt:new Date().toISOString(), courseId:UXQ_studioText_(input.courseId || 'UXQ-ACT1-2026',120), section:UXQ_studioText_(input.section,80), studentId:UXQ_studioText_(input.studentId,80), studentName:UXQ_studioText_(input.studentName,120), projectId:UXQ_studioText_(input.projectId,160), missionId:UXQ_studioMission_(input.missionId), artifactEventId:UXQ_studioText_(input.artifactEventId,160), linkedAttemptId:UXQ_studioText_(input.linkedAttemptId,160), reviewStatus:status, evidenceScore:scores[0], reasoningScore:scores[1], artifactScore:scores[2], validationScore:scores[3], reflectionScore:scores[4], totalScore:total, teacherComment:UXQ_studioText_(input.teacherComment,3000), revisionRequired:status === 'need_revision', reviewedBy:UXQ_studioText_(input.reviewedBy || Session.getActiveUser().getEmail() || 'teacher',160), reviewedAt:new Date().toISOString(), revisionNo:Number(input.revisionNo || 0), previousReviewId:UXQ_studioText_(input.previousReviewId,160)
    };
    if (!row.studentId || !row.section || !row.missionId) throw new Error('missing_review_identity');
    const ss = UXQ_studioSpreadsheet_();
    const sheet = UXQ_studioEnsureSheet_(ss, UXQ_STUDIO_REVIEW_SHEET, UXQ_STUDIO_REVIEW_HEADERS);
    UXQ_studioAppend_(sheet, UXQ_STUDIO_REVIEW_HEADERS, row);
    UXQ_studioAudit_('teacher_review', row.reviewedBy, row, { status:status, totalScore:total });
    return { ok:true, review:row };
  } finally { lock.releaseLock(); }
}

function UXQ_teacherPortfolioData(input) {
  input = input || {};
  const studentId = UXQ_studioText_(input.studentId,80);
  const section = UXQ_studioText_(input.section,80);
  if (!studentId || !section) throw new Error('missing_identity');
  const progress = UXQ_getStudentStudioProgress_({ studentId:studentId, section:section, courseId:input.courseId || 'UXQ-ACT1-2026' });
  const artifacts = UXQ_studioArtifactRows_().filter(function(row){ return row.studentId===studentId && row.section===section; });
  const latest = {};
  artifacts.forEach(function(row){ if (!latest[row.missionId] || row.artifactSubmittedAt >= latest[row.missionId].artifactSubmittedAt) latest[row.missionId]=row; });
  return { ok:true, version:UXQ_STUDIO_VERSION, studentId:studentId, section:section, progress:progress, artifacts:UXQ_STUDIO_NODES.map(function(id){ return latest[id] || { missionId:id }; }), generatedAt:new Date().toISOString() };
}

function UXQ_studioArtifactRows_() {
  const sheet = UXQ_studioAttemptsSheet_();
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getDataRange().getDisplayValues();
  const headers = data.shift();
  const idx = {}; headers.forEach(function(h,i){ idx[UXQ_studioKey_(h)] = i; });
  return data.filter(function(row){ return String(row[idx.eventtype] || '').trim().toLowerCase() === 'artifact_submitted'; }).map(function(row){
    const raw = UXQ_studioParse_(idx.rawjson===undefined ? '' : row[idx.rawjson]);
    const fields = Array.isArray(raw.artifactFields) ? raw.artifactFields : [];
    const map = {}; fields.forEach(function(f){ map[String(f.key||'')] = String(f.value||''); });
    return {
      eventId:UXQ_studioCell_(row,idx,'eventid'), linkedAttemptId:UXQ_studioCell_(row,idx,'linkedattemptid'), courseId:UXQ_studioCell_(row,idx,'courseid'), section:UXQ_studioCell_(row,idx,'section'), studentId:UXQ_studioCell_(row,idx,'studentid'), studentName:UXQ_studioCell_(row,idx,'studentname'), missionId:UXQ_studioMission_(UXQ_studioCell_(row,idx,'missionid')), projectId:String(raw.projectId || map.projectId || ''), figmaUrl:String(raw.figmaUrl || map.figmaUrl || ''), artifactType:UXQ_studioCell_(row,idx,'artifacttype'), reflection:UXQ_studioCell_(row,idx,'reflection') || String(map.reflection || ''), artifactSubmittedAt:UXQ_studioCell_(row,idx,'artifactsubmittedat') || UXQ_studioCell_(row,idx,'receivedat'), artifactFields:fields, rawJson:raw
    };
  });
}

function UXQ_studioReviewRows_() {
  const ss = UXQ_studioSpreadsheet_();
  const sheet = UXQ_studioEnsureSheet_(ss, UXQ_STUDIO_REVIEW_SHEET, UXQ_STUDIO_REVIEW_HEADERS);
  if (sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getDisplayValues(); const headers = values.shift();
  return values.map(function(row){ const obj={}; headers.forEach(function(h,i){ obj[h]=row[i]; }); return obj; });
}

function UXQ_studioAudit_(action, actor, row, detail) {
  const ss = UXQ_studioSpreadsheet_();
  const sheet = UXQ_studioEnsureSheet_(ss, UXQ_STUDIO_AUDIT_SHEET, UXQ_STUDIO_AUDIT_HEADERS);
  UXQ_studioAppend_(sheet, UXQ_STUDIO_AUDIT_HEADERS, { auditId:Utilities.getUuid(), receivedAt:new Date().toISOString(), actor:actor, action:action, studentId:row.studentId, section:row.section, missionId:row.missionId, projectId:row.projectId, reviewId:row.reviewId, detailJson:JSON.stringify(detail || {}) });
}

function UXQ_studioSpreadsheet_() { let id=''; try { id=String(UXQ_RECEIVER_SPREADSHEET_ID||'').trim(); } catch(e){} if (!id) id=String(PropertiesService.getScriptProperties().getProperty('UXQ_RECEIVER_SPREADSHEET_ID')||'').trim(); return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet(); }
function UXQ_studioAttemptsSheet_() { const ss=UXQ_studioSpreadsheet_(); return ss.getSheetByName(typeof UXQ_ATTEMPTS_SHEET!=='undefined'&&UXQ_ATTEMPTS_SHEET?UXQ_ATTEMPTS_SHEET:'UXQuest_Attempts'); }
function UXQ_studioEnsureSheet_(ss,name,headers){ let sh=ss.getSheetByName(name); if(!sh) sh=ss.insertSheet(name); if(sh.getLastColumn()<headers.length || sh.getLastRow()===0){ sh.getRange(1,1,1,headers.length).setValues([headers]); sh.setFrozenRows(1); } return sh; }
function UXQ_studioAppend_(sheet,headers,obj){ sheet.getRange(sheet.getLastRow()+1,1,1,headers.length).setValues([headers.map(function(h){ return obj[h]===undefined?'':obj[h]; })]); }
function UXQ_studioCell_(row,idx,key){ return idx[key]===undefined?'':String(row[idx[key]]||'').trim(); }
function UXQ_studioKey_(v){ return String(v==null?'':v).trim().toLowerCase().replace(/[^a-z0-9ก-๙]+/g,''); }
function UXQ_studioText_(v,max){ let s=String(v==null?'':v).trim(); if(max&&s.length>max)s=s.slice(0,max); return /^[=+\-@]/.test(s)?"'"+s:s; }
function UXQ_studioMission_(v){ const m=String(v||'').toLowerCase().match(/(?:^|[^a-z0-9])(w(?:[1-9]|1[0-5])|b[1-4])(?:$|[^a-z0-9])/i)||String(v||'').toLowerCase().match(/^(w(?:[1-9]|1[0-5])|b[1-4])$/i); return m?String(m[1]).toLowerCase():''; }
function UXQ_studioBool_(v){ return v===true||v===1||String(v).toLowerCase()==='true'||String(v)==='1'; }
function UXQ_studioClamp_(v,min,max){ return Math.max(min,Math.min(max,Number(v)||0)); }
function UXQ_studioParse_(v){ try{return JSON.parse(String(v||'{}'));}catch(e){return{};} }


/* --- MODULE 4: TEACHER INDIVIDUAL PROGRESS DASHBOARD BACKEND --- */
/* CSAI2601 UX Quest - PRIVATE individual W/B progress, 2026-10-20.
 * Paste ONLY into the private Teacher Apps Script Web App.
 * Do not expose this code through the public student receiver.
 * No doGet/doPost definitions: existing deployment owns routing.
 */
const UXQ_IP_NODE_ORDER = [
  'w1','w2','w3','b1','w4','w5','w6','w7','b2',
  'w8','w9','w10','w11','b3','w12','w13','w14','b4','w15'
];
const UXQ_IP_NODE_LABELS = [
  'W1 • UX Detective','W2 • Design Thinking','W3 • Cognitive Load','B1 • Cognitive Storm',
  'W4 • User Insight','W5 • Problem Framing','W6 • User Flow','W7 • Wireframe','B2 • Flow Defense',
  'W8 • Midterm Studio','W9 • UI Kit','W10 • Responsive & Accessibility','W11 • Visual Style',
  'B3 • Interface System','W12 • Interaction States','W13 • Hi-fi Prototype',
  'W14 • Usability & Iteration','B4 • Prototype Validation','W15 • Portfolio'
];

function UXQ_ipAuthorize_() {
  const props = PropertiesService.getScriptProperties();
  const allowed = String(props.getProperty('UXQ_TEACHER_EMAILS') || '')
    .split(/[,;\s]+/).map(function(x){ return x.trim().toLowerCase(); }).filter(Boolean);
  const email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  // If no teacher emails are configured in Script Properties yet, permit the current teacher/user
  if (!allowed.length) {
    return email || 'teacher';
  }
  if (!email || allowed.indexOf(email) < 0) {
    throw new Error('ไม่ได้รับอนุญาต: บัญชี ' + email + ' ไม่อยู่ในรายชื่อ UXQ_TEACHER_EMAILS');
  }
  return email;
}

function UXQ_ipSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  let id = String(props.getProperty('UXQ_IP_SPREADSHEET_ID') || '').trim();
  if (!id && typeof UXQ_TEACHER_SPREADSHEET_ID !== 'undefined') {
    id = String(UXQ_TEACHER_SPREADSHEET_ID || '').trim();
  }
  if (!id && typeof UXQ_RECEIVER_SPREADSHEET_ID !== 'undefined') {
    id = String(UXQ_RECEIVER_SPREADSHEET_ID || '').trim();
  }
  if (!id) {
    try {
      const active = SpreadsheetApp.getActiveSpreadsheet();
      if (active) return active;
    } catch (_) {}
  }
  if (!id) throw new Error('ยังไม่ได้ตั้ง UXQ_IP_SPREADSHEET_ID ใน Script Properties');
  return SpreadsheetApp.openById(id);
}

function UXQ_ipKey_(x) {
  return String(x == null ? '' : x).trim().toLowerCase().replace(/[^a-z0-9]/g,'');
}
function UXQ_ipRows_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getDisplayValues();
  const columns = values.shift().map(UXQ_ipKey_);
  return values.map(function(row) {
    const obj = {};
    columns.forEach(function(key,i){ if (key) obj[key] = String(row[i] == null ? '' : row[i]).trim(); });
    return obj;
  });
}
function UXQ_ipBool_(x) {
  return x === true || x === 1 || /^(true|1|yes|passed|ผ่าน)$/i.test(String(x || '').trim());
}
function UXQ_ipNumber_(x) {
  const n = Number(String(x == null ? '' : x).replace(/,/g,''));
  return Number.isFinite(n) ? n : 0;
}
function UXQ_ipMission_(x) {
  const id = String(x || '').trim().toLowerCase();
  return UXQ_IP_NODE_ORDER.indexOf(id) >= 0 ? id : '';
}
function UXQ_ipArtifactUrl_(row) {
  let p = {};
  try { p = JSON.parse(row.rawjson || '{}'); } catch (_) {}
  let url = String(p.figmaUrl || p.evidenceUrl || '').trim();
  const fields = Array.isArray(p.artifactFields) ? p.artifactFields : [];
  if (!url) {
    fields.some(function(f) {
      if (!f || !/^(figmaUrl|evidenceUrl)$/i.test(String(f.key || ''))) return false;
      url = String(f.value || '').trim(); return true;
    });
  }
  if (!/^https:\/\/[^\s<>"]+$/i.test(url)) return '';
  return url.slice(0,1000);
}

/* Stage answers are normally saved only with mission_completed events.
 * This view does not infer unfinished in-game clicks that were never sent.
 */
function UXQ_ipJson_(value) {
  try {
    const data = JSON.parse(String(value || '{}'));
    return data && typeof data === 'object' ? data : {};
  } catch (_) { return {}; }
}
function UXQ_ipStageSummary_(row) {
  const raw = UXQ_ipJson_(row.rawjson);
  const answers = Array.isArray(raw.answers) ? raw.answers.slice(0,32) : [];
  const groups = {};
  answers.forEach(function(answer) {
    if (!answer || typeof answer !== 'object') return;
    const id = String(answer.stageKey || 'reasoning').trim().slice(0,80);
    if (!groups[id]) groups[id] = {key:id, answered:0, correct:0, verified:0};
    groups[id].answered += 1;
    if (UXQ_ipBool_(answer.correct)) groups[id].correct += 1;
    if (UXQ_ipBool_(answer.verified)) groups[id].verified += 1;
  });
  return Object.keys(groups).slice(0,16).map(function(key){return groups[key];});
}
function UXQ_ipFields_(row) {
  const raw = UXQ_ipJson_(row.rawjson);
  let fields = Array.isArray(raw.artifactFields) ? raw.artifactFields : [];
  if (!fields.length) {
    try { const a = JSON.parse(row.artifactfields || '[]'); if (Array.isArray(a)) fields = a; }
    catch (_) {}
  }
  // Keep the eight core Studio evidence chips for readability, but NEVER
  // truncate a separately authored Reflection at index 8 or beyond.
  // The Receiver stores the complete rawJson and artifactFields column; the
  // authoritative read-only provenance classifier checks BOTH sources.
  const visible = fields.slice(0,8).filter(function(f){return f && typeof f === 'object';})
    .map(function(f) {
      return {
        key:String(f.key || '').slice(0,100),
        label:String(f.label || f.key || 'หลักฐาน').slice(0,180),
        filled:Boolean(String(f.value == null ? '' : f.value).trim()),
        required:UXQ_ipBool_(f.required)
      };
    });
  const evidence = UXQ_ipAuditReflection_(row);
  if (evidence.hasField) {
    const existing = visible.filter(function(f){
      return f.key.toLowerCase()==='reflection';
    })[0];
    if (existing) {
      // One source can be truncated or stale while the other retains
      // explicit Reflection. Never return "empty" when evidence confirms it.
      existing.filled=evidence.explicit;
      existing.required=true;
    } else {
      visible.push({key:'reflection',label:'Weekly Reflection',
        filled:evidence.explicit,required:true});
    }
  }
  return visible;
}
/* Reflection provenance diagnostic for teacher-only QA.
 * Classification is READ-ONLY and returns presence/category only, never student responses.
 * A nonempty top-level reflection is ambiguous: receiver versions can synthesize
 * that field from problemSeen / uxReason / fixAndTest.
 */
function UXQ_ipAuditJson_(value) {
  const text = String(value || '').trim();
  if (!text) return {parsed:null,invalid:false};
  try {
    const parsed=JSON.parse(text);
    return {parsed:parsed,invalid:false};
  } catch (_) {
    return {parsed:null,invalid:true};
  }
}
function UXQ_ipAuditReflection_(row) {
  const rawParsed=UXQ_ipAuditJson_(row.rawjson);
  const sheetParsed=UXQ_ipAuditJson_(row.artifactfields);
  const raw=rawParsed.parsed && typeof rawParsed.parsed==='object' && !Array.isArray(rawParsed.parsed)
    ? rawParsed.parsed : {};
  const rawFields=Array.isArray(raw.artifactFields)?raw.artifactFields:[];
  const sheetFields=Array.isArray(sheetParsed.parsed)?sheetParsed.parsed:[];
  function reflectionField(fields) {
    return fields.filter(function(field){
      return field && typeof field==='object' &&
        String(field.key || '').trim().toLowerCase()==='reflection';
    })[0] || null;
  }
  const rawField=reflectionField(rawFields),sheetField=reflectionField(sheetFields);
  const authored=Boolean(
    (rawField && String(rawField.value == null?'':rawField.value).trim()) ||
    (sheetField && String(sheetField.value == null?'':sheetField.value).trim())
  );
  const rawText=String(raw.reflection || '').trim();
  const columnText=String(row.reflection || '').trim();
  const textPresent=Boolean(rawText || columnText);
  const hasField=Boolean(rawField || sheetField);
  let type='missing';
  if(authored) type='explicit';
  else if(hasField && textPresent) type='field_empty_but_text';
  else if(hasField) type='explicit_field_empty';
  else if(textPresent) type='top_level_only';
  else if(rawParsed.invalid || sheetParsed.invalid) type='unreadable';
  // Historical StudentReceiver-v4-Artifacts.gs used:
  // fields = payload.artifactFields.slice(0,8)
  // reflection = payload.reflection || [problem,reason,fix].join(' | ')
  // Matching the formula is an indicator, NOT proof of who authored text:
  // a student could coincidentally type the same words.
  const cap8Possible=!authored &&
    (rawFields.length===8 || sheetFields.length===8);
  function legacyConcat(values) {
    return values.map(function(v){return String(v||'').trim();})
      .filter(Boolean).join(' | ');
  }
  const formulaCandidates=[
    legacyConcat([row.problemseen,row.uxreason,row.fixandtest]),
    legacyConcat([raw.problemSeen,raw.uxReason,raw.fixAndTest])
  ].filter(Boolean);
  const normalized=function(x){return String(x||'').replace(/\s+/g,' ').trim();};
  const matchesReceiverFallback=Boolean(
    type!=='explicit' && [columnText,rawText].some(function(value){
      return value && formulaCandidates.some(function(expected){
        return normalized(value)===normalized(expected);
      });
    })
  );
  const legacySignal=authored?'explicit_field':
    matchesReceiverFallback?'matches_legacy_receiver_formula':
    cap8Possible?'possible_eight_field_truncation':
    textPresent?'unverified_top_level_text':
    rawParsed.invalid||sheetParsed.invalid?'unreadable':
    'no_independent_reflection_field';
  return {
    type:type,explicit:authored,textPresent:textPresent,
    source:authored?(rawField && String(rawField.value || '').trim()?'raw_artifactFields':'sheet_artifactFields'):'',
    hasField:hasField,
    rawInvalid:rawParsed.invalid,sheetInvalid:sheetParsed.invalid,
    mayBeSynthesized:matchesReceiverFallback,
    legacyEightFieldPossible:cap8Possible,legacySignal:legacySignal
  };
}
function UXQ_ipReflectionAudit_(attemptRows,section) {
  // Last append wins, independently for every student W/B. No writing whatsoever.
  const latest={};
  let submissionRows=0;
  (attemptRows || []).forEach(function(row) {
    if(String(row.section || '')!==section || !String(row.studentid || '').trim())return;
    if(row.courseid && row.courseid!=='UXQ-ACT1-2026' && row.courseid!=='CSAI2601')return;
    const id=UXQ_ipMission_(row.missionid);
    if(!id || String(row.eventtype || '').toLowerCase()!=='artifact_submitted')return;
    submissionRows+=1;
    latest[row.studentid+'|'+id]=UXQ_ipAuditReflection_(row);
  });
  const categories=['explicit','field_empty_but_text','explicit_field_empty','top_level_only','unreadable','missing'];
  const counts={};
  categories.forEach(function(key){counts[key]=0;});
  const byNode={};
  UXQ_IP_NODE_ORDER.forEach(function(id){
    const row={missionId:id,submitted:0};
    categories.forEach(function(key){row[key]=0;});
    byNode[id]=row;
  });
  const uniqueStudents={};
  let suspicious=0,rawExplicit=0,sheetExplicit=0,invalid=0;
  const legacySignals={
    matchesReceiverFormula:0,possibleEightFieldTruncation:0,
    topLevelUnverified:0,unreadable:0,
    noIndependentReflectionField:0,explicitField:0
  };
  UXQ_IP_NODE_ORDER.forEach(function(id){
    byNode[id].matchesReceiverFormula=0;
    byNode[id].possibleEightFieldTruncation=0;
  });
  Object.keys(latest).forEach(function(key){
    const idx=key.lastIndexOf('|'),sid=key.slice(0,idx),id=key.slice(idx+1);
    const status=latest[key];
    if(!byNode[id])return;
    uniqueStudents[sid]=true;
    counts[status.type]=(counts[status.type]||0)+1;
    byNode[id].submitted+=1;
    byNode[id][status.type]=(byNode[id][status.type]||0)+1;
    if(status.mayBeSynthesized){
      suspicious+=1;
      legacySignals.matchesReceiverFormula+=1;
      byNode[id].matchesReceiverFormula+=1;
    }
    if(status.legacyEightFieldPossible){
      legacySignals.possibleEightFieldTruncation+=1;
      byNode[id].possibleEightFieldTruncation+=1;
    }
    if(status.legacySignal==='unverified_top_level_text')legacySignals.topLevelUnverified+=1;
    if(status.legacySignal==='unreadable')legacySignals.unreadable+=1;
    if(status.legacySignal==='no_independent_reflection_field')legacySignals.noIndependentReflectionField+=1;
    if(status.legacySignal==='explicit_field')legacySignals.explicitField+=1;
    if(status.source==='raw_artifactFields')rawExplicit+=1;
    if(status.source==='sheet_artifactFields')sheetExplicit+=1;
    if(status.rawInvalid || status.sheetInvalid)invalid+=1;
  });
  return {
    section:section,studentCount:Object.keys(uniqueStudents).length,
    latestSubmittedNodeCount:Object.keys(latest).length,submissionRows:submissionRows,
    counts:counts,explicitSources:{rawFields:rawExplicit,sheetFields:sheetExplicit},
    possibleReceiverFallbackCount:suspicious,parseIssueCount:invalid,
    legacySignals:legacySignals,
    byNode:UXQ_IP_NODE_ORDER.map(function(id){return byNode[id];}),
    diagnosticOnly:true,source:'UXQuest_Attempts_latest_artifact_submission_per_student_node',
    note:'Receiver v4 previously capped artifactFields at eight and could auto-fill reflection from problem/reason/fix. Indicators are NOT proof of authorship or non-submission. No student rows, statuses or scores were written.'
  };
}

function UXQ_ipReflectionState_(row, fields) {
  // A previous dashboard derived Reflection from the first 8 DISPLAY chips,
  // while its audit correctly scanned the full artifactFields array. That
  // mismatch produced "2/3" despite a saved, authored ninth Reflection.
  const evidence=UXQ_ipAuditReflection_(row);
  if (evidence.explicit) return 'submitted';
  // A top-level text value can be synthesized by older Receiver versions;
  // without an explicit authored field, it remains unverified.
  return evidence.textPresent ? 'unverified' : 'missing';
}

function UXQ_ipFreshNode_(id) {
  return {
    id:id, attempts:0, passedEvidence:false, bestScore:null, bestStars:0,
    latestScore:null, accuracy:null, reason:null, lastAt:'',
    status:'locked', artifactSubmitted:false, artifactEventId:'',
    artifactAt:'', artifactUrl:'', reviewStatus:'not_submitted', reviewScore:null,
    missionStages:[], missionQuestions:0, missionVerified:0, missionCorrect:0,
    reasonRetryCount:0, reasonRetryAt:'', studioFields:[], requiredMissing:[],
    reflectionStatus:'not_submitted', reflectionSubmitted:false, reflectionEvidenceAudit:null,
    partsCompleted:0, fullThreePart:false, nextStep:''
  };
}
function UXQ_ipNewStudent_(row) {
  const nodes = {};
  UXQ_IP_NODE_ORDER.forEach(function(id){ nodes[id] = UXQ_ipFreshNode_(id); });
  return {
    studentId:row.studentid, studentName:row.studentname || row.studentid,
    section:row.section, nodes:nodes, completedCount:0, submittedCount:0,
    approvedCount:0, reflectionCount:0, fullThreePartCount:0,
    courseCompletedCount:0, nextCourseNode:'w1', historicalLockedCount:0, latestAt:''
  };
}
/* Read-only audit: why a student visible in the raw Sheet might be
 * absent from the 19-node progress matrix. Teacher-authenticated only.
 */
function UXQ_ipAuditIdentities_(attemptRows, students, section) {
  const raw = {};
  (attemptRows || []).forEach(function(row) {
    if (row.section !== section || !row.studentid) return;
    const key = String(row.studentid);
    if (!raw[key]) raw[key] = {studentId:key,studentName:row.studentname || key,
      rowCount:0, types:{}, courses:{}, missionIds:{}, accepted:0};
    const item = raw[key];
    item.rowCount += 1;
    const type = String(row.eventtype || '(blank)').toLowerCase();
    const course = String(row.courseid || '(blank)');
    const mission = String(row.missionid || '(blank)').toLowerCase();
    item.types[type] = (item.types[type] || 0) + 1;
    item.courses[course] = (item.courses[course] || 0) + 1;
    item.missionIds[mission] = (item.missionIds[mission] || 0) + 1;
    const allowedCourse = !row.courseid ||
      row.courseid === 'UXQ-ACT1-2026' || row.courseid === 'CSAI2601';
    if (allowedCourse && UXQ_ipMission_(mission) &&
      ['mission_completed','artifact_submitted','reason_retry_submitted'].indexOf(type) >= 0) {
      item.accepted += 1;
    }
  });
  const rawList = Object.keys(raw).sort(function(a,b){
    return a.localeCompare(b,'th',{numeric:true});
  }).map(function(id){return raw[id];});
  const excluded = rawList.filter(function(item) {
    return !students[section+'|'+item.studentId];
  }).map(function(item) {
    return {studentId:item.studentId, studentName:item.studentName,
      rows:item.rowCount, eventTypes:Object.keys(item.types),
      courseIds:Object.keys(item.courses), missionIds:Object.keys(item.missionIds),
      reason:item.accepted ? 'ตรวจตัวตน/การกรอง' : 'ไม่มีแถวที่ผ่านเงื่อนไขการนับ 19 ด่าน'};
  });
  return {rawSheetStudentCount:rawList.length, countedFromEvents:rawList.length-excluded.length,
    excludedCount:excluded.length, excluded:excluded.slice(0,50),
    omittedBeyond50:Math.max(0,excluded.length-50),
    note:'นับเฉพาะ Section ที่เลือกและข้อมูลใน UXQuest_Attempts เท่านั้น; Dashboard v6.2 อาจใช้เกณฑ์หรือแหล่งข้อมูลต่างกัน'};
}

/** Pure aggregation: test with fixtures; relies on no Google services. */
function UXQ_ipBuild_(attemptRows, reviewRows, rosterRows, section) {
  const students = {};
  const notices = [];
  function studentFor(row) {
    if (!row.studentid || row.section !== section) return null;
    const key = row.section + '|' + row.studentid;
    if (!students[key]) students[key] = UXQ_ipNewStudent_(row);
    if (row.studentname && (!students[key].studentName || students[key].studentName === row.studentid)) {
      students[key].studentName = row.studentname;
    }
    return students[key];
  }
  (rosterRows || []).forEach(studentFor);
  (attemptRows || []).forEach(function(row) {
    if (row.courseid && row.courseid !== 'UXQ-ACT1-2026' && row.courseid !== 'CSAI2601') return;
    const id = UXQ_ipMission_(row.missionid);
    if (!id) return;
    const type = String(row.eventtype || '').toLowerCase();
    if (['mission_completed','artifact_submitted','reason_retry_submitted'].indexOf(type) < 0) return;
    const student = studentFor(row);
    if (!student) return;
    const node = student.nodes[id];
    if (type === 'mission_completed') {
      node.attempts += 1;
      const score = UXQ_ipNumber_(row.score);
      const stars = UXQ_ipNumber_(row.stars);
      node.bestScore = node.bestScore === null ? score : Math.max(node.bestScore,score);
      node.bestStars = Math.max(node.bestStars,stars);
      node.passedEvidence = node.passedEvidence || UXQ_ipBool_(row.passed) || stars >= 2;
      node.latestScore = score;
      node.accuracy = UXQ_ipNumber_(row.accuracy);
      node.reason = UXQ_ipNumber_(row.verifiedaccuracy);
      node.lastAt = row.completedat || row.receivedat || '';
      node.missionStages = UXQ_ipStageSummary_(row);
      node.missionQuestions = node.missionStages.reduce(function(n,s){return n+s.answered;},0);
      node.missionVerified = node.missionStages.reduce(function(n,s){return n+s.verified;},0);
      node.missionCorrect = node.missionStages.reduce(function(n,s){return n+s.correct;},0);
    } else if (type === 'reason_retry_submitted') {
      node.reasonRetryCount += 1;
      node.reasonRetryAt = row.reasonretrysubmittedat || row.receivedat || '';
    } else {
      // The Sheet is append-only; the last matching submission is authoritative.
      node.artifactSubmitted = true;
      node.artifactEventId = row.eventid || '';
      node.artifactAt = row.artifactsubmittedat || row.receivedat || '';
      node.artifactUrl = UXQ_ipArtifactUrl_(row);
      node.studioFields = UXQ_ipFields_(row);
      node.requiredMissing = node.studioFields
        .filter(function(f){return f.required && !f.filled;})
        .map(function(f){return f.label;});
      node.reflectionStatus = UXQ_ipReflectionState_(row,node.studioFields);
      node.reflectionEvidenceAudit=UXQ_ipAuditReflection_(row);
      node.reflectionSubmitted = node.reflectionStatus === 'submitted';
    }
    student.latestAt = row.receivedat || student.latestAt;
  });
  const lastReviews = {};
  (reviewRows || []).forEach(function(row) {
    if (!row.studentid || row.section !== section) return;
    const id = UXQ_ipMission_(row.missionid);
    if (!id) return;
    lastReviews[row.section+'|'+row.studentid+'|'+id] = row;
  });
  Object.keys(students).forEach(function(key) {
    const student = students[key];
    let completed = 0;
    // Official unlock counts only the contiguous passed prefix, not isolated passes.
    while (completed < UXQ_IP_NODE_ORDER.length &&
      student.nodes[UXQ_IP_NODE_ORDER[completed]].passedEvidence) completed += 1;
    student.completedCount = completed;
    UXQ_IP_NODE_ORDER.forEach(function(id,index) {
      const node = student.nodes[id];
      if (index < completed) node.status = 'passed';
      else if (node.passedEvidence) node.status = 'out_of_sequence';
      else if (index > completed) node.status = 'locked';
      else node.status = node.attempts ? 'retry' : 'ready';
      if (node.artifactSubmitted) {
        student.submittedCount += 1;
        node.reviewStatus = 'submitted';
        const review = lastReviews[key+'|'+id];
        // Do not transfer an older approval to a newer student submission.
        if (review && (!review.artifacteventid ||
                       (node.artifactEventId && review.artifacteventid === node.artifactEventId))) {
          const s = String(review.reviewstatus || '').toLowerCase();
          if (['approved','need_revision','reviewing'].indexOf(s) >= 0) {
            node.reviewStatus = s;
            node.reviewScore = review.totalscore === '' ? null : UXQ_ipNumber_(review.totalscore);
          }
        }
        if (node.reviewStatus === 'approved') student.approvedCount += 1;
      }
      if (node.reflectionSubmitted) student.reflectionCount += 1;
      // 3/3 course activities do NOT change the official mission unlock policy.
      node.partsCompleted = Number(node.status === 'passed') +
        Number(node.artifactSubmitted) + Number(node.reflectionSubmitted);
      node.fullThreePart = node.partsCompleted === 3;
      if (node.fullThreePart) student.fullThreePartCount += 1;
      node.nextStep = node.status !== 'passed' ? 'mission' :
        !node.artifactSubmitted ? 'studio' :
        !node.reflectionSubmitted ? 'reflection' :
        node.reviewStatus === 'need_revision' ? 'revision' :
        node.reviewStatus === 'submitted' || node.reviewStatus === 'reviewing' ?
          'teacher_review' : 'complete';
    });
    let courseDone=0;
    while(courseDone<UXQ_IP_NODE_ORDER.length &&
          student.nodes[UXQ_IP_NODE_ORDER[courseDone]].fullThreePart) courseDone+=1;
    student.courseCompletedCount=courseDone;
    student.nextCourseNode=UXQ_IP_NODE_ORDER[courseDone]||'';

    // Read-only next-action instruction: the FIRST non-3/3 node wins.
    // Do not choose historical future nodes, even if those were played.
    // Do not confuse instructor review status with student activity unlock.
    const currentId=student.nextCourseNode;
    if (!currentId) {
      student.nextAction={
        kind:'complete',nodeId:'',label:'ครบ 19 ด่าน',parts:3,
        evidence:'confirmed',historicalFutureCount:0
      };
    } else {
      const step=student.nodes[currentId];
      const evidence=step.reflectionEvidenceAudit||{};
      let kind;
      if(step.status!=='passed')kind='mission';
      else if(!step.artifactSubmitted)kind='studio';
      else if(!step.reflectionSubmitted) {
        // Top-level content and Receiver-synthesized text do not prove
        // authorship. The teacher checks provenance before reassigning work.
        kind=evidence.type==='unreadable'||evidence.textPresent||
          evidence.type==='field_empty_but_text'||evidence.type==='top_level_only' ?
          'reflection_review' : 'reflection_missing';
      } else kind='check_data';
      student.nextAction={
        kind:kind,nodeId:currentId,label:UXQ_IP_NODE_LABELS[courseDone],
        parts:step.partsCompleted,evidence:evidence.type||'not_submitted',
        historicalFutureCount:0
      };
    }

    UXQ_IP_NODE_ORDER.forEach(function(id,index){
      const node=student.nodes[id];
      // Preserve historical Mission/Studio evidence. Access is a separate
      // 3/3 status; attempts made under old unlock rules are never deleted.
      node.accessStatus=index>courseDone?'locked':index===courseDone?'ready':'completed';
      node.accessLockedBy=index>courseDone?UXQ_IP_NODE_ORDER[courseDone]:'';
      node.missionHistoryPassed=Boolean(node.passedEvidence);
      if(node.accessStatus==='locked' &&
         (node.attempts>0 || node.artifactSubmitted || node.passedEvidence)) {
        student.historicalLockedCount+=1;
      }
    });
    student.nextAction.historicalFutureCount=student.historicalLockedCount;
  });
  const identityAudit = UXQ_ipAuditIdentities_(attemptRows, students, section);
  const reflectionAudit = UXQ_ipReflectionAudit_(attemptRows,section);
  // Defensive read-side audit: identify any remaining case where explicit
  // Reflection evidence is present but the course progress still says 2/3.
  // This count should be zero after the provenance-based fix, unless
  // conflicting or malformed legacy records need additional investigation.
  reflectionAudit.explicitButNotCounted=0;
  reflectionAudit.byNode.forEach(function(row){row.explicitButNotCounted=0;});
  Object.keys(students).forEach(function(key) {
    UXQ_IP_NODE_ORDER.forEach(function(id,index) {
      const node=students[key].nodes[id];
      if(node.artifactSubmitted && node.reflectionEvidenceAudit &&
         node.reflectionEvidenceAudit.explicit && !node.reflectionSubmitted) {
        reflectionAudit.explicitButNotCounted+=1;
        reflectionAudit.byNode[index].explicitButNotCounted+=1;
      }
    });
  });
  const result = Object.keys(students).map(function(key){ return students[key]; })
    .sort(function(a,b){return a.studentId.localeCompare(b.studentId,'th',{numeric:true});});
  if (!rosterRows || !rosterRows.length) notices.push('ไม่มีชีต UXQuest_Roster: รายชื่อจะแสดงเฉพาะผู้ที่มีการบันทึกกิจกรรมแล้ว นักศึกษาที่ไม่เคยเข้าเล่นจะไม่ปรากฏ');
  return {ok:true,section:section,nodes:UXQ_IP_NODE_ORDER.map(function(id,i){return{id:id,label:UXQ_IP_NODE_LABELS[i]};}),
    students:result,studentCount:result.length,notices:notices,
    identityAudit:identityAudit,reflectionAudit:reflectionAudit,
    policy:'teacher_preview_three_part_contiguous_no_live_gate_claim',
    policyActivation:'unverified_pending_receiver_and_student_runtime_deploy',
    generatedAt:new Date().toISOString()};
}

function UXQ_ipGetDashboard(input) {
  UXQ_ipAuthorize_();
  const requested = String(input && input.section || '101').trim();
  const allowedSections = String(PropertiesService.getScriptProperties()
    .getProperty('UXQ_TEACHER_SECTIONS') || '101')
    .split(/[,;\s]+/).map(function(x){return x.trim();}).filter(Boolean);
  if (allowedSections.indexOf(requested) < 0) throw new Error('ไม่อนุญาตให้ดู Section นี้');
  const ss = UXQ_ipSpreadsheet_();
  const attemptsSheet = ss.getSheetByName('UXQuest_Attempts');
  if (!attemptsSheet) throw new Error('ไม่พบ UXQuest_Attempts');
  const reviews = ss.getSheetByName('UXQuest_Studio_Reviews');
  const roster = ss.getSheetByName('UXQuest_Roster');
  return UXQ_ipBuild_(
    UXQ_ipRows_(attemptsSheet),
    UXQ_ipRows_(reviews),
    UXQ_ipRows_(roster),
    requested
  );
}
