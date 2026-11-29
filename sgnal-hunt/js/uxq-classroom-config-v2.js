/* UX Quest • Classroom Configuration v6.9 • CSAI2601 (เทอม 2/2569 • Section 101) */
(() => {
  'use strict';
  const query = new URLSearchParams(location.search || '');
  const rawClass = String(query.get('classroom') || query.get('uxqClassroom') || '').trim().toLowerCase();
  const classroomMode = ['1','true','class','classroom','required'].includes(rawClass) || query.has('classroom');
  const fresh = ['1','true','fresh','new','reset'].includes(String(query.get('fresh') || query.get('newLearner') || '').trim().toLowerCase());

  const rawSection = String(query.get('section') || query.get('uxqSection') || '').trim();
  const cleanSection = rawSection.replace(/^(?:section|sec)[\s_-]*/i, '').trim().slice(0, 80);
  const activeSection = cleanSection || '101';
  const rawTerm = String(query.get('term') || '2/2569').trim().replace(/[-_]/g, '/').slice(0, 30);
  const activeTerm = rawTerm || '2/2569';
  const customCourseId = String(query.get('courseId') || '').trim();

  /* Official Section 101 Student Roster (Term 2/2569) */
  const section101Roster = Object.freeze([
    { id: '6811500542', name: 'นายรณชัย ตู้โภค' },
    { id: '6811501326', name: 'นายกานต์กวิน สมนาม' },
    { id: '6811503355', name: 'นางสาวณัฐธยาน์ จุ่นสำราญ' },
    { id: '6811503751', name: 'นายดิฐวัต คำประเสริฐ' },
    { id: '6811503769', name: 'นายอนรรฆ ใจฟู' },
    { id: '6811504460', name: 'นายสุวพิชญ์ บรรจง' },
    { id: '6811505848', name: 'นายสรวิชญ์ สร้อยทอง' },
    { id: '6811507679', name: 'นางสาวดลญชนก สุขทั่วญาติ' },
    { id: '6811507935', name: 'นายปัณณวัฒน์ ไชยวรรัตน์' },
    { id: '6811509436', name: 'นายเวทพิสิฐ วงศ์ทิพย์สถาน' },
    { id: '6811510186', name: 'นายสถาพร บุญชู' },
    { id: '6811511408', name: 'นายพีรพล บุญส่ง' },
    { id: '6811511424', name: 'นายณัฐรัตน์ เศรษฐี' },
    { id: '6811511465', name: 'นายปัณณธร สงหลำ' },
    { id: '6811511473', name: 'นายปัณณวัฒน์ วรรณสา' },
    { id: '6811512109', name: 'นายศิณะ ม่วงเกตุ' },
    { id: '6811512117', name: 'นายโดมทอง เพิ่มทองคำ' },
    { id: '6811512125', name: 'นายภูริภัทร์ ยศวิมล' },
    { id: '6811512414', name: 'นางสาวญาศินันท์ ทรัพย์สมาน' },
    { id: '6811512653', name: 'นายบุญญฤทธิ์ แสงธนู' },
    { id: '6811512927', name: 'นายอกนิษฐ์ นิลดำ' },
    { id: '6811513297', name: 'นายมูฮัมมัดซาฟีรีน ขันสู้การ' },
    { id: '6811513669', name: 'นางสาวเนตรชนก ลำธาร' }
  ]);
  window.UXQ_SECTION_101_ROSTER = section101Roster;

  /* Latest verified deployment: receiver v4 + uxq_student_progress JSONP */
  const receiverUrl = 'https://script.google.com/macros/s/AKfycbxw62AUB-AkKb1scIqzvpe9U87cy-r8AKgOtUPzRgAq5GqvRXKO7MV1hMdYh8_Y8JhZWw/exec';
  const defaults = {
    receiverUrl: receiverUrl,
    receiverDeploymentId: 'AKfycbxw62AUB-AkKb1scIqzvpe9U87cy-r8AKgOtUPzRgAq5GqvRXKO7MV1hMdYh8_Y8JhZWw',
    receiverVersion: 'uxq-receiver-v4.2',
    progressVersion: 'uxq-progress-restore-v1.4',
    studioConfirmationVersion: '20260726-STUDIO-CONFIRMATION-PRODUCTION-V2',
    courseId: customCourseId || 'UXQ-ACT1-2026',
    courseLabel: `CSAI2601 • UX Quest (${activeTerm})`,
    term: activeTerm,
    defaultSection: activeSection,
    classroomMode: classroomMode ? 'required' : 'practice',
    classroomSection: activeSection,
    roster: section101Roster,
    allowGuestPractice: !classroomMode,
    maxQueuedAttempts: 12,
    version: '20261128-csai2601-v7.1-term2-2569-sec101-live-sheet'
  };

  const existing = (window.UXQ_CLASSROOM_CONFIG && typeof window.UXQ_CLASSROOM_CONFIG === 'object') ? window.UXQ_CLASSROOM_CONFIG : {};
  window.UXQ_CLASSROOM_CONFIG = Object.freeze(Object.assign({}, existing, defaults, classroomMode ? {
    classroomMode: 'required',
    allowGuestPractice: false,
    defaultSection: activeSection,
    classroomSection: activeSection
  } : {}));

  function purgeAllLearnerData() {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('uxq.') || k.startsWith('csai2601.uxq.') || k.startsWith('uxq_'))) keys.push(k);
      }
      keys.forEach(k => { try { localStorage.removeItem(k); } catch (_) {} });
    } catch (_) {}
    try {
      const keys = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && (k.startsWith('uxq.') || k.startsWith('csai2601.uxq.') || k.startsWith('uxq_'))) keys.push(k);
      }
      keys.forEach(k => { try { sessionStorage.removeItem(k); } catch (_) {} });
    } catch (_) {}
  }

  if (fresh) {
    purgeAllLearnerData();
    try {
      const u = new URL(location.href);
      u.searchParams.delete('fresh');
      u.searchParams.delete('newLearner');
      history.replaceState({}, '', u.pathname + u.search + u.hash);
    } catch (_) {}
  }

  function withParams(href) {
    let u;
    try { u = new URL(href, location.href); } catch (_) { return null; }
    if (u.origin !== location.origin || !/\/sgnal-hunt\//.test(u.pathname)) return null;
    if (classroomMode) {
      u.searchParams.set('classroom', '1');
      u.searchParams.set('section', activeSection);
      u.searchParams.set('term', activeTerm.replace(/\//g, '-'));
    }
    return u;
  }

  function carry() {
    if (!classroomMode) return;
    document.querySelectorAll('a[href]').forEach(a => {
      const u = withParams(a.getAttribute('href'));
      if (u) a.href = u.href;
    });
  }

  function setSection() {
    const i = document.getElementById('uxqProfileSection');
    if (i) {
      if (!i.value || classroomMode) i.value = activeSection;
      if (classroomMode) {
        i.readOnly = true;
        i.style.opacity = '0.92';
        i.title = `กำหนดอัตโนมัติ: Section ${activeSection} (เทอม ${activeTerm})`;
      }
    }
  }

  function watch() {
    carry();
    setSection();
    document.addEventListener('click', e => {
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!a) return;
      const u = withParams(a.getAttribute('href'));
      if (u && a.href !== u.href) {
        e.preventDefault();
        location.assign(u.href);
      }
    }, true);
    new MutationObserver(() => { carry(); setSection(); }).observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch, { once: true });
  else watch();

  window.UXQClassroomLaunch = Object.freeze({
    isRequired: () => classroomMode,
    section: () => activeSection,
    term: () => activeTerm,
    carryLinks: carry,
    purgeAll: purgeAllLearnerData
  });
})();