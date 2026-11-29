/*
 * CSAI2401 Cloud Auth & Progress Sync Client
 * Connects Learning Lab to Google Apps Script (CSAI2401_CloudAuthSync.gs)
 * with per-student storage isolation and safe shared-lab-PC logout.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CSAICloud = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SESSION_KEY = 'csai2401_auth_session_v1';
  const OVERRIDE_URL_KEY = 'csai2401_cloud_url_override_v1';
  let syncTimer = null;
  let syncing = false;
  let lastSyncState = { status: 'idle', message: '', syncedAt: null };

  function getSessionStore() {
    try { return globalThis.sessionStorage; } catch (_) { return null; }
  }

  function getLocalStore() {
    try { return globalThis.localStorage; } catch (_) { return null; }
  }

  function getConfig() {
    const cfg = (globalThis.CSAI2401_CLOUD_CONFIG && typeof globalThis.CSAI2401_CLOUD_CONFIG === 'object')
      ? globalThis.CSAI2401_CLOUD_CONFIG
      : {};
    let apiUrl = String(cfg.apiUrl || '').trim();
    try {
      const qsUrl = new URLSearchParams(globalThis.location && globalThis.location.search || '').get('api');
      if (qsUrl && /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(qsUrl.trim())) {
        apiUrl = qsUrl.trim();
        getLocalStore()?.setItem(OVERRIDE_URL_KEY, apiUrl);
      } else if (!apiUrl) {
        const savedUrl = getLocalStore()?.getItem(OVERRIDE_URL_KEY) || '';
        if (/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(savedUrl.trim())) {
          apiUrl = savedUrl.trim();
        }
      }
    } catch (_) {}
    return {
      apiUrl,
      configured: Boolean(apiUrl),
      requireLogin: cfg.requireLogin !== false,
      requirePin: cfg.requirePin !== false,
    };
  }

  function setCustomApiUrl(url) {
    const cleaned = String(url || '').trim();
    const ls = getLocalStore();
    if (!cleaned) {
      ls?.removeItem(OVERRIDE_URL_KEY);
      return { ok: true, apiUrl: '' };
    }
    if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(cleaned)) {
      return { ok: false, reason: 'invalid-apps-script-url' };
    }
    ls?.setItem(OVERRIDE_URL_KEY, cleaned);
    return { ok: true, apiUrl: cleaned };
  }

  function getSession() {
    const ss = getSessionStore();
    if (!ss) return null;
    try {
      const raw = ss.getItem(SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && parsed.student && parsed.student.studentId) return parsed;
    } catch (_) {}
    return null;
  }

  function saveSession(session) {
    const ss = getSessionStore();
    if (!ss) return;
    try {
      if (session) ss.setItem(SESSION_KEY, JSON.stringify(session));
      else ss.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  function emit(name, detail) {
    try {
      if (typeof globalThis.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        globalThis.dispatchEvent(new CustomEvent(name, { detail }));
      }
    } catch (_) {}
  }

  function setSyncStatus(status, message, syncedAt) {
    lastSyncState = { status, message: message || '', syncedAt: syncedAt || lastSyncState.syncedAt };
    emit('csai2401:cloud-status', lastSyncState);
  }

  function getSyncStatus() {
    return { ...lastSyncState };
  }

  async function postJson(apiUrl, payload) {
    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    return await resp.json();
  }

  async function checkHealth(overrideUrl) {
    const apiUrl = String(overrideUrl || getConfig().apiUrl || '').trim();
    if (!apiUrl) return { ok: false, reason: 'not-configured' };
    try {
      const sep = apiUrl.includes('?') ? '&' : '?';
      const resp = await fetch(apiUrl + sep + 'action=health');
      if (!resp.ok) return { ok: false, reason: 'http-' + resp.status };
      return await resp.json();
    } catch (err) {
      return { ok: false, reason: 'network-error', message: String(err) };
    }
  }

  async function login(studentId, pin, localName) {
    const id = String(studentId || '').replace(/\s+/g, '').trim();
    const cleanedPin = String(pin || '').trim();
    if (!/^\d{8,13}$/.test(id)) {
      return { ok: false, reason: 'invalid-student-id' };
    }

    const cfg = getConfig();
    if (!cfg.configured) {
      // Local-only isolated session (before Apps Script URL is configured)
      const student = {
        studentId: id,
        name: String(localName || '').trim(),
        section: 'Sec 01',
      };
      const session = { mode: 'local', token: '', student, loggedInAt: new Date().toISOString() };
      saveSession(session);
      if (globalThis.CSAICore) {
        globalThis.CSAICore.setActiveStudent(id);
        globalThis.CSAICore.setProfile(student);
      }
      setSyncStatus('local', 'โหมดเก็บในเครื่อง (แยกบัญชีตามรหัสนักศึกษาแล้ว)');
      emit('csai2401:auth-changed', { session });
      return { ok: true, mode: 'local', student, session };
    }

    try {
      setSyncStatus('syncing', 'กำลังตรวจสอบรายชื่อกับ Google Sheets…');
      const res = await postJson(cfg.apiUrl, { action: 'login', studentId: id, pin: cleanedPin });
      if (!res || !res.ok) {
        setSyncStatus('error', 'เข้าสู่ระบบไม่สำเร็จ');
        return res || { ok: false, reason: 'login-failed' };
      }
      const student = res.student;
      const session = {
        mode: 'cloud',
        token: res.token,
        student,
        loggedInAt: new Date().toISOString(),
      };
      saveSession(session);
      if (globalThis.CSAICore) {
        globalThis.CSAICore.setActiveStudent(student.studentId);
        if (res.state) {
          globalThis.CSAICore.mergeRemoteState(res.state);
        }
        globalThis.CSAICore.setProfile(student);
      }
      setSyncStatus('synced', 'ซิงก์กับ Google Sheets แล้ว', res.serverUpdatedAt || new Date().toISOString());
      emit('csai2401:auth-changed', { session, isFirstPinSetup: Boolean(res.isFirstPinSetup) });
      // Push merged state back if local had newer work
      syncNow();
      return { ok: true, mode: 'cloud', student, session, isFirstPinSetup: Boolean(res.isFirstPinSetup) };
    } catch (err) {
      setSyncStatus('offline', 'เชื่อมต่อ Google Sheets ไม่ได้');
      return { ok: false, reason: 'network-error', message: String(err) };
    }
  }

  function logout() {
    saveSession(null);
    if (globalThis.CSAICore) {
      globalThis.CSAICore.setActiveStudent('');
    }
    setSyncStatus('idle', 'ออกจากระบบแล้ว');
    emit('csai2401:auth-changed', { session: null });
    return { ok: true };
  }

  async function syncNow() {
    const cfg = getConfig();
    const session = getSession();
    if (!cfg.configured || !session || session.mode !== 'cloud' || !session.token) {
      return { ok: false, reason: 'not-logged-in-cloud' };
    }
    if (syncing) return { ok: false, reason: 'sync-in-progress' };
    if (!globalThis.CSAICore || !globalThis.CSAICurriculum) {
      return { ok: false, reason: 'core-unavailable' };
    }

    syncing = true;
    setSyncStatus('syncing', 'กำลังบันทึกขึ้น Google Sheets…');
    try {
      const state = globalThis.CSAICore.load();
      const report = globalThis.CSAICore.exportReport(globalThis.CSAICurriculum);
      const res = await postJson(cfg.apiUrl, {
        action: 'sync',
        studentId: session.student.studentId,
        token: session.token,
        state,
        report,
      });
      if (!res || !res.ok) {
        const msg = res && res.reason === 'unauthorized'
          ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'
          : 'ซิงก์ไม่สำเร็จ (' + ((res && res.reason) || 'error') + ')';
        setSyncStatus('error', msg);
        return res || { ok: false, reason: 'sync-failed' };
      }
      setSyncStatus('synced', 'บันทึกขึ้นชีตอาจารย์แล้ว', res.syncedAt);
      return res;
    } catch (err) {
      setSyncStatus('offline', 'ออฟไลน์ — เก็บในเครื่องแล้ว กดซิงก์ใหม่ได้');
      return { ok: false, reason: 'network-error', message: String(err) };
    } finally {
      syncing = false;
    }
  }

  function scheduleSync() {
    const cfg = getConfig();
    const session = getSession();
    if (!cfg.configured || !session || session.mode !== 'cloud') return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { syncNow(); }, 700);
  }

  function restoreSession() {
    const session = getSession();
    if (session && session.student && session.student.studentId && globalThis.CSAICore) {
      globalThis.CSAICore.setActiveStudent(session.student.studentId);
      setSyncStatus(
        session.mode === 'cloud' ? 'synced' : 'local',
        session.mode === 'cloud' ? 'เชื่อมต่อบัญชี Google Sheets แล้ว' : 'โหมดแยกบัญชีในเครื่อง'
      );
      return session;
    }
    return null;
  }

  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('csai2401:state-saved', () => scheduleSync());
  }

  return {
    getConfig,
    setCustomApiUrl,
    getSession,
    restoreSession,
    checkHealth,
    login,
    logout,
    syncNow,
    getSyncStatus,
  };
});
