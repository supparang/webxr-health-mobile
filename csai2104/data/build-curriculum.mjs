#!/usr/bin/env node
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(new URL(import.meta.url).pathname);

const w1_5 = require('./weeks-01-05.js');
const w6_10 = require('./weeks-06-10.js');
const w11_15 = require('./weeks-11-15.js');
const qb1_5 = require('./quiz-bank-01-05.js');
const qb6_10 = require('./quiz-bank-06-10.js');
const qb11_15 = require('./quiz-bank-11-15.js');
const mainMeta = JSON.parse(fs.readFileSync(path.join(__dirname, 'main-metadata.json'), 'utf8'));
const quizBanks = { ...qb1_5, ...qb6_10, ...qb11_15 };

const weeks = [...w1_5, ...w6_10, ...w11_15].map((w) => {
  const questions = quizBanks[w.week] || (w.quiz && w.quiz.questions) || [];
  const meta = mainMeta[String(w.week)] || {};
  return {
    ...w,
    courseOutcome: meta.courseOutcome || '',
    learningOutcomes: meta.learningOutcomes || [],
    evidenceChain: meta.evidenceChain || null,
    readings: meta.readings || [],
    ...(meta.gate ? { gate: meta.gate } : {}),
    quiz: {
      bankSize: questions.length,
      drawCount: 5,
      passScore: 4,
      shuffleQuestions: true,
      shuffleOptions: true,
      randomMode: 'per-student-per-attempt',
      questions,
    },
  };
});

function validateWeeks(data) {
  const errors = [];
  if (!Array.isArray(data) || data.length !== 15) {
    errors.push(`expected 15 weeks, got ${Array.isArray(data) ? data.length : typeof data}`);
  }
  (data || []).forEach((w, i) => {
    const wid = (w && w.id) || `idx-${i}`;
    if (!w || w.id !== 'w' + (i + 1) || w.week !== i + 1) {
      errors.push(`week ${i + 1} id/number mismatch`);
    }
    ['title', 'chapter', 'artifact', 'summary'].forEach((k) => {
      if (!w || !w[k]) errors.push(`${wid}.${k} missing`);
    });
    if (!Array.isArray(w.clos) || w.clos.length < 1) {
      errors.push(`${wid}.clos missing`);
    }
    // Part 1: Randomized Quiz Bank (10 questions/week, draw 5, pass >= 4)
    if (!w.quiz || !Array.isArray(w.quiz.questions) || w.quiz.questions.length !== 10) {
      errors.push(`${wid}.quiz must contain exactly 10 questions (got ${w.quiz && w.quiz.questions ? w.quiz.questions.length : 0})`);
    } else {
      if (w.quiz.drawCount !== 5) errors.push(`${wid}.quiz.drawCount must be 5`);
      if (w.quiz.passScore !== 4) errors.push(`${wid}.quiz.passScore must be 4`);
      const seenQ = new Set();
      w.quiz.questions.forEach((q, qi) => {
        if (!q.id || seenQ.has(q.id)) errors.push(`${wid}.quiz[${qi}] duplicate/missing id`);
        seenQ.add(q.id);
        if (!q.prompt) errors.push(`${wid}/${q.id} prompt missing`);
        if (!Array.isArray(q.options) || q.options.length !== 4) errors.push(`${wid}/${q.id} needs 4 options`);
        if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= (q.options || []).length) {
          errors.push(`${wid}/${q.id} invalid correctIndex`);
        }
        if (!q.explain) errors.push(`${wid}/${q.id} explain missing`);
      });
    }
    // Part 2: Lab validation (Artifact fields + 2 Scenarios)
    if (!Array.isArray(w.fields) || w.fields.length < 3 || w.fields.length > 5) {
      errors.push(`${wid}.fields must contain 3-5 entries`);
    }
    if (!Array.isArray(w.scenarios) || w.scenarios.length !== 2) {
      errors.push(`${wid}.scenarios must contain 2 entries`);
    }
    (w.scenarios || []).forEach((s) => {
      if (!Array.isArray(s.evidence) || s.evidence.length < 2) {
        errors.push(`${wid}/${s.id} evidence missing`);
      }
      const evidenceIds = new Set((s.evidence || []).map((e) => e.id));
      if (!Array.isArray(s.steps) || s.steps.length !== 3) {
        errors.push(`${wid}/${s.id} steps must contain 3`);
      }
      (s.steps || []).forEach((st) => {
        const options = st.options || [];
        const scores = options.map((o) => o.score).sort((a, b) => a - b);
        if (options.length !== 3 || scores.join(',') !== '0,1,2') {
          errors.push(`${wid}/${s.id}/${st.id} scores must be 0,1,2 (got ${scores.join(',')})`);
        }
        const best = options.filter((o) => o.score === 2);
        if (best.length !== 1 || st.bestId !== best[0].id) {
          errors.push(`${wid}/${s.id}/${st.id} bestId mismatch`);
        }
        options.forEach((o) => {
          if (!o.why || !o.why.match(/\[[^\]]+\]/)) {
            errors.push(`${wid}/${s.id}/${st.id}/${o.id} missing evidence ref`);
          }
          const refs = (o.why.match(/\[([^\]]+)\]/g) || []).map((x) => x.slice(1, -1));
          refs.forEach((ref) => {
            if (!evidenceIds.has(ref)) {
              errors.push(`${wid}/${s.id}/${st.id}/${o.id} unknown evidence ${ref}`);
            }
          });
        });
      });
    });
    // Part 3: Reflection (Exit Ticket) validation
    if (
      !w.reflection ||
      !w.reflection.prompt ||
      !w.reflection.achievedPrompt ||
      !w.reflection.evidencePrompt ||
      !w.reflection.uncertaintyPrompt
    ) {
      errors.push(`${wid}.reflection incomplete (requires prompt + 3 Exit Ticket prompts)`);
    }
  });
  return { ok: errors.length === 0, errors };
}

const check = validateWeeks(weeks);
if (!check.ok) {
  console.error('Curriculum validation failed:\n - ' + check.errors.join('\n - '));
  process.exit(1);
}

const outCode = `/* CSAI2401 15-Week Curriculum (Quiz 10-bank/5-draw + Lab + Reflection), aligned to Textbook 8 Chapters (Appendix A.3) & CRU-OBE3. */
/* Generated by csai2104/data/build-curriculum.mjs — do not hand-truncate. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CSAICurriculum = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';
  const weeks = ${JSON.stringify(weeks, null, 2)};
  function validate(data) {
    const errors = [];
    if (!Array.isArray(data) || data.length !== 15) errors.push('expected 15 weeks');
    (data || []).forEach((w, i) => {
      if (!w || w.id !== 'w' + (i + 1) || w.week !== i + 1) errors.push('week ' + (i + 1) + ' id/number mismatch');
      ['title', 'chapter', 'artifact', 'summary'].forEach((k) => { if (!w[k]) errors.push((w.id || i) + '.' + k + ' missing'); });
      if (!w.quiz || !Array.isArray(w.quiz.questions) || w.quiz.questions.length !== 10 || w.quiz.drawCount !== 5 || w.quiz.passScore !== 4) {
        errors.push((w.id || i) + '.quiz must have 10 bank questions, drawCount=5, passScore=4');
      }
      if (!Array.isArray(w.fields) || w.fields.length < 3 || w.fields.length > 5) errors.push((w.id || i) + '.fields must contain 3-5 entries');
      if (!Array.isArray(w.scenarios) || w.scenarios.length !== 2) errors.push((w.id || i) + '.scenarios must contain 2 entries');
      (w.scenarios || []).forEach((s) => {
        if (!Array.isArray(s.evidence) || s.evidence.length < 2) errors.push(w.id + '/' + s.id + ' evidence missing');
        const evidenceIds = new Set((s.evidence || []).map((e) => e.id));
        if (!Array.isArray(s.steps) || s.steps.length !== 3) errors.push(w.id + '/' + s.id + ' steps must contain 3');
        (s.steps || []).forEach((st) => {
          const options = st.options || [];
          const scores = options.map((o) => o.score).sort((a, b) => a - b);
          if (options.length !== 3 || scores.join(',') !== '0,1,2') errors.push(w.id + '/' + s.id + '/' + st.id + ' scores must be 0,1,2');
          const best = options.filter((o) => o.score === 2);
          if (best.length !== 1 || st.bestId !== best[0].id) errors.push(w.id + '/' + s.id + '/' + st.id + ' bestId mismatch');
          options.forEach((o) => {
            if (!o.why || !o.why.match(/\\[[^\\]]+\\]/)) errors.push(w.id + '/' + s.id + '/' + st.id + '/' + o.id + ' missing evidence ref');
            const refs = (o.why.match(/\\[([^\\]]+)\\]/g) || []).map((x) => x.slice(1, -1));
            refs.forEach((ref) => { if (!evidenceIds.has(ref)) errors.push(w.id + '/' + s.id + '/' + st.id + ' unknown evidence ' + ref); });
          });
        });
      });
      if (!w.reflection || !w.reflection.achievedPrompt || !w.reflection.evidencePrompt || !w.reflection.uncertaintyPrompt) {
        errors.push((w.id || i) + '.reflection incomplete');
      }
    });
    return { ok: errors.length === 0, errors };
  }
  const byWeek = Object.fromEntries(weeks.map((w) => [w.week, w]));
  return Object.freeze({
    course: 'CSAI2401',
    version: '2.1.0',
    parts: ['quiz', 'lab', 'reflection'],
    quizPolicy: { bankPerWeek: 10, drawPerAttempt: 5, passScore: 4, randomMode: 'per-student-per-attempt' },
    weeks,
    byWeek,
    validate: () => validate(weeks),
  });
});
`;

const targetPath = path.resolve(__dirname, '..', 'curriculum.js');
fs.writeFileSync(targetPath, outCode, 'utf8');
const totalQuiz = weeks.reduce((s, w) => s + w.quiz.questions.length, 0);
console.log(`Built and validated ${targetPath} (${weeks.length} weeks, ${totalQuiz} quiz questions, ${Buffer.byteLength(outCode, 'utf8')} bytes)`);
