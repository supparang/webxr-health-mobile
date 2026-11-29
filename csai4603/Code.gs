// ไฟล์ Code.gs สำหรับ Google Apps Script (CSAI 4603 Production Auto-Rubric Grader)
// รองรับ LockService, รายชื่อนักศึกษา 29 คน, Anti-Keyword-Stuffing, doGet(ping/loadPlayer/loadRoster) และ doPost
const COURSE_ROSTER = {
  "6711500053": "นางสาวศศิกานต์ แสนบุญศรี",
  "6711500095": "นายภูผา โกนโกสพ",
  "6711500113": "นายภัทริทย์ จงสวัสดิ์",
  "6711500121": "นายนนทวัชร์ สำหรับสุข",
  "6711500442": "นายธีรภัทร ภูเจิ้น",
  "6711501004": "นางสาวณัชรชา ปะเสระกัง",
  "6711501418": "นายชยกร ปิติธนวุฒิ",
  "6711501426": "นายณัฐนนท์ พูนพลับ",
  "6711501723": "นางสาวรฐา วรปัญญพร",
  "6711501962": "นายธนพล แสงนิมิตร",
  "6711502317": "นายภาสวิชญ์ จารนานนท์",
  "6711502341": "นายวินชัย คาลาเฮ โลคูเก้",
  "6711503554": "นายทักษ์ ระยามาศ",
  "6711505492": "นางสาวธนพร อักษรไทย",
  "6711505567": "นายไชยวัฒน์ อักษรสมบัติ",
  "6711506219": "นายปฏิภัทร พรหมวิหาร",
  "6711506920": "นายนันทพงศ์ ชำนิ",
  "6711508314": "นายตันติกร อินทร์กับจันทร์",
  "6711509056": "นายวิศวชิต เฉลยญาณ",
  "6711509064": "นางสาวนัจมีย์ เชิญงาม",
  "6711509072": "นายธนภัทร์ ธัญเกยูร",
  "6711509478": "นายนราวิชญ์ กอแก้ว",
  "6711510252": "นายเจษฎากร บุญสืบวงษ์",
  "6711510534": "นางสาวบูชิตา คุรุสวัสดิ์",
  "6711510880": "นายจีรวัตร วงศ์วิริยกร",
  "6711510997": "นางสาวชวิศา สดวกดี",
  "6711511169": "นายพัทธพล แซ่ตั้ง",
  "6911507280": "นายธันวา สมใยเเย้ม",
  "6911507918": "นายกาญจนพงศ์ อินทรา"
};

const STAGE_KEYWORDS = {
  "WEEK 1": ["dual-use","สองทาง","สังคม","สิทธิมนุษยชน","ความเสี่ยง","ควบคุม","ปลอดภัย"],
  "WEEK 2": ["acm","ieee","public","สาธารณะ","license","gpl","mit","แจ้งเบาะแส","whistleblowing"],
  "WEEK 3": ["iso","27001","nist","govern","ncsa","pdpc","etda","cii","ขอบเขต"],
  "WEEK 4": ["unesco","sdaia","sense","plan","act","sia","alpha","beta","human","unacceptable"],
  "BOSS 1": ["iso","unesco","social scoring","unacceptable","sdaia","sense","human","กฎหมาย","pdpc","ncsa"],
  "WEEK 5": ["uncitral","functional","neutrality","signature","pki","sha-256","timestamp","log"],
  "WEEK 6": ["place of business","fair","model theft","extraction","rate limit","dark pattern","dpa"],
  "WEEK 7": ["มิชอบ","ddos","scope","roe","อนุญาต","penetration","disclosure","หลักฐาน"],
  "WEEK 8": ["controller","processor","sensitive","minimization","privacy by design","72","pdpa","gdpr"],
  "BOSS 2": ["uncitral","guardrail","human","dark pattern","controller","72","gdpr","pdpa","sha-256"],
  "WEEK 9": ["cia","confidentiality","integrity","availability","aes","rsa","sha-256","salt","argon2"],
  "WEEK 10": ["mfa","least privilege","segregation","rbac","abac","nist","สิทธิ์"],
  "WEEK 11": ["default deny","stateful","waf","ngfw","shadowing","ids","ips","false positive"],
  "WEEK 12": ["xfraud","gnn","rat","ดูดเงิน","accessibility","tokenization","pci","hsm","multi-sig"],
  "BOSS 3": ["false positive","availability","waf","rat","liveness","tokenization","hsm","xfraud","multi-sig"],
  "WEEK 13": ["sle","ale","aro","4t","risk acceptance","negligence","sla","availability","credit"],
  "WEEK 14": ["bcp","drp","rto","rpo","3-2-1","immutable","offline","nist","drift","override"],
  "WEEK 15": ["xai","explainable","black-box","contest","โต้แย้ง","bias","alignment","agi","human"],
  "BOSS 4": ["ale","rto","rpo","3-2-1","offline","pdpc","ncsa","xai","override","sla"]
};

const REFLECTION_DEPTH_KEYWORDS = ["จริยธรรม","กฎหมาย","วิชาชีพ","ความรับผิด","รับผิดชอบ","สมดุล","สังคม","ป้องกัน","ผลกระทบ","ประยุกต์","องค์กร","มนุษย์","สิทธิ","ความเสี่ยง","โปร่งใส","ยุติธรรม","ปลอดภัย","ethics","legal","governance","risk","human","responsibility","accountability"];

const STAGE_ORDER_MAP = {
  "WEEK 1": 1,
  "WEEK 2": 2,
  "WEEK 3": 3,
  "WEEK 4": 4,
  "BOSS 1": 5,
  "WEEK 5": 6,
  "WEEK 6": 7,
  "WEEK 7": 8,
  "WEEK 8": 9,
  "BOSS 2": 10,
  "WEEK 9": 11,
  "WEEK 10": 12,
  "WEEK 11": 13,
  "WEEK 12": 14,
  "BOSS 3": 15,
  "WEEK 13": 16,
  "WEEK 14": 17,
  "WEEK 15": 18,
  "BOSS 4": 19
};

function hasMeaningfulText(str) {
  const compact = String(str || "").replace(/\s+/g, "");
  if (!compact.length) return false;
  const seen = {};
  let uniqueCount = 0;
  for (let i = 0; i < compact.length; i++) {
    const ch = compact.charAt(i);
    if (!seen[ch]) {
      seen[ch] = true;
      uniqueCount++;
    }
  }
  return uniqueCount >= Math.min(8, compact.length);
}

function computeNonKeywordProseLength(text, keywords) {
  let stripped = String(text || "").toLowerCase();
  const sortedKws = (keywords || []).slice().sort(function(a, b) { return b.length - a.length; });
  sortedKws.forEach(function(kw) {
    const k = String(kw || "").toLowerCase();
    if (!k) return;
    stripped = stripped.split(k).join(" ");
  });
  return stripped.replace(/[\s.,!?;:()\[\]{}"'\-–—\/\\|@#$%^&*+=<>~_]+/g, "").length;
}

function evaluateSubmissionWithRubric(stageCode, isBoss, labText, refText) {
  const kws = STAGE_KEYWORDS[stageCode] || [];
  const cleanLab = String(labText || "").trim();
  const cleanRef = String(refText || "").trim();
  const labLower = cleanLab.toLowerCase();
  const refLower = cleanRef.toLowerCase();

  const labMeaningful = hasMeaningfulText(cleanLab);
  const refMeaningful = hasMeaningfulText(cleanRef);

  const labMatched = kws.filter(function(k) { return labLower.indexOf(k) !== -1; });
  const refStageMatched = kws.filter(function(k) { return refLower.indexOf(k) !== -1; });
  const refDepthMatched = REFLECTION_DEPTH_KEYWORDS.filter(function(k) { return refLower.indexOf(k) !== -1; });

  const labProseLen = computeNonKeywordProseLength(cleanLab, labMatched);
  const refProseLen = computeNonKeywordProseLength(cleanRef, refStageMatched.concat(refDepthMatched));

  const allMatchedMap = {};
  labMatched.concat(refStageMatched).forEach(function(k) { allMatchedMap[k] = true; });
  const allMatched = Object.keys(allMatchedMap);

  let labLevel = 0;
  let labStuffing = false;
  if (cleanLab.length > 0) {
    labLevel = 1;
    if (labMeaningful && cleanLab.length >= 90 && labMatched.length >= 3) labLevel = 4;
    else if (labMeaningful && cleanLab.length >= 60 && labMatched.length >= 2) labLevel = 3;
    else if (labMeaningful && cleanLab.length >= 30 && labMatched.length >= 1) labLevel = 2;
    if (labLevel >= 3 && labProseLen < 35) {
      labLevel = 2;
      labStuffing = true;
    }
  }

  let refLevel = 0;
  let refStuffing = false;
  if (cleanRef.length > 0) {
    refLevel = 1;
    if (refMeaningful && cleanRef.length >= 80 && (refStageMatched.length >= 2 || (refStageMatched.length >= 1 && refDepthMatched.length >= 2))) refLevel = 4;
    else if (refMeaningful && cleanRef.length >= 50 && (refStageMatched.length >= 1 || refDepthMatched.length >= 1)) refLevel = 3;
    else if (refMeaningful && cleanRef.length >= 25) refLevel = 2;
    if (refLevel >= 3 && refProseLen < 30) {
      refLevel = 2;
      refStuffing = true;
    }
  }

  const labMax = isBoss ? 150 : 60;
  const refMax = isBoss ? 100 : 40;
  return {
    labLevel: labLevel,
    refLevel: refLevel,
    labScore: labLevel === 0 ? 0 : Math.round(labMax * (labLevel / 4)),
    refScore: refLevel === 0 ? 0 : Math.round(refMax * (refLevel / 4)),
    labMax: labMax,
    refMax: refMax,
    reviewFlag: (labStuffing || refStuffing) ? "REVIEW_SHORT_PROSE" : "OK",
    matchedKeywords: allMatched.join(", ")
  };
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || "ping";

    if (action === "ping") {
      return jsonResponse({
        status: "ok",
        message: "CSAI 4603 Production Auto-Rubric Grader Connected",
        stages: Object.keys(STAGE_KEYWORDS).length,
        rosterCount: Object.keys(COURSE_ROSTER).length
      });
    }

    if (action === "loadRoster") {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const pSheet = ss.getSheetByName("Players");
      const progressMap = {};
      if (pSheet && pSheet.getLastRow() > 1) {
        const pRows = pSheet.getDataRange().getValues();
        for (let i = 1; i < pRows.length; i++) {
          const sid = String(pRows[i][1] || "").trim();
          if (!sid) continue;
          progressMap[sid] = {
            studentId: sid,
            studentName: String(pRows[i][2] || COURSE_ROSTER[sid] || ""),
            unlockedStage: Number(pRows[i][3] || 1),
            submittedCount: Number(pRows[i][4] || 0),
            totalScore: Number(pRows[i][5] || 0),
            lastStageCode: String(pRows[i][6] || ""),
            updatedAt: pRows[i][0] ? new Date(pRows[i][0]).toLocaleString("th-TH") : ""
          };
        }
      }
      return jsonResponse({ status: "success", rosterProgress: progressMap });
    }

    if (action === "loadDashboard") {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const pSheet = ss.getSheetByName("Players");
      const sSheet = ss.getSheetByName("Submissions");
      const prSheet = ss.getSheetByName("StageProgress");

      const students = {};
      Object.keys(COURSE_ROSTER).forEach(function(sid) {
        students[sid] = {
          studentId: sid,
          studentName: COURSE_ROSTER[sid],
          unlockedStage: 1,
          submittedCount: 0,
          inProgressCount: 0,
          totalScore: 0,
          lastStageCode: "",
          updatedAt: "",
          stages: {}
        };
      });

      if (pSheet && pSheet.getLastRow() > 1) {
        const pRows = pSheet.getDataRange().getValues();
        for (let i = 1; i < pRows.length; i++) {
          const sid = String(pRows[i][1] || "").trim();
          if (!sid || !students[sid]) continue;
          students[sid].unlockedStage = Math.max(students[sid].unlockedStage, Number(pRows[i][3] || 1));
          students[sid].lastStageCode = String(pRows[i][6] || "");
          if (pRows[i][0]) students[sid].updatedAt = new Date(pRows[i][0]).toLocaleString("th-TH");
        }
      }

      // 1) โหลดสถานะความคืบหน้ากลางทาง (Q / L / R) จากชีต StageProgress ก่อน
      if (prSheet && prSheet.getLastRow() > 1) {
        const prRows = prSheet.getDataRange().getValues();
        for (let i = 1; i < prRows.length; i++) {
          const sid = String(prRows[i][1] || "").trim();
          if (!sid || !students[sid]) continue;
          const stageCode = String(prRows[i][3] || "").trim();
          const stageOrder = STAGE_ORDER_MAP[stageCode];
          if (!stageOrder) continue;
          const isBoss = stageCode.indexOf("BOSS") === 0;
          const phaseStatus = String(prRows[i][4] || "QUIZ_DONE").trim();
          const quizDone = String(prRows[i][5]).toLowerCase() === "true" || prRows[i][5] === true;
          const labDone = String(prRows[i][6]).toLowerCase() === "true" || prRows[i][6] === true;
          const refDone = String(prRows[i][7]).toLowerCase() === "true" || prRows[i][7] === true;
          const tsText = prRows[i][0] ? new Date(prRows[i][0]).toLocaleString("th-TH") : "";
          students[sid].stages[stageOrder] = {
            stageOrder: stageOrder,
            stageCode: stageCode,
            status: phaseStatus,
            quizDone: quizDone,
            labDone: labDone,
            refDone: refDone,
            quizScore: Number(prRows[i][8] || 0),
            quizMax: isBoss ? 250 : 100,
            labScore: Number(prRows[i][9] || 0),
            labMax: isBoss ? 150 : 60,
            labLevel: Number(String(prRows[i][10] || "0").replace(/[^0-9]/g, "")) || 0,
            refScore: 0,
            refMax: isBoss ? 100 : 40,
            refLevel: 0,
            totalStageScore: Number(prRows[i][8] || 0) + Number(prRows[i][9] || 0),
            maxStageScore: isBoss ? 500 : 200,
            reviewFlag: "IN_PROGRESS",
            matchedKeywords: [],
            labText: String(prRows[i][11] || ""),
            refText: String(prRows[i][12] || ""),
            timestamp: tsText
          };
          if (!students[sid].lastStageCode) students[sid].lastStageCode = stageCode;
          if (tsText) students[sid].updatedAt = tsText;
        }
      }

      // 2) ทับด้วยข้อมูลการส่งงานฉบับสมบูรณ์ (COMPLETE) จากชีต Submissions
      if (sSheet && sSheet.getLastRow() > 1) {
        const sRows = sSheet.getDataRange().getValues();
        for (let i = 1; i < sRows.length; i++) {
          const sid = String(sRows[i][1] || "").trim();
          if (!sid || !students[sid]) continue;
          const stageCode = String(sRows[i][3] || "");
          const stageOrder = STAGE_ORDER_MAP[stageCode];
          if (!stageOrder) continue;
          const isBoss = stageCode.indexOf("BOSS") === 0;
          const labLevel = Number(String(sRows[i][6] || "1").replace(/[^0-9]/g, "")) || 1;
          const refLevel = Number(String(sRows[i][8] || "1").replace(/[^0-9]/g, "")) || 1;
          const kwStr = String(sRows[i][11] || "");
          const tsText = sRows[i][0] ? new Date(sRows[i][0]).toLocaleString("th-TH") : "";
          students[sid].stages[stageOrder] = {
            stageOrder: stageOrder,
            stageCode: stageCode,
            status: "COMPLETE",
            quizDone: true,
            labDone: true,
            refDone: true,
            quizScore: Number(sRows[i][4] || 0),
            quizMax: isBoss ? 250 : 100,
            labScore: Number(sRows[i][5] || 0),
            labMax: isBoss ? 150 : 60,
            labLevel: labLevel,
            refScore: Number(sRows[i][7] || 0),
            refMax: isBoss ? 100 : 40,
            refLevel: refLevel,
            totalStageScore: Number(sRows[i][9] || 0),
            maxStageScore: isBoss ? 500 : 200,
            reviewFlag: String(sRows[i][10] || "OK"),
            matchedKeywords: kwStr ? kwStr.split(",").map(function(x) { return x.trim(); }).filter(Boolean) : [],
            labText: String(sRows[i][12] || ""),
            refText: String(sRows[i][13] || ""),
            timestamp: tsText
          };
          students[sid].lastStageCode = stageCode;
          if (tsText) students[sid].updatedAt = tsText;
        }
      }

      // คำนวณยอดรวม (เฉพาะด่านที่ COMPLETE) และจำนวนด่านที่ค้างกลางทาง (inProgressCount)
      Object.keys(students).forEach(function(sid) {
        const stObj = students[sid];
        const stageKeys = Object.keys(stObj.stages);
        let sum = 0;
        let completedCount = 0;
        let inProgCount = 0;
        let maxClearedOrder = 0;
        stageKeys.forEach(function(k) {
          const rec = stObj.stages[k];
          if (rec.status === "COMPLETE") {
            completedCount++;
            sum += Number(rec.totalStageScore || 0);
            maxClearedOrder = Math.max(maxClearedOrder, Number(k));
          } else {
            inProgCount++;
          }
        });
        stObj.submittedCount = completedCount;
        stObj.inProgressCount = inProgCount;
        stObj.totalScore = sum;
        stObj.unlockedStage = Math.max(stObj.unlockedStage, Math.min(20, maxClearedOrder + 1));
      });

      return jsonResponse({
        status: "success",
        generatedAt: new Date().toLocaleString("th-TH"),
        stages: STAGE_CODES,
        students: students
      });
    }

    if (action === "loadPlayer") {
      const studentId = String(params.studentId || params.playerName || "").trim();
      if (!studentId) {
        return jsonResponse({ status: "error", message: "Missing studentId" });
      }
      if (!COURSE_ROSTER[studentId]) {
        return jsonResponse({ status: "error", message: "Student ID not in CSAI 4603 roster: " + studentId });
      }

      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const pSheet = ss.getSheetByName("Players");
      const sSheet = ss.getSheetByName("Submissions");

      let unlockedStage = 1;
      let totalScore = 0;
      let found = false;

      if (pSheet && pSheet.getLastRow() > 1) {
        const pRows = pSheet.getDataRange().getValues();
        for (let i = 1; i < pRows.length; i++) {
          if (String(pRows[i][1] || "").trim() === studentId) {
            found = true;
            unlockedStage = Math.max(unlockedStage, Number(pRows[i][3] || 1));
            totalScore = Number(pRows[i][5] || 0);
          }
        }
      }

      const submissions = {};
      if (sSheet && sSheet.getLastRow() > 1) {
        const sRows = sSheet.getDataRange().getValues();
        for (let i = 1; i < sRows.length; i++) {
          if (String(sRows[i][1] || "").trim() === studentId) {
            found = true;
            const stageCode = String(sRows[i][3] || "");
            const stageOrder = STAGE_ORDER_MAP[stageCode];
            if (!stageOrder) continue;
            const isBoss = stageCode.indexOf("BOSS") === 0;
            const labLevel = Number(String(sRows[i][6] || "1").replace(/[^0-9]/g, "")) || 1;
            const refLevel = Number(String(sRows[i][8] || "1").replace(/[^0-9]/g, "")) || 1;
            const kwStr = String(sRows[i][11] || "");
            submissions[stageOrder] = {
              stageOrder: stageOrder,
              stageCode: stageCode,
              quizScore: Number(sRows[i][4] || 0),
              labScore: Number(sRows[i][5] || 0),
              labMax: isBoss ? 150 : 60,
              labLevel: labLevel,
              refScore: Number(sRows[i][7] || 0),
              refMax: isBoss ? 100 : 40,
              refLevel: refLevel,
              totalStageScore: Number(sRows[i][9] || 0),
              maxStageScore: isBoss ? 500 : 200,
              reviewFlag: String(sRows[i][10] || "OK"),
              matchedKeywords: kwStr ? kwStr.split(",").map(function(x) { return x.trim(); }).filter(Boolean) : [],
              labText: String(sRows[i][12] || ""),
              refText: String(sRows[i][13] || ""),
              timestamp: sRows[i][0] ? new Date(sRows[i][0]).toLocaleString("th-TH") : ""
            };
          }
        }
      }

      if (!found) {
        return jsonResponse({ status: "not_found", studentId: studentId, studentName: COURSE_ROSTER[studentId] });
      }
      return jsonResponse({
        status: "success",
        studentId: studentId,
        studentName: COURSE_ROSTER[studentId],
        unlockedStage: unlockedStage,
        totalScore: totalScore,
        submissions: submissions
      });
    }

    return jsonResponse({ status: "error", message: "Unknown action: " + action });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.toString() });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const data = JSON.parse(e.postData.contents);
    const studentId = String(data.studentId || "").trim();
    if (!studentId || !COURSE_ROSTER[studentId]) {
      return jsonResponse({ status: "error", message: "Invalid or unregistered Student ID: " + studentId });
    }
    const officialName = COURSE_ROSTER[studentId];

    const stageCode = String(data.stageCode || "").trim();
    const stageOrder = STAGE_ORDER_MAP[stageCode];
    if (!stageOrder) {
      return jsonResponse({ status: "error", message: "Unknown stageCode: " + stageCode });
    }

    const isBoss = stageCode.indexOf("BOSS") === 0;
    const quizMax = isBoss ? 250 : 100;
    const quizScore = Math.max(0, Math.min(quizMax, Math.round(Number(data.quizScore || 0))));
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // โหมดบันทึกความคืบหน้าระหว่างทางแยก 3 ส่วน (QUIZ_DONE -> LAB_DONE -> COMPLETE)
    if (String(data.action || "") === "checkpoint") {
      const cp = String(data.checkpoint || "QUIZ_DONE").toUpperCase();
      if (cp !== "QUIZ_DONE" && cp !== "LAB_DONE") {
        return jsonResponse({ status: "error", message: "Unknown checkpoint: " + cp });
      }
      const labText = String(data.labOutput || "");
      const partialGrade = cp === "LAB_DONE"
        ? evaluateSubmissionWithRubric(stageCode, isBoss, labText, "")
        : { labScore: 0, labLevel: 0 };

      upsertStageProgressRow(ss, {
        studentId: studentId,
        officialName: officialName,
        stageCode: stageCode,
        phaseStatus: cp,
        quizDone: true,
        labDone: cp === "LAB_DONE",
        refDone: false,
        quizScore: quizScore,
        labScore: partialGrade.labScore,
        labLevel: partialGrade.labLevel,
        labText: labText,
        refText: ""
      });

      const marker = cp === "LAB_DONE" ? "Q✓ L✓" : "Q✓";
      upsertMatrixSheetRow(ss, studentId, officialName, stageOrder, marker, true);

      return jsonResponse({
        status: "success",
        mode: "checkpoint",
        checkpoint: cp,
        studentId: studentId,
        stageCode: stageCode
      });
    }

    const pSheet = ss.getSheetByName("Players") || ss.insertSheet("Players");
    const sSheet = ss.getSheetByName("Submissions") || ss.insertSheet("Submissions");

    if (pSheet.getLastRow() === 0) {
      pSheet.appendRow(PLAYERS_HEADERS);
    }
    if (sSheet.getLastRow() === 0) {
      sSheet.appendRow(SUBMISSIONS_HEADERS);
    }

    const grade = evaluateSubmissionWithRubric(
      stageCode, isBoss, data.labOutput || "", data.reflectionText || ""
    );
    const totalStageScore = quizScore + grade.labScore + grade.refScore;

    sSheet.appendRow([
      new Date(), studentId, officialName, stageCode, quizScore,
      grade.labScore, "Level " + grade.labLevel,
      grade.refScore, "Level " + grade.refLevel,
      totalStageScore, grade.reviewFlag, grade.matchedKeywords,
      data.labOutput || "", data.reflectionText || ""
    ]);

    // Upsert player summary row in Players sheet (protected by ScriptLock)
    const pRows = pSheet.getDataRange().getValues();
    let existingRowIdx = -1;
    for (let i = 1; i < pRows.length; i++) {
      if (String(pRows[i][1] || "").trim() === studentId) {
        existingRowIdx = i + 1;
        break;
      }
    }
    const unlockedStage = Math.max(1, Math.min(20, Number(data.unlockedStage || 1)));
    const submittedCount = Math.max(0, Math.min(19, Number(data.submittedCount || 0)));
    const totalScore = Math.max(0, Math.min(5000, Number(data.totalScore || 0)));
    const summaryRow = [new Date(), studentId, officialName, unlockedStage, submittedCount, totalScore, stageCode];
    if (existingRowIdx > 0) {
      pSheet.getRange(existingRowIdx, 1, 1, summaryRow.length).setValues([summaryRow]);
    } else {
      pSheet.appendRow(summaryRow);
    }

    // อัปเดต StageProgress เป็น COMPLETE (ครบ Q✓ L✓ R✓)
    upsertStageProgressRow(ss, {
      studentId: studentId,
      officialName: officialName,
      stageCode: stageCode,
      phaseStatus: "COMPLETE",
      quizDone: true,
      labDone: true,
      refDone: true,
      quizScore: quizScore,
      labScore: grade.labScore,
      labLevel: grade.labLevel,
      labText: data.labOutput || "",
      refText: data.reflectionText || ""
    });

    // อัปเดตตาราง Matrix (29 คน × 19 ด่าน) ด้วยคะแนนรวมตัวเลข
    upsertMatrixSheetRow(ss, studentId, officialName, stageOrder, totalStageScore, false);

    return jsonResponse({
      status: "success",
      studentId: studentId,
      studentName: officialName,
      grade: grade,
      totalStageScore: totalStageScore
    });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.toString() });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

const STAGE_CODES = [
  "WEEK 1", "WEEK 2", "WEEK 3", "WEEK 4", "BOSS 1",
  "WEEK 5", "WEEK 6", "WEEK 7", "WEEK 8", "BOSS 2",
  "WEEK 9", "WEEK 10", "WEEK 11", "WEEK 12", "BOSS 3",
  "WEEK 13", "WEEK 14", "WEEK 15", "BOSS 4"
];

const PLAYERS_HEADERS = [
  "UpdatedAt", "StudentID", "StudentName", "UnlockedStage", "SubmittedCount", "TotalScore", "LastStageCode"
];

const SUBMISSIONS_HEADERS = [
  "Timestamp", "StudentID", "StudentName", "StageCode", "QuizScore",
  "LabScore", "LabLevel", "RefScore", "RefLevel",
  "TotalStageScore", "ReviewFlag", "MatchedKeywords", "LabText", "ReflectionText"
];

const PROGRESS_HEADERS = [
  "UpdatedAt", "StudentID", "StudentName", "StageCode", "PhaseStatus",
  "QuizDone", "LabDone", "RefDone", "QuizScore", "LabScore", "LabLevel", "LabDraft", "RefDraft"
];

const MATRIX_HEADERS = ["StudentID", "StudentName", "SubmittedCount", "TotalScore"].concat(STAGE_CODES);

function phaseRank(status) {
  if (status === "COMPLETE") return 3;
  if (status === "LAB_DONE") return 2;
  if (status === "QUIZ_DONE") return 1;
  return 0;
}

function upsertStageProgressRow(ss, rec) {
  const prSheet = ss.getSheetByName("StageProgress") || ss.insertSheet("StageProgress");
  if (prSheet.getLastRow() === 0) {
    prSheet.appendRow(PROGRESS_HEADERS);
    prSheet.setFrozenRows(1);
    prSheet.getRange(1, 1, 1, PROGRESS_HEADERS.length).setFontWeight("bold");
  }

  const rows = prSheet.getDataRange().getValues();
  let existingIdx = -1;
  let existingRow = null;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][1] || "").trim() === rec.studentId && String(rows[i][3] || "").trim() === rec.stageCode) {
      existingIdx = i + 1;
      existingRow = rows[i];
      break;
    }
  }

  // ไม่ลดระดับสถานะ (เช่น ถ้าเคย COMPLETE แล้วมาเล่นซ้ำ Quiz จะยังคงสถานะ COMPLETE ไว้)
  let finalStatus = rec.phaseStatus;
  let quizDone = Boolean(rec.quizDone);
  let labDone = Boolean(rec.labDone);
  let refDone = Boolean(rec.refDone);
  let finalQuizScore = Number(rec.quizScore || 0);
  let finalLabScore = Number(rec.labScore || 0);
  let finalLabLevel = Number(rec.labLevel || 0);
  let finalLabText = String(rec.labText || "");
  let finalRefText = String(rec.refText || "");

  if (existingRow) {
    const prevStatus = String(existingRow[4] || "");
    if (phaseRank(prevStatus) > phaseRank(finalStatus)) {
      finalStatus = prevStatus;
      quizDone = true;
      labDone = phaseRank(prevStatus) >= 2;
      refDone = phaseRank(prevStatus) >= 3;
      finalQuizScore = Math.max(finalQuizScore, Number(existingRow[8] || 0));
      if (!finalLabText) finalLabText = String(existingRow[11] || "");
      if (!finalRefText) finalRefText = String(existingRow[12] || "");
      if (!finalLabScore) finalLabScore = Number(existingRow[9] || 0);
      if (!finalLabLevel) finalLabLevel = Number(String(existingRow[10] || "0").replace(/[^0-9]/g, "")) || 0;
    }
  }

  const rowValues = [
    new Date(), rec.studentId, rec.officialName, rec.stageCode, finalStatus,
    quizDone, labDone, refDone, finalQuizScore, finalLabScore,
    finalLabLevel > 0 ? ("Level " + finalLabLevel) : "",
    finalLabText, finalRefText
  ];

  if (existingIdx > 0) {
    prSheet.getRange(existingIdx, 1, 1, PROGRESS_HEADERS.length).setValues([rowValues]);
  } else {
    prSheet.appendRow(rowValues);
  }
}

function upsertMatrixSheetRow(ss, studentId, officialName, stageOrder, cellValue, isCheckpointOnly) {
  const mSheet = ss.getSheetByName("Matrix") || ss.insertSheet("Matrix");
  if (mSheet.getLastRow() === 0) {
    mSheet.appendRow(MATRIX_HEADERS);
    mSheet.setFrozenRows(1);
    mSheet.getRange(1, 1, 1, MATRIX_HEADERS.length).setFontWeight("bold");
  }

  const mRows = mSheet.getDataRange().getValues();
  let rowIdx = -1;
  let rowData = null;
  for (let i = 1; i < mRows.length; i++) {
    if (String(mRows[i][0] || "").trim() === studentId) {
      rowIdx = i + 1;
      rowData = mRows[i].slice();
      break;
    }
  }

  if (!rowData) {
    rowData = [studentId, officialName, 0, 0];
    for (let k = 0; k < STAGE_CODES.length; k++) rowData.push("");
  } else {
    while (rowData.length < MATRIX_HEADERS.length) rowData.push("");
    rowData[1] = officialName;
  }

  const colIndex = 3 + stageOrder;
  const curVal = rowData[colIndex];
  const alreadyNumericDone = curVal !== "" && curVal !== null && curVal !== undefined && !isNaN(Number(curVal));

  if (isCheckpointOnly) {
    // อัปเดตเครื่องหมาย Q✓ / Q✓ L✓ เฉพาะกรณีที่ด่านนี้ยังไม่เคยส่งครบ (ไม่ทับคะแนนตัวเลขเดิม)
    if (!alreadyNumericDone) {
      if (!(curVal === "Q✓ L✓" && cellValue === "Q✓")) {
        rowData[colIndex] = String(cellValue);
      }
    }
  } else {
    rowData[colIndex] = Number(cellValue || 0);
  }

  let count = 0;
  let sum = 0;
  for (let j = 4; j < MATRIX_HEADERS.length; j++) {
    if (rowData[j] !== "" && rowData[j] !== null && rowData[j] !== undefined && !isNaN(Number(rowData[j]))) {
      count++;
      sum += Number(rowData[j]);
    }
  }
  rowData[2] = count;
  rowData[3] = sum;

  if (rowIdx > 0) {
    mSheet.getRange(rowIdx, 1, 1, MATRIX_HEADERS.length).setValues([rowData]);
  } else {
    mSheet.appendRow(rowData);
  }
}

// ============================================================================
// ฟังก์ชันสำหรับอาจารย์กด Run ครั้งเดียวใน Apps Script เพื่อสร้างครบทั้ง 4 แท็บ:
// Players, Submissions, StageProgress (Q/L/R) และ Matrix (29 คน × 19 ด่าน)
// วิธีใช้: เลือกฟังก์ชัน "setupSheets" ที่แถบด้านบนของ Apps Script แล้วกด ▶ Run (เรียกใช้)
// ============================================================================
function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const pSheet = ss.getSheetByName("Players") || ss.insertSheet("Players");
  const sSheet = ss.getSheetByName("Submissions") || ss.insertSheet("Submissions");
  const prSheet = ss.getSheetByName("StageProgress") || ss.insertSheet("StageProgress");
  const mSheet = ss.getSheetByName("Matrix") || ss.insertSheet("Matrix");

  if (pSheet.getLastRow() === 0) {
    pSheet.appendRow(PLAYERS_HEADERS);
    pSheet.setFrozenRows(1);
    pSheet.getRange(1, 1, 1, PLAYERS_HEADERS.length).setFontWeight("bold");
  }
  if (sSheet.getLastRow() === 0) {
    sSheet.appendRow(SUBMISSIONS_HEADERS);
    sSheet.setFrozenRows(1);
    sSheet.getRange(1, 1, 1, SUBMISSIONS_HEADERS.length).setFontWeight("bold");
  }
  if (prSheet.getLastRow() === 0) {
    prSheet.appendRow(PROGRESS_HEADERS);
    prSheet.setFrozenRows(1);
    prSheet.getRange(1, 1, 1, PROGRESS_HEADERS.length).setFontWeight("bold");
  }
  if (mSheet.getLastRow() === 0) {
    mSheet.appendRow(MATRIX_HEADERS);
    mSheet.setFrozenRows(1);
    mSheet.getRange(1, 1, 1, MATRIX_HEADERS.length).setFontWeight("bold");
  }

  // รวบรวมสถานะกลางทางจาก StageProgress + คะแนนเต็มจาก Submissions เพื่อเติมลง Matrix ย้อนหลัง
  const latestCellBySid = {};
  if (prSheet.getLastRow() > 1) {
    const prRows = prSheet.getDataRange().getValues();
    for (let i = 1; i < prRows.length; i++) {
      const sid = String(prRows[i][1] || "").trim();
      const stageCode = String(prRows[i][3] || "").trim();
      const order = STAGE_ORDER_MAP[stageCode];
      const status = String(prRows[i][4] || "").trim();
      if (!sid || !COURSE_ROSTER[sid] || !order) continue;
      latestCellBySid[sid] = latestCellBySid[sid] || {};
      if (status === "LAB_DONE") latestCellBySid[sid][order] = "Q✓ L✓";
      else if (status === "QUIZ_DONE") latestCellBySid[sid][order] = "Q✓";
    }
  }
  if (sSheet.getLastRow() > 1) {
    const sRows = sSheet.getDataRange().getValues();
    for (let i = 1; i < sRows.length; i++) {
      const sid = String(sRows[i][1] || "").trim();
      const stageCode = String(sRows[i][3] || "").trim();
      const order = STAGE_ORDER_MAP[stageCode];
      if (!sid || !COURSE_ROSTER[sid] || !order) continue;
      latestCellBySid[sid] = latestCellBySid[sid] || {};
      latestCellBySid[sid][order] = Number(sRows[i][9] || 0);
    }
  }

  // เติมรายชื่อนักศึกษาทั้ง 29 คนลงในชีต Players
  const existingPlayerIds = {};
  const pRows = pSheet.getDataRange().getValues();
  for (let i = 1; i < pRows.length; i++) {
    const sid = String(pRows[i][1] || "").trim();
    if (sid) existingPlayerIds[sid] = true;
  }

  let addedPlayers = 0;
  Object.keys(COURSE_ROSTER).forEach(function(sid) {
    if (!existingPlayerIds[sid]) {
      pSheet.appendRow(["", sid, COURSE_ROSTER[sid], 1, 0, 0, ""]);
      addedPlayers++;
    }
  });

  // เติมรายชื่อนักศึกษาทั้ง 29 คนและอัปเดตสถานะ/คะแนนลงในชีต Matrix
  const existingMatrixRowById = {};
  const mRows = mSheet.getDataRange().getValues();
  for (let i = 1; i < mRows.length; i++) {
    const sid = String(mRows[i][0] || "").trim();
    if (sid) existingMatrixRowById[sid] = i + 1;
  }

  let addedMatrix = 0;
  Object.keys(COURSE_ROSTER).forEach(function(sid) {
    const stageMap = latestCellBySid[sid] || {};
    const rowData = [sid, COURSE_ROSTER[sid], 0, 0];
    let count = 0;
    let sum = 0;
    for (let order = 1; order <= STAGE_CODES.length; order++) {
      const v = stageMap[order];
      if (v !== undefined) {
        rowData.push(v);
        if (!isNaN(Number(v))) {
          count++;
          sum += Number(v);
        }
      } else {
        rowData.push("");
      }
    }
    rowData[2] = count;
    rowData[3] = sum;

    if (existingMatrixRowById[sid]) {
      mSheet.getRange(existingMatrixRowById[sid], 1, 1, MATRIX_HEADERS.length).setValues([rowData]);
    } else {
      mSheet.appendRow(rowData);
      addedMatrix++;
    }
  });

  Logger.log("setupSheets เสร็จสมบูรณ์! สร้างครบ 4 แท็บ (Players, Submissions, StageProgress, Matrix) • Players เพิ่ม " + addedPlayers + " คน, Matrix เพิ่ม " + addedMatrix + " คน");
}


