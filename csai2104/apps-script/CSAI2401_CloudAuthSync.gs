/**
 * CSAI2401 — Cloud Auth, Progress Sync & Teacher Dashboard (Google Apps Script Web App)
 * Version: 1.1.0
 *
 * คุณสมบัติ:
 * 1) ตรวจสอบรายชื่อนักศึกษาจากแท็บ private "Roster" ใน Google Sheets (ไม่มี PII บน GitHub)
 * 2) รองรับ PIN 4–6 หลัก (เข้าครั้งแรกตั้ง PIN ส่วนตัว เก็บเฉพาะ SHA-256 salted hash)
 * 3) บันทึกความคืบหน้าครบ 3 ส่วน (Quiz 5/10 + Lab & Artifact + Reflection 3 ประโยค)
 *    ลงชีต Progress_State, Weekly_Summary, Exit_Tickets, Class_Matrix และ Audit_Log
 * 4) แท็บ Class_Matrix (24 คน × W1–W15) อัปเดตอัตโนมัติพร้อมสีสถานะ
 * 5) รองรับหน้า Teacher Dashboard (teacher.html) ป้องกันด้วย Teacher Passcode แบบ fail-closed
 *
 * การตั้งรหัสผ่านอาจารย์ (เลือกวิธีใดวิธีหนึ่ง):
 * - วิธีที่ 1 (แนะนำ): ไปที่ Project Settings (เฟืองด้านซ้าย) → Script Properties → Add script property
 *   Property: TEACHER_PASSCODE | Value: รหัสผ่านที่อาจารย์ตั้งเอง (อย่างน้อย 6 ตัวอักษร)
 * - วิธีที่ 2: แก้ข้อความในฟังก์ชัน setupTeacherPasscode() ด้านล่าง แล้วเลือกฟังก์ชันนั้นกด Run หนึ่งครั้ง
 */

const APP_COURSE = 'CSAI2401';
const APP_VERSION = '1.1.0';
const TZ = 'Asia/Bangkok';
const REQUIRE_PIN = true;

const SHEET_NAMES = {
  roster: 'Roster',
  matrix: 'Class_Matrix',
  progress: 'Progress_State',
  weekly: 'Weekly_Summary',
  exitTickets: 'Exit_Tickets',
  audit: 'Audit_Log',
};

const MATRIX_HEADERS = [
  'studentId', 'studentName', 'section', 'passedWeeks', 'passedParts',
  'W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10', 'W11', 'W12', 'W13', 'W14', 'W15',
  'lastUpdated'
];

const SHEET_HEADERS = {
  Roster: ['studentId', 'studentName', 'section', 'pinHash', 'status', 'lastLoginAt'],
  Class_Matrix: MATRIX_HEADERS,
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
  getServerSecret_();
  rebuildClassMatrix_();
  return { ok: true, message: 'CSAI2401 sheets initialized (v' + APP_VERSION + ')', sheets: Object.keys(SHEET_HEADERS) };
}

/**
 * เรียกใช้จากเมนู Apps Script Editor เพื่อตั้งรหัสผ่านอาจารย์ (กรณีไม่ใช้ Script Properties)
 * แก้คำว่า 'CHANGE_ME_STRONG_PASS' เป็นรหัสผ่านของอาจารย์แล้วกด Run หนึ่งครั้ง จากนั้นลบข้อความเดิมออกได้
 */
function setupTeacherPasscode() {
  const rawPass = 'CHANGE_ME_STRONG_PASS';
  if (!rawPass || rawPass === 'CHANGE_ME_STRONG_PASS' || rawPass.length < 6) {
    throw new Error('กรุณาแก้ rawPass เป็นรหัสผ่านอาจารย์อย่างน้อย 6 ตัวอักษรก่อนกด Run (หรือตั้งค่า TEACHER_PASSCODE ใน Project Settings → Script Properties)');
  }
  const props = PropertiesService.getScriptProperties();
  props.setProperty('CSAI2401_TEACHER_PASS_HASH', hashTeacherPass_(rawPass));
  Logger.log('Teacher passcode hash saved successfully.');
  return { ok: true };
}

function rebuildClassMatrix() {
  return rebuildClassMatrix_();
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = String(params.action || 'health').toLowerCase();
  try {
    if (action === 'health') {
      const roster = readRosterList_();
      return jsonOut_({
        ok: true,
        course: APP_COURSE,
        version: APP_VERSION,
        requirePin: REQUIRE_PIN,
        rosterCount: roster.length,
        teacherConfigured: isTeacherPassConfigured_(),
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
    if (action === 'teacher_login') return jsonOut_(handleTeacherLogin_(body));
    if (action === 'teacher_dashboard') return jsonOut_(handleTeacherDashboard_(body));
    if (action === 'teacher_reset_pin') return jsonOut_(handleTeacherResetPin_(body));
    if (action === 'teacher_rebuild_matrix') return jsonOut_(handleTeacherRebuildMatrix_(body));
    return jsonOut_({ ok: false, reason: 'unknown-action' });
  } catch (err) {
    return jsonOut_({ ok: false, reason: 'server-error', message: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

// ==================== STUDENT AUTH & SYNC ====================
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
  upsertClassMatrixRow_(student, clientState, completedWeeks, completedParts, ts);
  appendAudit_('sync', studentId, 'ok', 'weeks=' + completedWeeks + '/15 parts=' + completedParts + '/45');

  return {
    ok: true,
    syncedAt: ts,
    completedWeeks: completedWeeks,
    completedParts: completedParts,
  };
}

// ==================== TEACHER DASHBOARD ENDPOINTS ====================
function handleTeacherLogin_(body) {
  if (!isTeacherPassConfigured_()) {
    return { ok: false, reason: 'teacher-passcode-not-configured' };
  }
  const passcode = String(body.passcode || '').trim();
  if (!passcode) return { ok: false, reason: 'passcode-required' };
  if (!verifyTeacherPasscode_(passcode)) {
    appendAudit_('teacher_login', 'TEACHER', 'denied', 'wrong-passcode');
    return { ok: false, reason: 'wrong-teacher-passcode' };
  }
  const token = issueTeacherToken_();
  appendAudit_('teacher_login', 'TEACHER', 'ok', 'authenticated');
  return { ok: true, token: token, serverTime: nowIso_() };
}

function handleTeacherDashboard_(body) {
  if (!verifyTeacherToken_(String(body.token || ''))) {
    return { ok: false, reason: 'teacher-unauthorized' };
  }
  const roster = readRosterList_();
  const progressMap = readAllProgressMap_();
  const students = roster.map(function (r) {
    const p = progressMap[r.studentId] || null;
    const weeks = {};
    let completedWeeks = 0;
    let completedParts = 0;
    for (let n = 1; n <= 15; n++) {
      const rec = extractWeekSummary_(p && p.state, n);
      weeks[n] = rec;
      if (rec.status === 'completed') completedWeeks++;
      if (rec.partsDone.quiz) completedParts++;
      if (rec.partsDone.lab) completedParts++;
      if (rec.partsDone.reflection) completedParts++;
    }
    return {
      studentId: r.studentId,
      name: r.name,
      section: r.section,
      hasPin: Boolean(r.pinHash),
      status: r.status,
      lastLoginAt: r.lastLoginAt,
      updatedAt: p ? p.updatedAt : '',
      completedWeeks: completedWeeks,
      completedParts: completedParts,
      weeks: weeks,
    };
  });

  const recentExitTickets = readRecentExitTickets_(60);
  return {
    ok: true,
    course: APP_COURSE,
    version: APP_VERSION,
    generatedAt: nowIso_(),
    students: students,
    recentExitTickets: recentExitTickets,
  };
}

function handleTeacherResetPin_(body) {
  if (!verifyTeacherToken_(String(body.token || ''))) {
    return { ok: false, reason: 'teacher-unauthorized' };
  }
  const studentId = normalizeId_(body.studentId);
  if (!studentId) return { ok: false, reason: 'student-id-required' };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAMES.roster);
  if (!sh) return { ok: false, reason: 'roster-sheet-missing' };
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (normalizeId_(rows[i][0]) === studentId) {
      sh.getRange(i + 1, 4).setValue('');
      appendAudit_('teacher_reset_pin', studentId, 'ok', 'pin-cleared');
      return { ok: true, studentId: studentId };
    }
  }
  return { ok: false, reason: 'student-not-in-roster' };
}

function handleTeacherRebuildMatrix_(body) {
  if (!verifyTeacherToken_(String(body.token || ''))) {
    return { ok: false, reason: 'teacher-unauthorized' };
  }
  const res = rebuildClassMatrix_();
  appendAudit_('teacher_rebuild_matrix', 'TEACHER', 'ok', 'rows=' + res.rows);
  return res;
}

// ==================== CLASS_MATRIX SHEET BUILDER ====================
function extractWeekSummary_(stateObj, n) {
  const wk = stateObj && stateObj.weeks && stateObj.weeks['w' + n] ? stateObj.weeks['w' + n] : null;
  const parts = wk && wk.parts ? wk.parts : {};
  const legacy = Boolean(wk && wk.source === 'legacy' && wk.completed);
  const qDone = Boolean((parts.quiz && parts.quiz.completed) || legacy);
  const lDone = Boolean((parts.lab && parts.lab.completed) || legacy);
  const rDone = Boolean((parts.reflection && parts.reflection.completed) || legacy);
  const allDone = legacy || (qDone && lDone && rDone);
  const hasAny = qDone || lDone || rDone || Boolean(parts.quiz || parts.lab || parts.reflection);
  return {
    week: n,
    status: allDone ? 'completed' : hasAny ? 'in-progress' : 'not-started',
    partsDone: { quiz: qDone, lab: lDone, reflection: rDone, legacy: legacy },
    quiz: parts.quiz || null,
    lab: parts.lab || null,
    reflection: parts.reflection || null,
  };
}

function formatMatrixCell_(rec) {
  if (rec.status === 'completed') return '✓ Q·L·R';
  if (rec.status === 'not-started') return '—';
  return (rec.partsDone.quiz ? 'Q✓' : 'Q·') + ' ' +
    (rec.partsDone.lab ? 'L✓' : 'L·') + ' ' +
    (rec.partsDone.reflection ? 'R✓' : 'R·');
}

function cellColorForStatus_(st) {
  if (st === 'completed') return '#d1fae5';
  if (st === 'in-progress') return '#fef3c7';
  return '#ffffff';
}

function buildMatrixRow_(student, stateObj, fallbackWeeks, fallbackParts, updatedAt) {
  let doneW = 0;
  let doneP = 0;
  const cells = [];
  const colors = [];
  for (let n = 1; n <= 15; n++) {
    const rec = extractWeekSummary_(stateObj, n);
    if (rec.status === 'completed') doneW++;
    if (rec.partsDone.quiz) doneP++;
    if (rec.partsDone.lab) doneP++;
    if (rec.partsDone.reflection) doneP++;
    cells.push(formatMatrixCell_(rec));
    colors.push(cellColorForStatus_(rec.status));
  }
  const wCount = stateObj ? doneW : Number(fallbackWeeks || 0);
  const pCount = stateObj ? doneP : Number(fallbackParts || 0);
  return {
    values: [student.studentId, student.name, student.section, wCount + '/15', pCount + '/45'].concat(cells).concat([updatedAt || '']),
    weekColors: colors,
  };
}

function rebuildClassMatrix_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAMES.matrix);
  if (!sh) sh = ss.insertSheet(SHEET_NAMES.matrix);

  const roster = readRosterList_().sort(function (a, b) {
    const sCmp = String(a.section || '').localeCompare(String(b.section || ''), 'th', { numeric: true });
    return sCmp !== 0 ? sCmp : String(a.studentId || '').localeCompare(String(b.studentId || ''), 'en', { numeric: true });
  });
  const progressMap = readAllProgressMap_();
  sh.clear();
  sh.getRange(1, 1, 1, MATRIX_HEADERS.length).setValues([MATRIX_HEADERS])
    .setFontWeight('bold').setBackground('#102a43').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.setFrozenColumns(3);

  if (!roster.length) return { ok: true, rows: 0 };

  const allValues = [];
  const allColors = [];
  roster.forEach(function (r) {
    const p = progressMap[r.studentId] || null;
    const built = buildMatrixRow_(r, p ? p.state : null, p ? p.completedWeeks : 0, p ? p.completedParts : 0, p ? p.updatedAt : '');
    allValues.push(built.values);
    allColors.push(['#ffffff', '#ffffff', '#ffffff', '#f0f9ff', '#f0f9ff'].concat(built.weekColors).concat(['#ffffff']));
  });

  const range = sh.getRange(2, 1, allValues.length, MATRIX_HEADERS.length);
  range.setValues(allValues);
  range.setBackgrounds(allColors);
  range.setFontColor('#111827').setFontWeight('normal');
  sh.getRange(2, 4, allValues.length, 17).setHorizontalAlignment('center');
  return { ok: true, rows: allValues.length, updatedAt: nowIso_() };
}

function upsertClassMatrixRow_(student, stateObj, completedWeeks, completedParts, ts) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAMES.matrix);
  if (!sh || sh.getLastRow() <= 1) {
    rebuildClassMatrix_();
    return;
  }
  const built = buildMatrixRow_(student, stateObj, completedWeeks, completedParts, ts);
  const bgRow = ['#ffffff', '#ffffff', '#ffffff', '#f0f9ff', '#f0f9ff'].concat(built.weekColors).concat(['#ffffff']);
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (normalizeId_(rows[i][0]) === student.studentId) {
      const r = sh.getRange(i + 1, 1, 1, built.values.length);
      r.setValues([built.values]);
      r.setBackgrounds([bgRow]);
      return;
    }
  }
  sh.appendRow(built.values);
  const lastRow = sh.getLastRow();
  sh.getRange(lastRow, 1, 1, built.values.length).setBackgrounds([bgRow]);
}

// ==================== DATA READ/WRITE HELPERS ====================
function readRosterList_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAMES.roster);
  const list = [];
  if (!sh) return list;
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    const id = normalizeId_(rows[i][0]);
    if (!id) continue;
    list.push({
      studentId: id,
      name: String(rows[i][1] || '').trim(),
      section: String(rows[i][2] || 'Sec 01').trim() || 'Sec 01',
      pinHash: String(rows[i][3] || '').trim(),
      status: String(rows[i][4] || 'active').trim().toLowerCase(),
      lastLoginAt: String(rows[i][5] || '').trim(),
    });
  }
  return list;
}

function readRosterMap_() {
  const map = {};
  readRosterList_().forEach(function (r) { map[r.studentId] = r; });
  return map;
}

function readAllProgressMap_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAMES.progress);
  const map = {};
  if (!sh) return map;
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    const id = normalizeId_(rows[i][0]);
    if (!id) continue;
    let parsed = null;
    try { parsed = rows[i][6] ? JSON.parse(String(rows[i][6])) : null; } catch (_) {}
    map[id] = {
      completedWeeks: Number(rows[i][3] || 0),
      completedParts: Number(rows[i][4] || 0),
      updatedAt: String(rows[i][5] || ''),
      state: parsed,
    };
  }
  return map;
}

function readProgressState_(studentId) {
  const map = readAllProgressMap_();
  return map[studentId] || null;
}

function readRecentExitTickets_(limit) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAMES.exitTickets);
  if (!sh || sh.getLastRow() <= 1) return [];
  const rows = sh.getDataRange().getValues().slice(1);
  const items = rows.map(function (r) {
    return {
      timestamp: String(r[0] || ''),
      studentId: normalizeId_(r[1]),
      studentName: String(r[2] || ''),
      section: String(r[3] || ''),
      week: String(r[4] || ''),
      confidence: Number(r[5] || 0),
      achieved: String(r[6] || ''),
      evidence: String(r[7] || ''),
      uncertainty: String(r[8] || ''),
    };
  });
  return items.reverse().slice(0, limit || 60);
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

// ==================== SECURITY & CRYPTO HELPERS ====================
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

function hashTeacherPass_(passcode) {
  return sha256Hex_(getServerSecret_() + '|teacher_pass|' + String(passcode));
}

function isTeacherPassConfigured_() {
  const props = PropertiesService.getScriptProperties();
  const plain = String(props.getProperty('TEACHER_PASSCODE') || '').trim();
  const hash = String(props.getProperty('CSAI2401_TEACHER_PASS_HASH') || '').trim();
  return Boolean(plain.length >= 6 || hash.length >= 32);
}

function verifyTeacherPasscode_(candidate) {
  const props = PropertiesService.getScriptProperties();
  const plain = String(props.getProperty('TEACHER_PASSCODE') || '').trim();
  if (plain && plain.length >= 6 && candidate === plain) return true;
  const hash = String(props.getProperty('CSAI2401_TEACHER_PASS_HASH') || '').trim();
  if (hash && hashTeacherPass_(candidate) === hash) return true;
  return false;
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
  const now = new Date();
  const today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd');
  const yesterday = Utilities.formatDate(new Date(now.getTime() - 86400000), TZ, 'yyyy-MM-dd');
  if (dayBucket !== today && dayBucket !== yesterday) return false;
  return sig === sha256Hex_(getServerSecret_() + '|tok|' + studentId + '|' + dayBucket);
}

function issueTeacherToken_() {
  const dayBucket = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const sig = sha256Hex_(getServerSecret_() + '|teacher_tok|' + dayBucket);
  return dayBucket + '.' + sig;
}

function verifyTeacherToken_(token) {
  if (!token || token.indexOf('.') < 0) return false;
  const parts = String(token).split('.');
  const dayBucket = parts[0];
  const sig = parts[1];
  const now = new Date();
  const today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd');
  const yesterday = Utilities.formatDate(new Date(now.getTime() - 86400000), TZ, 'yyyy-MM-dd');
  if (dayBucket !== today && dayBucket !== yesterday) return false;
  return sig === sha256Hex_(getServerSecret_() + '|teacher_tok|' + dayBucket);
}

function nowIso_() {
  return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
