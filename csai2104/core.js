/*
 * CSAI2401 Verified Progression Core (3-Part Weekly Model: Quiz + Lab + Reflection)
 * Backward-compatible with csai2401_progress_v3 and legacy CSAI2104 bridge imports.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CSAICore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KEY = 'csai2401_progress_v3';
  const VERSION = 4;
  const MAX_HISTORY = 200;
  const REQUIRED_PARTS = ['quiz', 'lab', 'reflection'];
  const GATE_WEEKS = [5, 10, 15];
  const PREREQ = {
    1: [],
    2: [1],
    3: [2],
    4: [3],
    5: [1, 2, 3, 4],
    6: [5],
    7: [6],
    8: [7],
    9: [8],
    10: [6, 7, 8, 9],
    11: [10],
    12: [11],
    13: [12],
    14: [13],
    15: [10, 11, 12, 13, 14],
  };

  const now = () => new Date().toISOString();

  function randomId() {
    try {
      if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
        return globalThis.crypto.randomUUID();
      }
      if (globalThis.crypto && globalThis.crypto.getRandomValues) {
        const a = new Uint32Array(4);
        globalThis.crypto.getRandomValues(a);
        return [...a].map((x) => x.toString(16).padStart(8, '0')).join('-');
      }
    } catch (_) {}
    return `local-${Date.now()}-${String(
      typeof performance !== 'undefined' && performance.now ? performance.now() : Math.random()
    ).replace('.', '')}`;
  }

  function storage(s) {
    if (s && typeof s.getItem === 'function' && typeof s.setItem === 'function') return s;
    try {
      return globalThis.localStorage;
    } catch (_) {
      return null;
    }
  }

  function emptyProfile() {
    return { studentId: '', name: '', section: '' };
  }

  function empty() {
    return {
      version: VERSION,
      profile: emptyProfile(),
      weeks: {},
      gates: {},
      attempts: {},
      quizAttempts: {},
      drafts: {},
      history: [],
      updatedAt: null,
    };
  }

  function normalizeParts(weekRec) {
    const existing = weekRec && typeof weekRec.parts === 'object' && weekRec.parts ? weekRec.parts : {};
    const parts = {
      quiz: existing.quiz && typeof existing.quiz === 'object' ? existing.quiz : null,
      lab: existing.lab && typeof existing.lab === 'object' ? existing.lab : null,
      reflection: existing.reflection && typeof existing.reflection === 'object' ? existing.reflection : null,
    };
    // Preserve backward compatibility with v3 completed lab-only records if present
    if (!parts.lab && weekRec && weekRec.status === 'completed' && !weekRec.source) {
      parts.lab = {
        completed: true,
        passed: true,
        score: Number(weekRec.score || 0),
        maxScore: 6,
        artifact: weekRec.artifact || null,
        artifactData: weekRec.artifactData || {},
        evidenceRefs: Array.isArray(weekRec.evidenceRefs) ? weekRec.evidenceRefs : [],
        completedAt: weekRec.completedAt || now(),
      };
    }
    return parts;
  }

  function normalizeWeek(rec) {
    if (!rec || typeof rec !== 'object') return null;
    const parts = normalizeParts(rec);
    const legacyCompleted = rec.source === 'legacy' && rec.completed === true;
    const allPartsDone = Boolean(
      parts.quiz && parts.quiz.completed &&
      parts.lab && parts.lab.completed &&
      parts.reflection && parts.reflection.completed
    );
    const isCompleted = legacyCompleted || allPartsDone;
    return {
      ...rec,
      parts,
      completed: isCompleted,
      status: isCompleted ? 'completed' : 'in-progress',
    };
  }

  function normalize(input) {
    const s = input && typeof input === 'object' ? input : empty();
    const rawWeeks = s.weeks && typeof s.weeks === 'object' ? s.weeks : {};
    const weeks = {};
    Object.keys(rawWeeks).forEach((k) => {
      const w = normalizeWeek(rawWeeks[k]);
      if (w) weeks[k] = w;
    });
    const prof = s.profile && typeof s.profile === 'object' ? s.profile : {};
    return {
      version: VERSION,
      profile: {
        studentId: String(prof.studentId || '').slice(0, 40),
        name: String(prof.name || '').slice(0, 120),
        section: String(prof.section || '').slice(0, 40),
      },
      weeks,
      gates: s.gates && typeof s.gates === 'object' ? s.gates : {},
      attempts: s.attempts && typeof s.attempts === 'object' ? s.attempts : {},
      quizAttempts: s.quizAttempts && typeof s.quizAttempts === 'object' ? s.quizAttempts : {},
      drafts: s.drafts && typeof s.drafts === 'object' ? s.drafts : {},
      history: Array.isArray(s.history) ? s.history.slice(-MAX_HISTORY) : [],
      updatedAt: s.updatedAt || null,
    };
  }

  let activeStudentId = '';

  function currentKey() {
    return activeStudentId ? KEY + '::' + activeStudentId : KEY;
  }

  function setActiveStudent(studentId) {
    activeStudentId = String(studentId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    return activeStudentId;
  }

  function getActiveStudent() {
    return activeStudentId;
  }

  function clone(x) {
    return JSON.parse(JSON.stringify(x));
  }

  function load(s) {
    const st = storage(s);
    if (!st) return empty();
    try {
      const raw = st.getItem(currentKey());
      return raw ? normalize(JSON.parse(raw)) : empty();
    } catch (_) {
      return empty();
    }
  }

  function persist(state, s) {
    const st = storage(s);
    if (!st) return { ok: false, reason: 'storage-unavailable', state };
    const next = normalize(clone(state));
    next.updatedAt = now();
    const k = currentKey();
    try {
      const serialized = JSON.stringify(next);
      st.setItem(k, serialized);
      const raw = st.getItem(k);
      const read = raw ? normalize(JSON.parse(raw)) : null;
      const ok =
        !!read &&
        read.updatedAt === next.updatedAt &&
        JSON.stringify(read) === JSON.stringify(next);
      if (ok && !s && typeof globalThis.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        try {
          globalThis.dispatchEvent(new CustomEvent('csai2401:state-saved', {
            detail: { studentId: activeStudentId, updatedAt: read.updatedAt },
          }));
        } catch (_) {}
      }
      return { ok, reason: ok ? null : 'readback-mismatch', state: read || next };
    } catch (_) {
      return { ok: false, reason: 'storage-write-failed', state: next };
    }
  }

  function pickBetterPart(localPart, remotePart) {
    if (!localPart && !remotePart) return null;
    if (!localPart) return remotePart;
    if (!remotePart) return localPart;
    if (remotePart.completed && !localPart.completed) return remotePart;
    if (localPart.completed && !remotePart.completed) return localPart;
    const lt = String(localPart.updatedAt || localPart.completedAt || '');
    const rt = String(remotePart.updatedAt || remotePart.completedAt || '');
    return rt >= lt ? remotePart : localPart;
  }

  function mergeRemoteState(remoteInput, s) {
    const local = load(s);
    if (!remoteInput || typeof remoteInput !== 'object') {
      return { ok: true, merged: false, state: local };
    }
    const remote = normalize(remoteInput);
    const merged = clone(local);
    merged.profile = {
      studentId: remote.profile.studentId || local.profile.studentId,
      name: remote.profile.name || local.profile.name,
      section: remote.profile.section || local.profile.section,
    };
    const allKeys = new Set(Object.keys(local.weeks).concat(Object.keys(remote.weeks)));
    allKeys.forEach((wk) => {
      const lw = local.weeks[wk];
      const rw = remote.weeks[wk];
      if (!lw) {
        merged.weeks[wk] = rw;
      } else if (!rw) {
        merged.weeks[wk] = lw;
      } else {
        const parts = {
          quiz: pickBetterPart(lw.parts && lw.parts.quiz, rw.parts && rw.parts.quiz),
          lab: pickBetterPart(lw.parts && lw.parts.lab, rw.parts && rw.parts.lab),
          reflection: pickBetterPart(lw.parts && lw.parts.reflection, rw.parts && rw.parts.reflection),
        };
        const base = String(rw.updatedAt || '') >= String(lw.updatedAt || '') ? rw : lw;
        merged.weeks[wk] = normalizeWeek({ ...base, parts });
      }
    });
    merged.gates = { ...local.gates, ...remote.gates };
    const saved = persist(merged, s);
    return { ...saved, merged: true };
  }

  function weekKey(n) {
    return 'w' + Number(n);
  }

  function ensureWeekRecord(state, n) {
    const k = weekKey(n);
    if (!state.weeks[k] || typeof state.weeks[k] !== 'object') {
      state.weeks[k] = {
        status: 'in-progress',
        completed: false,
        parts: { quiz: null, lab: null, reflection: null },
        updatedAt: now(),
      };
    } else if (!state.weeks[k].parts) {
      state.weeks[k].parts = normalizeParts(state.weeks[k]);
    }
    return state.weeks[k];
  }

  function syncWeekCompletion(state, n) {
    const k = weekKey(n);
    const w = ensureWeekRecord(state, n);
    const allDone = Boolean(
      (w.source === 'legacy' && w.completed) ||
      (w.parts.quiz && w.parts.quiz.completed &&
        w.parts.lab && w.parts.lab.completed &&
        w.parts.reflection && w.parts.reflection.completed)
    );
    w.completed = allDone;
    w.status = allDone ? 'completed' : 'in-progress';
    w.updatedAt = now();
    if (allDone && !w.completedAt) {
      w.completedAt = now();
      recordHistory(state, { type: 'week-completed', week: Number(n) });
    }
    return w;
  }

  function completed(state, n) {
    const w = state.weeks[weekKey(n)];
    return !!(w && w.status === 'completed' && w.completed === true);
  }

  function partStatus(n, state) {
    const st = state || load();
    const w = st.weeks[weekKey(n)];
    const parts = w && w.parts ? w.parts : {};
    const legacy = !!(w && w.source === 'legacy' && w.completed);
    return {
      quiz: Boolean((parts.quiz && parts.quiz.completed) || legacy),
      lab: Boolean((parts.lab && parts.lab.completed) || legacy),
      reflection: Boolean((parts.reflection && parts.reflection.completed) || legacy),
      legacy,
    };
  }

  function prerequisites(n) {
    return (PREREQ[Number(n)] || []).slice();
  }

  function isUnlocked(n, state) {
    const req = prerequisites(n);
    return req.every((x) => completed(state, x));
  }

  function status(n, state) {
    const k = weekKey(n);
    const w = state.weeks[k];
    if (w && w.status === 'completed' && w.completed) return 'completed';
    if (!isUnlocked(n, state)) return 'locked';
    const ps = partStatus(n, state);
    if (
      ps.quiz || ps.lab || ps.reflection ||
      (state.attempts[k] && !state.attempts[k].used)
    ) {
      return 'in-progress';
    }
    return 'available';
  }

  function result(ok, reason, state) {
    return { ok, reason: reason || null, state };
  }

  function recordHistory(state, event) {
    state.history.push({ ...event, at: now() });
    if (state.history.length > MAX_HISTORY) {
      state.history = state.history.slice(-MAX_HISTORY);
    }
  }

  function secureRandomInt(max) {
    if (max <= 1) return 0;
    try {
      if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
        const limit = Math.floor(0x100000000 / max) * max;
        const buf = new Uint32Array(1);
        let r = 0;
        do {
          globalThis.crypto.getRandomValues(buf);
          r = buf[0];
        } while (r >= limit);
        return r % max;
      }
    } catch (_) {}
    return Math.floor(Math.random() * max);
  }

  function secureShuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = secureRandomInt(i + 1);
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  // --- Part 1: Randomized Quiz (Per-Student, Per-Attempt Independent Draw) ---
  function beginQuiz(week, quizSpec, optionsOrStorage, maybeStorage) {
    let opts = {};
    let s = maybeStorage;
    if (optionsOrStorage && typeof optionsOrStorage.getItem === 'function') {
      s = optionsOrStorage;
    } else if (optionsOrStorage && typeof optionsOrStorage === 'object') {
      opts = optionsOrStorage;
    }

    const state = load(s);
    const n = Number(week);
    const k = weekKey(n);
    if (!isUnlocked(n, state)) return result(false, 'prerequisite-not-complete', state);
    const bank = Array.isArray(quizSpec && quizSpec.questions) ? quizSpec.questions : [];
    if (!bank.length) return result(false, 'quiz-spec-missing', state);

    const drawCount = Math.min(bank.length, Number(quizSpec.drawCount || bank.length));
    const passScore = Number.isFinite(Number(quizSpec.passScore))
      ? Number(quizSpec.passScore)
      : Math.ceil(drawCount * 0.8);

    const existing = state.quizAttempts[k];
    const bankIds = new Set(bank.map((q) => q.id));
    if (
      !opts.reset &&
      existing &&
      !existing.submitted &&
      Array.isArray(existing.items) &&
      existing.items.length === drawCount &&
      existing.items.every((it) => bankIds.has(it.id))
    ) {
      return { ...result(true, 'resumed', state), attempt: existing };
    }

    const prevQuiz = state.weeks[k] && state.weeks[k].parts && state.weeks[k].parts.quiz;
    const prevIds = new Set(
      (existing && Array.isArray(existing.items) ? existing.items.map((x) => x.id) : [])
        .concat(prevQuiz && Array.isArray(prevQuiz.questionIds) ? prevQuiz.questionIds : [])
    );

    const unseen = bank.filter((q) => !prevIds.has(q.id));
    const seen = bank.filter((q) => prevIds.has(q.id));
    const pool = secureShuffle(unseen).concat(secureShuffle(seen));
    const picked = secureShuffle(pool.slice(0, drawCount));

    const items = picked.map((q) => ({
      id: q.id,
      optionOrder: secureShuffle(q.options.map((_, idx) => idx)),
    }));
    const prevAttemptNo = Math.max(
      Number(existing && existing.attemptNo ? existing.attemptNo : 0),
      Number(prevQuiz && prevQuiz.attemptNo ? prevQuiz.attemptNo : 0)
    );
    const attempt = {
      attemptId: randomId(),
      attemptNo: prevAttemptNo + 1,
      week: n,
      bankSize: bank.length,
      drawCount,
      passScore,
      items,
      submitted: false,
      startedAt: now(),
    };

    state.quizAttempts[k] = attempt;
    const saved = persist(state, s);
    return { ...saved, attempt: saved.state.quizAttempts[k] || attempt };
  }

  function submitQuiz(week, answers, quizSpec, s) {
    const state = load(s);
    const n = Number(week);
    const k = weekKey(n);
    if (!isUnlocked(n, state)) return result(false, 'prerequisite-not-complete', state);
    const bank = Array.isArray(quizSpec && quizSpec.questions) ? quizSpec.questions : [];
    if (!bank.length) return result(false, 'quiz-spec-missing', state);

    const qById = Object.fromEntries(bank.map((q) => [q.id, q]));
    const active = state.quizAttempts[k];
    const items =
      active && !active.submitted && Array.isArray(active.items) && active.items.length
        ? active.items
        : bank.slice(0, Number(quizSpec.drawCount || bank.length)).map((q) => ({
            id: q.id,
            optionOrder: q.options.map((_, idx) => idx),
          }));

    const ansMap = answers && typeof answers === 'object' ? answers : {};
    let score = 0;
    const details = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const q = qById[it.id];
      if (!q) return result(false, 'quiz-question-missing', state);
      const chosen = ansMap[q.id];
      if (chosen === undefined || chosen === null || chosen === '') {
        return result(false, 'quiz-incomplete', state);
      }
      const chosenIdx = Number(chosen);
      const isCorrect = chosenIdx === Number(q.correctIndex);
      if (isCorrect) score += 1;
      details.push({
        id: q.id,
        chosenIndex: chosenIdx,
        correctIndex: Number(q.correctIndex),
        correct: isCorrect,
        optionOrder: Array.isArray(it.optionOrder) ? it.optionOrder.slice() : q.options.map((_, idx) => idx),
      });
    }

    const passScore = Number.isFinite(Number(quizSpec.passScore))
      ? Number(quizSpec.passScore)
      : Math.ceil(items.length * 0.8);
    const passed = score >= passScore;
    const w = ensureWeekRecord(state, n);
    const attemptNo = active && active.attemptNo ? active.attemptNo : Number((w.parts.quiz && w.parts.quiz.attemptNo) || 0) + 1;
    const attemptId = (active && active.attemptId) || randomId();
    const questionIds = items.map((it) => it.id);

    if (active && !active.submitted) {
      active.submitted = true;
      active.submittedAt = now();
    }

    w.parts.quiz = {
      completed: passed || Boolean(w.parts.quiz && w.parts.quiz.completed),
      passed,
      score,
      total: items.length,
      bankSize: bank.length,
      passScore,
      attemptId,
      attemptNo,
      questionIds,
      details,
      completedAt: passed ? now() : (w.parts.quiz && w.parts.quiz.completedAt) || null,
      updatedAt: now(),
    };
    recordHistory(state, {
      type: 'quiz-submitted',
      week: n,
      attemptNo,
      attemptId,
      questionIds,
      score,
      total: items.length,
      passed,
    });
    syncWeekCompletion(state, n);
    const saved = persist(state, s);
    if (!saved.ok) return { ...saved, reason: 'pending-save', passed: false, score, total: items.length };
    return {
      ...saved,
      passed,
      score,
      total: items.length,
      bankSize: bank.length,
      passScore,
      attemptNo,
      attemptId,
      questionIds,
      details,
    };
  }

  // --- Part 2: Lab (Verified Scenario Attempt + Artifact Canvas) ---
  function begin(week, scenarioId, optionsOrStorage, maybeStorage) {
    let opts = {};
    let s = maybeStorage;
    if (optionsOrStorage && typeof optionsOrStorage.getItem === 'function') {
      s = optionsOrStorage;
    } else if (optionsOrStorage && typeof optionsOrStorage === 'object') {
      opts = optionsOrStorage;
    }

    const state = load(s);
    const n = Number(week);
    const k = weekKey(n);
    if (!isUnlocked(n, state)) return result(false, 'prerequisite-not-complete', state);

    const reqScenarioId = String(scenarioId || '');
    const existing = state.attempts[k];
    if (
      !opts.reset &&
      existing &&
      !existing.used &&
      existing.challengeId &&
      (!reqScenarioId || existing.scenarioId === reqScenarioId)
    ) {
      return {
        ...result(true, 'resumed', state),
        challengeId: existing.challengeId,
        attempt: existing,
      };
    }

    const a = {
      challengeId: randomId(),
      week: n,
      scenarioId: reqScenarioId,
      stepIndex: 0,
      answers: [],
      score: 0,
      used: false,
      startedAt: now(),
    };
    state.attempts[k] = a;
    const saved = persist(state, s);
    return {
      ...saved,
      challengeId: saved.state.attempts[k] && saved.state.attempts[k].challengeId,
      attempt: saved.state.attempts[k] || null,
    };
  }

  function cancelAttempt(week, s) {
    const state = load(s);
    const k = weekKey(week);
    if (state.attempts[k]) {
      delete state.attempts[k];
      recordHistory(state, { type: 'attempt-cancelled', week: Number(week) });
      return persist(state, s);
    }
    return result(true, null, state);
  }

  function cancel(week, challengeId, s) {
    const state = load(s);
    const k = weekKey(week);
    const a = state.attempts[k];
    if (!a || (challengeId && a.challengeId !== challengeId)) return result(false, 'challenge-mismatch', state);
    delete state.attempts[k];
    recordHistory(state, { type: 'attempt-cancelled', week: Number(week), challengeId: a.challengeId });
    return persist(state, s);
  }

  function submitStep(week, challengeId, stepIndex, optionId, score, evidenceRefs, s) {
    const state = load(s);
    const k = weekKey(week);
    const a = state.attempts[k];
    if (!a || a.challengeId !== challengeId) return result(false, 'challenge-mismatch', state);
    if (a.used) return result(false, 'challenge-already-used', state);
    if (a.stepIndex !== Number(stepIndex)) return result(false, 'step-replay-or-out-of-order', state);
    if (!String(optionId || '').trim()) return result(false, 'option-required', state);

    const answer = {
      stepIndex: Number(stepIndex),
      optionId: String(optionId),
      score: Number(score || 0),
      evidenceRefs: Array.isArray(evidenceRefs) ? evidenceRefs.map(String).slice(0, 12) : [],
      at: now(),
    };
    a.answers.push(answer);
    a.score += Number(score || 0);
    a.stepIndex += 1;
    const saved = persist(state, s);
    return { ...saved, attempt: saved.state.attempts[k] };
  }

  function finish(week, challengeId, score, artifactTitle, artifactDataOrStorage, maybeStorage) {
    let artifactData = null;
    let s = maybeStorage;
    if (artifactDataOrStorage && typeof artifactDataOrStorage.getItem === 'function') {
      s = artifactDataOrStorage;
    } else if (artifactDataOrStorage && typeof artifactDataOrStorage === 'object') {
      artifactData = artifactDataOrStorage;
    }

    const state = load(s);
    const n = Number(week);
    const k = weekKey(n);
    const a = state.attempts[k];
    if (!a || a.challengeId !== challengeId) return result(false, 'challenge-mismatch', state);
    if (a.used) return result(false, 'challenge-already-used', state);
    if (a.stepIndex < 3) return result(false, 'steps-incomplete', state);

    a.used = true;
    const isGate = GATE_WEEKS.includes(n);
    const requiredScore = isGate ? 5 : 4;
    const stepScores = a.answers.map((x) => Number(x.score || 0));
    const failedSteps = isGate
      ? stepScores.map((sc, idx) => (sc < 1 ? idx + 1 : null)).filter((x) => x !== null)
      : [];
    const finalScore = Number.isFinite(Number(score)) ? Number(score) : a.score;
    const scenarioPassed = finalScore >= requiredScore && failedSteps.length === 0;
    const assessment = {
      isGate,
      requiredScore,
      requiresEveryStep: isGate,
      stepScores,
      failedSteps,
      reason: scenarioPassed ? null : (failedSteps.length ? 'gate-step-not-passed' : 'score-below-threshold'),
    };
    const w = ensureWeekRecord(state, n);
    const prevLab = w.parts.lab && typeof w.parts.lab === 'object' ? w.parts.lab : {};
    const mergedArtifactData = artifactData || prevLab.artifactData || null;
    const hasArtifactFields =
      !artifactData ||
      Object.values(artifactData).every((v) => String(v || '').trim().length >= 8);
    // When artifactData is passed directly, lab completion requires both scenarioPassed & artifactData;
    // when artifactData is null (scenario step finished first), we save scenarioPassed and wait for submitArtifact.
    const labPassed = scenarioPassed && Boolean(mergedArtifactData) && hasArtifactFields;

    w.parts.lab = {
      ...prevLab,
      scenarioId: a.scenarioId,
      scenarioPassed: scenarioPassed || Boolean(prevLab.scenarioPassed),
      score: Math.max(finalScore, Number(prevLab.score || 0)),
      lastScore: finalScore,
      maxScore: 6,
      assessment,
      artifact: artifactTitle || prevLab.artifact || null,
      artifactData: mergedArtifactData,
      evidenceRefs: a.answers.flatMap((x) => x.evidenceRefs || []),
      completed: labPassed || Boolean(prevLab.completed),
      passed: labPassed || Boolean(prevLab.passed),
      completedAt: labPassed ? now() : prevLab.completedAt || null,
      updatedAt: now(),
    };
    w.score = w.parts.lab.score;
    w.artifact = w.parts.lab.artifact;
    w.evidenceRefs = w.parts.lab.evidenceRefs;

    recordHistory(state, {
      type: 'lab-scenario-finished',
      week: n,
      challengeId,
      score: finalScore,
      passed: scenarioPassed,
      assessment,
    });
    syncWeekCompletion(state, n);
    const saved = persist(state, s);
    if (!saved.ok) return { ...saved, reason: 'pending-save', passed: false, scenarioPassed: false, assessment };
    return {
      ...saved,
      passed: scenarioPassed,
      labCompleted: Boolean(saved.state.weeks[k].parts.lab.completed),
      score: finalScore,
      assessment,
      status: saved.state.weeks[k].status,
    };
  }

  function submitArtifact(week, artifactTitle, fieldsSpec, values, s) {
    const state = load(s);
    const n = Number(week);
    if (!isUnlocked(n, state)) return result(false, 'prerequisite-not-complete', state);
    const fields = Array.isArray(fieldsSpec) ? fieldsSpec : [];
    const data = values && typeof values === 'object' ? values : {};
    const cleaned = {};
    for (const f of fields) {
      const val = String(data[f.id] || '').trim();
      if (val.length < 10) {
        return { ...result(false, 'artifact-field-too-short', state), fieldId: f.id };
      }
      cleaned[f.id] = val.slice(0, 2000);
    }

    const w = ensureWeekRecord(state, n);
    const prevLab = w.parts.lab && typeof w.parts.lab === 'object' ? w.parts.lab : {};
    const scenarioPassed = Boolean(prevLab.scenarioPassed);
    const labCompleted = scenarioPassed;

    w.parts.lab = {
      ...prevLab,
      artifact: artifactTitle || prevLab.artifact || null,
      artifactData: cleaned,
      artifactSavedAt: now(),
      completed: labCompleted || Boolean(prevLab.completed),
      passed: labCompleted || Boolean(prevLab.passed),
      completedAt: labCompleted ? (prevLab.completedAt || now()) : null,
      updatedAt: now(),
    };
    w.artifact = w.parts.lab.artifact;
    if (state.drafts[weekKey(n)]) {
      delete state.drafts[weekKey(n)].artifact;
    }

    recordHistory(state, { type: 'lab-artifact-saved', week: n, labCompleted });
    syncWeekCompletion(state, n);
    const saved = persist(state, s);
    if (!saved.ok) return { ...saved, reason: 'pending-save', labCompleted: false };
    return { ...saved, labCompleted, scenarioPassed };
  }

  // --- Part 3: Reflection (CRU-OBE3 3-Sentence Exit Ticket) ---
  function submitReflection(week, payload, s) {
    const state = load(s);
    const n = Number(week);
    if (!isUnlocked(n, state)) return result(false, 'prerequisite-not-complete', state);
    const p = payload && typeof payload === 'object' ? payload : {};
    const achieved = String(p.achieved || '').trim();
    const evidence = String(p.evidence || '').trim();
    const uncertainty = String(p.uncertainty || '').trim();
    const confidence = Math.max(1, Math.min(5, Number(p.confidence || 3)));

    if (achieved.length < 10 || evidence.length < 10 || uncertainty.length < 10) {
      return result(false, 'reflection-too-short', state);
    }

    const w = ensureWeekRecord(state, n);
    w.parts.reflection = {
      completed: true,
      achieved: achieved.slice(0, 1500),
      evidence: evidence.slice(0, 1500),
      uncertainty: uncertainty.slice(0, 1500),
      confidence,
      completedAt: (w.parts.reflection && w.parts.reflection.completedAt) || now(),
      updatedAt: now(),
    };
    if (state.drafts[weekKey(n)]) {
      delete state.drafts[weekKey(n)].reflection;
    }

    recordHistory(state, { type: 'reflection-submitted', week: n, confidence });
    syncWeekCompletion(state, n);
    const saved = persist(state, s);
    if (!saved.ok) return { ...saved, reason: 'pending-save', passed: false };
    return {
      ...saved,
      passed: true,
      weekCompleted: saved.state.weeks[weekKey(n)].status === 'completed',
    };
  }

  // --- Drafts & Student Profile ---
  function saveDraft(week, kind, data, s) {
    const state = load(s);
    const k = weekKey(week);
    if (!state.drafts[k] || typeof state.drafts[k] !== 'object') state.drafts[k] = {};
    state.drafts[k][String(kind)] = data;
    return persist(state, s);
  }

  function setProfile(profile, s) {
    const state = load(s);
    const p = profile && typeof profile === 'object' ? profile : {};
    state.profile = {
      studentId: String(p.studentId || '').trim().slice(0, 40),
      name: String(p.name || '').trim().slice(0, 120),
      section: String(p.section || '').trim().slice(0, 40),
    };
    return persist(state, s);
  }

  function recordLegacy(week, payload, s) {
    const state = load(s);
    const k = typeof week === 'string' ? week : weekKey(week);
    const body = payload && typeof payload === 'object' ? payload : {};
    const bucket = k.charAt(0).toLowerCase() === 'b' ? 'gates' : 'weeks';
    const existing = state[bucket][k] && typeof state[bucket][k] === 'object' ? state[bucket][k] : {};
    state[bucket][k] = {
      ...existing,
      status: 'completed',
      completed: true,
      score: Number(body.score || existing.score || 0),
      artifact: body.artifact || existing.artifact || null,
      source: body.source || 'legacy',
      legacyKey: body.legacyKey || null,
      verifiedAt: now(),
      parts: existing.parts || { quiz: null, lab: null, reflection: null },
    };
    recordHistory(state, { type: 'legacy-import', week: k, source: body.source || 'legacy' });
    const saved = persist(state, s);
    return { ...saved, passed: saved.ok };
  }

  function summary(state) {
    const st = state || load();
    let completedWeeks = 0;
    let completedParts = 0;
    const weeks = [];
    for (let n = 1; n <= 15; n++) {
      const ps = partStatus(n, st);
      const stName = status(n, st);
      if (stName === 'completed') completedWeeks += 1;
      if (ps.quiz) completedParts += 1;
      if (ps.lab) completedParts += 1;
      if (ps.reflection) completedParts += 1;
      weeks.push({ week: n, status: stName, parts: ps });
    }
    return { completedWeeks, totalWeeks: 15, completedParts, totalParts: 45, weeks };
  }

  function exportReport(curriculum, s) {
    const st = load(s);
    const sum = summary(st);
    const weeksDetail = [];
    for (let n = 1; n <= 15; n++) {
      const k = weekKey(n);
      const w = st.weeks[k] || {};
      const c = curriculum && curriculum.byWeek ? curriculum.byWeek[n] : null;
      const ps = partStatus(n, st);
      weeksDetail.push({
        week: n,
        title: c ? c.title : 'W' + n,
        clos: c ? c.clos : [],
        status: status(n, st),
        quiz: w.parts && w.parts.quiz ? w.parts.quiz : null,
        lab: w.parts && w.parts.lab ? w.parts.lab : null,
        reflection: w.parts && w.parts.reflection ? w.parts.reflection : null,
        partsDone: ps,
      });
    }
    return {
      course: 'CSAI2401',
      schemaVersion: VERSION,
      exportedAt: now(),
      profile: st.profile,
      summary: {
        completedWeeks: sum.completedWeeks,
        totalWeeks: sum.totalWeeks,
        completedParts: sum.completedParts,
        totalParts: sum.totalParts,
      },
      weeks: weeksDetail,
      gates: st.gates,
    };
  }

  function csvCell(v) {
    const str = String(v == null ? '' : v).replace(/\r?\n/g, ' ');
    return '"' + str.replace(/"/g, '""') + '"';
  }

  function exportCSV(curriculum, s) {
    const rep = exportReport(curriculum, s);
    const header = [
      'StudentID', 'Name', 'Section', 'Week', 'Title', 'CLOs', 'WeekStatus',
      'QuizDone', 'QuizScore', 'QuizAttemptNo', 'QuizQuestionIds',
      'LabDone', 'LabScore', 'ArtifactTitle',
      'ReflectionDone', 'Confidence', 'Achieved', 'Evidence', 'Uncertainty',
    ];
    const rows = [header.map(csvCell).join(',')];
    for (const w of rep.weeks) {
      rows.push([
        rep.profile.studentId,
        rep.profile.name,
        rep.profile.section,
        'W' + w.week,
        w.title,
        (w.clos || []).join(';'),
        w.status,
        w.partsDone.quiz ? 'YES' : 'NO',
        w.quiz ? `${w.quiz.score}/${w.quiz.total}` : '',
        w.quiz && w.quiz.attemptNo ? w.quiz.attemptNo : '',
        w.quiz && Array.isArray(w.quiz.questionIds) ? w.quiz.questionIds.join(';') : '',
        w.partsDone.lab ? 'YES' : 'NO',
        w.lab ? `${w.lab.score}/${w.lab.maxScore || 6}` : '',
        (w.lab && w.lab.artifact) || '',
        w.partsDone.reflection ? 'YES' : 'NO',
        w.reflection ? w.reflection.confidence : '',
        w.reflection ? w.reflection.achieved : '',
        w.reflection ? w.reflection.evidence : '',
        w.reflection ? w.reflection.uncertainty : '',
      ].map(csvCell).join(','));
    }
    return '\uFEFF' + rows.join('\n');
  }

  function clear(s) {
    const st = storage(s);
    if (!st) return { ok: false, reason: 'storage-unavailable' };
    const k = currentKey();
    try {
      st.removeItem(k);
      return { ok: st.getItem(k) === null };
    } catch (_) {
      return { ok: false, reason: 'storage-remove-failed' };
    }
  }

  return {
    KEY,
    VERSION,
    REQUIRED_PARTS,
    GATE_WEEKS,
    PREREQ,
    storageKey: currentKey,
    setActiveStudent,
    getActiveStudent,
    mergeRemoteState,
    load,
    save: (state, s) => persist(normalize(state), s),
    status,
    partStatus,
    isUnlocked,
    prerequisites,
    beginQuiz,
    submitQuiz,
    begin,
    cancel,
    cancelAttempt,
    submitStep,
    finish,
    submitArtifact,
    submitReflection,
    saveDraft,
    setProfile,
    recordLegacy,
    summary,
    exportReport,
    exportCSV,
    clear,
  };
});
