/**
 * CSAI2401 — Cloud Auth & Progress Sync (Google Apps Script Web App)
 *
 * คุณสมบัติ:
 * 1) ตรวจสอบรายชื่อนักศึกษาจากแท็บ private "Roster" ใน Google Sheets (ไม่มี PII บน GitHub)
 * 2) รองรับ PIN 4-6 หลัก (เข้าครั้งแรกตั้ง PIN ส่วนตัวอัตโนมัติ เก็บเฉพาะ SHA-256 salted hash;
 *    หากลืม PIN อาจารย์เพียงลบค่าในคอลัมน์ pinHash เพื่อให้นักศึกษาตั้งใหม่ได้)
 * 3) บันทึกความคืบหน้าครบ 3 ส่วน (Quiz 5/10 + Lab & Artifact + Reflection 3 ประโยค)
 *    ลงชีต Progress_State, Weekly_Summary, Exit_Tickets และ Audit_Log
 * 4) ย้ายเครื่องเรียนต่อได้ทันทีด้วย Authoritative Cloud State + LockService กันเขียนทับ
 *
 * วิธีติดตั้ง:
 * 1. สร้าง Google Sheet ใหม่ → Extensions → Apps Script
 * 2. วางโค้ดไฟล์นี้ทั้งหมดแล้วกด Save
 * 3. เลือกฟังก์ชัน setupSheets แล้วกด Run หนึ่งครั้ง (อนุญาตสิทธิ์)
 * 4. วางรายชื่อนักศึกษา (studentId, studentName, section) ลงในแท็บ Roster
 * 5. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone
 * 6. นำ URL ที่ลงท้ายด้วย /exec ไปวางใน csai2104/cloud-config.js
 */

const APP_COURSE = 'CSAI2401';
const APP_VERSION = '1.0.0';
const TZ = 'Asia/Bangkok';
const REQUIRE_PIN = true; // ตั้งเป็น false หากต้องการให้เข้าด้วยรหัสนักศึกษาอย่างเดียว

const SHEET_NAMES = {
  roster: 'Roster',
  progress: 'Progress_State',
  weekly: 'Weekly_Summary',
  exitTickets: 'Exit_Tickets',
  audit: 'Audit_Log',
};

const SHEET_HEADERS = {
  Roster: ['studentId', 'studentName', 'section', 'pinHash', 'status', 'lastLoginAt'],
  Progress_State: ['studentId', 'studentName', 'section', 'completedWeeks', 'completedParts', 'updatedAt', 'stateJson'],
  Weekly_Summary: [
    'key', 'studentId', 'studentName', 'section', 'week', 'title', 'weekStatus',
    'quizDone', 'quizScore', 'quizAttemptNo', 'quizQuestionIds',
    'labDone', 'labScore', 'artifactTitle', 'artifactJson',
    'reflectionDone', 'confidence', 'achieved', 'evidence', 'uncertainty', 'updatedAt'
  ],
  Exit_Tickets: ['timestamp', 'studentId', 'studentName', 'section', 'week', 'confidence', 'achieved', 'evidence', 'uncertainty'],
  Audit_Log: ['timestamp', 'action', 'studentId', 'status', 'detail'],
};

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEET_HEADERS).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const headers = SHEET_HEADERS[name];
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#102a43').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    }
  });
  // Ensure server secret exists for signing session tokens & hashing PINs
  getServerSecret_();
  return { ok: true, message: 'CSAI2401 sheets initialized', sheets: Object.keys(SHEET_HEADERS) };
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = String(params.action || 'health').toLowerCase();
  try {
    if (action === 'health') {
      const roster = readRosterMap_();
      return jsonOut_({
        ok: true,
        course: APP_COURSE,
        version: APP_VERSION,
        requirePin: REQUIRE_PIN,
        rosterCount: Object.keys(roster).length,
        serverTime: nowIso_(),
      });
    }
    return jsonOut_({ ok: false, reason: 'unsupported-get-action' });
  } catch (err) {
    return jsonOut_({ ok: false, reason: 'server-error', message: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    const action = String(body.action || '').toLowerCase();

    if (action === 'login') return jsonOut_(handleLogin_(body));
    if (action === 'load') return jsonOut_(handleLoad_(body));
    if (action === 'sync') return jsonOut_(handleSync_(body));
    return jsonOut_({ ok: false, reason: 'unknown-action' });
  } catch (err) {
    return jsonOut_({ ok: false, reason: 'server-error', message: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function handleLogin_(body) {
  const studentId = normalizeId_(body.studentId);
  const pin = String(body.pin || '').trim();
  if (!studentId) return { ok: false, reason: 'student-id-required' };

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAMES.roster);
  if (!sh) return { ok: false, reason: 'roster-sheet-missing' };

  const rows = sh.getDataRange().getValues();
  let rowIndex = -1;
  let rec = null;
  for (let i = 1; i < rows.length; i++) {
    if (normalizeId_(rows[i][0]) === studentId) {
      rowIndex = i + 1;
      rec = {
        studentId: normalizeId_(rows[i][0]),
        name: String(rows[i][1] || '').trim(),
        section: String(rows[i][2] || 'Sec 01').trim() || 'Sec 01',
        pinHash: String(rows[i][3] || '').trim(),
        status: String(rows[i][4] || 'active').trim().toLowerCase(),
      };
      break;
    }
  }

  if (!rec) {
    appendAudit_('login', studentId, 'denied', 'not-in-roster');
    return { ok: false, reason: 'student-not-in-roster' };
  }
  if (rec.status && rec.status !== 'active') {
    appendAudit_('login', studentId, 'denied', 'inactive-status:' + rec.status);
    return { ok: false, reason: 'student-inactive' };
  }

  let isFirstPinSetup = false;
  if (REQUIRE_PIN) {
    if (!/^\d{4,6}$/.test(pin)) {
      return {
        ok: false,
        reason: rec.pinHash ? 'pin-required' : 'pin-setup-required',
        needsPinSetup: !rec.pinHash,
      };
    }
    const candidateHash = hashPin_(studentId, pin);
    if (!rec.pinHash) {
      sh.getRange(rowIndex, 4).setValue(candidateHash);
      isFirstPinSetup = true;
    } else if (rec.pinHash !== candidateHash) {
      appendAudit_('login', studentId, 'denied', 'wrong-pin');
      return { ok: false, reason: 'wrong-pin' };
    }
  }

  const ts = nowIso_();
  sh.getRange(rowIndex, 6).setValue(ts);

  const token = issueToken_(studentId);
  const cloudRecord = readProgressState_(studentId);
  appendAudit_('login', studentId, 'ok', isFirstPinSetup ? 'first-pin-setup' : 'authenticated');

  return {
    ok: true,
    token: token,
    isFirstPinSetup: isFirstPinSetup,
    student: {
      studentId: rec.studentId,
      name: rec.name,
      section: rec.section,
    },
    state: cloudRecord ? cloudRecord.state : null,
    serverUpdatedAt: cloudRecord ? cloudRecord.updatedAt : null,
  };
}

function handleLoad_(body) {
  const studentId = normalizeId_(body.studentId);
  const token = String(body.token || '');
  if (!verifyToken_(studentId, token)) {
    return { ok: false, reason: 'unauthorized' };
  }
  const cloudRecord = readProgressState_(studentId);
  return {
    ok: true,
    state: cloudRecord ? cloudRecord.state : null,
    serverUpdatedAt: cloudRecord ? cloudRecord.updatedAt : null,
  };
}

function handleSync_(body) {
  const studentId = normalizeId_(body.studentId);
  const token = String(body.token || '');
  if (!verifyToken_(studentId, token)) {
    appendAudit_('sync', studentId, 'denied', 'unauthorized');
    return { ok: false, reason: 'unauthorized' };
  }

  const roster = readRosterMap_();
  const student = roster[studentId];
  if (!student) return { ok: false, reason: 'student-not-in-roster' };

  const clientState = body.state && typeof body.state === 'object' ? body.state : null;
  const report = body.report && typeof body.report === 'object' ? body.report : null;
  if (!clientState) return { ok: false, reason: 'state-required' };

  const ts = nowIso_();
  const completedWeeks = report && report.summary ? Number(report.summary.completedWeeks || 0) : 0;
  const completedParts = report && report.summary ? Number(report.summary.completedParts || 0) : 0;

  upsertProgressState_(student, completedWeeks, completedParts, clientState, ts);
  if (report && Array.isArray(report.weeks)) {
    upsertWeeklySummary_(student, report.weeks, ts);
  }
  appendAudit_('sync', studentId, 'ok', 'weeks=' + completedWeeks + '/15 parts=' + completedParts + '/45');

  return {
    ok: true,
    syncedAt: ts,
    completedWeeks: completedWeeks,
    completedParts: completedParts,
  };
}

function readRosterMap_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAMES.roster);
  const map = {};
  if (!sh) return map;
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    const id = normalizeId_(rows[i][0]);
    if (!id) continue;
    map[id] = {
      studentId: id,
      name: String(rows[i][1] || '').trim(),
      section: String(rows[i][2] || 'Sec 01').trim() || 'Sec 01',
      status: String(rows[i][4] || 'active').trim().toLowerCase(),
    };
  }
  return map;
}

function readProgressState_(studentId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAMES.progress);
  if (!sh) return null;
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (normalizeId_(rows[i][0]) === studentId) {
      let parsed = null;
      try { parsed = rows[i][6] ? JSON.parse(String(rows[i][6])) : null; } catch (_) {}
      return { updatedAt: String(rows[i][5] || ''), state: parsed };
    }
  }
  return null;
}

function upsertProgressState_(student, completedWeeks, completedParts, stateObj, ts) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAMES.progress) || ss.insertSheet(SHEET_NAMES.progress);
  const rows = sh.getDataRange().getValues();
  const rowData = [
    student.studentId,
    student.name,
    student.section,
    completedWeeks,
    completedParts,
    ts,
    JSON.stringify(stateObj),
  ];
  for (let i = 1; i < rows.length; i++) {
    if (normalizeId_(rows[i][0]) === student.studentId) {
      sh.getRange(i + 1, 1, 1, rowData.length).setValues([rowData]);
      return;
    }
  }
  sh.appendRow(rowData);
}

function upsertWeeklySummary_(student, weeks, ts) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAMES.weekly) || ss.insertSheet(SHEET_NAMES.weekly);
  const exitSh = ss.getSheetByName(SHEET_NAMES.exitTickets) || ss.insertSheet(SHEET_NAMES.exitTickets);
  const existing = sh.getDataRange().getValues();
  const rowMap = {};
  const prevReflectionHash = {};
  for (let i = 1; i < existing.length; i++) {
    const k = String(existing[i][0] || '');
    if (k) {
      rowMap[k] = i + 1;
      prevReflectionHash[k] = String(existing[i][17] || '') + '|' + String(existing[i][18] || '') + '|' + String(existing[i][19] || '');
    }
  }

  weeks.forEach(function (w) {
    const hasActivity = Boolean(
      (w.partsDone && (w.partsDone.quiz || w.partsDone.lab || w.partsDone.reflection)) ||
      w.quiz || w.lab || w.reflection
    );
    if (!hasActivity) return;

    const key = student.studentId + '_W' + w.week;
    const quiz = w.quiz || null;
    const lab = w.lab || null;
    const refl = w.reflection || null;
    const rowData = [
      key,
      student.studentId,
      student.name,
      student.section,
      'W' + w.week,
      w.title || '',
      w.status || '',
      w.partsDone && w.partsDone.quiz ? 'YES' : 'NO',
      quiz ? (quiz.score + '/' + quiz.total) : '',
      quiz && quiz.attemptNo ? quiz.attemptNo : '',
      quiz && Array.isArray(quiz.questionIds) ? quiz.questionIds.join(';') : '',
      w.partsDone && w.partsDone.lab ? 'YES' : 'NO',
      lab ? (lab.score + '/' + (lab.maxScore || 6)) : '',
      (lab && lab.artifact) || '',
      lab && lab.artifactData ? JSON.stringify(lab.artifactData) : '',
      w.partsDone && w.partsDone.reflection ? 'YES' : 'NO',
      refl ? refl.confidence : '',
      refl ? refl.achieved : '',
      refl ? refl.evidence : '',
      refl ? refl.uncertainty : '',
      ts,
    ];

    if (rowMap[key]) {
      sh.getRange(rowMap[key], 1, 1, rowData.length).setValues([rowData]);
    } else {
      sh.appendRow(rowData);
    }

    // Append Exit Ticket feed when reflection text is new/updated
    if (refl && refl.completed) {
      const nextSig = String(refl.achieved || '') + '|' + String(refl.evidence || '') + '|' + String(refl.uncertainty || '');
      if (prevReflectionHash[key] !== nextSig) {
        exitSh.appendRow([
          ts, student.studentId, student.name, student.section, 'W' + w.week,
          refl.confidence || '', refl.achieved || '', refl.evidence || '', refl.uncertainty || ''
        ]);
      }
    }
  });
}

function appendAudit_(action, studentId, status, detail) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHEET_NAMES.audit);
    if (sh) sh.appendRow([nowIso_(), action, studentId, status, detail]);
  } catch (_) {}
}

function normalizeId_(v) {
  return String(v == null ? '' : v).replace(/\s+/g, '').trim();
}

function getServerSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('CSAI2401_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('CSAI2401_SECRET', secret);
  }
  return secret;
}

function sha256Hex_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}

function hashPin_(studentId, pin) {
  return sha256Hex_(getServerSecret_() + '|pin|' + studentId + '|' + pin);
}

function issueToken_(studentId) {
  const dayBucket = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const sig = sha256Hex_(getServerSecret_() + '|tok|' + studentId + '|' + dayBucket);
  return dayBucket + '.' + sig;
}

function verifyToken_(studentId, token) {
  if (!studentId || !token || token.indexOf('.') < 0) return false;
  const parts = String(token).split('.');
  const dayBucket = parts[0];
  const sig = parts[1];
  // Allow tokens issued today or yesterday (for midnight rollover)
  const now = new Date();
  const today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd');
  const yesterday = Utilities.formatDate(new Date(now.getTime() - 86400000), TZ, 'yyyy-MM-dd');
  if (dayBucket !== today && dayBucket !== yesterday) return false;
  const expected = sha256Hex_(getServerSecret_() + '|tok|' + studentId + '|' + dayBucket);
  return sig === expected;
}

function nowIso_() {
  return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
