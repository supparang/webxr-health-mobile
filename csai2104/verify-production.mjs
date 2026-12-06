#!/usr/bin/env node
'use strict';

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dir = path.dirname(new URL(import.meta.url).pathname);

const CSAICore = require(path.join(dir, 'core.js'));
const CSAICurriculum = require(path.join(dir, 'curriculum.js'));

function makeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log('CSAI2401 Production Verification Suite\n');

// 1. Curriculum integrity (15 weeks, 10-question quiz bank/week = 150 total, draw 5, pass >= 4)
test('Curriculum validates cleanly with 15 weeks, 150 quiz questions (10/week, draw 5, pass >=4), lab & reflection', () => {
  const v = CSAICurriculum.validate();
  assert.equal(v.ok, true, 'Curriculum errors: ' + v.errors.join('; '));
  assert.equal(CSAICurriculum.weeks.length, 15);
  let totalQuiz = 0;
  for (let n = 1; n <= 15; n++) {
    const w = CSAICurriculum.byWeek[n];
    assert.ok(w, `Missing week ${n}`);
    assert.equal(w.quiz.questions.length, 10, `W${n} must have 10 quiz questions in bank`);
    assert.equal(w.quiz.drawCount, 5, `W${n} drawCount must be 5`);
    assert.equal(w.quiz.passScore, 4, `W${n} passScore must be 4`);
    totalQuiz += w.quiz.questions.length;
    assert.equal(w.scenarios.length, 2, `W${n} needs 2 lab scenarios`);
    assert.ok(w.fields.length >= 3, `W${n} needs >= 3 artifact fields`);
    assert.ok(w.reflection.achievedPrompt && w.reflection.evidencePrompt && w.reflection.uncertaintyPrompt);
  }
  assert.equal(totalQuiz, 150);
  assert.equal(CSAICurriculum.byWeek[10].interactiveTool, 'seeded-random-test');
  assert.equal(CSAICurriculum.byWeek[13].interactiveTool, 'cost-fte-calculator');
});

// 2. Per-student per-attempt randomized quiz behavior
test('Randomized quiz draws 5 independent questions/option orders per student, locks on refresh, avoids repeats on retry, enforces >=4/5', () => {
  const w1 = CSAICurriculum.byWeek[1];
  const qById = Object.fromEntries(w1.quiz.questions.map((q) => [q.id, q]));

  // Simulate 20 independent students
  const signatures = new Set();
  const optionOrders = new Set();
  for (let i = 0; i < 20; i++) {
    const st = makeStorage();
    const res = CSAICore.beginQuiz(1, w1.quiz, st);
    assert.equal(res.ok, true);
    assert.equal(res.attempt.items.length, 5);
    assert.equal(new Set(res.attempt.items.map((x) => x.id)).size, 5, '5 unique questions per draw');
    signatures.add(res.attempt.items.map((x) => x.id).join(','));
    optionOrders.add(res.attempt.items[0].optionOrder.join(','));
  }
  assert.ok(signatures.size >= 12, `Expected independent draws across 20 students, got only ${signatures.size} unique sets`);
  assert.ok(optionOrders.size >= 5, `Expected shuffled option orders, got only ${optionOrders.size} unique orders`);

  // Anti-refresh lock & retry unseen-question prioritization
  const st = makeStorage();
  const a1 = CSAICore.beginQuiz(1, w1.quiz, st);
  const reloaded = CSAICore.beginQuiz(1, w1.quiz, st);
  assert.equal(reloaded.reason, 'resumed');
  assert.equal(reloaded.attempt.attemptId, a1.attempt.attemptId);
  assert.deepEqual(reloaded.attempt.items, a1.attempt.items, 'Page refresh must keep exact same 5 questions & choice order');

  // Score 3/5 -> MUST FAIL (threshold is >= 4/5)
  const ans3of5 = {};
  a1.attempt.items.forEach((it, idx) => {
    const q = qById[it.id];
    ans3of5[it.id] = idx < 3 ? q.correctIndex : (q.correctIndex + 1) % 4;
  });
  const failRes = CSAICore.submitQuiz(1, ans3of5, w1.quiz, st);
  assert.equal(failRes.ok, true);
  assert.equal(failRes.score, 3);
  assert.equal(failRes.total, 5);
  assert.equal(failRes.passed, false, '3/5 must fail when passScore is 4/5');
  assert.equal(CSAICore.partStatus(1, CSAICore.load(st)).quiz, false);

  // Retry (attempt 2): must prioritize the 5 UNSEEN questions from the 10-question bank!
  const a2 = CSAICore.beginQuiz(1, w1.quiz, { reset: true }, st);
  assert.equal(a2.ok, true);
  assert.equal(a2.attempt.attemptNo, 2);
  const set1 = new Set(a1.attempt.items.map((x) => x.id));
  const overlap = a2.attempt.items.filter((x) => set1.has(x.id));
  assert.equal(overlap.length, 0, 'Attempt 2 should draw the 5 unseen questions from the 10-question pool');

  // Score 4/5 -> MUST PASS!
  const ans4of5 = {};
  a2.attempt.items.forEach((it, idx) => {
    const q = qById[it.id];
    ans4of5[it.id] = idx < 4 ? q.correctIndex : (q.correctIndex + 1) % 4;
  });
  const passRes = CSAICore.submitQuiz(1, ans4of5, w1.quiz, st);
  assert.equal(passRes.ok, true);
  assert.equal(passRes.score, 4);
  assert.equal(passRes.passed, true, '4/5 must pass');
  assert.equal(CSAICore.partStatus(1, CSAICore.load(st)).quiz, true);
});

// 3. 3-Part completion gate enforcement
test('Week only unlocks next week after ALL 3 parts (Quiz + Lab Scenario & Artifact + Reflection) pass', () => {
  const st = makeStorage();
  assert.equal(CSAICore.status(1, CSAICore.load(st)), 'available');
  assert.equal(CSAICore.status(2, CSAICore.load(st)), 'locked');

  const w1 = CSAICurriculum.byWeek[1];
  const qById = Object.fromEntries(w1.quiz.questions.map((q) => [q.id, q]));
  const qa = CSAICore.beginQuiz(1, w1.quiz, st);
  const qAns = Object.fromEntries(qa.attempt.items.map((it) => [it.id, qById[it.id].correctIndex]));
  const qr = CSAICore.submitQuiz(1, qAns, w1.quiz, st);
  assert.equal(qr.ok, true);
  assert.equal(qr.passed, true);
  assert.equal(CSAICore.status(2, CSAICore.load(st)), 'locked', 'Quiz alone must not unlock W2');

  // Lab scenario pass (without artifact yet)
  const sc = w1.scenarios[0];
  const b = CSAICore.begin(1, sc.id, st);
  assert.equal(b.ok, true);
  sc.steps.forEach((step, idx) => {
    const best = step.options.find((o) => o.id === step.bestId);
    const sr = CSAICore.submitStep(1, b.challengeId, idx, best.id, best.score, [sc.evidence[0].id], st);
    assert.equal(sr.ok, true);
  });
  const fin = CSAICore.finish(1, b.challengeId, 6, w1.artifact, st);
  assert.equal(fin.ok, true);
  assert.equal(fin.passed, true);
  assert.equal(fin.labCompleted, false, 'Lab must wait for Artifact Canvas');
  assert.equal(CSAICore.status(2, CSAICore.load(st)), 'locked');

  // Artifact Canvas submit
  const artVals = Object.fromEntries(w1.fields.map((f) => [f.id, 'หลักฐานเชิงวิศวกรรมครบถ้วนสำหรับ ' + f.id]));
  const ar = CSAICore.submitArtifact(1, w1.artifact, w1.fields, artVals, st);
  assert.equal(ar.ok, true);
  assert.equal(ar.labCompleted, true);
  assert.equal(CSAICore.status(2, CSAICore.load(st)), 'locked', 'Quiz + Lab without Reflection must not unlock W2');

  // Reflection too short rejected
  const badRefl = CSAICore.submitReflection(1, { achieved: 'ok', evidence: 'ok', uncertainty: 'ok' }, st);
  assert.equal(badRefl.ok, false);
  assert.equal(badRefl.reason, 'reflection-too-short');

  // Reflection valid -> unlocks W2!
  const rr = CSAICore.submitReflection(1, {
    achieved: 'สามารถแยกองค์ประกอบระบบ AI และระบุ Source of Truth ได้ครบถ้วน',
    evidence: 'อ้างอิงจาก System Audit Canvas และหลักฐาน w1s1-e1 ถึง w1s1-e3',
    uncertainty: 'ยังอยากฝึกแยกกรณีความล้มเหลวระหว่าง network timeout กับ retry race เพิ่มเติม',
    confidence: 4,
  }, st);
  assert.equal(rr.ok, true);
  assert.equal(rr.weekCompleted, true);
  assert.equal(CSAICore.status(1, CSAICore.load(st)), 'completed');
  assert.equal(CSAICore.status(2, CSAICore.load(st)), 'available');
});

// 4. Cancel & Resume regression test
test('Cancel and reload-resume work without step-replay-or-out-of-order deadlock', () => {
  const st = makeStorage();
  const sc = CSAICurriculum.byWeek[1].scenarios[0];

  const b1 = CSAICore.begin(1, sc.id, st);
  assert.equal(CSAICore.submitStep(1, b1.challengeId, 0, sc.steps[0].bestId, 2, ['e1'], st).ok, true);
  assert.equal(CSAICore.cancelAttempt(1, st).ok, true);
  const b2 = CSAICore.begin(1, sc.id, st);
  assert.equal(b2.attempt.stepIndex, 0);
  assert.equal(CSAICore.submitStep(1, b2.challengeId, 0, sc.steps[0].bestId, 2, ['e1'], st).ok, true);

  const resumed = CSAICore.begin(1, sc.id, st);
  assert.equal(resumed.reason, 'resumed');
  assert.equal(resumed.attempt.stepIndex, 1);
  assert.equal(CSAICore.submitStep(1, resumed.challengeId, 1, sc.steps[1].bestId, 2, ['e1'], st).ok, true);
  assert.equal(CSAICore.submitStep(1, resumed.challengeId, 2, sc.steps[2].bestId, 2, ['e1'], st).ok, true);
  const fin = CSAICore.finish(1, resumed.challengeId, 6, 'System Audit Canvas', st);
  assert.equal(fin.ok, true);
  assert.equal(fin.passed, true);
});

// 5. Corrupt storage recovery & read-back verification guard
test('Corrupt storage recovers safely and read-back failure prevents false unlock', () => {
  const st = makeStorage();
  st.setItem(CSAICore.KEY, '{corrupt json!!!');
  const recovered = CSAICore.load(st);
  assert.equal(recovered.version, CSAICore.VERSION);
  assert.deepEqual(recovered.weeks, {});

  const brokenStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const w1 = CSAICurriculum.byWeek[1];
  const qAns = Object.fromEntries(w1.quiz.questions.slice(0, 5).map((q) => [q.id, q.correctIndex]));
  const res = CSAICore.submitQuiz(1, qAns, w1.quiz, brokenStorage);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'pending-save');
});

// 6. Complete 15-week walkthrough (45/45 parts + Gates + JSON/CSV Export)
test('Full 15-week walkthrough reaches 15/15 weeks, 45/45 parts, and exports valid JSON & CSV with QuizQuestionIds', () => {
  const st = makeStorage();
  CSAICore.setProfile({ studentId: '6712345678', name: 'ทดสอบ ระบบ', section: 'Sec 01' }, st);

  for (let n = 1; n <= 15; n++) {
    const w = CSAICurriculum.byWeek[n];
    assert.equal(CSAICore.status(n, CSAICore.load(st)), 'available', `W${n} should be available`);
    if (n < 15) {
      assert.equal(CSAICore.status(n + 1, CSAICore.load(st)), 'locked', `W${n + 1} must remain locked before W${n} finishes`);
    }
    // 1. Randomized Quiz (5 of 10, pass >= 4/5)
    const qById = Object.fromEntries(w.quiz.questions.map((q) => [q.id, q]));
    const qa = CSAICore.beginQuiz(n, w.quiz, st);
    assert.equal(qa.attempt.items.length, 5);
    const qAns = Object.fromEntries(qa.attempt.items.map((it) => [it.id, qById[it.id].correctIndex]));
    const qRes = CSAICore.submitQuiz(n, qAns, w.quiz, st);
    assert.equal(qRes.passed, true);
    assert.equal(qRes.total, 5);

    // 2. Lab Scenario + Artifact
    const sc = w.scenarios[n % 2];
    const b = CSAICore.begin(n, sc.id, st);
    sc.steps.forEach((step, idx) => {
      const best = step.options.find((o) => o.id === step.bestId);
      assert.equal(CSAICore.submitStep(n, b.challengeId, idx, best.id, best.score, [sc.evidence[0].id], st).ok, true);
    });
    assert.equal(CSAICore.finish(n, b.challengeId, 6, w.artifact, st).passed, true);
    const artVals = Object.fromEntries(w.fields.map((f) => [f.id, 'หลักฐานครบถ้วนสำหรับสัปดาห์ที่ ' + n + ' (' + f.id + ')']));
    assert.equal(CSAICore.submitArtifact(n, w.artifact, w.fields, artVals, st).labCompleted, true);

    // 3. Reflection
    const rr = CSAICore.submitReflection(n, {
      achieved: 'ทำกิจกรรมและเข้าใจหลักการสัปดาห์ที่ ' + n + ' ได้ครบถ้วน',
      evidence: 'หลักฐานจากการทดสอบและ Artifact Canvas ประจำสัปดาห์ที่ ' + n,
      uncertainty: 'ประเด็นที่ต้องการทบทวนเพิ่มเติมสำหรับสัปดาห์ที่ ' + n + ' และนำไปเชื่อมกับโครงงาน',
      confidence: 5,
    }, st);
    assert.equal(rr.weekCompleted, true);
  }

  const sum = CSAICore.summary(CSAICore.load(st));
  assert.equal(sum.completedWeeks, 15);
  assert.equal(sum.completedParts, 45);

  const report = CSAICore.exportReport(CSAICurriculum, st);
  assert.equal(report.summary.completedWeeks, 15);
  assert.equal(report.summary.completedParts, 45);
  assert.equal(report.weeks[0].quiz.questionIds.length, 5);

  const csv = CSAICore.exportCSV(CSAICurriculum, st);
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  assert.ok(csv.includes('QuizAttemptNo') && csv.includes('QuizQuestionIds'));
  assert.equal(csv.trim().split('\n').length, 16);
});

// 7. Legacy bridge migration including W4
test('Legacy bridge imports W1-W5 + B1 cleanly and unlocks W6', () => {
  const st = makeStorage();
  ['w1', 'w2', 'w3', 'w4', 'w5', 'b1'].forEach((id) => {
    const r = CSAICore.recordLegacy(id, { source: 'legacy', legacyKey: 'csai2104_' + id }, st);
    assert.equal(r.ok, true);
  });
  assert.equal(CSAICore.status(6, CSAICore.load(st)), 'available');
});

// 8. HTML wiring, inline JS syntax, redirects, and manifest audit
test('HTML pages, inline scripts, asset links, redirects, and manifest pass static audit', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'csai2401-manifest.json'), 'utf8'));
  assert.equal(manifest.storageSchema, CSAICore.KEY);
  assert.deepEqual(manifest.weeklyParts, ['quiz', 'lab', 'reflection']);
  assert.equal(manifest.quizPolicy.bankPerWeek, 10);
  assert.equal(manifest.quizPolicy.drawPerAttempt, 5);
  assert.equal(manifest.quizPolicy.passScore, 4);

  for (const page of ['learning-lab.html', 'index.html', 'teacher.html']) {
    const html = fs.readFileSync(path.join(dir, page), 'utf8');
    assert.equal(html.includes('CSABILegacy'), false, `Found CSABILegacy typo in ${page}`);
    if (page === 'learning-lab.html') {
      assert.equal(html.includes('legacy-bridge.js'), false, 'learning-lab.html must not load legacy-bridge.js above student login');
    } else if (html.includes('legacy-bridge.js')) {
      assert.ok(html.includes('legacy-bridge.css'), `${page} should load legacy-bridge.css`);
    }

    for (const m of html.matchAll(/(?:src|href)="\.\/([^"?#]+)"/g)) {
      const asset = path.join(dir, m[1]);
      assert.ok(fs.existsSync(asset), `Missing asset ${m[1]} referenced by ${page}`);
    }

    for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
      new vm.Script(m[1], { filename: page + ' (inline)' });
    }
  }

  const gsPath = path.join(dir, 'apps-script', 'CSAI2401_CloudAuthSync.gs');
  const gsCode = fs.readFileSync(gsPath, 'utf8');
  new vm.Script(gsCode, { filename: 'CSAI2401_CloudAuthSync.gs' });
  for (const token of ['Class_Matrix', 'teacher_login', 'teacher_dashboard', 'teacher_reset_pin', 'teacher_rebuild_matrix', 'TEACHER_PASSCODE']) {
    assert.ok(gsCode.includes(token), `CSAI2401_CloudAuthSync.gs missing ${token}`);
  }

  for (let n = 6; n <= 15; n++) {
    const h = fs.readFileSync(path.join(dir, `w${n}.html`), 'utf8');
    assert.ok(h.includes(`learning-lab.html?week=${n}`), `w${n}.html missing redirect to week ${n}`);
  }
  for (const scriptFile of ['cloud-config.js', 'cloud-sync.js']) {
    new vm.Script(fs.readFileSync(path.join(dir, scriptFile), 'utf8'), { filename: scriptFile });
  }
});

// 9. Per-student storage isolation & cloud merge (shared lab PC safety)
test('Per-student storage isolation keeps Student A and Student B separated and cloud merge preserves completed parts', () => {
  const sharedPc = makeStorage();
  const w1 = CSAICurriculum.byWeek[1];
  const qById = Object.fromEntries(w1.quiz.questions.map((q) => [q.id, q]));

  // Student A logs in and passes W1 Quiz
  CSAICore.setActiveStudent('6800000001');
  assert.equal(CSAICore.storageKey(), 'csai2401_progress_v3::6800000001');
  const qaA = CSAICore.beginQuiz(1, w1.quiz, sharedPc);
  const ansA = Object.fromEntries(qaA.attempt.items.map((it) => [it.id, qById[it.id].correctIndex]));
  assert.equal(CSAICore.submitQuiz(1, ansA, w1.quiz, sharedPc).passed, true);
  assert.equal(CSAICore.partStatus(1, CSAICore.load(sharedPc)).quiz, true);

  // Student B logs in on the SAME shared PC -> must start completely clean!
  CSAICore.setActiveStudent('6800000002');
  assert.equal(CSAICore.storageKey(), 'csai2401_progress_v3::6800000002');
  assert.equal(CSAICore.partStatus(1, CSAICore.load(sharedPc)).quiz, false, 'Student B must NOT see Student A quiz');

  // Merge cloud state into Student B (e.g. from another PC where B passed W1 reflection)
  const cloudState = {
    version: 4,
    profile: { studentId: '6800000002', name: 'Test Student B', section: 'Sec 01' },
    weeks: {
      w1: {
        status: 'in-progress',
        completed: false,
        parts: {
          quiz: null,
          lab: null,
          reflection: { completed: true, achieved: 'cloud achieved text', evidence: 'cloud evidence text', uncertainty: 'cloud uncertainty text', confidence: 4, completedAt: '2026-11-29T00:00:00Z' },
        },
      },
    },
  };
  const m = CSAICore.mergeRemoteState(cloudState, sharedPc);
  assert.equal(m.ok, true);
  assert.equal(CSAICore.partStatus(1, CSAICore.load(sharedPc)).reflection, true);

  // Reset activeStudentId so subsequent default tests stay clean
  CSAICore.setActiveStudent('');
});

console.log(`\nALL ${passed} PRODUCTION CHECKS PASSED ✓`);
