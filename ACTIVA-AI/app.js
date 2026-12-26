(function () {
  "use strict";

  const SESSION_KEY = "activa_ai_v034_session";
  const MODE_KEY = "activa_ai_mode";
  const API_BASE_KEY = "activa_ai_api_base_url";
  const AUTH_TOKEN_KEY = "activa_ai_google_id_token";
  const NAV_GROUP_KEY = "activa_ai_nav_groups";
  const SELECTED_ACTIVITY_KEY = "activa_ai_selected_activity";
  const DEMO_STORAGE_KEY = "activa_ai_demo_v034";
  const PUBLIC_CONFIG = window.ACTIVA_CONFIG || {};
  const RELEASE_VERSION = PUBLIC_CONFIG.releaseVersion || "ACTIVA-AI-1.0.15";
  const EXPECTED_GOOGLE_CLIENT_ID = String(PUBLIC_CONFIG.googleClientId || "").trim();
  const EXPECTED_GOOGLE_PILOT_CLIENT_ID = String(PUBLIC_CONFIG.googlePilotClientId || "").trim();

  function normalizeApiBase(value) {
    const raw=String(value||"").trim();
    if(!raw) return "";
    let url;
    try { url=new URL(raw); }
    catch { return ""; }
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if(url.protocol!=="https:" && !(url.protocol==="http:" && loopback)) return "";
    if(url.username || url.password || url.search || url.hash || /[?#]/.test(raw)) return "";
    return url.origin + url.pathname.replace(/\/$/,"");
  }

  const SAME_ORIGIN_API_BASE = (location.protocol==="http:"||location.protocol==="https:") && !location.hostname.endsWith("github.io")
    ? location.origin
    : "";
  let apiBaseUrl = normalizeApiBase(sessionStorage.getItem(API_BASE_KEY) || PUBLIC_CONFIG.apiBaseUrl || SAME_ORIGIN_API_BASE);
  let appMode = sessionStorage.getItem(MODE_KEY)==="server" ? "server" : "demo";
  // Google credentials stay in memory and are bound to the validated API destination.
  sessionStorage.removeItem(AUTH_TOKEN_KEY);
  let pilotAuthToken = "";
  let pilotAuthBase = "";
  let validatedGoogleBase = "";
  let authGeneration = 0;
  let session = appMode==="demo" ? readSession() : null;
  if(appMode==="server") sessionStorage.removeItem(SESSION_KEY);
  let activeView = "dashboard";
  let qrTimer = null;
  let qrState = null;
  let demoCrossTabRefreshTimer = null;

  window.addEventListener("storage",(event)=>{
    if(appMode!=="demo" || !session || event.key!==DEMO_STORAGE_KEY) return;
    if(activeView!=="attendance") return;
    clearTimeout(demoCrossTabRefreshTimer);
    demoCrossTabRefreshTimer=setTimeout(()=>render(),180);
  });

  const ACTIVITY_PERMISSION_DEFS = [
    ["CAN_CREATE_ACTIVITY","สร้างกิจกรรม","สร้างกิจกรรมใหม่และเป็นผู้จัดกิจกรรมหลักของกิจกรรมที่สร้าง"],
    ["CAN_EDIT_OWN_ACTIVITY","จัดการกิจกรรมของตน","แก้ไข/ดำเนินงานกิจกรรมที่ตนเป็นผู้จัดกิจกรรมหลัก"],
    ["CAN_ASSIGN_CO_ORGANIZER","เพิ่มผู้จัดร่วม","มอบหมายผู้จัดกิจกรรมร่วม"],
    ["CAN_ASSIGN_VERIFIER","มอบหมายผู้ตรวจสอบ","เลือกผู้ตรวจสอบหลักฐานของกิจกรรม"],
    ["CAN_CLOSE_ACTIVITY","ปิดกิจกรรม","ปิดกิจกรรมเมื่อดำเนินงานเสร็จ"],
    ["CAN_MANAGE_ALL_ACTIVITIES","จัดการกิจกรรมทั้งหมด","สิทธิ์ระดับสูงสำหรับจัดการกิจกรรมทุกกิจกรรม"]
  ];

  const app = () => document.getElementById("app");
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
  const fmt = (dt) => !dt ? "—" : new Date(dt).toLocaleString("th-TH", { dateStyle:"short", timeStyle:"short" });
  const shortActivityId = (activity) => String(activity?.id || "").slice(-6) || "------";
  const localDateValue = (dt) => {
    if(!dt) return "";
    const d=new Date(dt);
    if(Number.isNaN(d.getTime())) return "";
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  };
  const localTimeValue = (dt) => {
    if(!dt) return "";
    const d=new Date(dt);
    if(Number.isNaN(d.getTime())) return "";
    return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");
  };
  const activityChoiceLabel = (activity) => {
    const title=activity?.title || "กิจกรรม";
    const start=activity?.startAt ? fmt(activity.startAt) : "ไม่ระบุเวลา";
    return title+" • "+start+" • #"+shortActivityId(activity);
  };
  const roleLabel = (r) => ({
    ADMIN:"ผู้ดูแลระบบ",
    ORGANIZER:"บุคลากรที่ได้รับสิทธิ์จัดกิจกรรม",
    STAFF:"ผู้มีคุณสมบัติเป็น Reviewer",
    PARTICIPANT:"บุคลากรทั่วไป / ผู้เข้าร่วมกิจกรรม"
  })[r] || r;
  const can = (...roles) => session && roles.includes(session.role);

  function activityPermissionKeys(user = session) {
    if (!user) return [];
    if (user.role === "ADMIN") return ACTIVITY_PERMISSION_DEFS.map(([key])=>key);
    return (user.activityPermissions || []).map(p => typeof p === "string" ? p : p.permission).filter(Boolean);
  }

  function hasActivityPermission(key, user = session) {
    return activityPermissionKeys(user).includes(key);
  }

  function canManageActivities(user = session) {
    return user?.role === "ADMIN" ||
      activityPermissionKeys(user).length > 0 ||
      (user?.activityAssignments || []).some(x=>x.role==="CO_ORGANIZER");
  }

  function canManageActivityClient(activity) {
    if (can("ADMIN") || hasActivityPermission("CAN_MANAGE_ALL_ACTIVITIES")) return true;
    if (activity?.organizerId === session?.id &&
      (hasActivityPermission("CAN_EDIT_OWN_ACTIVITY") || hasActivityPermission("CAN_CREATE_ACTIVITY"))) return true;
    return (activity?.roleAssignments || []).some(x=>x.role==="CO_ORGANIZER"&&x.userId===session?.id);
  }

  function readSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); }
    catch { return null; }
  }

  function saveSession() {
    if (session && appMode==="demo") sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_KEY);
  }

  function savePilotAuthToken(token, base = apiBaseUrl) {
    if(token && (!base || base!==apiBaseUrl || base!==validatedGoogleBase)) {
      throw new Error("GOOGLE_API_DESTINATION_NOT_VALIDATED");
    }
    pilotAuthToken=String(token||"");
    pilotAuthBase=pilotAuthToken ? base : "";
    sessionStorage.removeItem(AUTH_TOKEN_KEY);
  }

  function clearPilotAuthentication() {
    authGeneration++;
    validatedGoogleBase="";
    savePilotAuthToken("");
    session=null;
    saveSession();
    clearInterval(qrTimer);
    qrTimer=null;
    try { window.google?.accounts?.id?.cancel(); } catch {}
    try { window.google?.accounts?.id?.disableAutoSelect(); } catch {}
    const wrap=document.getElementById("googleSignInWrap");
    if(wrap) wrap.hidden=true;
  }

  function currentGoogleAttempt(generation, base) {
    return authGeneration===generation && apiBaseUrl===base;
  }

  let googleIdentityPromise=null;
  function loadGoogleIdentityServices() {
    if(window.google?.accounts?.id) return Promise.resolve(window.google);
    if(googleIdentityPromise) return googleIdentityPromise;
    googleIdentityPromise=new Promise((resolve,reject)=>{
      document.querySelector('script[data-activa-google-identity]')?.remove();
      const script=document.createElement("script");
      let timeout;
      const fail=()=>{
        clearTimeout(timeout);
        script.remove();
        reject(new Error("GOOGLE_IDENTITY_SCRIPT_LOAD_FAILED"));
      };
      script.src="https://accounts.google.com/gsi/client";
      script.async=true;
      script.defer=true;
      script.dataset.activaGoogleIdentity="true";
      script.onload=()=>{
        clearTimeout(timeout);
        if(window.google?.accounts?.id) resolve(window.google);
        else fail();
      };
      script.onerror=fail;
      timeout=setTimeout(fail,15000);
      document.head.appendChild(script);
    }).catch(error=>{
      googleIdentityPromise=null;
      throw error;
    });
    return googleIdentityPromise;
  }

  function setApiBaseUrl(value) {
    const next=normalizeApiBase(value);
    if(next!==apiBaseUrl) clearPilotAuthentication();
    apiBaseUrl=next;
    if(apiBaseUrl) sessionStorage.setItem(API_BASE_KEY,apiBaseUrl);
    else sessionStorage.removeItem(API_BASE_KEY);
    return apiBaseUrl;
  }

  function serverApiUrl(path) {
    if(!apiBaseUrl) {
      const err=new Error("SERVER_API_NOT_CONFIGURED");
      err.status=0;
      err.data={ok:false,error:"SERVER_API_NOT_CONFIGURED"};
      throw err;
    }
    const cleanPath=String(path||"").startsWith("/")?String(path):"/"+String(path||"");
    return apiBaseUrl+cleanPath;
  }

  async function checkServerHealth() {
    const base=apiBaseUrl;
    const generation=authGeneration;
    const response=await fetch(serverApiUrl("/api/health"),{
      method:"GET",
      headers:{Accept:"application/json"},
      cache:"no-store",
      credentials:"omit",
      redirect:"error"
    });
    let data={};
    try { data=await response.json(); } catch {}
    if(!currentGoogleAttempt(generation,base)) throw new Error("GOOGLE_LOGIN_RESTART_REQUIRED");
    if(!response.ok) {
      const err=new Error(data.error||("HTTP_"+response.status));
      err.status=response.status;
      err.data=data;
      throw err;
    }
    if(data.database!=="connected") {
      const err=new Error("DATABASE_NOT_CONNECTED");
      err.status=503;
      err.data=data;
      throw err;
    }
    if(data.releaseVersion && data.releaseVersion!==RELEASE_VERSION) {
      const err=new Error("BACKEND_RELEASE_VERSION_MISMATCH");
      err.status=409;
      err.data={...data,expectedReleaseVersion:RELEASE_VERSION};
      throw err;
    }
    return data;
  }

  async function api(path, options = {}, actorOverride = null) {
    const actor = actorOverride || session?.employeeId;
    if (appMode === "demo") {
      if (!window.ACTIVA_DEMO_API) throw new Error("DEMO_API_NOT_LOADED");
      return window.ACTIVA_DEMO_API.request(path, options, actor);
    }

    const headers = new Headers(options.headers || {});
    const generation=authGeneration;
    const base=apiBaseUrl;
    headers.set("Accept", "application/json");
    if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    headers.delete("Authorization");
    if (pilotAuthToken) {
      if(pilotAuthBase!==base || validatedGoogleBase!==base) throw new Error("GOOGLE_API_DESTINATION_NOT_VALIDATED");
      headers.set("Authorization", "Bearer "+pilotAuthToken);
    }

    const response = await fetch(serverApiUrl(path), { ...options, headers, credentials:"omit", redirect:"error" });
    let data = {};
    try { data = await response.json(); } catch {}
    if(!currentGoogleAttempt(generation,base)) throw new Error("GOOGLE_LOGIN_RESTART_REQUIRED");
    if (!response.ok) {
      const err = new Error(data.error || ("HTTP_" + response.status));
      err.status = response.status;
      err.data = data;
      if(response.status===401) {
        clearPilotAuthentication();
        activeView="dashboard";
        renderLogin();
        const msg=document.getElementById("loginMsg");
        if(msg) msg.innerHTML='<div class="alert warn">การยืนยันตัวตนหมดอายุหรือใช้ไม่ได้ กรุณาเข้าสู่ระบบด้วย Google อีกครั้ง</div>';
      }
      throw err;
    }
    return data;
  }

  function setMode(mode) {
    appMode = mode;
    sessionStorage.setItem(MODE_KEY, mode);
  }

  function setView(view) {
    activeView = view;
    render();
  }

  function viewTitle() {
    return ({
      dashboard:"ภาพรวม",
      myqr:"QR ประจำตัวของฉัน",
      users:"บุคลากร / ผู้ใช้งาน",
      activities:"กิจกรรมและนโยบายหลักฐาน",
      qr:"Dynamic QR",
      attendance:"Check-in / Check-out",
      evidence:"Evidence Matrix",
      review:"Human Review",
      groundtruth:"Ground Truth",
      readiness:"AI Readiness",
      models:"Model Evaluation",
      xai:"AI/XAI Review",
      audit:"Audit Trail",
      analytics:"Verified Analytics",
      operations:"Pilot Readiness",
      release:"V1 Release Gate",
      research:"Research Export"
    })[activeView] || "ACTIVA-AI";
  }

  function navGroups() {
    const groups = [];

    const work = [["dashboard","ภาพรวม"],["myqr","QR ประจำตัวของฉัน"]];
    if (can("ADMIN")) work.push(["users","บุคลากร"]);
    if (canManageActivities()) work.push(["activities","กิจกรรม"]);
    if (can("ADMIN") || hasActivityPermission("CAN_CREATE_ACTIVITY") || hasActivityPermission("CAN_EDIT_OWN_ACTIVITY") || hasActivityPermission("CAN_MANAGE_ALL_ACTIVITIES")) work.push(["qr","Dynamic QR"]);
    work.push(["attendance","เข้า–ออก"]);
    groups.push({key:"work",label:"งานประจำ",items:work});

    const verify = [["evidence","หลักฐาน"]];
    if (can("ADMIN","STAFF")) verify.push(["review","ตรวจสอบโดยมนุษย์"]);
    if (can("ADMIN")) verify.push(["audit","Audit Trail"]);
    if (can("ADMIN","STAFF")) verify.push(["analytics","Verified Analytics"],["operations","Pilot Readiness"],["release","V1 Release Gate"]);
    groups.push({key:"verification",label:"การตรวจสอบ",items:verify});

    const research = [];
    if (can("ADMIN","STAFF")) research.push(["groundtruth","Ground Truth"]);
    if (can("ADMIN")) research.push(["readiness","AI Readiness"],["models","Model Evaluation"]);
    if (can("ADMIN","STAFF")) research.push(["xai","AI/XAI Review"]);
    if (can("ADMIN")) research.push(["research","ข้อมูลวิจัย"]);
    if (research.length) groups.push({key:"research",label:"งานวิจัยและ AI",items:research});

    groups.push({key:"system",label:"ระบบ",items:[]});
    return groups;
  }

  function readNavGroupState() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(NAV_GROUP_KEY) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  }

  function writeNavGroupState(state) {
    sessionStorage.setItem(NAV_GROUP_KEY, JSON.stringify(state));
  }

  function groupHasActive(group) {
    return group.items.some(([key]) => key === activeView);
  }

  function shouldOpenNavGroup(group, storedState) {
    if (groupHasActive(group)) return true;
    if (Object.prototype.hasOwnProperty.call(storedState, group.key)) return Boolean(storedState[group.key]);

    const compact = window.matchMedia && window.matchMedia("(max-width: 1000px)").matches;
    if (!compact) return true;
    return group.key === "work";
  }

  function navGroupHtml(group, storedState) {
    const open = shouldOpenNavGroup(group, storedState);
    const active = groupHasActive(group);
    const items = group.items.map(([key,label]) =>
      '<button data-view="'+key+'" class="nav-item '+(activeView===key?"active":"")+'">'+label+'</button>'
    ).join("");

    const systemItems = group.key === "system"
      ? '<button id="logout" class="nav-item nav-logout">ออกจากระบบ</button>'
      : items;

    return '<section class="nav-group '+(active?"has-active":"")+'" data-nav-group="'+group.key+'">'+
      '<button type="button" class="nav-group-toggle" data-nav-toggle="'+group.key+'" aria-expanded="'+(open?"true":"false")+'">'+
        '<span>'+esc(group.label)+'</span><span class="nav-chevron" aria-hidden="true">⌄</span>'+
      '</button>'+
      '<div class="nav-group-items" data-nav-items="'+group.key+'" '+(open?"":"hidden")+'>'+systemItems+'</div>'+
    '</section>';
  }

  function shell() {
    const storedState = readNavGroupState();
    const nav = navGroups().map(group => navGroupHtml(group, storedState)).join("");

    return '<div class="shell">'+
      '<header class="mobile-appbar">'+
        '<button type="button" class="mobile-menu-button" id="mobileMenuButton" aria-label="เปิดเมนู" aria-controls="appSidebar" aria-expanded="false">'+
          '<span></span><span></span><span></span>'+
        '</button>'+
        '<div class="mobile-appbar-title"><strong>ACTIVA-AI</strong><small>'+esc(viewTitle())+'</small></div>'+
      '</header>'+
      '<div class="mobile-menu-backdrop" id="mobileMenuBackdrop" hidden></div>'+
      '<aside class="sidebar" id="appSidebar" aria-label="เมนู ACTIVA-AI">'+
        '<div class="sidebar-head">'+
          '<div class="brand">ACTIVA-AI<small>Trusted Participation Verification</small></div>'+
          '<button type="button" class="sidebar-close" id="sidebarClose" aria-label="ปิดเมนู">×</button>'+
        '</div>'+
        '<nav class="nav" aria-label="เมนูหลัก">'+nav+'</nav>'+
        '<div class="version">V1.0.15 • Google OIDC + Backend Connection Layer</div>'+
      '</aside>'+
      '<main class="main">'+
        '<div class="topbar"><div><div class="kicker">ACTIVA-AI • RESEARCH PROTOTYPE</div><h1>'+viewTitle()+'</h1></div>'+
        '<div class="top-actions"><span id="conn" class="badge">กำลังเชื่อมต่อ…</span><span class="badge">'+esc(session.name)+' • '+roleLabel(session.role)+'</span></div></div>'+
        '<div id="view"></div>'+
      '</main></div>';
  }

  function setMobileNavOpen(open) {
    const sidebar=document.getElementById("appSidebar");
    const button=document.getElementById("mobileMenuButton");
    const backdrop=document.getElementById("mobileMenuBackdrop");
    if(!sidebar || !button || !backdrop) return;

    const compact=window.matchMedia && window.matchMedia("(max-width: 1000px)").matches;
    const next=Boolean(open && compact);
    sidebar.classList.toggle("mobile-open",next);
    button.setAttribute("aria-expanded",next?"true":"false");
    button.setAttribute("aria-label",next?"ปิดเมนู":"เปิดเมนู");
    sidebar.setAttribute("aria-hidden",compact?(next?"false":"true"):"false");
    backdrop.hidden=!next;
    document.body.classList.toggle("mobile-nav-open",next);
  }

  function bindMobileNavigation() {
    const button=document.getElementById("mobileMenuButton");
    const close=document.getElementById("sidebarClose");
    const backdrop=document.getElementById("mobileMenuBackdrop");
    if(button) button.onclick=()=>setMobileNavOpen(button.getAttribute("aria-expanded")!=="true");
    if(close) close.onclick=()=>setMobileNavOpen(false);
    if(backdrop) backdrop.onclick=()=>setMobileNavOpen(false);

    document.querySelectorAll(".sidebar [data-view]").forEach((item)=>{
      item.addEventListener("click",()=>setMobileNavOpen(false),{once:true});
    });

    window.onkeydown=(event)=>{
      if(event.key==="Escape") setMobileNavOpen(false);
    };
    setMobileNavOpen(false);
  }

  function showLoading(v, text) {
    v.innerHTML = '<div class="panel"><div class="loading">'+esc(text || "กำลังโหลดข้อมูล…")+'</div></div>';
  }

  function errorBox(error) {
    const hint = appMode === "demo"
      ? "กำลังใช้ Demo Mode; ข้อมูลทั้งหมดเป็นข้อมูลจำลองในเบราว์เซอร์"
      : "ตรวจว่า PostgreSQL และ ACTIVA-AI server กำลังทำงานอยู่";
    return '<div class="alert bad"><b>เกิดข้อผิดพลาด:</b> '+esc(error?.message || error)+
      '<br><span class="muted">'+esc(hint)+'</span></div>';
  }

  async function render() {
    clearInterval(qrTimer);
    qrTimer = null;
    if (appMode==="server" && session && !pilotAuthToken) {
      session=null;
      saveSession();
    }
    if (!session) return renderLogin();

    document.body.classList.remove("mobile-nav-open");
    app().innerHTML = shell();
    bindMobileNavigation();
    document.querySelectorAll("[data-view]").forEach((b) => b.onclick = () => {
      setMobileNavOpen(false);
      setView(b.dataset.view);
    });

    document.querySelectorAll("[data-nav-toggle]").forEach((toggle) => {
      toggle.onclick = () => {
        const key = toggle.dataset.navToggle;
        const items = document.querySelector('[data-nav-items="'+key+'"]');
        if (!items) return;

        const nextOpen = items.hasAttribute("hidden");
        if (nextOpen) items.removeAttribute("hidden");
        else items.setAttribute("hidden","");

        toggle.setAttribute("aria-expanded", nextOpen ? "true" : "false");
        const state = readNavGroupState();
        state[key] = nextOpen;
        writeNavGroupState(state);
      };
    });

    document.getElementById("logout").onclick = () => {
      setMobileNavOpen(false);
      clearPilotAuthentication();
      activeView = "dashboard";
      render();
    };

    const conn = document.getElementById("conn");
    if (appMode === "demo") {
      conn.textContent = "DEMO • ไม่ใช้ PostgreSQL";
      conn.className = "badge demo";
    } else {
      api("/api/health", {}, session.employeeId)
        .then((d) => { conn.textContent = d.database === "connected" ? "PostgreSQL พร้อม" : "ฐานข้อมูลมีปัญหา"; conn.className = "badge"; })
        .catch(() => { conn.textContent = "Server/DB ออฟไลน์"; conn.className = "badge danger"; });
    }

    const v = document.getElementById("view");
    try {
      if (activeView === "dashboard") await renderDashboard(v);
      else if (activeView === "myqr") await renderPersonalQr(v);
      else if (activeView === "users") await renderUsersAdmin(v);
      else if (activeView === "activities") await renderActivities(v);
      else if (activeView === "qr") await renderQr(v);
      else if (activeView === "attendance") await renderAttendance(v);
      else if (activeView === "evidence") await renderEvidence(v);
      else if (activeView === "review") await renderReview(v);
      else if (activeView === "groundtruth") await renderGroundTruth(v);
      else if (activeView === "readiness") await renderReadiness(v);
      else if (activeView === "models") await renderModels(v);
      else if (activeView === "xai") await renderXai(v);
      else if (activeView === "audit") await renderAudit(v);
      else if (activeView === "analytics") await renderVerifiedAnalytics(v);
      else if (activeView === "operations") await renderPilotReadiness(v);
      else if (activeView === "release") await renderReleaseGate(v);
      else if (activeView === "research") await renderResearch(v);
    } catch (error) {
      v.innerHTML = '<div class="panel">'+errorBox(error)+'</div>';
    }
  }

  function renderLogin() {
    const configuredApi=apiBaseUrl||"";
    app().innerHTML =
      '<div class="login-wrap"><div class="login-card">'+
      '<div class="kicker">ACTIVA-AI V1.0.15</div><h1>เลือกโหมดใช้งาน</h1>'+
      '<p>Demo Mode ใช้ข้อมูลสังเคราะห์ใน browser ส่วน Pilot/API Mode เชื่อม Backend API ซึ่งเป็นผู้เชื่อม PostgreSQL อีกชั้นหนึ่ง</p>'+
      '<div class="demo-box"><b>บัญชีทดลอง</b>'+
      '<div class="demo-account-list">'+
        '<div><b>ADM001</b><span>ผู้ดูแลระบบ</span></div>'+
        '<div><b>ORG001</b><span>บุคลากรตัวอย่าง • ได้รับสิทธิ์จัดกิจกรรม</span></div>'+
        '<div><b>STF001</b><span>ผู้ตรวจสอบหลักฐานคนที่ 1</span></div>'+
        '<div><b>STF002</b><span>ผู้ตรวจสอบหลักฐานคนที่ 2</span></div>'+
        '<div><b>STF003</b><span>ผู้ตรวจสอบหลักฐานคนที่ 3 • Independent Labeler</span></div>'+
        '<div><b>P001</b><span>บุคลากรผู้เข้าร่วมกิจกรรม</span></div>'+
        '<div><b>T001–T010</b><span>บุคลากรทดลองสำหรับทดสอบหลายคน</span></div>'+
      '</div>'+
      '<div class="demo-note">“ผู้จัดกิจกรรม” เป็นสิทธิ์ที่ ADMIN เพิ่ม/ลดให้บุคลากร ไม่ใช่ประเภทบุคลากรถาวร</div></div>'+
      '<div class="field"><label>รหัสบุคลากร (ใช้เฉพาะ Demo Mode)</label><input id="loginId" value="ADM001" autocomplete="username"></div>'+
      '<div class="field" style="margin-top:12px"><label>Backend API URL สำหรับ Pilot/API Mode</label>'+
        '<input id="apiBaseUrl" inputmode="url" placeholder="https://api.example.org" value="'+esc(configuredApi)+'">'+
        '<div class="muted" style="margin-top:6px">ใช้ HTTPS API เท่านั้น (http://localhost หรือ loopback ใช้ทดสอบในเครื่องได้) ห้ามใส่ password, secret, query หรือ fragment</div></div>'+
      '<div class="actions">'+
        '<button class="btn secondary" id="checkServer">ตรวจการเชื่อมต่อ API</button>'+
      '</div>'+
      '<div id="serverHealthMsg"></div>'+
      '<div class="actions">'+
        '<button class="btn primary" id="demoLogin">เข้า Demo Mode</button>'+
        '<button class="btn secondary" id="serverLogin">เข้าสู่ระบบองค์กร</button>'+
        '<button class="btn secondary" id="serverPilotLogin">เข้าสู่ระบบ Pilot Gmail</button>'+
      '</div>'+
      '<div id="googleSignInWrap" hidden style="margin-top:14px"><div id="googleSignInRouteLabel" class="muted" style="margin-bottom:8px"></div><div id="googleSignInButton"></div></div>'+
      '<div class="hint"><b>Demo Mode:</b> localStorage + Synthetic Data<br>'+
        '<b>Pilot/API Mode:</b> Browser → HTTPS Backend API → Prisma → PostgreSQL<br>'+
        '<b>Security:</b> PostgreSQL credential อยู่ฝั่ง server เท่านั้น ไม่ส่งมาที่ browser</div>'+
      '<div class="actions"><button class="btn warn" id="resetDemo">ล้างข้อมูล Demo</button></div>'+
      '<div id="loginMsg"></div></div></div>';

    function readApiInput() {
      const value=document.getElementById("apiBaseUrl")?.value||"";
      return setApiBaseUrl(value);
    }

    async function probeServer() {
      const host=document.getElementById("serverHealthMsg");
      const base=readApiInput();
      if(!base) {
        host.innerHTML='<div class="alert bad">กรุณาระบุ HTTPS API URL ที่ไม่มีข้อมูลเข้าสู่ระบบ, query หรือ fragment (HTTP ใช้ได้เฉพาะ loopback ในเครื่อง)</div>';
        return null;
      }
      host.innerHTML='<div class="alert">กำลังตรวจ Backend API และ PostgreSQL…</div>';
      try {
        const health=await checkServerHealth();
        const authReady=health.authentication?.configurationReady===true || health.authentication?.productionReady===true;
        host.innerHTML='<div class="alert '+(authReady?'ok':'warn')+'"><b>เชื่อมต่อ Backend สำเร็จ</b><br>'+
          'API: '+esc(base)+'<br>'+
          'Release: '+esc(health.releaseVersion||health.version||"—")+' • PostgreSQL: connected<br>'+
          'Authentication: '+(authReady?'องค์กรพร้อม':'ยังตั้งค่าไม่ครบ ('+esc(health.authentication?.mode||"DISABLED")+')')+
          (Number(health.authentication?.allowedEmailCount||0)>0
            ? '<br>Pilot Gmail: '+(health.authentication?.pilotEmailReady?'พร้อม':'รอ GOOGLE_PILOT_CLIENT_ID')
            : '')+'</div>';
        return health;
      } catch(error) {
        host.innerHTML=errorBox(error);
        return null;
      }
    }

    async function login(mode) {
      const id = document.getElementById("loginId").value.trim().toUpperCase();
      const msg = document.getElementById("loginMsg");
      if (!id) return msg.innerHTML = '<div class="alert bad">กรุณาระบุรหัสบุคลากร</div>';

      clearPilotAuthentication();
      setMode("demo");
      msg.innerHTML = '<div class="alert">กำลังเข้าสู่ Demo Mode…</div>';
      try {
        const data = await api("/api/me", {}, id);
        session = data.user;
        saveSession();
        activeView = "dashboard";
        render();
      } catch (error) {
        if (error?.message === "DEMO_USER_NOT_FOUND") {
          msg.innerHTML =
            '<div class="alert bad"><b>ไม่พบรหัส '+esc(id)+' ในบัญชี Demo</b><br>'+
            'ใช้ ADM001, ORG001, STF001–STF003, P001–P003 หรือ T001–T010 ได้ทันที</div>';
        } else {
          msg.innerHTML = errorBox(error);
        }
      }
    }

    async function prepareGoogleLogin(route="workspace") {
      const msg=document.getElementById("loginMsg");
      clearPilotAuthentication();
      const health=await probeServer();
      if(!health) return;
      const base=apiBaseUrl;
      const generation=authGeneration;

      if(health.authentication?.mode!=="GOOGLE_OIDC" ||
         health.authentication?.provider!=="GOOGLE" ||
         !(health.authentication?.configurationReady===true || health.authentication?.productionReady===true)) {
        msg.innerHTML='<div class="alert bad"><b>Google Login ยังไม่พร้อม</b><br>'+
          'Backend ต้องตั้ง ACTIVA_AUTH_MODE=GOOGLE_OIDC และ Google OAuth configuration ให้ครบ</div>';
        return;
      }

      const sameOrigin=Boolean(location?.origin && base===location.origin);
      let selectedClientId="";
      let routeLabel="";
      if(route==="pilot"){
        selectedClientId=String(health.authentication?.googlePilotClientId||"").trim();
        routeLabel="Pilot Gmail";
        if(!health.authentication?.pilotEmailReady || !selectedClientId){
          msg.innerHTML='<div class="alert warn"><b>Pilot Gmail ยังไม่พร้อม</b><br>'+
            'ให้เพิ่ม GOOGLE_PILOT_CLIENT_ID ของ OAuth client แบบ External/Testing ใน Render โดยคง GOOGLE_CLIENT_ID เดิมสำหรับ Internal organization ไว้</div>';
          return;
        }
        if(!sameOrigin && (!EXPECTED_GOOGLE_PILOT_CLIENT_ID || selectedClientId!==EXPECTED_GOOGLE_PILOT_CLIENT_ID)){
          msg.innerHTML='<div class="alert bad">GOOGLE_PILOT_CLIENT_ID_MISMATCH: Pilot Client ID ของ Backend ไม่ตรงกับ public configuration</div>';
          return;
        }
      }else{
        selectedClientId=String(health.authentication?.googleClientId||"").trim();
        routeLabel="บัญชีองค์กร";
        if(!selectedClientId || (!sameOrigin && (!EXPECTED_GOOGLE_CLIENT_ID || selectedClientId!==EXPECTED_GOOGLE_CLIENT_ID))){
          msg.innerHTML='<div class="alert bad">GOOGLE_CLIENT_ID_MISMATCH: Client ID ของ Backend ไม่ตรงกับแอปนี้ กรุณาตรวจการตั้งค่าก่อนเข้าสู่ระบบ</div>';
          return;
        }
      }

      try {
        await loadGoogleIdentityServices();
      } catch(error) {
        if(currentGoogleAttempt(generation,base)) msg.innerHTML=errorBox(error);
        return;
      }
      if(!currentGoogleAttempt(generation,base)) return;
      validatedGoogleBase=base;

      const wrap=document.getElementById("googleSignInWrap");
      const button=document.getElementById("googleSignInButton");
      wrap.hidden=false;
      const routeHost=document.getElementById("googleSignInRouteLabel");
      if(routeHost) routeHost.textContent="เส้นทางเข้าสู่ระบบ: "+routeLabel;
      button.innerHTML="";

      window.google.accounts.id.initialize({
        client_id:selectedClientId,
        callback:async(response)=>{
          if(!currentGoogleAttempt(generation,base) || validatedGoogleBase!==base) return;
          if(!response?.credential) {
            msg.innerHTML='<div class="alert bad">Google ไม่ได้ส่ง ID token กลับมา</div>';
            return;
          }

          savePilotAuthToken(response.credential,base);
          setMode("server");
          msg.innerHTML='<div class="alert">Google ยืนยันตัวตนแล้ว กำลังตรวจสิทธิ์ใน ACTIVA-AI…</div>';

          try {
            const data=await api("/api/me");
            if(!currentGoogleAttempt(generation,base)) return;
            session=data.user;
            saveSession();
            activeView="dashboard";
            render();
          } catch(error) {
            if(!currentGoogleAttempt(generation,base)) return;
            clearPilotAuthentication();
            msg.innerHTML=errorBox(error);
          }
        },
        auto_select:false,
        cancel_on_tap_outside:true,
      });

      window.google.accounts.id.renderButton(button,{
        type:"standard",
        theme:"outline",
        size:"large",
        text:"signin_with",
        shape:"rectangular",
        logo_alignment:"left",
        width:320,
      });

      const domains=(health.authentication.allowedDomains||[]).join(", ");
      const emailCount=Number(health.authentication.allowedEmailCount||0);
      const policies=[];
      if(domains) policies.push("Google Workspace: "+domains);
      if(emailCount>0) policies.push("บัญชี Google Pilot ที่อนุญาตรายอีเมล "+emailCount+" บัญชี");
      msg.innerHTML='<div class="alert ok"><b>พร้อมทดสอบ Google Sign-In — '+esc(routeLabel)+'</b><br>'+
        'นโยบายบัญชี: '+esc(policies.join(" • ")||"ตามที่ backend กำหนด")+
        '<br>Production/Internal client และ Pilot Gmail client แยกจากกัน</div>';
    }

    document.getElementById("checkServer").onclick = probeServer;
    document.getElementById("apiBaseUrl").oninput = ()=>{
      setApiBaseUrl(document.getElementById("apiBaseUrl").value);
      document.getElementById("serverHealthMsg").innerHTML="";
      document.getElementById("loginMsg").innerHTML="";
    };
    document.getElementById("demoLogin").onclick = () => login("demo");
    document.getElementById("serverLogin").onclick = () => prepareGoogleLogin("workspace");
    document.getElementById("serverPilotLogin").onclick = () => prepareGoogleLogin("pilot");
    document.getElementById("resetDemo").onclick = () => {
      if (window.ACTIVA_DEMO_API) window.ACTIVA_DEMO_API.reset();
      document.getElementById("loginMsg").innerHTML = '<div class="alert ok">ล้างข้อมูล Demo แล้ว</div>';
    };
  }

  function card(label, value) {
    return '<div class="card"><div class="label">'+esc(label)+'</div><div class="n">'+esc(value)+'</div></div>';
  }

  async function renderPersonalQr(v) {
    showLoading(v);
    const data=await api("/api/personal-qr/me");
    v.innerHTML=
      '<div class="panel personal-qr-panel"><div class="section-head"><div><h2>QR ประจำตัวของฉัน</h2>'+
      '<p class="muted">ใช้เพื่อระบุตัวบุคคลและเรียก record เมื่อต้องตรวจสอบ ไม่ใช่การรับรองผล Human Review อัตโนมัติ</p></div></div>'+
      '<div class="personal-qr-layout"><div id="personalQrCode" class="qr personal-qr"></div><div>'+
      '<p><b>'+esc(session.employeeId+" • "+session.name)+'</b></p>'+
      '<p class="muted">ใช้ QR นี้ข้ามกิจกรรมได้ ตราบใดที่บัญชียัง Active และ QR ยังไม่ถูกออกใหม่</p>'+
      '<div class="token">'+esc(data.token)+'</div>'+
      '<div class="actions"><button class="btn warn" id="reissuePersonalQr">ออก Personal QR ใหม่</button></div>'+
      '<div class="hint">'+(appMode==="demo"
        ? '<b>Demo Mode:</b> ใช้ token สาธิตใน browser ไม่ใช่ลายมือชื่อ production'
        : '<b>Server Mode:</b> QR ใช้ signed opaque credential และไม่บรรจุชื่อ/รหัสบุคลากรโดยตรง')+
      '<br>หาก QR รั่วหรือสงสัยว่าถูกคัดลอก ให้กดออก QR ใหม่ ซึ่งจะยกเลิก credential เดิม</div></div></div></div>';
    if(window.QRCode)new QRCode(document.getElementById("personalQrCode"),{
      text:data.token,width:260,height:260,correctLevel:QRCode.CorrectLevel.M
    });
    document.getElementById("reissuePersonalQr").onclick=async()=>{
      if(!confirm("ออก Personal QR ใหม่? QR เดิมจะใช้ไม่ได้อีก"))return;
      try{
        await api("/api/personal-qr/reissue",{method:"POST"});
        await renderPersonalQr(v);
      }catch(e){v.insertAdjacentHTML("afterbegin",errorBox(e));}
    };
  }

  function roleWorkGuide() {
    const guides = {
      PARTICIPANT: {
        title:"หน้าที่ของฉัน — ผู้เข้าร่วมกิจกรรม",
        intro:"ทำหลักฐานที่อยู่ในความรับผิดชอบของตนให้ครบ แล้วติดตามสถานะ โดยไม่แก้ผลตรวจของเจ้าหน้าที่หรือ Human Review",
        steps:[
          ["1","ยืนยันตัวตนและ Check-in","ใช้ Dynamic CHECKIN QR ของกิจกรรม"],
          ["2","เข้าร่วมกิจกรรม","รักษาหลักฐานการเข้าร่วมตามเงื่อนไขกิจกรรม"],
          ["3","Check-out","ใช้ Dynamic CHECKOUT QR ภายในช่วงเวลาที่กำหนด"],
          ["4","ติดตามผล","หากขึ้น “รอเจ้าหน้าที่” ให้รอ ไม่ต้อง Check-out ซ้ำ"],
          ["5","ตอบเมื่อถูกขอข้อมูล","ส่งข้อมูลเพิ่มเฉพาะเมื่อสถานะระบุว่ารอข้อมูลจากผู้เข้าร่วม"]
        ],
        next:"เข้าเมนู “เข้า–ออก” เพื่อตรวจรายการของฉัน",
        view:"attendance"
      },
      STAFF: {
        title:"หน้าที่ของฉัน — ผู้ตรวจสอบหลักฐาน",
        intro:"รับงานที่ระบบส่งเข้าคิว ตรวจหลักฐานและเหตุผลของข้อยกเว้น แล้วบันทึกการยืนยันอย่างตรวจสอบย้อนหลังได้",
        steps:[
          ["1","เปิดคิว Human Review","เริ่มจาก case ที่ต้องตรวจสอบ ไม่ไล่ตรวจทุกคน"],
          ["2","ตรวจ Evidence","Check-in, ตัวตน, Check-out, ระยะเวลา และเงื่อนไขกิจกรรม"],
          ["3","ยืนยัน/ช่วย Check-out เมื่อจำเป็น","Staff-assisted ต้องมีเหตุผล และไม่แทน Dynamic QR แบบปกติ"],
          ["4","ตัดสินด้วยมนุษย์","รับรอง / รับรองเป็นกรณีพิเศษ / ขอหลักฐานเพิ่ม / ส่งกลับแก้ไข / ไม่รับรอง พร้อมเหตุผล"],
          ["5","รักษา Audit Trail","ห้ามแก้หลักฐานย้อนหลังนอก workflow"]
        ],
        next:"เข้าเมนู “ตรวจสอบโดยมนุษย์” เพื่อทำรายการค้าง",
        view:"review"
      },
      ORGANIZER: {
        title:"หน้าที่ของฉัน — ผู้ได้รับสิทธิ์จัดกิจกรรม",
        intro:"จัดกิจกรรมและ QR ตามสิทธิ์ที่ได้รับ ดูแลช่วงเวลา ผู้เข้าร่วม และผู้รับผิดชอบ แต่ไม่ตัดสิน Human Review เว้นแต่ได้รับสิทธิ์ตรวจสอบแยกต่างหาก",
        steps:[
          ["1","ตั้งค่ากิจกรรม","กำหนดเวลา Check-in/Check-out และนโยบายผู้เข้าร่วม"],
          ["2","กำหนดผู้รับผิดชอบ","มอบหมายผู้จัดร่วม/ผู้ตรวจสอบตาม permission"],
          ["3","เปิด Dynamic QR","CHECKIN และ CHECKOUT เป็นคนละ purpose ใช้แทนกันไม่ได้"],
          ["4","ติดตามการเข้าร่วม","ดูสถานะและ exception โดยไม่เปลี่ยนผล Human Review"],
          ["5","ส่งต่อข้อยกเว้น","ให้ Reviewer/Human Review เป็นผู้ตัดสินกรณีผิดปกติ"]
        ],
        next:"เข้าเมนู “กิจกรรม” เพื่อจัดการกิจกรรมที่ได้รับสิทธิ์",
        view:"activities"
      },
      ADMIN: {
        title:"หน้าที่ของฉัน — ผู้ดูแลระบบ",
        intro:"กำกับสิทธิ์ โครงสร้างกิจกรรม Audit และ Release Gate โดยแยกหน้าที่ออกจากการตัดสินหลักฐานรายบุคคลให้ชัดเจน",
        steps:[
          ["1","จัดการบัญชีและสิทธิ์","กำหนด role และ Activity Permissions ตามหน้าที่จริง"],
          ["2","กำกับกิจกรรม","ดูภาพรวม assignment, participant scope และ lifecycle"],
          ["3","กำกับข้อยกเว้น","ตรวจ backlog และ data quality โดยไม่ให้ AI ตัดสินแทนมนุษย์"],
          ["4","ตรวจ Audit/Closure","รักษาร่องรอยและ immutable closure"],
          ["5","ตัดสิน Release Gate","GO/HOLD เป็นการตัดสินระดับระบบ ไม่ใช่ผลเข้าร่วมรายบุคคล"]
        ],
        next:"เข้าเมนู “บุคลากร” เพื่อตรวจ role และสิทธิ์",
        view:"users"
      }
    };
    return guides[session?.role] || guides.PARTICIPANT;
  }

  function roleGuideHtml() {
    const g=roleWorkGuide();
    const rows=g.steps.map(x=>
      '<div class="role-step"><span class="role-step-no">'+esc(x[0])+'</span><div><b>'+esc(x[1])+'</b><p>'+esc(x[2])+'</p></div></div>'
    ).join("");
    return '<div class="panel role-guide"><div class="section-head"><div><h2>'+esc(g.title)+'</h2><p class="muted">'+esc(g.intro)+'</p></div>'+
      '<span class="status s-info">'+esc(roleLabel(session.role))+'</span></div>'+
      '<div class="role-step-list">'+rows+'</div>'+
      '<div class="role-next"><b>สิ่งที่ควรทำต่อ:</b> '+esc(g.next)+'</div>'+
      '<div class="actions"><button class="btn primary" id="roleNextAction" data-target="'+esc(g.view)+'">ไปทำงานของฉัน</button></div></div>';
  }

  async function renderDashboard(v) {
    showLoading(v);
    const data = await api("/api/dashboard/summary");
    const s = data.summary;
    const scopeText = data.scope === "SELF" ? "ข้อมูลของฉัน" : "ภาพรวมหน่วยงาน";
    const participantFlow = session?.role === "PARTICIPANT"
      ? '<div class="panel"><h2>ขั้นตอนของรายการฉัน</h2><span class="status s-info">'+scopeText+'</span>'+
        '<div class="workflow-line">Check-in → Check-out → ตรวจระยะเวลา → รอ Reviewer ยืนยัน → Human Review (เมื่อมีข้อยกเว้น) → ผลสุดท้าย</div>'+
        '<p class="muted">ถ้า Check-in/Check-out ครบแล้วแต่ยังขึ้น “หลักฐานไม่ครบ” หรือ “ต้องตรวจสอบ” ไม่ต้องสแกนซ้ำ ให้เปิดรายการเพื่อดูว่าใครเป็นผู้ดำเนินการขั้นถัดไป</p></div>'
      : '<div class="panel"><h2>เส้นทางการตรวจสอบของระบบ</h2><span class="status s-info">'+scopeText+'</span>'+
        '<div class="workflow-line">Dynamic QR → ยืนยันตัวตน → Check-in → Check-out/ระยะเวลา → Reviewer ยืนยัน → ตรวจความสอดคล้อง → Human Review → Verified Participation</div>'+
        '<p class="muted">Evidence Engine เป็นกฎตรวจสอบ ส่วนผลสุดท้ายของกรณีที่ต้องตรวจยังเป็น Human Decision</p></div>';
    v.innerHTML =
      roleGuideHtml()+
      '<div class="grid cards">'+
      card("กิจกรรม", s.activityCount)+
      card("รายการเข้าร่วม", s.recordCount)+
      card("รับรองแล้ว", s.verifiedCount)+
      card("Manual Override", s.overrideVerifiedCount || 0)+
      card("ต้องตรวจสอบ", s.reviewRequiredCount)+
      card("หลักฐานไม่ครบ", s.incompleteCount)+
      '</div>'+
      (appMode==="demo"?'<div class="alert warn"><b>DEMO / SYNTHETIC DATA</b> — ใช้ทดลองระบบเท่านั้น ห้ามนำไปอ้างเป็นผลวิจัยจริง<br>“สิทธิ์จัดกิจกรรม” เป็น permission/assignment ไม่ใช่ประเภทบุคลากรถาวร</div>':'')+
      participantFlow;
    const next=document.getElementById("roleNextAction");
    if(next) next.onclick=()=>setView(next.dataset.target);
  }

  function analyticsPct(value) {
    if (value === null || value === undefined || value === "") return "—";
    const n=Number(value);
    return Number.isFinite(n) ? (n*100).toFixed(1)+"%" : "—";
  }

  function analyticsNumber(value, digits=1) {
    if (value === null || value === undefined || value === "") return "—";
    const n=Number(value);
    return Number.isFinite(n) ? n.toFixed(digits) : "—";
  }

  async function renderVerifiedAnalytics(v) {
    if (!can("ADMIN","STAFF")) throw new Error("FORBIDDEN");
    showLoading(v);
    const data=await api("/api/analytics/verified");
    const o=data.operational||{};
    const research=data.researchSnapshot||{};
    const byActivity=o.byActivity||[];
    const patterns=o.exceptionPatterns||[];
    const cm=research.confusionMatrix||{tp:0,fp:0,tn:0,fn:0};

    const activityRows=byActivity.length
      ? byActivity.map(x=>'<tr>'+
          '<td><b>'+esc(x.title||x.activityId)+'</b><br><span class="muted">'+esc(x.category||"")+'</span></td>'+
          '<td>'+esc(x.recordCount)+'</td>'+
          '<td>'+esc(x.finalizedCount)+'</td>'+
          '<td>'+esc(x.verifiedCount)+'</td>'+
          '<td>'+esc(x.rejectedCount)+'</td>'+
          '<td>'+esc(x.unresolvedCount)+'</td>'+
          '<td>'+analyticsPct(x.finalizationRate)+'</td>'+
          '<td>'+analyticsPct(x.verifiedOutcomeRate)+'</td>'+
        '</tr>').join("")
      : '<tr><td colspan="8">ยังไม่มีข้อมูลกิจกรรม</td></tr>';

    const patternRows=patterns.length
      ? patterns.slice(0,12).map(x=>'<tr><td>'+esc(auditReasonLabel(x.code))+'<div class="audit-code">'+esc(x.code)+'</div></td><td><b>'+esc(x.count)+'</b></td></tr>').join("")
      : '<tr><td colspan="2">ยังไม่มี exception ในรายการที่ผ่าน Human Decision</td></tr>';

    v.innerHTML=
      (data.syntheticDemo?'<div class="alert warn"><b>DEMO / SYNTHETIC DATA</b> — ตัวเลขหน้านี้ใช้ทดสอบ workflow เท่านั้น ไม่ใช่ผลการดำเนินงานจริง</div>':'')+
      '<div class="panel"><div class="section-head"><div><h2>Verified Analytics & Management Dashboard</h2>'+
      '<p class="muted">Outcome metrics ใช้เฉพาะรายการที่ผ่าน Human Decision แล้ว ส่วน unresolved แสดงเพื่อบริหารคิวงานเท่านั้น • API นี้ส่งข้อมูล aggregate และไม่ส่งชื่อ/รหัสบุคลากร</p></div>'+
      '<span class="badge">'+(data.containsPII?'PII PRESENT':'NO PII')+'</span></div>'+
      '<div class="grid cards">'+
        card("รายการทั้งหมด",o.recordCount||0)+
        card("ผ่าน Human Decision",o.finalizedCount||0)+
        card("ค้างตรวจ",o.unresolvedCount||0)+
        card("รับรองแล้ว",o.verifiedCount||0)+
        card("ไม่รับรอง",o.rejectedCount||0)+
        card("Manual Override",o.overrideVerifiedCount||0)+
      '</div>'+
      '<div class="grid cards">'+
        card("Finalization Rate",analyticsPct(o.finalizationRate))+
        card("Verified Outcome Rate",analyticsPct(o.verifiedOutcomeRate))+
        card("เวลา Review เฉลี่ย",o.averageReviewDurationSeconds==null?"—":analyticsNumber(o.averageReviewDurationSeconds,0)+" วินาที")+
        card("เวลาถึงผลตัดสินเฉลี่ย",o.averageResolutionHours==null?"—":analyticsNumber(o.averageResolutionHours,2)+" ชม.")+
      '</div>'+
      '<div class="hint"><b>นิยาม Turnaround:</b> จากเวลาสร้าง attendance record ถึง Human Review ล่าสุดที่ให้ผลสุดท้าย การวัดนี้ยังไม่ใช่ SLA ตั้งแต่ “เข้าคิว Review” เพราะระบบยังไม่มี queuedAt แยกเฉพาะ</div></div>'+
      '<div class="panel"><h2>เปรียบเทียบตามกิจกรรม</h2>'+
      '<div class="table-wrap"><table><thead><tr><th>กิจกรรม</th><th>ทั้งหมด</th><th>ตัดสินแล้ว</th><th>รับรอง</th><th>ไม่รับรอง</th><th>ค้าง</th><th>Finalization</th><th>Verified Outcome</th></tr></thead><tbody>'+activityRows+'</tbody></table></div>'+
      '<p class="muted">Verified Outcome Rate ใช้ตัวหารเฉพาะ case ที่ผ่าน Human Decision แล้ว จึงไม่เอา case ค้างตรวจมาปะปนกับผลลัพธ์สุดท้าย</p></div>'+
      '<div class="split"><div class="panel"><h2>Exception Patterns หลัง Human Decision</h2>'+
      '<div class="table-wrap"><table><thead><tr><th>สาเหตุจาก Evidence Engine</th><th>จำนวน case</th></tr></thead><tbody>'+patternRows+'</tbody></table></div>'+
      '</div><div class="panel"><h2>Research Snapshot — แยกจาก Operational</h2>'+
      '<div class="hint"><b>ไม่ใช่คะแนนบุคลากร:</b> ส่วนนี้ใช้ตรวจคุณภาพกระบวนการวิจัยและโมเดลเท่านั้น</div>'+
      '<div class="analytics-kv">'+
        '<p><b>Deployed model:</b> '+esc(research.deployedModel?.version||"ยังไม่มี")+'</p>'+
        '<p><b>Locked Ground Truth:</b> '+esc(research.lockedGroundTruthCount||0)+'</p>'+
        '<p><b>Model ↔ Ground Truth comparable:</b> '+esc(research.comparableModelGroundTruthCount||0)+'</p>'+
        '<p><b>Agreement:</b> '+analyticsPct(research.modelGroundTruthAgreementRate)+'</p>'+
        '<p><b>Double-labeled cases:</b> '+esc(research.doubleLabeledCaseCount||0)+'</p>'+
        '<p><b>Reviewer agreement:</b> '+analyticsPct(research.reviewerAgreementRate)+'</p>'+
      '</div>'+
      '<div class="table-wrap"><table><thead><tr><th>TP</th><th>FP</th><th>TN</th><th>FN</th></tr></thead><tbody><tr><td>'+esc(cm.tp||0)+'</td><td>'+esc(cm.fp||0)+'</td><td>'+esc(cm.tn||0)+'</td><td>'+esc(cm.fn||0)+'</td></tr></tbody></table></div>'+
      '<p class="muted">Positive class = REVIEW_REQUIRED • การเปรียบเทียบใช้ deployed-model prediction กับ locked ground truth เท่านั้น</p></div></div>';
  }


  function pilotStatusBadge(status) {
    const cls=status==="READY"?"s-ok":status==="WATCH"?"s-warn":"s-bad";
    const label=status==="READY"?"พร้อมทดลองใช้":status==="WATCH"?"พร้อมแบบมีจุดต้องเฝ้าระวัง":"ยังไม่ควรเปิด Pilot";
    return '<span class="status '+cls+'">'+label+'</span>';
  }

  function pilotAlertLabel(code) {
    return ({
      DUPLICATE_NONVOID_ATTENDANCE:"พบ attendance ซ้ำในกิจกรรมเดียวกัน",
      CHECKOUT_BEFORE_CHECKIN:"เวลา Check-out อยู่ก่อน Check-in",
      FINAL_STATUS_WITHOUT_HUMAN_REVIEW:"มีผลสุดท้ายแต่ไม่พบ Human Review",
      NORMAL_VERIFY_WITH_SYSTEM_BLOCKERS:"รับรองปกติทั้งที่ Evidence Engine ยังมี blocker",
      HUMAN_REVIEW_REASON_MISSING:"Human Review เดิมไม่มีเหตุผลที่เพียงพอ",
      ENDED_ACTIVITY_RECORD_NOT_EVALUATED:"กิจกรรมจบแล้วแต่มี record ยังไม่ประเมินหลักฐาน"
    })[code]||code;
  }

  function pilotChecklistLabel(key, passed=true) {
    const passLabels={
      ACTIVITY_ENDED:"กิจกรรมสิ้นสุดแล้ว",
      ALL_RECORDS_EVALUATED:"ประเมินหลักฐานครบทุก record",
      NO_UNRESOLVED_HUMAN_REVIEW:"ไม่มี case ค้าง Human Review",
      NO_CRITICAL_DATA_QUALITY:"ไม่มีปัญหา Data Quality ระดับวิกฤต"
    };
    const failLabels={
      ACTIVITY_ENDED:"กิจกรรมยังไม่สิ้นสุด",
      ALL_RECORDS_EVALUATED:"ยังมี record ที่ยังไม่ประเมินหลักฐาน",
      NO_UNRESOLVED_HUMAN_REVIEW:"ยังมี case ค้าง Human Review",
      NO_CRITICAL_DATA_QUALITY:"มีปัญหา Data Quality ระดับวิกฤต"
    };
    return (passed?passLabels:failLabels)[key]||passLabels[key]||key;
  }

  async function renderPilotReadiness(v) {
    if(!can("ADMIN","STAFF")) throw new Error("FORBIDDEN");
    showLoading(v);
    const data=await api("/api/operations/pilot-readiness");
    const review=data.reviewMonitoring||{};
    const dq=data.dataQuality||{};
    const closing=data.activityClosing||{};
    const governance=data.governance||{};
    const aging=review.aging||{};
    const alerts=dq.alerts||[];
    const activities=closing.activities||[];

    const alertRows=alerts.length
      ? alerts.map(x=>'<tr><td>'+esc(x.severity)+'</td><td>'+esc(pilotAlertLabel(x.code))+'<div class="audit-code">'+esc(x.code)+'</div></td><td><b>'+esc(x.count)+'</b></td></tr>').join("")
      : '<tr><td colspan="3">ไม่พบ Data Quality alert จากกฎ V0.9</td></tr>';

    const activityRows=activities.length
      ? activities.map(a=>{
          const checks=(a.checklist||[]).map(x=>
            '<span class="status '+(x.passed?"s-ok":"s-warn")+'">'+(x.passed?"✓ ":"• ")+esc(pilotChecklistLabel(x.key,x.passed))+'</span>'
          ).join(" ");
          return '<tr>'+
            '<td><b>'+esc(a.title||a.activityId)+'</b><br><span class="muted">'+esc(a.category||"")+'</span></td>'+
            '<td>'+esc(a.recordCount||0)+'</td>'+
            '<td>'+esc(a.unevaluatedCount||0)+'</td>'+
            '<td>'+esc(a.unresolvedCount||0)+'</td>'+
            '<td>'+esc(a.criticalDataQualityCount||0)+'</td>'+
            '<td>'+(a.closeReady?'<span class="status s-ok">Close-ready</span>':'<span class="status s-warn">ยังไม่พร้อมปิด</span>')+'<div style="margin-top:6px">'+checks+'</div></td>'+
          '</tr>';
        }).join("")
      : '<tr><td colspan="6">ยังไม่มีกิจกรรมที่สิ้นสุดสำหรับตรวจ checklist</td></tr>';

    const activityCards=activities.length
      ? activities.map(a=>{
          const failed=(a.checklist||[]).filter(x=>!x.passed);
          const failedText=failed.length
            ? failed.map(x=>pilotChecklistLabel(x.key,x.passed)).join(" • ")
            : "ผ่านทุกเงื่อนไข";
          return '<article class="attendance-card">'+
            '<div class="attendance-card-head"><div><b>'+esc(a.title||a.activityId)+'</b><div class="muted">'+esc(a.category||"")+'</div></div>'+
            (a.closeReady?'<span class="status s-ok">Close-ready</span>':'<span class="status s-warn">ยังไม่พร้อมปิด</span>')+'</div>'+
            '<div class="attendance-meta">'+
              '<div><span>Records</span><b>'+esc(a.recordCount||0)+'</b></div>'+
              '<div><span>ยังไม่ Evaluate</span><b>'+esc(a.unevaluatedCount||0)+'</b></div>'+
              '<div><span>ค้าง Review</span><b>'+esc(a.unresolvedCount||0)+'</b></div>'+
              '<div><span>Critical</span><b>'+esc(a.criticalDataQualityCount||0)+'</b></div>'+
            '</div>'+
            '<div class="'+(a.closeReady?'alert ok':'alert warn')+'"><b>'+(a.closeReady?'พร้อมปิดกิจกรรม':'เหตุผลที่ยังปิดไม่ได้')+'</b><br>'+esc(failedText)+'</div>'+
          '</article>';
        }).join("")
      : '<div class="empty">ยังไม่มีกิจกรรมที่สิ้นสุดสำหรับตรวจ checklist</div>';

    v.innerHTML=
      (data.syntheticDemo?'<div class="alert warn"><b>DEMO / SYNTHETIC DATA</b> — ใช้ตรวจ workflow เท่านั้น ไม่ใช่สถานะระบบจริง</div>':'')+
      '<div class="panel"><div class="section-head"><div><h2>Pilot Readiness & Operational Monitoring</h2>'+
      '<p class="muted">ใช้เพื่อตรวจความพร้อมของกระบวนการ ไม่ใช้เป็นคะแนนรายบุคคล และ endpoint นี้ส่งเฉพาะข้อมูล aggregate</p></div>'+
      '<div>'+pilotStatusBadge(data.pilotStatus)+'</div></div>'+
      '<div class="grid cards">'+
        card("Review backlog",review.backlogCount||0)+
        card("เกินเป้าหมาย "+esc(review.targetHours||24)+" ชม.",review.overTargetCount||0)+
        card("Critical data alerts",dq.criticalAlertCount||0)+
        card("Warning data alerts",dq.warningAlertCount||0)+
        card("กิจกรรม Close-ready",closing.closeReadyCount||0)+
        card("กิจกรรมยังปิดไม่ได้",closing.notCloseReadyCount||0)+
      '</div>'+
      '<div class="hint"><b>เกณฑ์ Pilot:</b> CRITICAL data-quality issue → BLOCKED • backlog เกิน target / warning / กิจกรรมจบแล้วยังปิดไม่ได้ → WATCH • ไม่มีเงื่อนไขดังกล่าว → READY<br>'+
      '<b>Review target:</b> '+esc(review.targetHours||24)+' ชั่วโมง เป็นเป้าหมายการติดตามเชิงปฏิบัติการ ไม่ใช่ performance score ของผู้ตรวจ</div></div>'+

      '<div class="split"><div class="panel"><h2>Review Backlog Aging</h2>'+
      '<div class="grid cards">'+
        card("< 4 ชม.",aging.under4h||0)+
        card("4–24 ชม.",aging.h4to24||0)+
        card("24–48 ชม.",aging.h24to48||0)+
        card("≥ 48 ชม.",aging.over48h||0)+
      '</div>'+
      '<p><b>Oldest backlog:</b> '+(review.oldestBacklogHours==null?"—":analyticsNumber(review.oldestBacklogHours,1)+" ชม.")+'</p>'+
      '<p class="muted">Queue age เริ่มจาก Evidence Evaluation; หากกิจกรรมจบแล้วยังไม่ประเมิน จะเริ่มนับจากเวลาสิ้นสุดกิจกรรม</p></div>'+
      '<div class="panel"><h2>Governance Gate</h2>'+
      '<p>'+statusBadge(governance.humanFinalDecisionRequired?"VERIFIED":"REVIEW_REQUIRED")+' Human final decision required</p>'+
      '<p>'+statusBadge(governance.aiAutonomousDecision?"REVIEW_REQUIRED":"VERIFIED")+' AI autonomous decision = '+esc(String(Boolean(governance.aiAutonomousDecision)))+'</p>'+
      '<p>'+statusBadge(governance.groundTruthBlindedFromAiDuringLabeling?"VERIFIED":"REVIEW_REQUIRED")+' Ground Truth blinded from AI</p>'+
      '<p>'+statusBadge(governance.analyticsAggregateOnly?"VERIFIED":"REVIEW_REQUIRED")+' Aggregate analytics only</p>'+
      '<p><b>Deployed model:</b> '+esc(governance.deployedModel?.version||"ไม่มี — Pilot ยังทำงานได้โดยไม่ใช้ AI")+'</p>'+
      '<p class="muted">AI ไม่ใช่ prerequisite ของ Pilot เพราะแกนหลักคือ Evidence + Human Review + Audit Trail</p></div></div>'+

      '<div class="panel"><h2>Data Quality Alerts</h2>'+
      '<div class="table-wrap"><table><thead><tr><th>ระดับ</th><th>รายการตรวจพบ</th><th>จำนวน</th></tr></thead><tbody>'+alertRows+'</tbody></table></div></div>'+

      '<div class="panel"><h2>Activity Closing Checklist</h2>'+
      '<div class="table-wrap desktop-attendance"><table><thead><tr><th>กิจกรรม</th><th>Records</th><th>ยังไม่ Evaluate</th><th>ค้าง Review</th><th>Critical</th><th>Checklist</th></tr></thead><tbody>'+activityRows+'</tbody></table></div>'+
      '<div class="attendance-cards">'+activityCards+'</div>'+
      '<p class="muted">V0.9 คำนวณ Close-ready เท่านั้น ยังไม่ lock/close activity จริง เพื่อป้องกันการเปลี่ยนสถานะถาวรก่อนผ่าน Pilot acceptance</p></div>';
  }


  function releaseGateBadge(gate) {
    const go=gate==="GO";
    return '<span class="status '+(go?"s-ok":"s-bad")+'">'+(go?"GO — ผ่าน Release Gate":"HOLD — ยังไม่พร้อม Release")+'</span>';
  }

  function releaseScenarioLabel(status) {
    return '<span class="status '+(status==="PASS"?"s-ok":"s-warn")+'">'+esc(status)+'</span>';
  }

  async function renderReleaseGate(v) {
    if(!can("ADMIN","STAFF")) throw new Error("FORBIDDEN");
    showLoading(v);
    const data=await api("/api/operations/release-gate");
    const closure=data.activityClosure||{};
    const recovery=data.backupRecovery||{};
    const security=data.security||{};
    const scenarios=data.scenarios||[];
    const activities=closure.activities||[];

    const blockers=(data.blockers||[]).length
      ? '<div class="alert bad release-blockers"><b>Release blockers</b><div class="release-blocker-list">'+(data.blockers||[]).map(x=>'<div class="release-blocker-code">• '+esc(x).replaceAll("_","_<wbr>")+'</div>').join("")+'</div></div>'
      : '<div class="alert ok"><b>ไม่มี Release blocker จาก runtime gate</b></div>';

    const scenarioRows=scenarios.length
      ? scenarios.map(s=>'<tr><td><b>'+esc(s.title||s.id)+'</b><div class="audit-code">'+esc(s.id)+'</div></td><td>'+releaseScenarioLabel(s.status)+'</td><td><code>'+esc(JSON.stringify(s.evidence||{}))+'</code></td></tr>').join("")
      : '<tr><td colspan="3">ยังไม่มี acceptance scenario</td></tr>';

    const activityRows=activities.length
      ? activities.map(a=>{
          const closed=Boolean(a.alreadyClosed||a.pilotClosedAt);
          const checklist=(a.checklist||[]).map(x=>'<span class="status '+(x.passed?"s-ok":"s-warn")+'">'+(x.passed?"✓ ":"• ")+esc(pilotChecklistLabel(x.key,x.passed))+'</span>').join(" ");
          return '<tr>'+
            '<td><b>'+esc(a.title||a.activityId)+'</b><br><span class="muted">'+esc(a.category||"")+'</span></td>'+
            '<td>'+(closed?'<span class="status s-ok">Immutable Closed</span>':(a.closeReady?'<span class="status s-info">Close-ready</span>':'<span class="status s-warn">ยังปิดไม่ได้</span>'))+'</td>'+
            '<td>'+esc(a.unresolvedCount||0)+'</td>'+
            '<td>'+esc(a.unevaluatedCount||0)+'</td>'+
            '<td>'+checklist+'</td>'+
            '<td>'+(can("ADMIN")&&!closed&&a.closeReady?'<button class="btn mini warn closePilotActivity" data-id="'+esc(a.id||a.activityId)+'" data-title="'+esc(a.title||"")+'">ปิดกิจกรรมแบบ Immutable</button>':(closed?'<code>'+esc(a.pilotClosureHash||"")+'</code>':'—'))+'</td>'+
          '</tr>';
        }).join("")
      : '<tr><td colspan="6">ยังไม่มีกิจกรรมที่สิ้นสุด</td></tr>';

    const latest=data.latestReleaseDecision;
    v.innerHTML=
      (data.syntheticDemo?'<div class="alert warn"><b>DEMO / SYNTHETIC</b> — Demo Mode ถูกบังคับให้ HOLD เสมอ และไม่สามารถอนุมัติ Production GO ได้</div>':'')+
      '<div class="panel"><div class="section-head"><div><h2>ACTIVA-AI V1.0 Pilot Release Gate</h2>'+
      '<p class="muted">Release Gate ตรวจ readiness ของระบบและกระบวนการ ไม่ใช่คะแนนบุคลากร และ AI ไม่มีสิทธิ์อนุมัติ GO เอง</p></div>'+releaseGateBadge(data.gate)+'</div>'+
      blockers+
      '<div class="grid cards">'+
        card("Release version",data.releaseVersion||"—")+
        card("กิจกรรมจบแล้ว",closure.endedActivityCount||0)+
        card("Immutable closed",closure.closedCount||0)+
        card("ยังไม่ closed",closure.notClosedCount||0)+
        card("Backlog เกิน target",data.reviewMonitoring?.overTargetCount||0)+
        card("Recovery check",recovery.passed?"PASS":"REQUIRED")+
      '</div>'+
      '<div class="hint"><b>Security config:</b> QR signing '+(security.qrSigningReady?"✓":"✕")+' • Research hash salt '+(security.researchSaltReady?"✓":"✕")+
      '<br><b>AI:</b> ไม่เป็น prerequisite ของ Pilot; Human Final Decision + Audit Trail ยังคงเป็นแกนของระบบ</div></div>'+

      '<div class="panel"><h2>Acceptance Scenarios</h2>'+
      '<div class="table-wrap"><table><thead><tr><th>Scenario</th><th>Status</th><th>Evidence</th></tr></thead><tbody>'+scenarioRows+'</tbody></table></div></div>'+

      '<div class="panel"><h2>Immutable Activity Closure</h2>'+
      '<p class="muted">เมื่อปิดแล้ว ระบบจะ block การแก้ operational evidence, check-in/out, staff verification, void, re-evaluate และ Human Review ของกิจกรรมนั้น</p>'+
      '<div class="table-wrap release-closure-table"><table><thead><tr><th>กิจกรรม</th><th>สถานะ</th><th>ค้าง Review</th><th>ยังไม่ Evaluate</th><th>Checklist</th><th>Action / Hash</th></tr></thead><tbody>'+activityRows+'</tbody></table></div></div>'+

      '<div class="split"><div class="panel"><h2>Backup & Recovery Verification</h2>'+
      '<p class="muted">Production backup มี PII และต้องเก็บในที่ปลอดภัย ระบบไม่รวม QR cryptographic credentials เพื่อให้ credential เดิมใช้ไม่ได้หลัง disaster recovery</p>'+
      (can("ADMIN")?'<div class="actions"><button class="btn primary" id="downloadPilotBackup">ดาวน์โหลด Backup JSON</button></div>'+
      '<div class="field" style="margin-top:12px"><label>ตรวจไฟล์ Backup</label><input id="recoveryFile" type="file" accept=".json,application/json"></div>'+
      '<div class="actions"><button class="btn secondary" id="verifyRecovery">Recovery Check</button></div>':'<div class="hint">เฉพาะ ADMIN สามารถ export/verify backup ได้</div>')+
      '<div id="recoveryMsg"></div>'+
      '<p><b>ล่าสุด:</b> '+esc(recovery.lastPassedAt?fmt(recovery.lastPassedAt):"ยังไม่มี recovery check ที่ใช้ได้")+'</p></div>'+

      '<div class="panel"><h2>Final GO / HOLD Decision</h2>'+
      (latest?'<div class="hint"><b>Decision ล่าสุด:</b> '+esc(latest.action)+' • '+fmt(latest.createdAt)+'<br>'+esc(latest.metadata?.reason||"")+'</div>':'<div class="hint">ยังไม่มีการบันทึก release decision</div>')+
      (can("ADMIN")?'<div class="field"><label>เหตุผลการตัดสินใจ</label><textarea id="releaseReason" placeholder="ระบุเหตุผลอย่างน้อย 10 ตัวอักษร"></textarea></div>'+
      (data.deploymentTier!=="PRODUCTION"
        ? '<div class="alert warn"><b>STAGING guard:</b> ปุ่ม GO ถูกปิดโดยเจตนา • Production GO ทำได้เฉพาะ deploymentTier = PRODUCTION เท่านั้น</div>'
        : '')+
      '<div class="actions"><button class="btn bad" id="recordHold">บันทึก HOLD</button><button class="btn ok" id="recordGo" '+(data.gate==="GO"?"":"disabled")+' title="'+esc(data.gate==="GO"?"พร้อมบันทึก GO":"GO ถูกบล็อก: "+((data.blockers||[]).join(", ")||"release gate ยังไม่ผ่าน"))+'">บันทึก GO</button></div>':'<div class="hint">STAFF ดู gate ได้ แต่ ADMIN เป็นผู้บันทึก release decision</div>')+
      '<div id="releaseMsg"></div></div></div>';

    document.querySelectorAll(".closePilotActivity").forEach(btn=>btn.onclick=async()=>{
      const reason=prompt("เหตุผลการปิดกิจกรรม “"+(btn.dataset.title||"")+"” แบบ Immutable (อย่างน้อย 10 ตัวอักษร)");
      if(reason===null)return;
      try{
        await api("/api/operations/activities/"+encodeURIComponent(btn.dataset.id)+"/close",{method:"POST",body:JSON.stringify({reason})});
        await renderReleaseGate(v);
      }catch(e){v.insertAdjacentHTML("afterbegin",errorBox(e));}
    });

    const backupBtn=document.getElementById("downloadPilotBackup");
    if(backupBtn) backupBtn.onclick=async()=>{
      const host=document.getElementById("recoveryMsg");
      try{
        host.innerHTML='<div class="alert">กำลังสร้าง backup…</div>';
        const result=await api("/api/operations/backup");
        const blob=new Blob([JSON.stringify(result.backup,null,2)],{type:"application/json"});
        const href=URL.createObjectURL(blob);
        const a=document.createElement("a");
        a.href=href;
        a.download="ACTIVA-AI-"+String(result.backup.releaseVersion||"V1").replace(/[^A-Za-z0-9._-]/g,"-")+"-backup.json";
        document.body.appendChild(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(href),1000);
        host.innerHTML='<div class="alert ok">สร้าง backup แล้ว • checksum '+esc(result.backup.checksum)+'</div>';
      }catch(e){host.innerHTML=errorBox(e);}
    };

    const verifyBtn=document.getElementById("verifyRecovery");
    if(verifyBtn) verifyBtn.onclick=async()=>{
      const host=document.getElementById("recoveryMsg");
      const file=document.getElementById("recoveryFile").files?.[0];
      if(!file)return host.innerHTML='<div class="alert warn">กรุณาเลือกไฟล์ Backup JSON ก่อน</div>';
      try{
        const backup=JSON.parse(await file.text());
        const result=await api("/api/operations/recovery-check",{method:"POST",body:JSON.stringify({backup})});
        host.innerHTML='<div class="alert ok">Recovery Check ผ่าน • checksum '+esc(result.checksum)+' • ไม่ได้เขียนทับฐานข้อมูลจริง</div>';
        setTimeout(()=>renderReleaseGate(v),400);
      }catch(e){host.innerHTML=errorBox(e);}
    };

    const submitDecision=async(decision)=>{
      const host=document.getElementById("releaseMsg");
      const reason=document.getElementById("releaseReason")?.value.trim()||"";
      try{
        const result=await api("/api/operations/release-decision",{method:"POST",body:JSON.stringify({decision,reason})});
        host.innerHTML='<div class="alert '+(result.decision==="GO"?"ok":"warn")+'">บันทึก '+esc(result.decision)+' แล้ว</div>';
        setTimeout(()=>renderReleaseGate(v),350);
      }catch(e){host.innerHTML=errorBox(e);}
    };
    const hold=document.getElementById("recordHold");if(hold)hold.onclick=()=>submitDecision("HOLD");
    const go=document.getElementById("recordGo");if(go)go.onclick=()=>submitDecision("GO");
  }

  function field(label,id,placeholder,type,value) {
    return '<div class="field"><label>'+esc(label)+'</label><input id="'+id+'" type="'+(type||"text")+'" placeholder="'+esc(placeholder||"")+'" value="'+esc(value||"")+'"></div>';
  }
  function check(id,label,on) {
    return '<label class="check"><input type="checkbox" id="'+id+'" '+(on?"checked":"")+'> '+esc(label)+'</label>';
  }
  const checked = (id) => document.getElementById(id).checked;

  async function loadActivities() {
    return (await api("/api/activities")).activities || [];
  }

  function policyText(p) {
    if (!p) return "ยังไม่กำหนด";
    const labels = [
      ["qrRequired","QR"],["identityRequired","ตัวตน"],["checkinRequired","เข้า"],
      ["checkoutRequired","ออก"],["durationRequired","ระยะเวลา"],["staffRequired","เจ้าหน้าที่"],
      ["signatureRequired","ลายเซ็น"]
    ];
    return labels.filter(([k]) => p[k]).map(([,l]) => l).join(", ");
  }


  function userStatusLabel(status) {
    return status === "ACTIVE" ? "ใช้งาน" : "ปิดใช้งาน";
  }

  function roleOptions(selected) {
    const roles = [
      ["PARTICIPANT","บุคลากรทั่วไป / ผู้เข้าร่วมกิจกรรม"],
      ["STAFF","ผู้มีคุณสมบัติเป็น Reviewer"],
      ["ORGANIZER","ผู้มีสิทธิ์จัดกิจกรรมเป็นประจำ"],
      ["ADMIN","ผู้ดูแลระบบ IT / Governance"]
    ];
    return roles.map(([value,label]) =>
      '<option value="'+value+'" '+(value===selected?"selected":"")+'>'+label+'</option>'
    ).join("");
  }

  function parseCsvRows(text) {
    const rows=[]; let row=[]; let cell=""; let quoted=false;
    for(let i=0;i<text.length;i++){
      const ch=text[i], next=text[i+1];
      if(ch==='"'){
        if(quoted && next==='"'){cell+='"';i++;}
        else quoted=!quoted;
      } else if(ch==="," && !quoted){row.push(cell);cell="";}
      else if((ch==="\n" || ch==="\r") && !quoted){
        if(ch==="\r" && next==="\n") i++;
        row.push(cell);cell="";
        if(row.some(x=>String(x).trim()!=="")) rows.push(row);
        row=[];
      } else cell+=ch;
    }
    row.push(cell); if(row.some(x=>String(x).trim()!=="")) rows.push(row);
    return rows;
  }

  function normalizeUserCsv(text) {
    const rows=parseCsvRows(text);
    if(rows.length<2) throw new Error("CSV_NO_DATA");
    const norm=s=>String(s||"").trim().toLowerCase().replace(/\s+/g,"");
    const aliases={
      employeeId:["employeeid","employee_id","รหัสบุคลากร","รหัส"],
      name:["name","fullname","ชื่อ","ชื่อ-นามสกุล","ชื่อสกุล"],
      email:["email","อีเมล"],
      department:["department","departmentname","หน่วยงาน","สาขา"],
      positionTitle:["positiontitle","position","ตำแหน่ง","ตำแหน่งงาน"],
      role:["role","บทบาท"]
    };
    const header=rows[0].map(norm);
    const idx={};
    Object.entries(aliases).forEach(([key,names])=>{
      idx[key]=header.findIndex(h=>names.map(norm).includes(h));
    });
    if(idx.employeeId<0 || idx.name<0) throw new Error("CSV_REQUIRED_HEADERS");
    return rows.slice(1).map(r=>({
      employeeId:String(r[idx.employeeId]||"").trim().toUpperCase(),
      name:String(r[idx.name]||"").trim(),
      email:idx.email>=0?String(r[idx.email]||"").trim():"",
      department:idx.department>=0?String(r[idx.department]||"").trim():"",
      positionTitle:idx.positionTitle>=0?String(r[idx.positionTitle]||"").trim():"",
      role:idx.role>=0?String(r[idx.role]||"PARTICIPANT").trim().toUpperCase():"PARTICIPANT"
    })).filter(r=>r.employeeId && r.name);
  }

  async function renderUsersAdmin(v) {
    if (!can("ADMIN")) throw new Error("FORBIDDEN");
    showLoading(v);
    const data=await api("/api/users");
    const users=data.users||[];
    const active=users.filter(u=>u.status==="ACTIVE").length;
    const participants=users.filter(u=>u.role==="PARTICIPANT"&&u.status==="ACTIVE").length;
    const staff=users.filter(u=>u.role==="STAFF"&&u.status==="ACTIVE").length;

    v.innerHTML=
      '<div class="panel"><div class="section-head"><div><h2>บุคลากร / ผู้ใช้งาน</h2>'+
      '<p class="muted">ตำแหน่งองค์กร (เช่น คณบดี รองคณบดี ผู้ช่วยคณบดี หัวหน้าสำนักงาน หัวหน้างาน อาจารย์ เจ้าหน้าที่) แยกจากบทบาทระบบและสิทธิ์กิจกรรม เพื่อไม่ผูกอำนาจระบบกับชื่อตำแหน่งโดยอัตโนมัติ</p></div></div>'+
      '<div class="alert info"><b>Role Contract:</b> Position = ตำแหน่งงาน • Base Role = สิทธิ์พื้นฐาน • Activity Permission = สิทธิ์จัดกิจกรรม • Assignment = Co-organizer / Verifier รายกิจกรรม</div>'+
      '<div class="grid cards">'+card("ทั้งหมด",users.length)+card("ใช้งาน",active)+card("ผู้เข้าร่วม",participants)+card("เจ้าหน้าที่ตรวจสอบ",staff)+'</div></div>'+

      '<div class="split"><div class="panel"><h2>เพิ่มบุคลากรทีละคน</h2>'+
      '<div class="form-grid">'+
        field("รหัสบุคลากร","uEmp","เช่น 6612345")+
        field("ชื่อ–นามสกุล","uName","ชื่อผู้ใช้งาน")+
        field("อีเมล (ถ้ามี)","uEmail","name@university.ac.th","email")+
        field("หน่วยงาน / สาขา","uDept","เช่น เทคโนโลยีสารสนเทศ")+
        field("ตำแหน่งในองค์กร","uPosition","เช่น คณบดี / รองคณบดี / หัวหน้างาน / อาจารย์ / เจ้าหน้าที่")+
        '<div class="field"><label>บทบาทระบบพื้นฐาน</label><select id="uRole">'+roleOptions("PARTICIPANT")+'</select><small class="muted">สิทธิ์จัดกิจกรรมกำหนดแยกจากบทบาทระบบ</small></div>'+
      '</div>'+
      '<div class="actions"><button class="btn primary" id="createUser">เพิ่มบุคลากร</button></div><div id="userMsg"></div></div>'+

      '<div class="panel"><h2>นำเข้าจาก CSV</h2>'+
      '<p class="muted">รองรับหัวคอลัมน์: รหัสบุคลากร, ชื่อ, อีเมล, หน่วยงาน, ตำแหน่ง, บทบาท หรือ employeeId,name,email,department,positionTitle,role</p>'+
      '<div class="actions"><button class="btn secondary" id="userTemplate">ดาวน์โหลดไฟล์ตัวอย่าง</button></div>'+
      '<div class="field" style="margin-top:12px"><label>เลือกไฟล์ CSV UTF-8</label><input id="userCsv" type="file" accept=".csv,text/csv"></div>'+
      '<div class="actions"><button class="btn primary" id="importUsers">นำเข้าบุคลากร</button></div>'+
      '<div class="hint">การนำเข้าแบบชุดจะไม่สร้าง ADMIN และจะข้ามรหัสบุคลากรที่มีอยู่แล้ว เพื่อป้องกันการเขียนทับข้อมูลโดยไม่ตั้งใจ</div>'+
      '<div id="importMsg"></div></div></div>'+

      '<div id="permissionEditor"></div>'+
      '<div class="panel"><div class="section-head"><div><h2>รายชื่อบุคลากร</h2><p class="muted">ไม่ลบบัญชีที่เคยมีประวัติการใช้งาน ให้ใช้ “ปิดใช้งาน” เพื่อคง Audit Trail</p></div>'+
      '<div class="field compact-field"><input id="userSearch" placeholder="ค้นหารหัส ชื่อ หน่วยงาน..."></div></div>'+
      '<div id="userList"></div></div>';

    function renderList(){
      const q=document.getElementById("userSearch").value.trim().toLowerCase();
      const visible=users.filter(u=>[
        u.employeeId,u.name,u.email,u.department?.name,u.positionTitle,roleLabel(u.role),userStatusLabel(u.status)
      ].join(" ").toLowerCase().includes(q));

      document.getElementById("userList").innerHTML=
        '<div class="table-wrap desktop-attendance"><table><thead><tr><th>รหัส</th><th>ชื่อ</th><th>ตำแหน่ง</th><th>หน่วยงาน</th><th>บทบาทระบบ</th><th>สถานะ</th><th></th></tr></thead><tbody>'+
        visible.map(u=>'<tr><td>'+esc(u.employeeId)+'</td><td>'+esc(u.name)+'</td><td>'+esc(u.positionTitle||"—")+'</td><td>'+esc(u.department?.name||"—")+'</td><td>'+esc(roleLabel(u.role))+'</td><td>'+statusBadge(u.status==="ACTIVE"?"CONSISTENT":"INCOMPLETE")+' '+esc(userStatusLabel(u.status))+'</td><td>'+
          '<button class="btn mini secondary editUser" data-id="'+u.id+'">แก้ไข</button> '+
          '<button class="btn mini secondary permUser" data-id="'+u.id+'">สิทธิ์กิจกรรม</button> '+
          (u.employeeId!==session.employeeId?'<button class="btn mini '+(u.status==="ACTIVE"?"bad":"ok")+' toggleUser" data-id="'+u.id+'" data-status="'+u.status+'">'+(u.status==="ACTIVE"?"ปิดใช้งาน":"เปิดใช้งาน")+'</button>':'')+
        '</td></tr>').join("")+'</tbody></table></div>'+
        '<div class="attendance-cards">'+visible.map(u=>
          '<article class="attendance-card"><div class="attendance-card-head"><div><b>'+esc(u.employeeId)+'</b><div>'+esc(u.name)+'</div></div>'+
          '<span class="status '+(u.status==="ACTIVE"?"s-ok":"s-warn")+'">'+esc(userStatusLabel(u.status))+'</span></div>'+
          '<div class="attendance-meta"><span><b>ตำแหน่ง</b>'+esc(u.positionTitle||"—")+'</span><span><b>หน่วยงาน</b>'+esc(u.department?.name||"—")+'</span><span><b>บทบาทระบบ</b>'+esc(roleLabel(u.role))+'</span></div>'+
          (u.email?'<div class="muted">'+esc(u.email)+'</div>':'')+
          '<div class="actions"><button class="btn mini secondary editUser" data-id="'+u.id+'">แก้ไข</button>'+
          '<button class="btn mini secondary permUser" data-id="'+u.id+'">สิทธิ์กิจกรรม</button>'+
          (u.employeeId!==session.employeeId?'<button class="btn mini '+(u.status==="ACTIVE"?"bad":"ok")+' toggleUser" data-id="'+u.id+'" data-status="'+u.status+'">'+(u.status==="ACTIVE"?"ปิดใช้งาน":"เปิดใช้งาน")+'</button>':'')+
          '</div></article>'
        ).join("")+'</div>';

      document.querySelectorAll(".editUser").forEach(btn=>btn.onclick=()=>{
        const u=users.find(x=>x.id===btn.dataset.id); if(!u)return;
        document.getElementById("uEmp").value=u.employeeId;
        document.getElementById("uEmp").disabled=true;
        document.getElementById("uName").value=u.name||"";
        document.getElementById("uEmail").value=u.email||"";
        document.getElementById("uDept").value=u.department?.name||"";
        document.getElementById("uPosition").value=u.positionTitle||"";
        document.getElementById("uRole").value=u.role;
        const create=document.getElementById("createUser");
        create.textContent="บันทึกการแก้ไข";
        create.dataset.editId=u.id;
        window.scrollTo({top:0,behavior:"smooth"});
      });

      function openPermissionEditor(u){
        const host=document.getElementById("permissionEditor");
        const activeKeys=activityPermissionKeys(u);
        const currentRows=(u.activityPermissions||[]).filter(p=>typeof p!=="string"&&!p.revokedAt);
        const sharedFrom=currentRows.map(p=>p.validFrom).filter(Boolean)[0]||"";
        const sharedUntil=currentRows.map(p=>p.validUntil).filter(Boolean)[0]||"";
        const dateValue=(iso)=>iso?new Date(iso).toISOString().slice(0,10):"";

        host.innerHTML=
          '<div class="panel permission-editor"><div class="section-head"><div><h2>สิทธิ์การกำหนดกิจกรรม</h2>'+
          '<p><b>'+esc(u.employeeId+" • "+u.name)+'</b></p></div><button class="btn mini secondary" id="closePerm">ปิด</button></div>'+
          '<div class="permission-grid">'+ACTIVITY_PERMISSION_DEFS.map(([key,label,desc])=>
            '<label class="permission-option"><input type="checkbox" data-permission="'+key+'" '+(activeKeys.includes(key)?"checked":"")+'>'+
            '<span><b>'+esc(label)+'</b><small>'+esc(desc)+'</small><code>'+esc(key)+'</code></span></label>'
          ).join("")+'</div>'+
          '<div class="form-grid" style="margin-top:14px">'+
            '<div class="field"><label>เริ่มมีผล (ถ้าไม่ระบุ = ทันที)</label><input id="permFrom" type="date" value="'+esc(dateValue(sharedFrom))+'"></div>'+
            '<div class="field"><label>สิ้นสุดสิทธิ์ (ถ้าไม่ระบุ = ไม่หมดอายุ)</label><input id="permUntil" type="date" value="'+esc(dateValue(sharedUntil))+'"></div>'+
          '</div>'+
          '<div class="field"><label>เหตุผลการเพิ่ม/ลดสิทธิ์</label><textarea id="permReason" placeholder="เช่น ผู้รับผิดชอบโครงการปีงบประมาณ 2570 / สิ้นสุดการมอบหมาย"></textarea></div>'+
          '<div class="hint">การเอาเครื่องหมาย ✓ ออกจากสิทธิ์เดิม = ถอนสิทธิ์ทันที และบันทึกผู้ดำเนินการ/เหตุผลลง Audit Trail</div>'+
          '<div class="actions"><button class="btn primary" id="savePerm">บันทึกสิทธิ์</button></div><div id="permMsg"></div></div>';

        document.getElementById("closePerm").onclick=()=>{host.innerHTML="";};
        document.getElementById("savePerm").onclick=async()=>{
          const selected=[...host.querySelectorAll("[data-permission]:checked")].map(x=>x.dataset.permission);
          const reason=document.getElementById("permReason").value.trim();
          const msg=document.getElementById("permMsg");
          if(reason.length<3){msg.innerHTML='<div class="alert warn">กรุณาระบุเหตุผลการเพิ่ม/ลดสิทธิ์</div>';return;}
          const from=document.getElementById("permFrom").value;
          const until=document.getElementById("permUntil").value;
          try{
            const result=await api("/api/users/"+encodeURIComponent(u.id)+"/activity-permissions",{
              method:"PATCH",
              body:JSON.stringify({
                permissions:selected,
                validFrom:from?new Date(from+"T00:00:00").toISOString():null,
                validUntil:until?new Date(until+"T23:59:59").toISOString():null,
                reason
              })
            });
            msg.innerHTML='<div class="alert ok">บันทึกแล้ว • เพิ่ม '+esc(result.changes?.granted?.length||0)+' • ปรับ '+esc(result.changes?.updated?.length||0)+' • ถอน '+esc(result.changes?.revoked?.length||0)+'</div>';
            setTimeout(()=>renderUsersAdmin(v),500);
          }catch(e){msg.innerHTML=errorBox(e);}
        };
        host.scrollIntoView({behavior:"smooth",block:"start"});
      }

      document.querySelectorAll(".permUser").forEach(btn=>btn.onclick=()=>{
        const u=users.find(x=>x.id===btn.dataset.id); if(u)openPermissionEditor(u);
      });

      document.querySelectorAll(".toggleUser").forEach(btn=>btn.onclick=async()=>{
        const next=btn.dataset.status==="ACTIVE"?"INACTIVE":"ACTIVE";
        if(!confirm((next==="INACTIVE"?"ปิด":"เปิด")+"การใช้งานบัญชีนี้?")) return;
        try{
          await api("/api/users/"+encodeURIComponent(btn.dataset.id)+"/status",{method:"PATCH",body:JSON.stringify({status:next})});
          await renderUsersAdmin(v);
        }catch(e){alert(e.message);}
      });
    }

    document.getElementById("userSearch").oninput=renderList;
    renderList();

    document.getElementById("createUser").onclick=async()=>{
      const msg=document.getElementById("userMsg");
      const button=document.getElementById("createUser");
      const employeeId=document.getElementById("uEmp").value.trim().toUpperCase();
      const name=document.getElementById("uName").value.trim();
      const positionTitle=document.getElementById("uPosition").value.trim();
      if(!employeeId||!name){msg.innerHTML='<div class="alert warn">กรุณาระบุรหัสบุคลากรและชื่อ–นามสกุล</div>';return;}
      const payload={
        employeeId,name,
        email:document.getElementById("uEmail").value.trim()||null,
        department:document.getElementById("uDept").value.trim()||null,
        positionTitle:positionTitle||null,
        role:document.getElementById("uRole").value
      };
      try{
        if(button.dataset.editId){
          await api("/api/users/"+encodeURIComponent(button.dataset.editId),{method:"PATCH",body:JSON.stringify(payload)});
        }else{
          await api("/api/users",{method:"POST",body:JSON.stringify(payload)});
        }
        msg.innerHTML='<div class="alert ok">บันทึกข้อมูลบุคลากรแล้ว</div>';
        setTimeout(()=>renderUsersAdmin(v),350);
      }catch(e){msg.innerHTML=errorBox(e);}
    };

    document.getElementById("userTemplate").onclick=()=>{
      const csv="\uFEFFรหัสบุคลากร,ชื่อ,อีเมล,หน่วยงาน,ตำแหน่ง,บทบาท\nP101,สมชาย ตัวอย่าง,somchai@example.ac.th,เทคโนโลยีสารสนเทศ,อาจารย์,PARTICIPANT\nSTF101,สมหญิง ตัวอย่าง,somying@example.ac.th,สำนักงานคณะ,เจ้าหน้าที่รับผิดชอบตรวจสอบ,STAFF\n";
      download("activa-users-template.csv",csv,"text/csv;charset=utf-8");
    };

    document.getElementById("importUsers").onclick=async()=>{
      const msg=document.getElementById("importMsg");
      const file=document.getElementById("userCsv").files?.[0];
      if(!file){msg.innerHTML='<div class="alert warn">กรุณาเลือกไฟล์ CSV</div>';return;}
      try{
        const rows=normalizeUserCsv(await file.text());
        if(!rows.length) throw new Error("CSV_NO_VALID_ROWS");
        const result=await api("/api/users/import",{method:"POST",body:JSON.stringify({users:rows})});
        msg.innerHTML='<div class="alert ok">นำเข้าสำเร็จ '+esc(result.createdCount)+' คน • ข้าม '+esc(result.skippedCount)+' คน'+
          (result.errorCount?' • ผิดพลาด '+esc(result.errorCount)+' คน':'')+'</div>';
        setTimeout(()=>renderUsersAdmin(v),600);
      }catch(e){msg.innerHTML=errorBox(e);}
    };
  }

  async function renderActivities(v) {
    if (!canManageActivities()) throw new Error("FORBIDDEN");
    showLoading(v);
    const [activities, users, activityAttendance] = await Promise.all([
      loadActivities(),
      can("ADMIN") ? loadUsers() : Promise.resolve([]),
      loadAttendance().catch(()=>[])
    ]);
    const mayCreate = hasActivityPermission("CAN_CREATE_ACTIVITY");
    const eligibleOrganizers = users.filter(u =>
      u.status === "ACTIVE" &&
      (u.role === "ADMIN" || activityPermissionKeys(u).includes("CAN_CREATE_ACTIVITY"))
    );

    const createPanel = mayCreate
      ? '<div class="panel"><h2>สร้างกิจกรรม</h2><div class="form-grid">'+
        field("ชื่อกิจกรรม","aTitle","เช่น อบรมการใช้ AI")+
        '<div class="field"><label>ประเภทกิจกรรม</label><select id="aCat"><option>พัฒนาบุคลากร</option><option>ประชุม</option><option>บริการวิชาการ</option><option>วิจัย</option><option>ประกันคุณภาพ</option></select></div>'+
        field("วันที่","aDate","","date",new Date().toISOString().slice(0,10))+
        field("สถานที่","aLoc","ห้องประชุม")+
        (can("ADMIN") ?
          '<div class="field full"><label>ประเภทข้อมูลสำหรับ Phase 3 (กำหนดก่อนเริ่มกิจกรรม)</label>'+
          '<select id="aDataClass"><option value="UNCLASSIFIED">UNCLASSIFIED — ไม่ใช้ในงานวิจัย</option>'+
          '<option value="QA_TEST">QA_TEST — ทดสอบระบบเท่านั้น</option>'+
          '<option value="EMPIRICAL">EMPIRICAL — เก็บข้อมูลวิจัยจริง (ต้องเริ่มในอนาคต)</option></select>'+
          '<label class="check"><input type="checkbox" id="aEmpiricalAttest"> ยืนยันว่าเป็นกิจกรรมวิจัยจริง ไม่ใช่ QA/Demo และการจัดประเภทนี้ทำก่อนเริ่มกิจกรรม</label>'+
          '<small class="muted">ระบบไม่อนุญาตให้ยกระดับกิจกรรมเดิมย้อนหลังเป็น EMPIRICAL; สามารถกักกันข้อมูลที่ปนเปื้อนเป็น QA_TEST ได้เท่านั้น</small></div>'
          : '<div class="hint full">ประเภทข้อมูล: UNCLASSIFIED (ผู้ดูแลระบบต้องเป็นผู้กำหนดงานวิจัยจริงก่อนเริ่ม)</div>')+
        field("เวลาเริ่ม","aStart","","time","09:00")+
        field("เวลาสิ้นสุด","aEnd","","time","16:00")+
        field("เปิด Check-in QR","aCiOpen","","time","08:30")+
        field("ปิด Check-in QR","aCiClose","","time","09:30")+
        field("เปิดช่วง Check-out","aCoOpen","","time","15:30")+
        field("ปิดช่วง Check-out","aCoClose","","time","16:30")+
        '<div class="hint full"><b>กติกา QR:</b> สร้างและสแกน Check-in ได้เฉพาะช่วง “เปิด–ปิด Check-in QR” เท่านั้น • QR แต่ละใบมีอายุไม่เกิน 45 วินาที</div>'+
        (can("ADMIN")
          ? '<div class="field full"><label>ผู้จัดกิจกรรมหลัก</label><select id="primaryOrganizer">'+
            eligibleOrganizers.map(u=>'<option value="'+esc(u.id)+'" '+(u.id===session.id?"selected":"")+'>'+esc(u.employeeId+" • "+u.name)+'</option>').join("")+
            '</select><small class="muted">เลือกได้เฉพาะบุคลากรที่มีสิทธิ์ “สร้างกิจกรรม”</small></div>'
          : '<div class="hint full">ผู้จัดกิจกรรมหลัก: <b>'+esc(session.name)+'</b> (กำหนดอัตโนมัติจากผู้สร้างกิจกรรม)</div>')+
        '</div><h3>นโยบายหลักฐานของกิจกรรม</h3><div class="policy">'+
        check("pQr","QR กิจกรรม",true)+check("pId","ยืนยันตัวตน",true)+
        check("pIn","Check-in",true)+check("pOut","Check-out",true)+
        check("pDur","ระยะเวลา",true)+check("pStaff","Reviewer ยืนยัน",true)+
        check("pSig","ลายเซ็น",false)+
        '<div class="field"><label>สัดส่วนเวลาขั้นต่ำ</label><input id="pRatio" type="number" min="0" max="1" step=".05" value=".75"></div>'+
        '</div><div class="actions"><button class="btn primary" id="createAct">บันทึกกิจกรรม</button></div><div id="actMsg"></div></div>'
      : '<div class="panel"><div class="hint"><b>สิทธิ์ปัจจุบัน:</b> คุณจัดการกิจกรรมที่ได้รับสิทธิ์ได้ แต่ไม่มีสิทธิ์สร้างกิจกรรมใหม่</div></div>';

    const guestActivities=activities.filter(a=>["EMPIRICAL","QA_TEST"].includes(a.dataClassification)&&!a.pilotClosedAt&&new Date(a.checkoutCloseAt||a.endAt).getTime()>Date.now());
    const guestPanel=can("ADMIN") && appMode==="server"
      ? '<div class="panel"><h2>P3.2.3 — Guest Participant Pass (ไม่ต้องมีบัญชี)</h2>'+
        '<div class="hint"><b>การเก็บข้อมูลจริง:</b> เลือกกิจกรรม EMPIRICAL ที่สร้างไว้ก่อนเริ่ม • ใช้ Study Code นิรนามเดิมเมื่อบุคคลเดียวกันร่วมหลายกิจกรรม เพื่อป้องกันข้อมูลรั่วระหว่าง Train/Final Test • ห้ามใช้ชื่อ อีเมล หรือรหัสพนักงานเป็น Study Code</div>'+
        '<div class="form-grid"><div class="field"><label>กิจกรรม</label><select id="guestActivity">'+guestActivities.map(a=>'<option value="'+esc(a.id)+'">'+esc(activityChoiceLabel(a)+' • DATA '+a.dataClassification)+'</option>').join("")+'</select></div>'+
        '<div class="field"><label>Study Code (SUBJ-...; บันทึกทะเบียนจับคู่แบบปลอดภัยแยกต่างหาก)</label><input id="guestStudyCode" placeholder="SUBJ-EXAMPLE001"><button class="btn mini secondary" id="guestGenerateCode" type="button">สุ่ม Study Code</button></div>'+
        '<div class="field"><label>Consent Protocol Version</label><input id="guestConsentVersion" placeholder="ACTIVA-P3-CONSENT-V1"></div>'+
        '<div class="field full"><label>ข้อความขอความยินยอมฉบับที่ได้รับอนุมัติ (อย่างน้อย 30 ตัวอักษร)</label><textarea id="guestConsentText" rows="5" placeholder="วางข้อความที่ผ่านการอนุมัติจาก protocol ของงานวิจัยจริง ห้ามใช้ข้อความตัวอย่างเพื่อเก็บข้อมูลจริง"></textarea></div></div>'+
        '<label class="check"><input type="checkbox" id="guestAdminAttest"> ยืนยันว่าผู้นี้มีอยู่จริงและ Study Code ไม่ใช่ข้อมูลระบุตัวตน • ผู้เข้าร่วมจะต้องกดยินยอมด้วยตนเองใน Guest Page</label>'+
        '<div class="actions"><button class="btn primary" id="guestIssue" '+(!guestActivities.length?'disabled':'')+'>ออก Guest Pass (แสดงลิงก์ครั้งเดียว)</button><button class="btn secondary" id="guestList">รีเฟรชสถานะ Guest</button></div>'+
        '<div id="guestIssueMsg"></div><div id="guestListMsg"></div>'+
        '</div>' : "";
    v.innerHTML =
      '<div class="panel"><div id="activityCenter"></div></div>'+
      createPanel+guestPanel+
      '<div id="activityManager"></div>';

    const activityState={filter:"RELEVANT",search:"",page:1,pageSize:20};

    function activityLifecycleClient(a,now=Date.now()){
      const start=new Date(a.startAt).getTime(),end=new Date(a.endAt).getTime();
      if(now<start)return "UPCOMING";
      if(now>end)return "ENDED";
      return "ACTIVE";
    }
    async function renderActivityEdit(host,a){
      const life=activityLifecycleClient(a);
      const immutable=Boolean(a.pilotClosedAt);
      if(immutable || life==="ENDED"){
        host.innerHTML='<div class="panel activity-edit-panel">'+
          '<div class="section-head"><div><h2>แก้ไขกิจกรรม</h2><p><b>'+esc(a.title)+'</b> • #'+esc(shortActivityId(a))+'</p></div>'+
          '<button class="btn mini secondary" id="closeActivityEdit">ปิด</button></div>'+
          '<div class="alert warn"><b>'+(immutable?'กิจกรรมถูกปิดแบบ Immutable แล้ว':'กิจกรรมสิ้นสุดแล้ว')+'</b><br>'+
          (immutable?'ไม่สามารถแก้ข้อมูลกิจกรรมย้อนหลังได้':'ข้อมูลเวลาและ Evidence ถูกล็อกเพื่อรักษาความต่อเนื่องของ Attendance และ Audit Trail')+
          '</div></div>';
        document.getElementById("closeActivityEdit").onclick=()=>{host.innerHTML="";};
        host.scrollIntoView({behavior:"smooth",block:"start"});
        return;
      }

      const fullEdit=life==="UPCOMING";
      const activeEdit=life==="ACTIVE";
      const disableGoverned=fullEdit?"":"disabled";
      const policy=a.policy||{};
      const categories=["พัฒนาบุคลากร","ประชุม","บริการวิชาการ","วิจัย","ประกันคุณภาพ"];
      if(a.category&&!categories.includes(a.category))categories.push(a.category);
      const optionHtml=categories.map(x=>'<option '+(x===a.category?'selected':'')+'>'+esc(x)+'</option>').join("");
      const checkEdit=(id,label,value,disabled)=>'<label class="check '+(disabled?'is-disabled':'')+'"><input id="'+id+'" type="checkbox" '+(value?'checked':'')+' '+(disabled?'disabled':'')+'> '+esc(label)+'</label>';

      host.innerHTML='<div class="panel activity-edit-panel">'+
        '<div class="section-head"><div><h2>แก้ไขกิจกรรม</h2><p><b>'+esc(a.title)+'</b><br><span class="muted">#'+esc(shortActivityId(a))+' • '+(activeEdit?'กำลังดำเนินกิจกรรม':'ก่อนเริ่มกิจกรรม')+'</span></p></div>'+
        '<button class="btn mini secondary" id="closeActivityEdit">ปิด</button></div>'+
        (activeEdit
          ? '<div class="alert warn"><b>กิจกรรมกำลังดำเนินอยู่</b><br>แก้ได้เฉพาะชื่อ ประเภท และสถานที่ และต้องระบุเหตุผลอย่างน้อย 10 ตัวอักษร เวลาและ Evidence Policy ถูกล็อก</div>'
          : '<div class="alert info"><b>ก่อนเริ่มกิจกรรม</b><br>สามารถแก้รายละเอียด เวลา Check-in/Check-out และ Evidence Policy ได้ โดยคง Activity ID และผู้เข้าร่วม/Reviewer เดิมไว้</div>')+
        '<div class="form-grid">'+
          '<div class="field"><label>ชื่อกิจกรรม</label><input id="eTitle" value="'+esc(a.title)+'"></div>'+
          '<div class="field"><label>ประเภทกิจกรรม</label><select id="eCat">'+optionHtml+'</select></div>'+
          '<div class="field"><label>วันที่</label><input id="eDate" type="date" value="'+esc(localDateValue(a.startAt))+'" '+disableGoverned+'></div>'+
          '<div class="field"><label>สถานที่</label><input id="eLoc" value="'+esc(a.location||"")+'"></div>'+
          '<div class="field"><label>เวลาเริ่ม</label><input id="eStart" type="time" value="'+esc(localTimeValue(a.startAt))+'" '+disableGoverned+'></div>'+
          '<div class="field"><label>เวลาสิ้นสุด</label><input id="eEnd" type="time" value="'+esc(localTimeValue(a.endAt))+'" '+disableGoverned+'></div>'+
          '<div class="field"><label>เปิด Check-in QR</label><input id="eCiOpen" type="time" value="'+esc(localTimeValue(a.checkinOpenAt||new Date(new Date(a.startAt).getTime()-30*60000)))+'" '+disableGoverned+'></div>'+
          '<div class="field"><label>ปิด Check-in QR</label><input id="eCiClose" type="time" value="'+esc(localTimeValue(a.checkinCloseAt||new Date(new Date(a.startAt).getTime()+30*60000)))+'" '+disableGoverned+'></div>'+
          '<div class="field"><label>เปิดช่วง Check-out</label><input id="eCoOpen" type="time" value="'+esc(localTimeValue(a.checkoutOpenAt||new Date(new Date(a.endAt).getTime()-30*60000)))+'" '+disableGoverned+'></div>'+
          '<div class="field"><label>ปิดช่วง Check-out</label><input id="eCoClose" type="time" value="'+esc(localTimeValue(a.checkoutCloseAt||new Date(new Date(a.endAt).getTime()+30*60000)))+'" '+disableGoverned+'></div>'+
        '</div>'+
        '<h3>นโยบายหลักฐานของกิจกรรม</h3>'+
        '<div class="policy">'+
          checkEdit("eQr","QR กิจกรรม",policy.qrRequired!==false,!fullEdit)+
          checkEdit("eId","ยืนยันตัวตน",policy.identityRequired!==false,!fullEdit)+
          checkEdit("eIn","Check-in",policy.checkinRequired!==false,!fullEdit)+
          checkEdit("eOut","Check-out",policy.checkoutRequired!==false,!fullEdit)+
          checkEdit("eDur","ระยะเวลา",policy.durationRequired!==false,!fullEdit)+
          checkEdit("eStaff","Reviewer ยืนยัน",policy.staffRequired!==false,!fullEdit)+
          checkEdit("eSig","ลายเซ็น",Boolean(policy.signatureRequired),!fullEdit)+
          '<div class="field"><label>สัดส่วนเวลาขั้นต่ำ</label><input id="eRatio" type="number" min="0" max="1" step=".05" value="'+esc(policy.minDurationRatio??0.75)+'" '+disableGoverned+'></div>'+
        '</div>'+
        (activeEdit?'<div class="field edit-reason"><label>เหตุผลการแก้ไขระหว่างกิจกรรม</label><textarea id="eReason" placeholder="ระบุเหตุผลอย่างน้อย 10 ตัวอักษร"></textarea></div>':'')+
        '<div class="actions"><button class="btn primary" id="saveActivityEdit">บันทึกการแก้ไข</button><button class="btn secondary" id="cancelActivityEdit">ยกเลิก</button></div>'+
        '<div id="activityEditMsg"></div>'+
      '</div>';

      const close=()=>{host.innerHTML="";};
      document.getElementById("closeActivityEdit").onclick=close;
      document.getElementById("cancelActivityEdit").onclick=close;

      document.getElementById("saveActivityEdit").onclick=async()=>{
        const msg=document.getElementById("activityEditMsg");
        const save=document.getElementById("saveActivityEdit");
        const title=document.getElementById("eTitle").value.trim();
        const category=document.getElementById("eCat").value.trim();
        const location=document.getElementById("eLoc").value.trim();
        if(!title||!category||!location){
          msg.innerHTML='<div class="alert bad">กรุณากรอกชื่อ ประเภท และสถานที่ให้ครบ</div>';
          return;
        }

        const payload={title,category,location};
        if(fullEdit){
          const date=document.getElementById("eDate").value;
          const startDt=new Date(date+"T"+document.getElementById("eStart").value);
          const endDt=new Date(date+"T"+document.getElementById("eEnd").value);
          const ciOpenDt=new Date(date+"T"+document.getElementById("eCiOpen").value);
          const ciCloseDt=new Date(date+"T"+document.getElementById("eCiClose").value);
          const coOpenDt=new Date(date+"T"+document.getElementById("eCoOpen").value);
          const coCloseDt=new Date(date+"T"+document.getElementById("eCoClose").value);
          if([startDt,endDt,ciOpenDt,ciCloseDt,coOpenDt,coCloseDt].some(d=>Number.isNaN(d.getTime()))){
            msg.innerHTML='<div class="alert bad">กรุณาระบุวันที่และเวลาให้ครบ</div>';return;
          }
          if(endDt<=startDt){msg.innerHTML='<div class="alert bad">เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม</div>';return;}
          if(ciCloseDt<=ciOpenDt){msg.innerHTML='<div class="alert bad">เวลาปิด Check-in ต้องอยู่หลังเวลาเปิด</div>';return;}
          if(ciCloseDt>endDt){msg.innerHTML='<div class="alert bad">ช่วง Check-in ต้องปิดไม่เกินเวลาสิ้นสุดกิจกรรม</div>';return;}
          if(coCloseDt<=coOpenDt){msg.innerHTML='<div class="alert bad">เวลาปิด Check-out ต้องอยู่หลังเวลาเปิด</div>';return;}
          if(coOpenDt<startDt){msg.innerHTML='<div class="alert bad">ช่วง Check-out ต้องไม่เปิดก่อนกิจกรรมเริ่ม</div>';return;}
          payload.startAt=startDt.toISOString();
          payload.endAt=endDt.toISOString();
          payload.checkinOpenAt=ciOpenDt.toISOString();
          payload.checkinCloseAt=ciCloseDt.toISOString();
          payload.checkoutOpenAt=coOpenDt.toISOString();
          payload.checkoutCloseAt=coCloseDt.toISOString();
          payload.policy={
            qrRequired:document.getElementById("eQr").checked,
            identityRequired:document.getElementById("eId").checked,
            checkinRequired:document.getElementById("eIn").checked,
            checkoutRequired:document.getElementById("eOut").checked,
            durationRequired:document.getElementById("eDur").checked,
            staffRequired:document.getElementById("eStaff").checked,
            signatureRequired:document.getElementById("eSig").checked,
            minDurationRatio:Number(document.getElementById("eRatio").value||0.75),
          };
        }else{
          payload.changeReason=document.getElementById("eReason")?.value.trim()||"";
          if(payload.changeReason.length<10){
            msg.innerHTML='<div class="alert warn">กิจกรรมกำลังดำเนินอยู่ กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร</div>';return;
          }
        }

        save.disabled=true;
        save.textContent="กำลังบันทึก…";
        try{
          const result=await api("/api/activities/"+encodeURIComponent(a.id),{
            method:"PATCH",
            body:JSON.stringify(payload),
          });
          if(result.noChange){
            msg.innerHTML='<div class="alert">ไม่มีข้อมูลเปลี่ยนแปลง</div>';
            save.disabled=false;save.textContent="บันทึกการแก้ไข";return;
          }
          msg.innerHTML='<div class="alert ok"><b>แก้ไขกิจกรรมแล้ว</b><br>Activity ID เดิมยังคงอยู่'+(result.qrTokensRevoked?'<br>ยกเลิก QR ที่ยังไม่หมดอายุ '+esc(result.qrTokensRevoked)+' ใบ เนื่องจากเวลา/นโยบายเปลี่ยน':'')+'</div>';
          setTimeout(()=>renderActivities(v),450);
        }catch(e){
          const map={
            ACTIVITY_DUPLICATE:"มีอีกกิจกรรมที่ใช้ชื่อ สถานที่ และช่วงเวลาเดียวกันแล้ว",
            ACTIVITY_EDIT_RESTRICTED_DURING_ACTIVITY:"กิจกรรมกำลังดำเนินอยู่ จึงแก้เวลา/ช่วง QR/Evidence Policy ไม่ได้",
            ACTIVITY_EDIT_REASON_REQUIRED:"กรุณาระบุเหตุผลการแก้ไขอย่างน้อย 10 ตัวอักษร",
            ACTIVITY_EDIT_LOCKED_AFTER_END:"กิจกรรมสิ้นสุดแล้ว จึงล็อกข้อมูลเพื่อรักษา Audit Trail",
            ACTIVITY_PILOT_CLOSED_IMMUTABLE:"กิจกรรมถูกปิดแบบ Immutable แล้ว",
          };
          msg.innerHTML='<div class="alert bad"><b>บันทึกไม่สำเร็จ</b><br>'+esc(map[e?.message]||e?.message||"เกิดข้อผิดพลาด")+'</div>';
          save.disabled=false;save.textContent="บันทึกการแก้ไข";
        }
      };

      host.scrollIntoView({behavior:"smooth",block:"start"});
    }

    function activityReviewCount(activityId){
      return activityAttendance.filter(r=>(r.activity?.id||r.activityId)===activityId&&
        ["REVIEW_REQUIRED","INCOMPLETE","INCONSISTENT"].includes(evidenceStatusOf(r))&&
        !["VERIFIED","OVERRIDE_VERIFIED","REJECTED"].includes(finalStatusOf(r))).length;
    }
    function activityMatchesFilter(a,filter){
      const now=Date.now();
      const start=new Date(a.startAt).getTime(),end=new Date(a.endAt).getTime();
      const ci=clientCheckinWindowState(a);
      if(filter==="ACTIVE")return now>=start&&now<=end;
      if(filter==="CHECKIN")return ci.ok;
      if(filter==="TODAY")return new Date(a.startAt).toDateString()===new Date().toDateString();
      if(filter==="UPCOMING")return start>now;
      if(filter==="REVIEW")return activityReviewCount(a.id)>0;
      if(filter==="ENDED")return end<now;
      if(filter==="RELEVANT")return end>=now-24*60*60*1000;
      return true;
    }
    function renderActivityCenter(){
      const host=document.getElementById("activityCenter");if(!host)return;
      const term=activityState.search.trim().toLowerCase();
      let filtered=activities.filter(a=>activityMatchesFilter(a,activityState.filter)).filter(a=>{
        if(!term)return true;
        return [a.title,a.category,a.location,a.organizer?.name,a.organizer?.employeeId]
          .filter(Boolean).join(" ").toLowerCase().includes(term);
      });
      filtered.sort((a,b)=>{
        const al=activityLifecycleClient(a),bl=activityLifecycleClient(b);
        const rank={ACTIVE:0,UPCOMING:1,ENDED:2};
        if(rank[al]!==rank[bl])return rank[al]-rank[bl];
        return al==="ENDED"?new Date(b.startAt)-new Date(a.startAt):new Date(a.startAt)-new Date(b.startAt);
      });
      const pages=Math.max(1,Math.ceil(filtered.length/activityState.pageSize));
      activityState.page=Math.min(Math.max(1,activityState.page),pages);
      const pageRows=filtered.slice((activityState.page-1)*activityState.pageSize,activityState.page*activityState.pageSize);
      const filters=[
        ["RELEVANT","ที่เกี่ยวข้อง"],
        ["ACTIVE","กำลังดำเนินอยู่"],
        ["CHECKIN","เปิด Check-in"],
        ["TODAY","วันนี้"],
        ["UPCOMING","กำลังจะมาถึง"],
        ["REVIEW","มีรายการต้องตรวจ"],
        ["ENDED","สิ้นสุดแล้ว"],
        ["ALL","ประวัติทั้งหมด"]
      ];

      host.innerHTML=
        '<div class="section-head"><div><h2>ศูนย์กิจกรรม</h2><p class="muted">ค้นหาและกรองก่อน ไม่ต้องไล่ dropdown เมื่อมีกิจกรรมจำนวนมาก</p></div></div>'+
        '<div class="event-toolbar"><div class="field"><label>ค้นหากิจกรรม</label><input id="actSearch" value="'+esc(activityState.search)+'" placeholder="ชื่อกิจกรรม / ประเภท / สถานที่ / ผู้จัด"></div>'+
        '<div class="field"><label>สถานะ</label><select id="actFilter">'+filters.map(([k,l])=>'<option value="'+k+'" '+(activityState.filter===k?'selected':'')+'>'+l+'</option>').join("")+'</select></div></div>'+
        '<div class="result-meta">พบ '+filtered.length+' กิจกรรม • แสดง '+pageRows.length+' รายการในหน้านี้</div>'+
        '<div class="activity-center-list">'+(pageRows.length?pageRows.map(a=>{
          const life=activityLifecycleClient(a);
          const reviewCount=activityReviewCount(a.id);
          const lifecycleLabel=life==="ACTIVE"?"กำลังดำเนินอยู่":life==="UPCOMING"?"กำลังจะมาถึง":"สิ้นสุดแล้ว";
          return '<article class="activity-center-row">'+
            '<div class="activity-center-main"><b>'+esc(a.title)+'</b><span>'+esc(a.category)+' • '+fmt(a.startAt)+' → '+fmt(a.endAt)+' • DATA: '+esc(a.dataClassification||"UNCLASSIFIED")+'</span><small>'+esc(a.location)+' • ผู้จัด '+esc(a.organizer?.name||a.organizerId||"—")+' • #'+esc(shortActivityId(a))+(a.createdAt?' • สร้าง '+esc(fmt(a.createdAt)):'')+'</small></div>'+
            '<div class="activity-center-status"><span class="status '+(life==="ACTIVE"?"s-ok":life==="UPCOMING"?"s-info":"s-warn")+'">'+lifecycleLabel+'</span>'+
              (reviewCount?'<span class="status s-bad">ต้องตรวจ '+reviewCount+'</span>':'')+'</div>'+
            '<div class="activity-center-actions">'+
              '<button class="btn mini secondary openAttendanceActivity" data-id="'+esc(a.id)+'">ผู้เข้าร่วม</button>'+
              '<button class="btn mini secondary openQrActivity" data-id="'+esc(a.id)+'">QR</button>'+
              (canManageActivityClient(a)&&life!=="ENDED"&&!a.pilotClosedAt?'<button class="btn mini secondary editActivity" data-id="'+esc(a.id)+'">แก้ไข</button>':'')+
              (canManageActivityClient(a)?'<button class="btn mini primary manageActivity" data-id="'+esc(a.id)+'">จัดการ</button>':'')+
              (can("ADMIN")&&a.dataClassification!=="QA_TEST"?'<button class="btn mini secondary quarantineQaActivity" data-id="'+esc(a.id)+'">กักกันเป็น QA</button>':'')+
            '</div></article>';
        }).join(""):'<div class="empty">ไม่พบกิจกรรมตามเงื่อนไข</div>')+'</div>'+
        '<div class="pagination"><button class="btn mini secondary" id="actPrev" '+(activityState.page<=1?'disabled':'')+'>ก่อนหน้า</button><span>หน้า '+activityState.page+' / '+pages+'</span><button class="btn mini secondary" id="actNext" '+(activityState.page>=pages?'disabled':'')+'>ถัดไป</button></div>';

      const search=document.getElementById("actSearch");
      search.oninput=e=>{activityState.search=e.target.value;activityState.page=1;renderActivityCenter();const n=document.getElementById("actSearch");if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length);}};
      document.getElementById("actFilter").onchange=e=>{activityState.filter=e.target.value;activityState.page=1;renderActivityCenter();};
      document.getElementById("actPrev").onclick=()=>{activityState.page--;renderActivityCenter();};
      document.getElementById("actNext").onclick=()=>{activityState.page++;renderActivityCenter();};

      host.querySelectorAll(".quarantineQaActivity").forEach(btn=>btn.onclick=async()=>{
        const activity=activities.find(a=>a.id===btn.dataset.id);
        if(!activity)return;
        const reason=prompt("ยืนยันกักกันกิจกรรมเป็น QA_TEST อย่างถาวร (เหตุผลอย่างน้อย 10 ตัวอักษร):", "QA activity excluded from Phase 3 empirical research");
        if(reason===null)return;
        if(reason.trim().length<10){alert("กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร");return;}
        if(!confirm("ยืนยัน? กิจกรรมนี้และ Attendance ทั้งหมดจะถูกตัดออกจาก Research Export / Planning / ML อย่างถาวร และไม่สามารถยกระดับกลับเป็น EMPIRICAL"))return;
        btn.disabled=true;
        try{
          await api("/api/activities/"+encodeURIComponent(activity.id)+"/quarantine-qa",{
            method:"POST",body:JSON.stringify({reason:reason.trim()})
          });
          await renderActivities(v);
        }catch(e){alert(String(e?.message||e));btn.disabled=false;}
      });
      host.querySelectorAll(".editActivity").forEach(btn=>btn.onclick=()=>{
        const activity=activities.find(a=>a.id===btn.dataset.id);
        if(activity) renderActivityEdit(document.getElementById("activityManager"),activity);
      });
      host.querySelectorAll(".manageActivity").forEach(btn=>btn.onclick=()=>{
        renderActivityManagement(document.getElementById("activityManager"),btn.dataset.id);
      });
      host.querySelectorAll(".openAttendanceActivity").forEach(btn=>btn.onclick=()=>{
        sessionStorage.setItem(SELECTED_ACTIVITY_KEY,btn.dataset.id);setView("attendance");
      });
      host.querySelectorAll(".openQrActivity").forEach(btn=>btn.onclick=()=>{
        sessionStorage.setItem(SELECTED_ACTIVITY_KEY,btn.dataset.id);setView("qr");
      });
    }
    renderActivityCenter();

    const guestCodeGen=document.getElementById("guestGenerateCode");
    if(guestCodeGen)guestCodeGen.onclick=()=>{
      document.getElementById("guestStudyCode").value="SUBJ-"+crypto.randomUUID().replace(/-/g,"").slice(0,12).toUpperCase();
    };
    function displayIssuedGuest(response){
      const out=document.getElementById("guestIssueMsg");
      const link=location.origin+response.path;
      out.innerHTML='<div class="alert warn"><b>Guest Pass แสดงครั้งเดียว:</b> ส่งลิงก์ให้ผู้เข้าร่วมจริงโดยตรง ห้ามเผยภาพหรือ URL ที่มี token • หากรั่ว ให้ Revoke ทันที</div>'+
        '<div class="field"><label>Guest '+esc(response.guestRef)+'</label><input id="guestIssuedLink" readonly value="'+esc(link)+'"></div>'+
        '<div class="actions"><button class="btn secondary" id="guestCopyPass">คัดลอกลิงก์ Guest</button></div>'+
        '<div id="guestPassQR" style="margin-top:14px"></div>'+
        '<div class="hint">ผู้รับต้องยินยอมด้วยตนเองก่อน Check-in • บัตรนี้ไม่ใช่หลักฐานยืนยันตัวตน</div>';
      document.getElementById("guestCopyPass").onclick=async()=>{
        try{await navigator.clipboard.writeText(link);}catch{
          const input=document.getElementById("guestIssuedLink");input.select();document.execCommand("copy");
        }
        document.getElementById("guestCopyPass").textContent="คัดลอกแล้ว ✓";
      };
      if(window.QRCode)new QRCode(document.getElementById("guestPassQR"),{
        text:link,width:210,height:210,correctLevel:QRCode.CorrectLevel.M
      });
    }
    const guestListBtn=document.getElementById("guestList");
    if(guestListBtn)guestListBtn.onclick=async()=>{
      const act=document.getElementById("guestActivity")?.value;
      const out=document.getElementById("guestListMsg");
      if(!act)return;
      try{
        const response=await api("/api/activities/"+encodeURIComponent(act)+"/guest-passes");
        out.innerHTML='<div class="hint"><b>Registered Guest Passes:</b> '+esc(response.guests.length)+'</div>'+
          (response.guests.length?'<div class="table-wrap"><table><thead><tr><th>Guest Ref</th><th>Consent</th><th>Attendance</th><th>Status</th><th>Admin Actions</th></tr></thead><tbody>'+
          response.guests.map(g=>'<tr><td>GUEST-'+esc(g.guestRef)+'</td><td>'+(g.consentAccepted?"✓":"รอยินยอม")+'</td>'+
          '<td>'+(g.attendance?(g.attendance.checkoutAt?"Check-out ✓":g.attendance.checkinAt?"Check-in ✓":"—"):"—")+'</td>'+
          '<td>'+(g.withdrawn?"WITHDRAWN":g.revoked?"REVOKED":g.expired?"EXPIRED":"ACTIVE")+'</td>'+
          '<td><div class="actions">'+
          (!g.revoked?'<button class="btn mini secondary guestRevoke" data-id="'+esc(g.id)+'">Revoke</button>':'')+
          (g.revoked&&!g.withdrawn&&!g.attendance&&!g.expired?'<button class="btn mini secondary guestReissue" data-id="'+esc(g.id)+'">Reissue</button>':'')+
          (!g.withdrawn?'<button class="btn mini secondary guestWithdrawAdmin" data-id="'+esc(g.id)+'">บันทึกถอนความยินยอม</button>':'')+
          '</div></td></tr>').join("")+'</tbody></table></div>':'');
        out.querySelectorAll(".guestRevoke").forEach(btn=>btn.onclick=async()=>{
          const reason=prompt("Revoke Guest Pass: ระบุเหตุผล (อย่างน้อย 10 ตัวอักษร)","Pass security or participant request");
          if(reason===null)return;
          btn.disabled=true;
          try{
            await api("/api/activities/"+encodeURIComponent(act)+"/guest-passes/"+encodeURIComponent(btn.dataset.id)+"/revoke",{
              method:"POST",body:JSON.stringify({reason:reason.trim()})
            });
            guestListBtn.click();
          }catch(e){alert(e.message);btn.disabled=false;}
        });
        out.querySelectorAll(".guestReissue").forEach(btn=>btn.onclick=async()=>{
          const reason=prompt("Reissue unused revoked pass (consent must be renewed):","Secure pass replacement requested by participant");
          if(reason===null)return;
          btn.disabled=true;
          try{
            const result=await api("/api/activities/"+encodeURIComponent(act)+"/guest-passes/"+encodeURIComponent(btn.dataset.id)+"/reissue",{
              method:"POST",body:JSON.stringify({reason:reason.trim()})
            });
            displayIssuedGuest(result);
            guestListBtn.click();
          }catch(e){alert(e.message);btn.disabled=false;}
        });
        out.querySelectorAll(".guestWithdrawAdmin").forEach(btn=>btn.onclick=async()=>{
          if(!confirm("ผู้เข้าร่วมคนนี้ร้องขอถอนความยินยอมจริงหรือไม่? ข้อมูลวิจัยจะถูกตัดออกทันทีและยังเก็บ Audit")){
            return;
          }
          const reason=prompt("บันทึกเหตุผล/ช่องทางที่ได้รับคำขอถอนความยินยอม (อย่างน้อย 10 ตัวอักษร)","");
          if(reason===null)return;
          btn.disabled=true;
          try{
            await api("/api/activities/"+encodeURIComponent(act)+"/guest-passes/"+encodeURIComponent(btn.dataset.id)+"/withdraw",{
              method:"POST",body:JSON.stringify({reason:reason.trim(),participantRequestConfirmed:true})
            });
            guestListBtn.click();
          }catch(e){alert(e.message);btn.disabled=false;}
        });
      }catch(e){out.innerHTML=errorBox(e);}
    };
    const guestIssueBtn=document.getElementById("guestIssue");
    if(guestIssueBtn)guestIssueBtn.onclick=async()=>{
      const act=document.getElementById("guestActivity")?.value;
      const out=document.getElementById("guestIssueMsg");
      if(!act)return out.innerHTML='<div class="alert warn">ยังไม่มีกิจกรรม QA_TEST/EMPIRICAL ที่เปิดรับ Guest</div>';
      guestIssueBtn.disabled=true;
      try{
        const response=await api("/api/activities/"+encodeURIComponent(act)+"/guest-passes",{
          method:"POST",body:JSON.stringify({
            studyCode:document.getElementById("guestStudyCode").value,
            consentVersion:document.getElementById("guestConsentVersion").value,
            consentText:document.getElementById("guestConsentText").value,
            adminAttestation:document.getElementById("guestAdminAttest").checked
          })
        });
        displayIssuedGuest(response);
        guestListBtn?.click();
      }catch(e){out.innerHTML=errorBox(e);}
      finally{guestIssueBtn.disabled=false;}
    };

    const createBtn=document.getElementById("createAct");
    if(!createBtn) return;

    function shiftTime(value, minutes){
      const [h,m]=(value||"00:00").split(":").map(Number);
      const d=new Date(2000,0,1,h||0,m||0);
      d.setMinutes(d.getMinutes()+minutes);
      return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");
    }
    const syncDefaultWindows=()=>{
      const start=document.getElementById("aStart").value;
      const end=document.getElementById("aEnd").value;
      document.getElementById("aCiOpen").value=shiftTime(start,-30);
      document.getElementById("aCiClose").value=shiftTime(start,30);
      document.getElementById("aCoOpen").value=shiftTime(end,-30);
      document.getElementById("aCoClose").value=shiftTime(end,30);
    };
    document.getElementById("aStart").addEventListener("change",syncDefaultWindows);
    document.getElementById("aEnd").addEventListener("change",syncDefaultWindows);

    createBtn.onclick = async () => {
      const msg = document.getElementById("actMsg");
      const title = document.getElementById("aTitle").value.trim();
      if (!title) return msg.innerHTML = '<div class="alert bad">กรุณาระบุชื่อกิจกรรม</div>';
      const date = document.getElementById("aDate").value;
      const start = document.getElementById("aStart").value;
      const end = document.getElementById("aEnd").value;
      const ciOpen = document.getElementById("aCiOpen").value;
      const ciClose = document.getElementById("aCiClose").value;
      const coOpen = document.getElementById("aCoOpen").value;
      const coClose = document.getElementById("aCoClose").value;
      const startDt=new Date(date+"T"+start), endDt=new Date(date+"T"+end);
      const ciOpenDt=new Date(date+"T"+ciOpen), ciCloseDt=new Date(date+"T"+ciClose);
      const coOpenDt=new Date(date+"T"+coOpen), coCloseDt=new Date(date+"T"+coClose);
      if(endDt<=startDt) return msg.innerHTML='<div class="alert bad">เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม</div>';
      if(ciCloseDt<=ciOpenDt) return msg.innerHTML='<div class="alert bad">เวลาปิด Check-in ต้องอยู่หลังเวลาเปิด Check-in</div>';
      if(ciCloseDt>endDt) return msg.innerHTML='<div class="alert bad">ช่วง Check-in ต้องปิดไม่เกินเวลาสิ้นสุดกิจกรรม</div>';
      if(coCloseDt<=coOpenDt) return msg.innerHTML='<div class="alert bad">เวลาปิด Check-out ต้องอยู่หลังเวลาเปิด Check-out</div>';
      if(coOpenDt<startDt) return msg.innerHTML='<div class="alert bad">ช่วง Check-out ต้องไม่เปิดก่อนกิจกรรมเริ่ม</div>';
      createBtn.disabled=true;
      createBtn.textContent="กำลังบันทึก…";
      try {
        await api("/api/activities", {
          method:"POST",
          body:JSON.stringify({
            title,
            category:document.getElementById("aCat").value,
            dataClassification:document.getElementById("aDataClass")?.value || "UNCLASSIFIED",
            empiricalAttestation:document.getElementById("aEmpiricalAttest")?.checked === true,
            location:document.getElementById("aLoc").value || "ไม่ระบุ",
            startAt:startDt.toISOString(),
            endAt:endDt.toISOString(),
            checkinOpenAt:ciOpenDt.toISOString(),
            checkinCloseAt:ciCloseDt.toISOString(),
            checkoutOpenAt:coOpenDt.toISOString(),
            checkoutCloseAt:coCloseDt.toISOString(),
            primaryOrganizerId:document.getElementById("primaryOrganizer")?.value || session.id,
            policy:{
              qrRequired:checked("pQr"),identityRequired:checked("pId"),checkinRequired:checked("pIn"),
              checkoutRequired:checked("pOut"),durationRequired:checked("pDur"),staffRequired:checked("pStaff"),
              signatureRequired:checked("pSig"),minDurationRatio:Number(document.getElementById("pRatio").value || .75)
            }
          })
        });
        msg.innerHTML = '<div class="alert ok">บันทึกกิจกรรมแล้ว • จากนั้นกด “จัดผู้รับผิดชอบ/ผู้เข้าร่วม” เพื่อเพิ่ม Co-organizer ผู้ตรวจสอบ และกำหนดผู้เข้าร่วม</div>';
        setTimeout(() => renderActivities(v), 300);
      } catch (error) {
        if(error?.message==="ACTIVITY_DUPLICATE"){
          msg.innerHTML='<div class="alert warn"><b>กิจกรรมนี้ถูกบันทึกไว้แล้ว</b><br>ระบบหยุดการบันทึกซ้ำ กรุณาใช้รายการเดิมในศูนย์กิจกรรม</div>';
        }else{
          msg.innerHTML = errorBox(error);
        }
        createBtn.disabled=false;
        createBtn.textContent="บันทึกกิจกรรม";
      }
    };
  }

  function activityLifecycleLabel(value) {
    return ({
      BEFORE_START:"ก่อนเริ่มกิจกรรม",
      ACTIVE:"กำลังดำเนินกิจกรรม",
      ENDED:"กิจกรรมสิ้นสุดแล้ว"
    })[value] || value || "—";
  }

  function participationModeLabel(mode) {
    return ({OPEN:"บุคลากรทุกคน",ROSTER:"เฉพาะรายชื่อ",GROUP:"เฉพาะหน่วยงาน"})[mode] || mode || "บุคลากรทุกคน";
  }

  function activitiesTable(items) {
    if (!items.length) return '<div class="empty">ยังไม่มีกิจกรรม</div>';
    const row = (a) => {
      const primary=a.organizer?.name || a.organizerId || "—";
      const count=a._count?.participants ?? (a.participants||[]).length ?? 0;
      const manage=canManageActivityClient(a)
        ? '<button class="btn mini secondary manageActivity" data-id="'+esc(a.id)+'">จัดผู้รับผิดชอบ/ผู้เข้าร่วม</button>'
        : '';
      return '<tr><td><b>'+esc(a.title)+'</b><br><span class="muted">'+esc(a.category)+' • '+esc(a.id)+'</span></td>'+
        '<td>'+fmt(a.startAt)+'<br>ถึง '+fmt(a.endAt)+'<br><span class="muted">Check-in '+fmt(a.checkinOpenAt||new Date(new Date(a.startAt).getTime()-30*60000))+' → '+fmt(a.checkinCloseAt||new Date(new Date(a.startAt).getTime()+30*60000))+'</span></td>'+
        '<td>'+esc(a.location)+'</td>'+
        '<td>'+esc(primary)+'</td>'+
        '<td>'+esc(participationModeLabel(a.participationMode))+(a.participationMode==="ROSTER"?' • '+count+' คน':'')+'</td>'+
        '<td>'+esc(policyText(a.policy))+'</td><td>'+manage+'</td></tr>';
    };
    const cards=items.map(a=>{
      const primary=a.organizer?.name || a.organizerId || "—";
      const count=a._count?.participants ?? (a.participants||[]).length ?? 0;
      return '<article class="activity-card">'+
        '<div class="activity-card-head"><div><b>'+esc(a.title)+'</b><small>'+esc(a.category)+'</small></div><span class="status s-info">'+esc(participationModeLabel(a.participationMode))+'</span></div>'+
        '<div class="activity-meta"><span><b>วัน/เวลา</b>'+fmt(a.startAt)+' → '+fmt(a.endAt)+'</span><span><b>ช่วง Check-in QR</b>'+fmt(a.checkinOpenAt||new Date(new Date(a.startAt).getTime()-30*60000))+' → '+fmt(a.checkinCloseAt||new Date(new Date(a.startAt).getTime()+30*60000))+'</span><span><b>สถานที่</b>'+esc(a.location)+'</span>'+
        '<span><b>ผู้จัดกิจกรรมหลัก</b>'+esc(primary)+'</span><span><b>รายชื่อที่กำหนด</b>'+(a.participationMode==="ROSTER"?esc(count)+" คน":"—")+'</span></div>'+
        '<div class="muted">'+esc(policyText(a.policy))+'</div>'+
        (canManageActivityClient(a)?'<div class="actions"><button class="btn secondary manageActivity" data-id="'+esc(a.id)+'">จัดผู้รับผิดชอบ/ผู้เข้าร่วม</button></div>':'')+
        '</article>';
    }).join("");
    return '<div class="table-wrap desktop-activities"><table><thead><tr><th>กิจกรรม</th><th>วัน/เวลา</th><th>สถานที่</th><th>ผู้จัดหลัก</th><th>ผู้เข้าร่วม</th><th>Evidence Policy</th><th></th></tr></thead><tbody>'+
      items.map(row).join("")+'</tbody></table></div><div class="activity-cards">'+cards+'</div>';
  }

  function assignmentReadOnly(users, selectedIds, roleLabelText) {
    const byId=new Map((users||[]).map(u=>[u.id,u]));
    const selected=(selectedIds||[]).map(id=>byId.get(id)).filter(Boolean);
    return '<div class="assignment-readonly">'+
      '<div class="assignment-selected-summary"><b>'+esc(roleLabelText||"ผู้ได้รับมอบหมาย")+':</b> '+(selected.length?selected.length+" คน":"0 คน")+'</div>'+
      '<div class="actions">'+
        (selected.length
          ? selected.map(u=>'<span class="status s-info">'+esc(u.employeeId+" • "+u.name)+'</span>').join("")
          : '<span class="muted">ยังไม่มีผู้ได้รับมอบหมาย</span>')+
      '</div><div class="hint">โหมดอ่านอย่างเดียว • บัญชีนี้ไม่มีสิทธิ์เปลี่ยน assignment ของกิจกรรมนี้</div></div>';
  }

  function assignmentChecks(users, selectedIds, className, disabled, searchId, countId, exampleCode) {
    const selected=new Set(selectedIds||[]);
    const selectedUsers=users.filter(u=>selected.has(u.id));
    const selectedText=selectedUsers.length
      ? selectedUsers.map(u=>u.employeeId+" • "+u.name).join(", ")
      : "ยังไม่ได้เลือกใคร";
    return '<div class="assignment-tools">'+
      '<div class="field"><label>ค้นหาเพื่อเลือกรายชื่อ</label><input id="'+searchId+'" class="assignment-search" placeholder="พิมพ์รหัสหรือชื่อ เช่น '+esc(exampleCode||"P001")+'"></div>'+
      '<div class="assignment-selection-bar"><span id="'+countId+'" class="status s-info">เลือก '+selected.size+' คน</span>'+
      (!disabled?'<button type="button" class="btn mini secondary clearAssignmentSelection" data-target="'+className+'">ล้างที่เลือก</button>':'')+
      '</div></div>'+
      '<div id="'+countId+'Names" class="assignment-selected-summary"><b>รายชื่อที่เลือกจริง:</b> '+esc(selectedText)+'</div>'+
      '<div id="'+countId+'Hidden" class="alert warn assignment-hidden-warning" style="display:none"></div>'+
      '<div class="assignment-list" data-search-for="'+searchId+'">'+users.map(u=>
      '<label class="assignment-person" data-search="'+esc((u.employeeId+" "+u.name+" "+(u.department?.name||"")).toLowerCase())+'"><input type="checkbox" class="'+className+'" data-label="'+esc(u.employeeId+" • "+u.name)+'" value="'+esc(u.id)+'" '+(selected.has(u.id)?"checked":"")+' '+(disabled?"disabled":"")+'>'+
      '<span><b>'+esc(u.employeeId+" • "+u.name)+'</b><small>'+esc(u.department?.name||"ไม่ระบุหน่วยงาน")+'</small></span></label>'
    ).join("")+'</div>';
  }

  async function renderActivityManagement(host, activityId) {
    host.innerHTML='<div class="panel"><div class="loading">กำลังโหลดผู้รับผิดชอบและผู้เข้าร่วม…</div></div>';
    try {
      const [detail, users] = await Promise.all([
        api("/api/activities/"+encodeURIComponent(activityId)+"/manage"),
        loadUsers()
      ]);
      const a=detail.activity, rawCaps=detail.capabilities||{};
      const immutableClosed=Boolean(a.pilotClosedAt);
      const caps={
        ...rawCaps,
        canAssignCo: !immutableClosed && Boolean(rawCaps.canAssignCo),
        canAssignVerifier: !immutableClosed && Boolean(rawCaps.canAssignVerifier),
        canManageParticipants: !immutableClosed && Boolean(rawCaps.canManageParticipants),
      };
      const participationDisabled=caps.canManageParticipants?"":"disabled";
      const activeUsers=users.filter(u=>u.status==="ACTIVE");
      const coIds=(a.roleAssignments||[]).filter(x=>x.role==="CO_ORGANIZER").map(x=>x.userId);
      const verifierIds=(a.roleAssignments||[]).filter(x=>x.role==="VERIFIER").map(x=>x.userId);
      const rosterIds=(a.participants||[]).filter(x=>x.status!=="CANCELLED").map(x=>x.userId);
      const depts=[...new Map(activeUsers.filter(u=>u.department?.code).map(u=>[u.department.code,u.department])).values()];
      const allowedDepts=new Set(Array.isArray(a.allowedDepartmentCodes)?a.allowedDepartmentCodes:[]);

      host.innerHTML=
        '<div class="panel activity-manager"><div class="section-head"><div><h2>ผู้รับผิดชอบและผู้เข้าร่วมกิจกรรม</h2><p><b>'+esc(a.title)+'</b><br><span class="muted">#'+esc(shortActivityId(a))+(a.createdAt?' • สร้าง '+esc(fmt(a.createdAt)):'')+'</span></p></div><div class="actions manager-head-actions">'+(can("ADMIN")&&!immutableClosed?'<button class="btn mini bad" id="deleteEmptyActivity">ลบกิจกรรมว่าง</button>':'')+'<button class="btn mini secondary" id="closeActivityManager">ปิด</button></div></div>'+
        '<div class="hint"><b>ผู้จัดกิจกรรมหลัก:</b> '+esc(a.organizer?.employeeId+" • "+a.organizer?.name)+'</div>'+
        (immutableClosed?'<div class="alert info"><b>กิจกรรมถูกปิดแบบ Immutable แล้ว</b><br>รายชื่อผู้รับผิดชอบ ผู้ตรวจสอบ และผู้เข้าร่วมเป็นข้อมูลอ่านอย่างเดียว ไม่สามารถแก้ย้อนหลังได้</div>':'')+
        '<div class="split assignment-role-grid">'+
          '<section class="assignment-section assignment-section-co"><div class="assignment-section-title"><span class="assignment-step">1</span><div><h3>ผู้จัดกิจกรรมร่วม (Co-organizer)</h3><p class="muted">'+(caps.canAssignCo?'เลือกเฉพาะผู้ที่ต้องช่วยจัดกิจกรรมนี้ ถ้าไม่ต้องการให้ปล่อยเป็น 0 คน':'รายชื่อผู้จัดร่วมที่ได้รับมอบหมายในกิจกรรมนี้')+'</p></div></div>'+
            '<div class="assignment-governance">'+
              '<span class="status s-info">'+esc(activityLifecycleLabel(caps.lifecycle))+'</span>'+
              (a.assignmentsUpdatedAt?'<span class="muted">บันทึกล่าสุด '+esc(fmt(a.assignmentsUpdatedAt))+'</span>':'<span class="muted">ยังไม่เคยบันทึกการเปลี่ยนแปลงผู้รับผิดชอบ</span>')+
            '</div>'+
            (caps.lifecycle==="ACTIVE"?'<div class="alert warn">กิจกรรมกำลังดำเนินอยู่ การเปลี่ยนผู้จัดร่วมทำได้เฉพาะผู้มีสิทธิ์และต้องระบุเหตุผล ระบบจะบันทึก Audit Trail</div>':'')+
            (caps.lifecycle==="ENDED"?(caps.canAssignCo?'<div class="alert warn"><b>กิจกรรมสิ้นสุดแล้ว</b><br>แก้ไขผู้จัดร่วมได้เฉพาะ ADMIN พร้อมเหตุผล และจะถูกบันทึกเป็น Administrative Override</div>':'<div class="alert bad"><b>กิจกรรมสิ้นสุดแล้ว</b><br>รายชื่อผู้จัดร่วมถูกล็อก ผู้ใช้ทั่วไปแก้ไขไม่ได้</div>'):'')+
            (caps.canAssignCo
              ? assignmentChecks(activeUsers.filter(u=>u.id!==a.organizerId&&!verifierIds.includes(u.id)),coIds,"coAssign",false,"coSearch","coCount","ORG001")
              : assignmentReadOnly(users,coIds,"ผู้จัดกิจกรรมร่วม"))+
            (caps.canAssignCo&&caps.coChangeReasonRequired?'<div class="field"><label>'+(caps.coAdminOverrideRequired?'เหตุผลการแก้ไขหลังสิ้นสุดกิจกรรม':'เหตุผลการเปลี่ยนแปลงระหว่างกิจกรรม')+'</label><textarea id="coChangeReason" placeholder="ระบุเหตุผลอย่างน้อย 10 ตัวอักษร"></textarea></div>':'')+
            (caps.canAssignCo?'<div class="actions"><button class="btn primary" id="saveCo">'+(a.assignmentsUpdatedAt?'บันทึกการเปลี่ยนแปลง':'บันทึกผู้จัดร่วม')+'</button></div>':'')+
            '<div id="coAssignMsg"></div>'+
          '</section>'+
          '<section class="assignment-section assignment-section-verifier"><div class="assignment-section-title"><span class="assignment-step">2</span><div><h3>ผู้ตรวจสอบหลักฐานของกิจกรรม</h3><p class="muted">'+(caps.canAssignVerifier?'เลือกผู้ที่จะตรวจ Evidence/Human Review ของกิจกรรมนี้ เช่น STF001':'รายชื่อ Reviewer ที่ได้รับมอบหมายในกิจกรรมนี้')+'</p></div></div>'+
            '<div class="alert info"><b>Reviewer ของกิจกรรม</b><br>'+(caps.canAssignVerifier?'เลือกได้เฉพาะบัญชี STAFF และสิทธิ์นี้มีผลเฉพาะกิจกรรมนี้':'สิทธิ์ตรวจมีผลเฉพาะกิจกรรมนี้และแสดงแบบอ่านอย่างเดียวสำหรับบัญชีปัจจุบัน')+' ผู้จัดกิจกรรม/ผู้จัดร่วมไม่ควรเป็นผู้ตัดสิน Human Review ของกิจกรรมเดียวกัน</div>'+
            (caps.canAssignVerifier
              ? assignmentChecks(activeUsers.filter(u=>u.role==="STAFF"&&u.id!==a.organizerId&&!coIds.includes(u.id)),verifierIds,"verifierAssign",false,"verifierSearch","verifierCount","STF001")
              : assignmentReadOnly(users,verifierIds,"Reviewer ของกิจกรรม"))+
            (caps.canAssignVerifier?'<div class="actions"><button class="btn primary" id="saveVerifier">บันทึกผู้ตรวจสอบ</button></div>':'')+
            '<div id="verifierAssignMsg"></div>'+
          '</section>'+
        '</div>'+
        '<hr><section class="assignment-section assignment-section-participant"><div class="assignment-section-title"><span class="assignment-step">3</span><div><h3>กำหนดผู้เข้าร่วมกิจกรรม</h3><p class="muted">การเป็นผู้เข้าร่วมเป็นสถานะการเข้าร่วม ไม่ชนกับ Owner / Co-organizer / Reviewer บุคคลเดียวกันจึงมี Attendance ของตนเองได้</p></div></div>'+
        '<div class="alert info"><b>กติกา:</b> Owner / Co-organizer / Reviewer สามารถอยู่ในรายชื่อผู้เข้าร่วมได้ แต่ Reviewer ห้ามยืนยันหรือตัดสิน Attendance ของตนเอง ระบบจะให้ Reviewer คนอื่นตรวจแทน</div>'+
        '<div class="participation-modes">'+
          '<label><input type="radio" name="participationMode" value="OPEN" '+(a.participationMode==="OPEN"?"checked":"")+' '+participationDisabled+'> <b>บุคลากรทุกคน</b><small>บุคลากรที่ใช้งานอยู่สามารถสแกนเข้าร่วมได้</small></label>'+
          '<label><input type="radio" name="participationMode" value="ROSTER" '+(a.participationMode==="ROSTER"?"checked":"")+' '+participationDisabled+'> <b>เฉพาะรายชื่อที่กำหนด</b><small>เฉพาะบุคลากรที่เลือกไว้จึงสแกนเข้าร่วมได้</small></label>'+
          '<label><input type="radio" name="participationMode" value="GROUP" '+(a.participationMode==="GROUP"?"checked":"")+' '+participationDisabled+'> <b>เฉพาะหน่วยงาน</b><small>จำกัดตามหน่วยงานของบุคลากร</small></label>'+
        '</div>'+
        '<div id="rosterBox"><h4>เลือกรายชื่อบุคลากร</h4>'+assignmentChecks(activeUsers,rosterIds,"rosterPerson",!caps.canManageParticipants,"rosterSearch","rosterCount","P001")+'</div>'+
        '<div id="groupBox"><h4>เลือกหน่วยงาน</h4><div class="assignment-list">'+depts.map(d=>
          '<label class="assignment-person"><input type="checkbox" class="groupDept" value="'+esc(d.code)+'" '+(allowedDepts.has(d.code)?"checked":"")+' '+(!caps.canManageParticipants?"disabled":"")+'>'+
          '<span><b>'+esc(d.name)+'</b><small>'+esc(d.code)+'</small></span></label>'
        ).join("")+'</div></div>'+
        (caps.canManageParticipants?'<div class="actions"><button class="btn primary" id="saveParticipation">บันทึกผู้เข้าร่วม</button></div>':'')+
        '<div id="participantAssignMsg"></div></section></div>';

      const bindAssignmentTools=(searchId,className,countId)=>{
        const input=document.getElementById(searchId);
        const list=host.querySelector('.assignment-list[data-search-for="'+searchId+'"]');
        const count=document.getElementById(countId);
        const summary=document.getElementById(countId+"Names");
        const hiddenWarning=document.getElementById(countId+"Hidden");
        const applyFilter=()=>{
          if(!input||!list)return;
          const q=input.value.trim().toLowerCase();
          list.querySelectorAll('.assignment-person').forEach(row=>{
            row.style.display=!q||String(row.dataset.search||"").includes(q)?"flex":"none";
          });
          const hiddenChecked=[...list.querySelectorAll('.'+className+':checked')].filter(x=>x.closest(".assignment-person")?.style.display==="none");
          if(hiddenWarning){
            if(q&&hiddenChecked.length){
              hiddenWarning.style.display="block";
              hiddenWarning.innerHTML='<b>มีผู้ที่เลือกอยู่แต่ถูกซ่อนจากผลค้นหา '+hiddenChecked.length+' คน</b><br>'+
                esc(hiddenChecked.map(x=>x.dataset.label||x.value).join(", "))+
                '<div class="actions"><button type="button" class="btn mini secondary clearHiddenSelection">ล้างรายการที่ซ่อน</button></div>';
              const clearHidden=hiddenWarning.querySelector(".clearHiddenSelection");
              if(clearHidden)clearHidden.onclick=()=>{
                hiddenChecked.forEach(x=>{x.checked=false;});
                updateCount();
                applyFilter();
              };
            }else{
              hiddenWarning.style.display="none";
              hiddenWarning.innerHTML="";
            }
          }
        };
        const updateCount=()=>{
          const checked=[...host.querySelectorAll('.'+className+':checked')];
          if(count) count.textContent='เลือก '+checked.length+' คน';
          if(summary){
            const labels=checked.map(x=>x.dataset.label||x.value);
            summary.textContent='รายชื่อที่เลือกจริง: '+(labels.length?labels.join(", "):"ยังไม่ได้เลือกใคร");
          }
          applyFilter();
        };
        if(input) input.oninput=applyFilter;
        host.querySelectorAll('.'+className).forEach(x=>x.onchange=updateCount);
        updateCount();
      };

      bindAssignmentTools("coSearch","coAssign","coCount");
      bindAssignmentTools("verifierSearch","verifierAssign","verifierCount");
      bindAssignmentTools("rosterSearch","rosterPerson","rosterCount");

      host.querySelectorAll(".clearAssignmentSelection").forEach(btn=>btn.onclick=()=>{
        const cls=btn.dataset.target;
        host.querySelectorAll("."+cls+":checked").forEach(x=>{x.checked=false;x.dispatchEvent(new Event("change"));});
      });

      const updateMode=()=>{
        const mode=host.querySelector('input[name="participationMode"]:checked')?.value||"OPEN";
        document.getElementById("rosterBox").style.display=mode==="ROSTER"?"block":"none";
        document.getElementById("groupBox").style.display=mode==="GROUP"?"block":"none";
      };
      host.querySelectorAll('input[name="participationMode"]').forEach(x=>x.onchange=updateMode);
      updateMode();
      document.getElementById("closeActivityManager").onclick=()=>{host.innerHTML="";};
      const deleteEmpty=document.getElementById("deleteEmptyActivity");
      if(deleteEmpty) deleteEmpty.onclick=async()=>{
        const confirmText="ลบกิจกรรมว่างนี้หรือไม่?\n\n"+a.title+"\n#"+shortActivityId(a)+"\n\nระบบจะลบได้เฉพาะรายการที่ยังไม่มีผู้เข้าร่วม ผู้ตรวจสอบ QR หรือ Attendance เท่านั้น";
        if(!confirm(confirmText)) return;
        deleteEmpty.disabled=true;
        deleteEmpty.textContent="กำลังตรวจและลบ…";
        try{
          await api("/api/activities/"+encodeURIComponent(activityId),{method:"DELETE"});
          if(sessionStorage.getItem(SELECTED_ACTIVITY_KEY)===activityId) sessionStorage.removeItem(SELECTED_ACTIVITY_KEY);
          host.innerHTML='<div class="panel"><div class="alert ok"><b>ลบกิจกรรมว่างแล้ว</b><br>Audit Trail ถูกบันทึกไว้เรียบร้อย</div></div>';
          setTimeout(()=>setView("activities"),350);
        }catch(e){
          deleteEmpty.disabled=false;
          deleteEmpty.textContent="ลบกิจกรรมว่าง";
          if(e?.message==="ACTIVITY_DELETE_BLOCKED_HAS_LINKED_DATA"){
            host.insertAdjacentHTML("afterbegin",'<div class="alert warn"><b>ลบไม่ได้</b><br>กิจกรรมนี้มีข้อมูลเชื่อมโยงแล้ว จึงไม่ลบอัตโนมัติเพื่อรักษา Audit Trail</div>');
          }else{
            host.insertAdjacentHTML("afterbegin",errorBox(e));
          }
        }
      };

      const checkedValues=(selector)=>[...host.querySelectorAll(selector+":checked")].map(x=>x.value);
      async function saveAssignments(payload,message,msgId){
        const msg=document.getElementById(msgId);
        try{
          await api("/api/activities/"+encodeURIComponent(activityId)+"/assignments",{method:"PUT",body:JSON.stringify(payload)});
          msg.innerHTML='<div class="alert ok">'+esc(message)+'</div>';
          setTimeout(()=>renderActivityManagement(host,activityId),300);
        }catch(e){msg.innerHTML=errorBox(e);}
      }
      if(document.getElementById("saveCo")) document.getElementById("saveCo").onclick=async()=>{
        const reason=document.getElementById("coChangeReason")?.value.trim()||"";
        if(caps.coChangeReasonRequired&&reason.length<10){
          document.getElementById("coAssignMsg").innerHTML='<div class="alert warn">กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร</div>';
          return;
        }
        const msg=document.getElementById("coAssignMsg");
        try{
          const result=await api("/api/activities/"+encodeURIComponent(activityId)+"/assignments",{
            method:"PUT",
            body:JSON.stringify({coOrganizerIds:checkedValues(".coAssign"),changeReason:reason})
          });
          msg.innerHTML=result.noChange
            ? '<div class="alert">ไม่มีการเปลี่ยนแปลงรายชื่อผู้จัดร่วม</div>'
            : '<div class="alert ok">'+(caps.lifecycle==="ENDED"?'บันทึก Administrative Override แล้ว':'บันทึกการเปลี่ยนแปลงผู้จัดร่วมแล้ว')+'</div>';
          if(!result.noChange) setTimeout(()=>renderActivityManagement(host,activityId),350);
        }catch(e){msg.innerHTML=errorBox(e);}
      };
      if(document.getElementById("saveVerifier")) document.getElementById("saveVerifier").onclick=()=>saveAssignments({verifierIds:checkedValues(".verifierAssign")},"บันทึกผู้ตรวจสอบหลักฐานแล้ว","verifierAssignMsg");
      if(document.getElementById("saveParticipation")) document.getElementById("saveParticipation").onclick=async()=>{
        const msg=document.getElementById("participantAssignMsg");
        const mode=host.querySelector('input[name="participationMode"]:checked')?.value||"OPEN";
        try{
          await api("/api/activities/"+encodeURIComponent(activityId)+"/participants",{method:"PUT",body:JSON.stringify({
            mode,
            userIds:checkedValues(".rosterPerson"),
            departmentCodes:checkedValues(".groupDept")
          })});
          msg.innerHTML='<div class="alert ok">บันทึกเงื่อนไขผู้เข้าร่วมแล้ว</div>';
          setTimeout(()=>renderActivityManagement(host,activityId),300);
        }catch(e){msg.innerHTML=errorBox(e);}
      };
    } catch(error) {
      host.innerHTML='<div class="panel">'+errorBox(error)+'</div>';
    }
  }

  function clientEventWindowState(a, purpose="CHECKIN") {
    const p=String(purpose||"CHECKIN").toUpperCase();
    const start=new Date(a.startAt).getTime();
    const end=new Date(a.endAt).getTime();
    const open=p==="CHECKOUT"
      ? new Date(a.checkoutOpenAt||new Date(end-30*60000)).getTime()
      : new Date(a.checkinOpenAt||new Date(start-30*60000)).getTime();
    const close=p==="CHECKOUT"
      ? new Date(a.checkoutCloseAt||new Date(end+30*60000)).getTime()
      : new Date(a.checkinCloseAt||new Date(start+30*60000)).getTime();
    const now=Date.now();
    const prefix=p==="CHECKOUT"?"QR_CHECKOUT":"QR_CHECKIN";
    return {
      ok:now>=open&&now<=close,
      code:now<open?prefix+"_NOT_OPEN":now>close?prefix+"_CLOSED":prefix+"_OPEN",
      openAt:new Date(open).toISOString(),
      closeAt:new Date(close).toISOString(),
      purpose:p
    };
  }

  function clientCheckinWindowState(a){ return clientEventWindowState(a,"CHECKIN"); }
  function clientCheckoutWindowState(a){ return clientEventWindowState(a,"CHECKOUT"); }

  async function renderQr(v) {
    if (!(can("ADMIN") || hasActivityPermission("CAN_CREATE_ACTIVITY") || hasActivityPermission("CAN_EDIT_OWN_ACTIVITY") || hasActivityPermission("CAN_MANAGE_ALL_ACTIVITIES"))) throw new Error("FORBIDDEN");
    showLoading(v);
    const activities = (await loadActivities()).filter(canManageActivityClient);
    if (!activities.length) return v.innerHTML = '<div class="panel"><div class="empty">ยังไม่มีกิจกรรมสำหรับสร้าง QR</div></div>';

    v.innerHTML =
      '<div class="panel"><h2>Dynamic Event QR</h2>'+
      '<div class="event-toolbar">'+
        '<div class="field"><label>เลือกกิจกรรม</label><select id="qrAct">'+activities.map(a => '<option value="'+a.id+'">'+esc(activityChoiceLabel(a))+'</option>').join("")+'</select></div>'+
        '<div class="field"><label>ประเภท QR</label><select id="qrPurpose"><option value="CHECKIN">QR สำหรับ Check-in</option><option value="CHECKOUT">QR สำหรับ Check-out</option></select></div>'+
      '</div>'+
      '<div id="qrWindowInfo"></div>'+
      '<div class="actions"><button class="btn primary" id="newQr">สร้าง/หมุน QR ใหม่</button></div>'+
      '<div id="qrArea"></div>'+
      '<div class="hint">'+
        (appMode==="demo"
          ? '<b>Demo Mode:</b> QR แบบ portable สำหรับทดสอบข้ามอุปกรณ์ ไม่ใช่ลายมือชื่อ HMAC จริง'
          : '<b>Server Mode:</b> Token ลงลายมือชื่อ HMAC-SHA256 มี nonce, purpose และวันหมดอายุ')+
        '<br><b>CHECKIN</b> ใช้ได้เฉพาะ Check-in Window • <b>CHECKOUT</b> ใช้ได้เฉพาะ Check-out Window • QR คนละ purpose ใช้แทนกันไม่ได้</div></div>';

    const storedActivityId=sessionStorage.getItem(SELECTED_ACTIVITY_KEY);
    const qrSelect=document.getElementById("qrAct");
    if(storedActivityId&&[...qrSelect.options].some(o=>o.value===storedActivityId)) qrSelect.value=storedActivityId;

    const selectedActivity=()=>activities.find(a=>a.id===document.getElementById("qrAct").value);
    const selectedPurpose=()=>document.getElementById("qrPurpose").value;

    function updateWindowInfo() {
      const a=selectedActivity();
      const purpose=selectedPurpose();
      const state=clientEventWindowState(a,purpose);
      const info=document.getElementById("qrWindowInfo");
      const btn=document.getElementById("newQr");
      if(!a||!info||!btn)return;
      const isOut=purpose==="CHECKOUT";
      const label=state.ok
        ? (isOut?"เปิด Check-out อยู่":"เปิด Check-in อยู่")
        : state.code.endsWith("NOT_OPEN")
          ? (isOut?"ยังไม่เปิด Check-out":"ยังไม่เปิด Check-in")
          : (isOut?"ปิด Check-out แล้ว":"ปิด Check-in แล้ว");
      info.innerHTML='<div class="alert '+(state.ok?"ok":"warn")+'"><b>'+label+'</b><br>ช่วง '+(isOut?"Check-out":"Check-in")+': '+esc(fmt(state.openAt))+' → '+esc(fmt(state.closeAt))+'</div>';
      btn.disabled=!state.ok;
      btn.textContent=isOut?"สร้าง/หมุน Check-out QR":"สร้าง/หมุน Check-in QR";
    }

    async function issue() {
      const activityId=document.getElementById("qrAct").value;
      const purpose=selectedPurpose();
      qrState=await api("/api/activities/"+encodeURIComponent(activityId)+"/qr",{
        method:"POST",
        body:JSON.stringify({purpose})
      });
      draw();
    }

    let renderedQrToken=null;
    function draw() {
      if(!qrState)return;
      const remain=Math.max(0,Math.ceil((new Date(qrState.expiresAt).getTime()-Date.now())/1000));
      const area=document.getElementById("qrArea");
      if(!area)return;
      // Update only the countdown for an unchanged token. Rebuilding innerHTML
      // each second used to collapse an open test-token disclosure and redraw the QR.
      const countdown=area.querySelector("[data-qr-remain]");
      if(renderedQrToken===qrState.token && countdown){
        countdown.textContent=String(remain);
        return;
      }
      renderedQrToken=qrState.token;
      const purpose=qrState.purpose||selectedPurpose();
      const closeAt=purpose==="CHECKOUT"?qrState.checkoutCloseAt:qrState.checkinCloseAt;
      const label=purpose==="CHECKOUT"?"CHECK-OUT QR":"CHECK-IN QR";
      area.innerHTML=
        '<div class="qrbox" style="margin-top:18px">'+
          '<div class="qr-visual"><div id="qrcode" class="qr" aria-label="'+esc(label)+'"></div></div>'+
          '<div class="qr-meta">'+
            '<p class="qr-title"><b>'+label+'</b> • หมดอายุใน <b data-qr-remain>'+remain+'</b> วินาที</p>'+
            '<p class="muted">'+(purpose==="CHECKOUT"?"Check-out":"Check-in")+' ได้ถึง '+esc(fmt(closeAt))+'</p>'+
            '<details class="qr-token-details"><summary>แสดง Token สำหรับทดสอบ</summary><div class="token">'+esc(qrState.token)+'</div></details>'+
          '</div>'+
        '</div>';
      if(window.QRCode){
        const qrHost=document.getElementById("qrcode");
        const available=Math.max(180,Math.min(240,(area.clientWidth||280)-32));
        new QRCode(qrHost,{
          text:qrState.token,width:available,height:available,correctLevel:QRCode.CorrectLevel.L
        });
      }
    }

    function qrError(e){
      qrState=null;
      const area=document.getElementById("qrArea");
      const purpose=selectedPurpose();
      if(e?.message==="QR_CHECKIN_NOT_OPEN"||e?.message==="QR_CHECKOUT_NOT_OPEN"){
        const openAt=purpose==="CHECKOUT"?e.data?.checkoutOpenAt:e.data?.checkinOpenAt;
        const closeAt=purpose==="CHECKOUT"?e.data?.checkoutCloseAt:e.data?.checkinCloseAt;
        area.innerHTML='<div class="alert warn"><b>ยังไม่เปิดช่วง '+(purpose==="CHECKOUT"?"Check-out":"Check-in")+'</b><br>เปิด '+esc(fmt(openAt))+' ถึง '+esc(fmt(closeAt))+'</div>';
      }else if(e?.message==="QR_CHECKIN_CLOSED"||e?.message==="QR_CHECKOUT_CLOSED"){
        area.innerHTML='<div class="alert bad"><b>ปิดช่วง '+(purpose==="CHECKOUT"?"Check-out":"Check-in")+' แล้ว</b><br>ไม่สามารถสร้าง QR เพิ่มได้</div>';
      }else{
        area.innerHTML=errorBox(e);
      }
      updateWindowInfo();
    }

    function resetAndMaybeIssue(){
      qrState=null;
      const area=document.getElementById("qrArea");
      if(area)area.innerHTML="";
      updateWindowInfo();
      if(clientEventWindowState(selectedActivity(),selectedPurpose()).ok)issue().catch(qrError);
    }

    document.getElementById("newQr").onclick=()=>issue().catch(qrError);
    document.getElementById("qrAct").onchange=resetAndMaybeIssue;
    document.getElementById("qrPurpose").onchange=resetAndMaybeIssue;

    updateWindowInfo();
    if(clientEventWindowState(selectedActivity(),selectedPurpose()).ok)await issue().catch(qrError);

    qrTimer=setInterval(async()=>{
      updateWindowInfo();
      const state=clientEventWindowState(selectedActivity(),selectedPurpose());
      if(!state.ok){
        qrState=null;
        const area=document.getElementById("qrArea");
        if(area)area.innerHTML='<div class="empty">'+(state.code.endsWith("NOT_OPEN")?"รอเวลาเปิด "+(state.purpose==="CHECKOUT"?"Check-out":"Check-in"):"ปิดช่วง "+(state.purpose==="CHECKOUT"?"Check-out":"Check-in")+" แล้ว")+'</div>';
        return;
      }
      if(!qrState||qrState.purpose!==selectedPurpose()||new Date(qrState.expiresAt).getTime()<=Date.now()){
        try{await issue();}catch(e){qrError(e);}
      }else draw();
    },1000);
  }

  async function loadUsers() {
    if (can("PARTICIPANT") && !canManageActivities()) return [session];
    const data = await api("/api/users");
    return data.users || [];
  }

  async function loadAttendance() {
    return (await api("/api/attendance")).attendance || [];
  }

  function statusLabel(status) {
    const s = status || "NOT_EVALUATED";
    const labels = {
      NOT_EVALUATED:"ยังไม่ประเมิน",
      PENDING:"รอการตัดสิน",
      COMPLETE:"หลักฐานครบ",
      INCOMPLETE:"หลักฐานไม่ครบ",
      CONSISTENT:"สอดคล้อง",
      INCONSISTENT:"ไม่สอดคล้อง",
      REVIEW_REQUIRED:"ต้องตรวจสอบ",
      VERIFIED:"รับรองแล้ว",
      OVERRIDE_VERIFIED:"รับรองเป็นกรณีพิเศษ",
      REJECTED:"ไม่รับรอง",
      OPEN:"เปิดอยู่",
      ADJUDICATED:"ตัดสินแล้ว",
      LOCKED:"ล็อกแล้ว",
      REVIEW_REQUIRED:"ต้องตรวจสอบ",
      NO_REVIEW_REQUIRED:"ไม่ต้องตรวจเพิ่ม",
      CANDIDATE:"โมเดลผู้สมัคร",
      EVALUATED:"ประเมินแล้ว",
      APPROVED:"อนุมัติแล้ว",
      DEPLOYED:"นำไปใช้แล้ว",
      RETIRED:"ยุติการใช้",
      CHECKED_IN:"เช็กอินแล้ว",
      CHECKED_OUT:"เช็กเอาต์แล้ว",
      LATE:"มาสาย (กรณีพิเศษ)",
      EARLY_LEAVE:"ออกก่อนเวลา",
      ACTIVE:"กำลังเข้าร่วม"
    };
    return labels[s] || s;
  }

  function statusBadge(status) {
    const s = status || "NOT_EVALUATED";
    const cls = ["VERIFIED","COMPLETE","CONSISTENT","APPROVED","DEPLOYED","LOCKED"].includes(s) ? "s-ok" :
      ["OVERRIDE_VERIFIED","INCOMPLETE","ADJUDICATED","EVALUATED","LATE","EARLY_LEAVE"].includes(s) ? "s-warn" :
      ["REVIEW_REQUIRED","REJECTED","INCONSISTENT"].includes(s) ? "s-bad" : "s-info";
    return '<span class="status '+cls+'" title="'+esc(s)+'" data-code="'+esc(s)+'">'+esc(statusLabel(s))+'</span>';
  }

  function effectiveConsistencyResult(r) {
    const result = r?.consistencyResult || null;
    if (!result) return null;
    const evaluatedAt = new Date(result.evaluatedAt || result.updatedAt || 0).getTime();
    const changedAt = Math.max(
      r?.checkoutAt ? new Date(r.checkoutAt).getTime() : 0,
      r?.staffVerification?.verifiedAt ? new Date(r.staffVerification.verifiedAt).getTime() : 0
    );
    if (changedAt && (!evaluatedAt || evaluatedAt < changedAt)) return null;
    return result;
  }

  function evidenceStatusOf(r) {
    if (r.checkinAt && !r.checkoutAt) return "ACTIVE";
    return effectiveConsistencyResult(r)?.status || "NOT_EVALUATED";
  }

  function finalStatusOf(r) {
    return r.finalEvidenceStatus || "PENDING";
  }

  function evidenceReasonLabel(code) {
    const labels = {
      SHORT_DURATION:"ระยะเวลาเข้าร่วมไม่ถึงเกณฑ์",
      MISSING_QR:"ไม่มีหลักฐาน QR",
      MISSING_IDENTITY:"ยังไม่ยืนยันตัวตน",
      MISSING_CHECKIN:"ไม่มีเวลาเข้า",
      MISSING_CHECKOUT:"ไม่มีเวลาออก",
      MISSING_DURATION:"ไม่มีข้อมูลระยะเวลา",
      MISSING_STAFF_VERIFICATION:"ยังไม่มีการยืนยันโดยเจ้าหน้าที่",
      MISSING_SIGNATURE:"ยังไม่มีหลักฐานลายเซ็น",
      STAFF_ASSISTED_LATE_CHECKIN:"Check-in มาสายแบบเจ้าหน้าที่ช่วย (ติดภารกิจ/กรณีพิเศษ) ต้องตรวจสอบเหตุผล",
      CHECKOUT_QR_NOT_VERIFIED:"Check-out ไม่ได้ยืนยันด้วย Dynamic QR",
      STAFF_ASSISTED_CHECKOUT:"Check-out แบบเจ้าหน้าที่ช่วย ต้องตรวจสอบเหตุผล",
      DUPLICATE_SCAN:"พบการสแกนซ้ำ",
      TEMPORAL_CONFLICT:"ข้อมูลเวลาขัดแย้ง",
      STAFF_WITHOUT_CHECKIN:"มีการยืนยันโดยเจ้าหน้าที่แต่ไม่มีเวลาเข้า"
    };
    return labels[code] || code;
  }

  function evidenceReasonText(codes) {
    return (codes || []).map(code => evidenceReasonLabel(code)).join(" • ");
  }

  function recordOptionLabel(r) {
    const person = r.user?.employeeId || (r.guestParticipantId ? "GUEST-"+r.guestParticipantId.slice(-8) : r.userId) || "";
    const title = r.activity?.title || r.activityId || "";
    const inTime = r.checkinAt ? new Date(r.checkinAt).toLocaleTimeString("th-TH",{hour:"2-digit",minute:"2-digit"}) : "—";
    const outTime = r.checkoutAt ? new Date(r.checkoutAt).toLocaleTimeString("th-TH",{hour:"2-digit",minute:"2-digit"}) : "ยังไม่ออก";
    return person+" • "+title+" • "+inTime+" → "+outTime;
  }

  function activeDuplicateCount(rows) {
    const seen = new Set();
    let duplicates = 0;
    for (const r of rows) {
      const key = (r.guestParticipantId||r.user?.id||r.userId||"")+"|"+(r.activity?.id || r.activityId || "");
      if (seen.has(key)) duplicates++;
      else seen.add(key);
    }
    return duplicates;
  }

  function attendanceNeedsReview(r) {
    if (r.checkinAt && !r.checkoutAt) return false;
    const system=evidenceStatusOf(r);
    const final=finalStatusOf(r);
    return ["REVIEW_REQUIRED","INCOMPLETE","INCONSISTENT"].includes(system) || final==="REJECTED";
  }

  function attendanceFilterMatch(r, filter) {
    if(filter==="ACTIVE") return Boolean(r.checkinAt) && !r.checkoutAt;
    if(filter==="CHECKED_OUT") return Boolean(r.checkoutAt);
    if(filter==="WAIT_STAFF") return Boolean(r.checkinAt) && !r.staffVerification;
    if(filter==="NEEDS_REVIEW") return attendanceNeedsReview(r);
    if(filter==="NOT_EVALUATED") return evidenceStatusOf(r)==="NOT_EVALUATED";
    if(filter==="VERIFIED") return ["VERIFIED","OVERRIDE_VERIFIED"].includes(finalStatusOf(r));
    return true;
  }

  function attendanceStateBadge(r) {
    if(r.checkinAt && !r.checkoutAt) return '<span class="status s-info">กำลังเข้าร่วม</span>';
    if(attendanceNeedsReview(r)) return statusBadge("REVIEW_REQUIRED");
    if(["VERIFIED","OVERRIDE_VERIFIED"].includes(finalStatusOf(r))) return statusBadge(finalStatusOf(r));
    if(r.checkoutAt && !r.staffVerification) return '<span class="status s-warn">รอเจ้าหน้าที่</span>';
    if(evidenceStatusOf(r)==="NOT_EVALUATED") return statusBadge("NOT_EVALUATED");
    return statusBadge(finalStatusOf(r));
  }

  function attendanceSummary(rows) {
    return {
      total:rows.length,
      active:rows.filter(r=>r.checkinAt&&!r.checkoutAt).length,
      checkedOut:rows.filter(r=>r.checkoutAt).length,
      staff:rows.filter(r=>r.staffVerification).length,
      needsReview:rows.filter(attendanceNeedsReview).length,
      notEvaluated:rows.filter(r=>evidenceStatusOf(r)==="NOT_EVALUATED").length,
      verified:rows.filter(r=>["VERIFIED","OVERRIDE_VERIFIED"].includes(finalStatusOf(r))).length
    };
  }

  function compactAttendanceCard(r, actionButtons) {
    const u=r.user||{employeeId:r.guestParticipantId?"GUEST-"+r.guestParticipantId.slice(-8):"",name:r.guestParticipantId?"Accountless participant":""};
    const c=effectiveConsistencyResult(r);
    const reasons=[].concat(c?.missingCodes||[],c?.reasonCodes||[]);
    const pct=r.attendancePercentage==null?"—":Number(r.attendancePercentage).toFixed(1)+"%";
    const timeText=(r.checkinAt?new Date(r.checkinAt).toLocaleTimeString("th-TH",{hour:"2-digit",minute:"2-digit"}):"—")+
      " → "+(r.checkoutAt?new Date(r.checkoutAt).toLocaleTimeString("th-TH",{hour:"2-digit",minute:"2-digit"}):"ยังไม่ออก");

    return '<details class="attendance-compact">'+
      '<summary>'+
        '<span class="compact-person"><b>'+esc(u.employeeId||"")+'</b><span>'+esc(u.name||"")+'</span></span>'+
        '<span class="compact-time">'+esc(timeText)+'</span>'+
        '<span class="compact-state">'+attendanceStateBadge(r)+'</span>'+
      '</summary>'+
      '<div class="compact-detail">'+
        '<div class="compact-evidence-grid">'+
          '<span><b>เข้า</b>'+fmt(r.checkinAt)+'</span>'+
          '<span><b>ออก</b>'+fmt(r.checkoutAt)+'</span>'+
          '<span><b>ระยะเวลา</b>'+pct+'</span>'+
          '<span><b>เจ้าหน้าที่</b>'+(r.staffVerification?"✓":"—")+'</span>'+
          '<span><b>ผลระบบ</b>'+statusBadge(evidenceStatusOf(r))+'</span>'+
          '<span><b>ผลสุดท้าย</b>'+statusBadge(finalStatusOf(r))+'</span>'+
        '</div>'+
        '<div class="compact-reason"><b>เหตุผล/ข้อสังเกต:</b> '+esc(evidenceReasonText(reasons)||"ไม่มี")+'</div>'+
        (r.checkinExceptionReason?'<div class="compact-reason"><b>เหตุผล Check-in มาสาย'+(r.checkinExceptionCategory?' ('+esc(checkinCategoryLabel(r.checkinExceptionCategory))+')':'')+':</b> '+esc(r.checkinExceptionReason)+(r.hasCheckinEvidenceImage?' • 📎 มีรูปหลักฐานแนบ':'')+'</div>':'')+
        (r.checkoutExceptionReason?'<div class="compact-reason"><b>เหตุผล Check-out กรณีพิเศษ'+(r.checkoutExceptionCategory?' ('+esc(checkinCategoryLabel(r.checkoutExceptionCategory))+')':'')+':</b> '+esc(r.checkoutExceptionReason)+(r.hasCheckoutEvidenceImage?' • 📎 มีรูปหลักฐานแนบ':'')+'</div>':'')+
        (actionButtons?'<div class="actions compact-actions">'+
          '<button class="btn mini secondary dashManageBtn" data-id="'+r.id+'">จัดการรายการ</button>'+
          '<button class="btn mini primary dashEvalBtn" data-id="'+r.id+'" '+(!r.checkoutAt?'disabled title="รอ Check-out ก่อนประเมินหลักฐาน"':(r.staffVerification?"":"title=\"ยังไม่มีการยืนยันโดยเจ้าหน้าที่\""))+'>'+(!r.checkoutAt?'รอ Check-out':'ประเมินหลักฐาน')+'</button>'+
        '</div>':'')+
      '</div>'+
    '</details>';
  }

  function checkinCategoryLabel(code) {
    const map={
      TEACHING:"ติดงานสอน / คุมสอบ",
      OFFICIAL_DUTY:"ติดภารกิจราชการ / ประชุมซ้อน",
      EXTERNAL_REPRESENTATION:"ปฏิบัติงานนอกสถานที่ / นิเทศ",
      OTHER:"เหตุจำเป็นอื่น"
    };
    return map[String(code||"").toUpperCase()] || (code||"เหตุจำเป็นอื่น");
  }

  async function compressEvidenceImageFile(file) {
    if(!file) return null;
    const allowed=["image/jpeg","image/png","image/webp"];
    if(!allowed.includes(file.type)) throw new Error("รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WebP เท่านั้น");
    const rawDataUrl=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result||""));
      reader.onerror=()=>reject(new Error("อ่านไฟล์รูปภาพไม่สำเร็จ"));
      reader.readAsDataURL(file);
    });
    const img=await new Promise((resolve,reject)=>{
      const el=new Image();
      el.onload=()=>resolve(el);
      el.onerror=()=>reject(new Error("ไม่สามารถเปิดไฟล์รูปภาพนี้ได้"));
      el.src=rawDataUrl;
    });
    const maxEdge=1280;
    const scale=Math.min(1,maxEdge/Math.max(img.width||1,img.height||1));
    const width=Math.max(1,Math.round((img.width||1)*scale));
    const height=Math.max(1,Math.round((img.height||1)*scale));
    const canvas=document.createElement("canvas");
    canvas.width=width; canvas.height=height;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#ffffff";
    ctx.fillRect(0,0,width,height);
    ctx.drawImage(img,0,0,width,height);
    const qualities=[0.78,0.62,0.48];
    let bestUrl="";
    let bestBytes=Infinity;
    for(const q of qualities){
      const candidate=canvas.toDataURL("image/jpeg",q);
      const b64=candidate.split(",")[1]||"";
      const bytes=Math.floor((b64.length*3)/4);
      bestUrl=candidate; bestBytes=bytes;
      if(bytes<=420*1024) break;
    }
    if(bestBytes>500*1024) throw new Error("รูปภาพมีขนาดใหญ่เกินกำหนดหลังย่อขนาด กรุณาแคปเฉพาะส่วนตารางสอนแล้วลองใหม่");
    const baseName=String(file.name||"evidence.jpg").replace(/\.[^.]+$/,"")+".jpg";
    return {dataUrl:bestUrl,name:baseName,bytes:bestBytes};
  }

  function wireEvidenceImageViewer(container) {
    if(!container) return;
    container.querySelectorAll(".viewEvidenceImageBtn").forEach(btn=>{
      btn.onclick=async()=>{
        const attId=btn.dataset.attendanceId;
        const reqId=btn.dataset.requestId;
        const earlyCoId=btn.dataset.earlyCheckoutId;
        const source=btn.dataset.source||"checkin";
        const hostId=btn.dataset.host;
        const host=hostId?document.getElementById(hostId):null;
        if((!attId&&!reqId&&!earlyCoId)||!host) return;
        if(host.dataset.loaded==="1"){
          host.hidden=!host.hidden;
          return;
        }
        btn.disabled=true;
        const orig=btn.textContent;
        btn.textContent="กำลังโหลดรูปหลักฐาน…";
        try{
          const endpoint=earlyCoId
            ? "/api/early-checkout-requests/"+encodeURIComponent(earlyCoId)+"/evidence-image"
            : (reqId
              ? "/api/late-checkin-requests/"+encodeURIComponent(reqId)+"/evidence-image"
              : "/api/attendance/"+encodeURIComponent(attId)+"/evidence-image?source="+encodeURIComponent(source));
          const img=await api(endpoint);
          host.innerHTML=
            '<div style="margin-top:8px;padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc">'+
              '<div style="font-size:12px;color:#475569;margin-bottom:6px"><b>'+esc(img.name||"หลักฐานแนบ")+'</b> • SHA-256: <code>'+esc(String(img.sha256||"").slice(0,16))+'…</code></div>'+
              '<img src="'+esc(img.dataUrl)+'" alt="หลักฐานแนบประกอบการพิจารณา" style="max-width:100%;max-height:420px;border-radius:8px;display:block;border:1px solid #e2e8f0">'+
            '</div>';
          host.hidden=false;
          host.dataset.loaded="1";
          btn.textContent="📎 ซ่อน/แสดงรูปหลักฐาน";
        }catch(e){
          host.innerHTML=errorBox(e);
          host.hidden=false;
          btn.textContent=orig;
        }finally{
          btn.disabled=false;
        }
      };
    });
  }

  function lateRequestStatusBadge(status) {
    if(status==="APPROVED") return '<span class="status s-ok">อนุมัติแล้ว</span>';
    if(status==="REJECTED") return '<span class="status s-bad">ไม่อนุมัติ</span>';
    return '<span class="status s-warn">รอผู้จัดอนุมัติ</span>';
  }

  function lateCheckinApprovalPanel(requests) {
    const actionable=(requests||[]).filter(r=>r.canDecide);
    const pending=(requests||[]).filter(r=>r.status==="PENDING"&&(can("ADMIN")||r.canDecide));
    if(!actionable.length && !pending.length) return "";
    const list=actionable.length?actionable:pending;
    return '<div class="panel" id="lateRequestApprovalPanel"><div class="section-head"><div><h2>📋 คำขอ Check-in มาสายรออนุมัติ ('+list.length+' รายการ)</h2>'+
      '<p class="muted">อาจารย์/ผู้เข้าร่วมส่งคำขอและแนบหลักฐานด้วยตนเอง — เมื่อเห็นตัวจริงมาถึงห้องกิจกรรมแล้ว กด “อนุมัติ (รับเข้างาน)” ได้ใน 1 คลิก</p></div></div>'+
      list.map(req=>{
        const hostId="lateReqImgHost-"+esc(req.id);
        return '<div class="alert warn" style="margin-bottom:10px">'+
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'+
            '<div><b>'+esc((req.user?.employeeId||"")+" • "+(req.user?.name||""))+'</b> — '+esc(req.activity?.title||"กิจกรรม")+'</div>'+
            lateRequestStatusBadge(req.status)+
          '</div>'+
          '<div style="margin-top:6px"><b>ประเภท:</b> '+esc(checkinCategoryLabel(req.category))+' • <small>ส่งคำขอเมื่อ '+esc(fmt(req.requestedAt))+'</small></div>'+
          '<div style="margin-top:4px"><b>เหตุผล/อ้างอิง:</b> '+esc(req.reason||"")+'</div>'+
          (req.hasEvidenceImage
            ? '<div style="margin-top:6px"><button type="button" class="btn secondary mini viewEvidenceImageBtn" data-request-id="'+esc(req.id)+'" data-host="'+hostId+'">📎 ดูรูปหลักฐานแนบ</button><div id="'+hostId+'" hidden></div></div>'
            : '')+
          (req.canDecide
            ? '<div class="actions" style="margin-top:10px">'+
                '<button type="button" class="btn ok approveLateReqBtn" data-id="'+esc(req.id)+'">✓ อนุมัติ (รับเข้างาน)</button>'+
                '<button type="button" class="btn bad rejectLateReqBtn" data-id="'+esc(req.id)+'">✕ ปฏิเสธ</button>'+
              '</div><div id="lateReqActionMsg-'+esc(req.id)+'"></div>'
            : '')+
        '</div>';
      }).join("")+
      '</div>';
  }

  function earlyCheckoutApprovalPanel(requests) {
    const actionable=(requests||[]).filter(r=>r.canDecide);
    const pending=(requests||[]).filter(r=>r.status==="PENDING"&&(can("ADMIN")||r.canDecide));
    if(!actionable.length && !pending.length) return "";
    const list=actionable.length?actionable:pending;
    return '<div class="panel" id="earlyCheckoutApprovalPanel"><div class="section-head"><div><h2>📋 คำขอ Check-out กรณีพิเศษรออนุมัติ ('+list.length+' รายการ)</h2>'+
      '<p class="muted">อาจารย์/ผู้เข้าร่วมแจ้งออกก่อนเวลาหรือติดภารกิจ — เมื่ออนุมัติ ระบบจะบันทึกเวลาออกตามเวลาที่แจ้งขอออกจริง (ไม่เพิ่มเวลาเกินจริง) และส่งเข้าคิว Human Review</p></div></div>'+
      list.map(req=>{
        const hostId="earlyCoImgHost-"+esc(req.id);
        return '<div class="alert warn" style="margin-bottom:10px">'+
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'+
            '<div><b>'+esc((req.user?.employeeId||"")+" • "+(req.user?.name||""))+'</b> — '+esc(req.activity?.title||"กิจกรรม")+'</div>'+
            lateRequestStatusBadge(req.status)+
          '</div>'+
          '<div style="margin-top:6px"><b>ประเภท:</b> '+esc(checkinCategoryLabel(req.category))+' • <small>แจ้งขอออกเมื่อ '+esc(fmt(req.requestedAt))+'</small></div>'+
          '<div style="margin-top:4px"><b>เหตุผล/อ้างอิง:</b> '+esc(req.reason||"")+'</div>'+
          (req.hasEvidenceImage
            ? '<div style="margin-top:6px"><button type="button" class="btn secondary mini viewEvidenceImageBtn" data-early-checkout-id="'+esc(req.id)+'" data-host="'+hostId+'">📎 ดูรูปหลักฐานแนบ</button><div id="'+hostId+'" hidden></div></div>'
            : '')+
          (req.canDecide
            ? '<div class="actions" style="margin-top:10px">'+
                '<button type="button" class="btn ok approveEarlyCoBtn" data-id="'+esc(req.id)+'">✓ อนุมัติ (บันทึกเวลาออก)</button>'+
                '<button type="button" class="btn bad rejectEarlyCoBtn" data-id="'+esc(req.id)+'">✕ ปฏิเสธ</button>'+
              '</div><div id="earlyCoActionMsg-'+esc(req.id)+'"></div>'
            : '')+
        '</div>';
      }).join("")+
      '</div>';
  }

  function myLateRequestsHtml(requests) {
    const mine=(requests||[]).filter(r=>r.userId===session?.id || r.user?.employeeId===session?.employeeId);
    if(!mine.length) return "";
    return '<div style="margin-top:12px"><b>คำขอ Check-in มาสายของฉัน</b>'+
      mine.slice(0,5).map(req=>{
        const hostId="myLateReqImg-"+esc(req.id);
        return '<div class="alert '+(req.status==="APPROVED"?"ok":(req.status==="REJECTED"?"bad":"warn"))+'" style="margin-top:6px">'+
          '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>'+esc(req.activity?.title||"กิจกรรม")+'</b>'+lateRequestStatusBadge(req.status)+'</div>'+
          '<div style="margin-top:4px"><small>'+esc(checkinCategoryLabel(req.category))+' • '+esc(fmt(req.requestedAt))+'</small><br>'+esc(req.reason||"")+'</div>'+
          (req.status==="APPROVED"?'<div style="margin-top:4px"><small><b>ขั้นตอนต่อไป:</b> เข้าร่วมกิจกรรมและสแกน <b>Check-out QR</b> ตอนเลิกงานตามปกติ</small></div>':'')+
          (req.status==="REJECTED"&&req.decisionNote?'<div style="margin-top:4px"><small><b>เหตุผลที่ไม่อนุมัติ:</b> '+esc(req.decisionNote)+'</small></div>':'')+
          (req.hasEvidenceImage?'<div style="margin-top:6px"><button type="button" class="btn secondary mini viewEvidenceImageBtn" data-request-id="'+esc(req.id)+'" data-host="'+hostId+'">📎 ดูรูปที่แนบไว้</button><div id="'+hostId+'" hidden></div></div>':'')+
        '</div>';
      }).join("")+'</div>';
  }

  function myEarlyCheckoutRequestsHtml(requests) {
    const mine=(requests||[]).filter(r=>r.userId===session?.id || r.user?.employeeId===session?.employeeId);
    if(!mine.length) return "";
    return '<div style="margin-top:12px"><b>คำขอ Check-out กรณีพิเศษของฉัน</b>'+
      mine.slice(0,5).map(req=>{
        const hostId="myEarlyCoImg-"+esc(req.id);
        return '<div class="alert '+(req.status==="APPROVED"?"ok":(req.status==="REJECTED"?"bad":"warn"))+'" style="margin-top:6px">'+
          '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>'+esc(req.activity?.title||"กิจกรรม")+'</b>'+lateRequestStatusBadge(req.status)+'</div>'+
          '<div style="margin-top:4px"><small>'+esc(checkinCategoryLabel(req.category))+' • แจ้งออกเมื่อ '+esc(fmt(req.requestedAt))+'</small><br>'+esc(req.reason||"")+'</div>'+
          (req.status==="APPROVED"?'<div style="margin-top:4px"><small>ผู้จัดอนุมัติและบันทึกเวลาออกแล้ว • รายการถูกส่งเข้าคิว Human Review</small></div>':'')+
          (req.status==="REJECTED"&&req.decisionNote?'<div style="margin-top:4px"><small><b>เหตุผลที่ไม่อนุมัติ:</b> '+esc(req.decisionNote)+'</small></div>':'')+
          (req.hasEvidenceImage?'<div style="margin-top:6px"><button type="button" class="btn secondary mini viewEvidenceImageBtn" data-early-checkout-id="'+esc(req.id)+'" data-host="'+hostId+'">📎 ดูรูปที่แนบไว้</button><div id="'+hostId+'" hidden></div></div>':'')+
        '</div>';
      }).join("")+'</div>';
  }

  function participantResponsePanel(rows) {
    if(!can("PARTICIPANT")) return "";
    const waiting=rows.filter(r=>reviewWorkflowStatus(r)==="WAIT_PARTICIPANT");
    const sent=rows.filter(r=>{
      const latest=(r.humanReviews||[])[0]||null;
      if(latest?.decision!=="REQUEST_EVIDENCE" || !r.participantResponse?.submittedAt) return false;
      return new Date(r.participantResponse.submittedAt).getTime()>new Date(latest.reviewedAt||0).getTime();
    });
    if(!waiting.length && !sent.length) return "";
    return '<div class="panel"><div class="section-head"><div><h2>ข้อมูลที่ผู้ตรวจสอบขอจากฉัน</h2>'+
      '<p class="muted">ตอบเฉพาะรายการที่ขึ้น “รอข้อมูลจากผู้เข้าร่วม” สามารถพิมพ์ชี้แจงรหัสวิชา/เวลาสอน และแนบรูปแคปตารางสอนจากมือถือได้ (ไม่บังคับ) ข้อมูลจะกลับเข้าคิว Human Review และบันทึก Audit Trail</p></div></div>'+
      waiting.map(r=>{
        const latest=(r.humanReviews||[])[0]||{};
        return '<div class="alert warn participant-response-card"><b>'+esc(r.activity?.title||"กิจกรรม")+'</b>'+
          '<p><b>ผู้ตรวจสอบขอข้อมูลเพิ่ม:</b> '+esc(latest.reason||"กรุณาส่งข้อมูลเพิ่มเติม")+'</p>'+
          '<div class="field"><label>คำชี้แจง / หลักฐานเพิ่มเติม <span class="required">*</span></label>'+
          '<textarea data-participant-response="'+esc(r.id)+'" placeholder="เช่น ติดสอนรายวิชา CSAI2401 หมู่ 101 เวลา 09.00–11.00 น. ห้อง 15302 หรืออ้างอิงภารกิจ"></textarea></div>'+
          '<div class="field" style="margin-top:8px"><label>📎 แนบรูปหลักฐานจากมือถือ (ไม่บังคับ — เช่น แคปตารางสอน)</label>'+
          '<input type="file" accept="image/jpeg,image/png,image/webp" data-participant-photo="'+esc(r.id)+'">'+
          '<div id="participantPhotoPreview-'+esc(r.id)+'" style="margin-top:6px"></div></div>'+
          '<div class="actions"><button class="btn primary submitParticipantResponse" data-id="'+esc(r.id)+'">ส่งข้อมูลให้ผู้ตรวจสอบ</button></div>'+
          '<div id="participantResponseMsg-'+esc(r.id)+'"></div></div>';
      }).join("")+
      sent.map(r=>'<div class="alert ok"><b>'+esc(r.activity?.title||"กิจกรรม")+'</b><br>ส่งข้อมูลเพิ่มเติมแล้ว'+(r.participantResponse?.hasEvidenceImage?' (พร้อมรูปหลักฐานแนบ)':'')+' • รอผู้ตรวจสอบประเมินอีกครั้ง</div>').join("")+
      '</div>';
  }

  async function renderAttendance(v) {
    showLoading(v);
    const [activities, users, rows, lateRequests, earlyCheckoutRequests] = await Promise.all([
      loadActivities(),
      loadUsers(),
      loadAttendance(),
      api("/api/late-checkin-requests").then(x => x.requests || []).catch(() => []),
      api("/api/early-checkout-requests").then(x => x.requests || []).catch(() => [])
    ]);
    const activeUsers = users.filter(u => u.status === "ACTIVE");
    const currentAttendanceUser = activeUsers.find(u =>
      u.id === session.id || u.employeeId === session.employeeId
    ) || null;
    const participants = currentAttendanceUser ? [currentAttendanceUser] : [];
    const showLateAssist = can("ADMIN") || canManageActivities();
    const responsePhotos = new Map();
    let selfLatePhotoPayload = null;
    let selfEarlyCoPhotoPayload = null;
    let assistPhotoPayload = null;
    let qrScanner = null;
    let scannerBusy = false;
    let checkoutScanner = null;
    let checkoutScannerBusy = false;

    v.innerHTML =
      lateCheckinApprovalPanel(lateRequests)+
      earlyCheckoutApprovalPanel(earlyCheckoutRequests)+
      participantResponsePanel(rows)+
      '<div class="split"><div class="panel"><h2>Check-in</h2>'+
      '<div class="field"><label>กิจกรรม</label><select id="ciAct">'+activities.map(a => '<option value="'+a.id+'">'+esc(activityChoiceLabel(a))+'</option>').join("")+'</select></div>'+
      '<div class="field" style="margin-top:10px"><label>ผู้เข้าร่วม</label><select id="ciUser">'+participants.map(u => '<option value="'+esc(u.employeeId)+'">'+esc(u.employeeId+" • "+u.name)+'</option>').join("")+'</select>'+
      '<small class="muted">Dynamic QR สำหรับ Check-in ของตนเองเท่านั้น ไม่ว่าบัญชีจะเป็น Owner / Co-organizer / Reviewer / Participant</small></div>'+
      '<div id="ciLockMsg"></div>'+
      '<div class="actions scan-actions">'+
        '<button class="btn primary scan-btn" id="scanQrBtn">📷 สแกน QR</button>'+
        (appMode==="demo"?'<button class="btn demo-test" id="sameDeviceTestBtn">🧪 ทดสอบ QR บนเครื่องนี้</button>':'')+
        '<button class="btn secondary" id="manualTokenBtn">กรอก/วาง Token</button>'+
      '</div>'+
      (appMode==="demo"?'<div class="hint"><b>ทดสอบเครื่องเดียว:</b> เปิด Dynamic QR ไว้อีกแท็บในเบราว์เซอร์เดียวกัน แล้วกด “🧪 ทดสอบ QR บนเครื่องนี้” ระบบจะใช้ QR ล่าสุดที่ยังไม่หมดอายุผ่าน Check-in logic เดียวกัน และบันทึก Audit เป็น TEST/DEMO SCAN</div>':'')+
      '<div id="scannerPanel" class="scanner-panel" hidden>'+
        '<div class="scanner-head"><div><b>สแกน Dynamic QR</b><br><span class="muted">อนุญาตการใช้กล้อง แล้วเล็ง QR ให้อยู่กลางกรอบ</span></div><button class="btn secondary mini" id="stopQrBtn">ปิดกล้อง</button></div>'+
        '<div id="qrReader" class="qr-reader"></div>'+
        '<div id="qrScanMsg"></div>'+
      '</div>'+
      '<div class="field token-fallback" id="tokenField" hidden style="margin-top:10px"><label>Dynamic QR Token</label><textarea id="ciToken" placeholder="วาง token จาก Dynamic QR"></textarea></div>'+
      '<div class="actions"><button class="btn secondary" id="ciBtn">ยืนยัน Check-in จาก Token</button></div><div id="ciMsg"></div>'+
      '<details id="selfLateCheckinPanel" class="attendance-compact" style="margin-top:14px">'+
        '<summary><b>🙋 ส่งคำขอ Check-in มาสายด้วยตนเอง (ติดงานสอน / ภารกิจ)</b></summary>'+
        '<div class="compact-detail">'+
          '<div class="field"><label>ประเภทเหตุผลมาสาย (1 คลิก)</label><select id="ciReqCategory">'+
            '<option value="TEACHING">ติดงานสอน / คุมสอบ (ไม่ต้องใช้เลขที่หนังสือ)</option>'+
            '<option value="OFFICIAL_DUTY">ติดภารกิจราชการ / ประชุมซ้อน</option>'+
            '<option value="EXTERNAL_REPRESENTATION">ปฏิบัติงานนอกสถานที่ / นิเทศนักศึกษา</option>'+
            '<option value="OTHER">เหตุจำเป็นอื่น</option>'+
          '</select></div>'+
          '<div id="ciReqTeachFields" class="form-grid" style="margin-top:10px">'+
            '<div class="field"><label>รหัสวิชา / หมู่เรียน</label><input id="ciReqTeachCourse" placeholder="เช่น CSAI2401 หมู่ 101"></div>'+
            '<div class="field"><label>ช่วงเวลาสอน / ห้องเรียน</label><input id="ciReqTeachTime" placeholder="เช่น 09.00–11.00 น. ห้อง 15302"></div>'+
          '</div>'+
          '<div class="field" style="margin-top:10px"><label id="ciReqReasonLabel">หมายเหตุเพิ่มเติม (ไม่บังคับ หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว)</label>'+
            '<textarea id="ciReqReason" placeholder="หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว กดส่งคำขอได้ทันที หรือพิมพ์รายละเอียดเพิ่มที่นี่"></textarea>'+
          '</div>'+
          '<div class="field" style="margin-top:10px"><label>📎 แนบรูปหลักฐานจากมือถือ (ไม่บังคับ — เช่น แคปตารางสอน)</label>'+
            '<input id="ciReqPhoto" type="file" accept="image/jpeg,image/png,image/webp">'+
            '<small class="muted">ระบบย่อขนาดรูปอัตโนมัติในเบราว์เซอร์ เปิดดูได้เฉพาะผู้จัด/ผู้ตรวจสอบ/แอดมิน และไม่ส่งออกในข้อมูลวิจัย (PDPA)</small>'+
            '<div id="ciReqPhotoPreview" style="margin-top:6px"></div>'+
          '</div>'+
          '<div class="actions"><button class="btn primary" id="submitLateReqBtn">ส่งคำขอ Check-in มาสาย (รอผู้จัดยืนยัน)</button></div>'+
          '<div class="hint">ส่งคำขอได้หลังเลยเวลาปิด Check-in และก่อนกิจกรรมสิ้นสุด • ผู้จัด/ผู้จัดร่วมจะกดอนุมัติรับเข้างานเมื่อท่านมาถึงห้องกิจกรรม จากนั้นตอนเลิกงานให้สแกน <b>Check-out QR</b> ตามปกติ</div>'+
          '<div id="ciReqMsg"></div>'+
          myLateRequestsHtml(lateRequests)+
        '</div>'+
      '</details>'+
      (showLateAssist
        ? '<details id="lateCheckinPanel" class="attendance-compact" style="margin-top:10px">'+
            '<summary><b>Check-in มาสายกรณีพิเศษ — บันทึกแทนโดยเจ้าหน้าที่</b></summary>'+
            '<div class="compact-detail">'+
              '<div class="field"><label>บุคลากรที่มาสาย</label><select id="ciAssistUser">'+
                activeUsers.map(u => '<option value="'+esc(u.employeeId)+'">'+esc(u.employeeId+" • "+u.name)+'</option>').join("")+
              '</select></div>'+
              '<div class="field" style="margin-top:10px"><label>ประเภทเหตุผลมาสาย (1 คลิก)</label><select id="ciAssistCategory">'+
                '<option value="TEACHING">ติดงานสอน / คุมสอบ (ไม่ต้องใช้เลขที่หนังสือ)</option>'+
                '<option value="OFFICIAL_DUTY">ติดภารกิจราชการ / ประชุมซ้อน</option>'+
                '<option value="EXTERNAL_REPRESENTATION">ปฏิบัติงานนอกสถานที่ / นิเทศนักศึกษา</option>'+
                '<option value="OTHER">เหตุจำเป็นอื่น</option>'+
              '</select></div>'+
              '<div id="ciTeachFields" class="form-grid" style="margin-top:10px">'+
                '<div class="field"><label>รหัสวิชา / หมู่เรียน</label><input id="ciTeachCourse" placeholder="เช่น CSAI2401 หมู่ 101"></div>'+
                '<div class="field"><label>ช่วงเวลาสอน / ห้องเรียน</label><input id="ciTeachTime" placeholder="เช่น 09.00–11.00 น. ห้อง 15302"></div>'+
              '</div>'+
              '<div class="field" style="margin-top:10px"><label id="ciAssistReasonLabel">หมายเหตุเพิ่มเติม (หรือรายละเอียดภารกิจ)</label>'+
                '<textarea id="ciAssistReason" placeholder="หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว กดบันทึกได้ทันที หรือพิมพ์รายละเอียดเพิ่มที่นี่"></textarea>'+
              '</div>'+
              '<div class="field" style="margin-top:10px"><label>📎 แนบรูปหลักฐานจากมือถือ (ไม่บังคับ — เช่น แคปตารางสอน)</label>'+
                '<input id="ciAssistPhoto" type="file" accept="image/jpeg,image/png,image/webp">'+
                '<small class="muted">ระบบย่อขนาดรูปอัตโนมัติในเบราว์เซอร์ เปิดดูได้เฉพาะผู้ตรวจสอบ/แอดมิน และไม่ส่งออกในข้อมูลวิจัย (PDPA)</small>'+
                '<div id="ciAssistPhotoPreview" style="margin-top:6px"></div>'+
              '</div>'+
              '<div class="actions"><button class="btn warn" id="assistCheckinBtn">บันทึก Check-in มาสาย (กรณีพิเศษ)</button></div>'+
              '<div class="hint">ใช้กรณีที่บุคลากรไม่สะดวกส่งคำขอเองจากมือถือ เฉพาะผู้ดูแลระบบ ผู้จัดกิจกรรมหลัก หรือผู้จัดร่วมของกิจกรรมนี้ รายการจะถูกตั้งสถานะมาสายและบังคับเข้าคิว Human Review เสมอพร้อม Audit Trail</div>'+
              '<div id="ciAssistMsg"></div>'+
            '</div>'+
          '</details>'
        : '')+
      '</div>'+
      '<div class="panel" id="recordActionsPanel"><h2>Check-out / Reviewer Verification</h2>'+
      '<div class="field"><label>รายการเข้าร่วม</label><select id="coRecord">'+
        (rows.length
          ? rows.map(r => '<option value="'+r.id+'">'+esc(recordOptionLabel(r))+'</option>').join("")
          : '<option value="">ยังไม่มีรายการ Check-in ใน Demo storage นี้</option>')+
      '</select></div>'+
      '<div class="actions"><button class="btn secondary mini" id="refreshAttendanceRows">↻ รีเฟรชรายการ Check-in</button></div>'+
      '<div id="recordLockMsg"></div>'+
      (!rows.length && appMode==="demo"
        ? '<div class="alert warn"><b>ยังไม่พบรายการสำหรับ Check-out</b><br>ถ้าเพิ่ง Check-in ในอีกแท็บของเบราว์เซอร์เดียวกัน ระบบจะรีเฟรชให้อัตโนมัติ หรือกด “รีเฟรชรายการ Check-in” ได้ทันที<br><br><b>ถ้า Check-in จากอีกอุปกรณ์:</b> Demo Mode เก็บ attendance ไว้ใน browser ของเครื่องที่สแกน จึงไม่ sync กลับมาที่เครื่องผู้จัด แม้ QR จะใช้ข้ามอุปกรณ์ได้ หากต้องการข้อมูลร่วมกันจริงให้ใช้ Server Mode + PostgreSQL</div>'
        : '')+
      '<div class="actions checkout-actions">'+
        '<button class="btn primary" id="coScanQrBtn">📷 สแกน Check-out QR</button>'+
        (appMode==="demo"?'<button class="btn demo-test" id="sameDeviceCheckoutTestBtn">🧪 ทดสอบ Check-out QR</button>':'')+
        '<button class="btn secondary" id="coManualTokenBtn">กรอก/วาง Check-out Token</button>'+
        ((can("ADMIN")||canManageActivities())?'<button class="btn warn" id="assistCheckoutBtn">Check-out กรณีพิเศษ</button>':'')+
        (can("ADMIN","STAFF")?'<button class="btn ok" id="staffBtn">Reviewer ยืนยัน</button>':'')+
        (can("ADMIN","STAFF")?'<button class="btn bad" id="voidBtn">ยกเลิกรายการผิด</button>':'')+
      '</div>'+
      '<div id="checkoutScannerPanel" class="scanner-panel" hidden>'+
        '<div class="scanner-head"><div><b>สแกน Dynamic Check-out QR</b><br><span class="muted">ต้องเป็น QR ประเภท CHECKOUT ของกิจกรรมเดียวกันและอยู่ใน Check-out Window</span></div><button class="btn secondary mini" id="stopCheckoutQrBtn">ปิดกล้อง</button></div>'+
        '<div id="checkoutQrReader" class="qr-reader"></div><div id="checkoutQrScanMsg"></div>'+
      '</div>'+
      '<div class="field token-fallback" id="coTokenField" hidden style="margin-top:10px"><label>Dynamic Check-out QR Token</label><textarea id="coToken" placeholder="วาง CHECKOUT token"></textarea>'+
        '<div class="actions"><button class="btn secondary" id="coBtn">ยืนยัน Check-out จาก Token</button></div></div>'+
      '<div class="hint">Check-out ปกติเป็นหลักฐานส่วนบุคคล ต้องใช้ Dynamic CHECKOUT QR ของตนเอง ณ จุดกิจกรรม หากต้องออกก่อนเวลาเพราะติดสอน/ภารกิจ สามารถส่งคำขอ Check-out กรณีพิเศษด้านล่างให้ผู้จัดอนุมัติได้ ส่วน Reviewer มีหน้าที่ตรวจหลักฐานและห้ามยืนยันรายการของตนเอง</div>'+
      '<div id="coMsg"></div>'+
      '<details id="selfEarlyCheckoutPanel" class="attendance-compact" style="margin-top:14px">'+
        '<summary><b>🙋 ส่งคำขอ Check-out กรณีพิเศษ (ออกก่อนเวลา / ติดงานสอน / ลืมสแกน)</b></summary>'+
        '<div class="compact-detail">'+
          '<div class="field"><label>ประเภทเหตุผลออกก่อนเวลา (1 คลิก)</label><select id="coReqCategory">'+
            '<option value="TEACHING">ติดงานสอน / คุมสอบ (ไม่ต้องใช้เลขที่หนังสือ)</option>'+
            '<option value="OFFICIAL_DUTY">ติดภารกิจราชการ / ประชุมซ้อน</option>'+
            '<option value="EXTERNAL_REPRESENTATION">ปฏิบัติงานนอกสถานที่ / นิเทศนักศึกษา</option>'+
            '<option value="OTHER">เหตุจำเป็นอื่น / ลืมสแกน Check-out</option>'+
          '</select></div>'+
          '<div id="coReqTeachFields" class="form-grid" style="margin-top:10px">'+
            '<div class="field"><label>รหัสวิชา / หมู่เรียน</label><input id="coReqTeachCourse" placeholder="เช่น CSAI2401 หมู่ 201"></div>'+
            '<div class="field"><label>ช่วงเวลาสอน / ห้องเรียน</label><input id="coReqTeachTime" placeholder="เช่น 13.00–15.00 น. ห้อง 15302"></div>'+
          '</div>'+
          '<div class="field" style="margin-top:10px"><label id="coReqReasonLabel">หมายเหตุเพิ่มเติม (ไม่บังคับ หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว)</label>'+
            '<textarea id="coReqReason" placeholder="หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว กดส่งคำขอได้ทันที หรือพิมพ์รายละเอียดเพิ่มที่นี่"></textarea>'+
          '</div>'+
          '<div class="field" style="margin-top:10px"><label>📎 แนบรูปหลักฐานจากมือถือ (ไม่บังคับ — เช่น แคปตารางสอน)</label>'+
            '<input id="coReqPhoto" type="file" accept="image/jpeg,image/png,image/webp">'+
            '<small class="muted">ระบบย่อขนาดรูปอัตโนมัติในเบราว์เซอร์ เปิดดูได้เฉพาะผู้จัด/ผู้ตรวจสอบ/แอดมิน และไม่ส่งออกในข้อมูลวิจัย (PDPA)</small>'+
            '<div id="coReqPhotoPreview" style="margin-top:6px"></div>'+
          '</div>'+
          '<div class="actions"><button class="btn primary" id="submitEarlyCheckoutReqBtn">ส่งคำขอ Check-out กรณีพิเศษ (รอผู้จัดยืนยัน)</button></div>'+
          '<div class="hint">ใช้ได้กับรายการ Check-in ของตนเองที่ยังไม่ได้ Check-out เมื่ออยู่นอกช่วงเปิด Check-out QR • เมื่อผู้จัดอนุมัติ ระบบจะบันทึกเวลาออกตามเวลาที่ท่านกดส่งคำขอจริงและส่งเข้าคิว Human Review</div>'+
          '<div id="coReqMsg"></div>'+
          myEarlyCheckoutRequestsHtml(earlyCheckoutRequests)+
        '</div>'+
      '</details>'+
      '</div></div>'+
      ((()=>{const seen=new Set();let dup=0;for(const r of rows){const k=(r.guestParticipantId||r.user?.id||r.userId)+"|"+(r.activity?.id||r.activityId);if(seen.has(k))dup++;else seen.add(k);}return dup>0&&can("ADMIN","STAFF")?'<div class="alert warn"><b>พบรายการซ้ำจากข้อมูล Demo เก่า '+dup+' รายการ</b><br>เลือกแถวที่ผิดจากรายการด้านบน แล้วกด “ยกเลิกรายการผิด” ระบบจะเก็บ Audit Trail ไว้</div>':'';})())+
      '<div class="panel"><div id="attendanceDashboard"></div></div>';


    v.querySelectorAll("[data-participant-photo]").forEach(input=>{
      input.onchange=async()=>{
        const id=input.dataset.participantPhoto;
        const preview=document.getElementById("participantPhotoPreview-"+id);
        const file=input.files?.[0];
        if(!file){ responsePhotos.delete(id); if(preview) preview.innerHTML=""; return; }
        if(preview) preview.innerHTML='<span class="muted">กำลังย่อขนาดรูปภาพ…</span>';
        try{
          const compressed=await compressEvidenceImageFile(file);
          responsePhotos.set(id,{dataUrl:compressed.dataUrl,name:compressed.name});
          if(preview){
            preview.innerHTML=
              '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">'+
                '<img src="'+esc(compressed.dataUrl)+'" alt="ตัวอย่างรูปแนบ" style="max-height:84px;border-radius:6px;border:1px solid #cbd5e1">'+
                '<span class="muted">'+esc(compressed.name)+' ('+Math.max(1,Math.round(compressed.bytes/1024))+' KB)</span>'+
                '<button type="button" class="btn secondary mini clearParticipantPhoto" data-id="'+esc(id)+'">ลบรูป</button>'+
              '</div>';
            preview.querySelector(".clearParticipantPhoto").onclick=()=>{
              responsePhotos.delete(id); input.value=""; preview.innerHTML="";
            };
          }
        }catch(e){
          responsePhotos.delete(id); input.value="";
          if(preview) preview.innerHTML='<div class="alert warn">'+esc(e?.message||"แนบรูปไม่สำเร็จ")+'</div>';
        }
      };
    });

    v.querySelectorAll(".submitParticipantResponse").forEach(btn=>btn.onclick=async()=>{
      const id=btn.dataset.id;
      const input=v.querySelector('[data-participant-response="'+CSS.escape(id)+'"]');
      const msg=document.getElementById("participantResponseMsg-"+id);
      const response=String(input?.value||"").trim();
      if(response.length<3){ if(msg)msg.innerHTML='<div class="alert warn">กรุณาระบุคำชี้แจงหรือหลักฐานเพิ่มเติม</div>'; return; }
      btn.disabled=true; btn.textContent="กำลังส่ง…";
      try{
        const payload={response};
        const photo=responsePhotos.get(id);
        if(photo) payload.evidenceImage=photo;
        await api("/api/participant-response/"+encodeURIComponent(id),{method:"POST",body:JSON.stringify(payload)});
        if(msg)msg.innerHTML='<div class="alert ok">ส่งข้อมูลแล้ว รายการถูกส่งกลับเข้าคิวผู้ตรวจสอบ</div>';
        setTimeout(()=>renderAttendance(v),350);
      }catch(e){ if(msg)msg.innerHTML=errorBox(e); btn.disabled=false; btn.textContent="ส่งข้อมูลให้ผู้ตรวจสอบ"; }
    });

    wireEvidenceImageViewer(v);

    v.querySelectorAll(".approveLateReqBtn").forEach(btn=>btn.onclick=async()=>{
      const id=btn.dataset.id;
      const msg=document.getElementById("lateReqActionMsg-"+id);
      btn.disabled=true;
      const orig=btn.textContent;
      btn.textContent="กำลังอนุมัติ…";
      try{
        const res=await api("/api/late-checkin-requests/"+encodeURIComponent(id)+"/approve",{
          method:"POST",
          body:JSON.stringify({note:"ผู้จัดกิจกรรมยืนยันการมาถึงหน้างาน"})
        });
        if(msg) msg.innerHTML='<div class="alert ok"><b>อนุมัติรับเข้างานแล้ว</b> • บันทึกเวลาเข้า '+esc(fmt(res.attendance?.checkinAt))+' (มาสาย '+esc(String(res.lateMinutes ?? 0))+' นาที)</div>';
        setTimeout(()=>renderAttendance(v),550);
      }catch(e){
        if(msg){
          if(e?.message==="SELF_APPROVAL_FORBIDDEN") msg.innerHTML='<div class="alert bad">ไม่สามารถอนุมัติคำขอของตนเองได้ กรุณาให้ผู้จัดร่วมหรือผู้ดูแลระบบเป็นผู้ยืนยัน</div>';
          else if(e?.message==="ACTIVITY_ALREADY_ENDED") msg.innerHTML='<div class="alert bad">กิจกรรมสิ้นสุดเวลาไปแล้ว ไม่สามารถอนุมัติรับเข้างานย้อนหลังได้</div>';
          else msg.innerHTML=errorBox(e);
        }
        btn.disabled=false; btn.textContent=orig;
      }
    });

    v.querySelectorAll(".rejectLateReqBtn").forEach(btn=>btn.onclick=async()=>{
      const id=btn.dataset.id;
      const msg=document.getElementById("lateReqActionMsg-"+id);
      const reason=prompt("ระบุเหตุผลที่ไม่อนุมัติคำขอ Check-in มาสาย (อย่างน้อย 5 ตัวอักษร) เช่น ไม่พบตัวจริงในห้องประชุม");
      if(reason===null) return;
      if(reason.trim().length<5){
        if(msg) msg.innerHTML='<div class="alert warn">กรุณาระบุเหตุผลอย่างน้อย 5 ตัวอักษร</div>';
        return;
      }
      btn.disabled=true;
      try{
        await api("/api/late-checkin-requests/"+encodeURIComponent(id)+"/reject",{
          method:"POST",
          body:JSON.stringify({reason:reason.trim()})
        });
        if(msg) msg.innerHTML='<div class="alert ok">บันทึกไม่อนุมัติคำขอแล้ว</div>';
        setTimeout(()=>renderAttendance(v),550);
      }catch(e){
        if(msg) msg.innerHTML=errorBox(e);
        btn.disabled=false;
      }
    });

    v.querySelectorAll(".approveEarlyCoBtn").forEach(btn=>btn.onclick=async()=>{
      const id=btn.dataset.id;
      const msg=document.getElementById("earlyCoActionMsg-"+id);
      btn.disabled=true;
      const orig=btn.textContent;
      btn.textContent="กำลังอนุมัติ…";
      try{
        const res=await api("/api/early-checkout-requests/"+encodeURIComponent(id)+"/approve",{
          method:"POST",
          body:JSON.stringify({note:"ผู้จัดกิจกรรมยืนยันการ Check-out กรณีพิเศษ"})
        });
        const earlyNote=res.attendance?.attendanceStatus==="EARLY_LEAVE" ? " (ออกก่อนเวลา)" : "";
        if(msg) msg.innerHTML='<div class="alert ok"><b>อนุมัติ Check-out กรณีพิเศษแล้ว</b> • บันทึกเวลาออก '+esc(fmt(res.attendance?.checkoutAt))+earlyNote+'</div>';
        setTimeout(()=>renderAttendance(v),550);
      }catch(e){
        if(msg){
          if(e?.message==="SELF_APPROVAL_FORBIDDEN") msg.innerHTML='<div class="alert bad">ไม่สามารถอนุมัติคำขอของตนเองได้ กรุณาให้ผู้จัดร่วมหรือผู้ดูแลระบบเป็นผู้ยืนยัน</div>';
          else if(e?.message==="ALREADY_CHECKED_OUT") msg.innerHTML='<div class="alert ok">รายการนี้บันทึก Check-out ไปแล้ว</div>';
          else msg.innerHTML=errorBox(e);
        }
        btn.disabled=false; btn.textContent=orig;
      }
    });

    v.querySelectorAll(".rejectEarlyCoBtn").forEach(btn=>btn.onclick=async()=>{
      const id=btn.dataset.id;
      const msg=document.getElementById("earlyCoActionMsg-"+id);
      const reason=prompt("ระบุเหตุผลที่ไม่อนุมัติคำขอ Check-out กรณีพิเศษ (อย่างน้อย 5 ตัวอักษร) เช่น ยังอยู่ในช่วงเวลาเปิด QR ปกติ");
      if(reason===null) return;
      if(reason.trim().length<5){
        if(msg) msg.innerHTML='<div class="alert warn">กรุณาระบุเหตุผลอย่างน้อย 5 ตัวอักษร</div>';
        return;
      }
      btn.disabled=true;
      try{
        await api("/api/early-checkout-requests/"+encodeURIComponent(id)+"/reject",{
          method:"POST",
          body:JSON.stringify({reason:reason.trim()})
        });
        if(msg) msg.innerHTML='<div class="alert ok">บันทึกไม่อนุมัติคำขอแล้ว</div>';
        setTimeout(()=>renderAttendance(v),550);
      }catch(e){
        if(msg) msg.innerHTML=errorBox(e);
        btn.disabled=false;
      }
    });

    const coReqCategory=document.getElementById("coReqCategory");
    const syncSelfEarlyCoCategoryFields=()=>{
      const cat=coReqCategory?.value||"TEACHING";
      const teachFields=document.getElementById("coReqTeachFields");
      const label=document.getElementById("coReqReasonLabel");
      const reasonEl=document.getElementById("coReqReason");
      if(teachFields) teachFields.hidden=cat!=="TEACHING";
      if(cat==="TEACHING"){
        if(label) label.textContent="หมายเหตุเพิ่มเติม (ไม่บังคับ หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว)";
        if(reasonEl) reasonEl.placeholder="หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว กดส่งคำขอได้ทันที หรือพิมพ์รายละเอียดเพิ่มที่นี่";
      }else if(cat==="OFFICIAL_DUTY"){
        if(label) label.innerHTML='รายละเอียดภารกิจราชการ / ประชุมซ้อน <span class="required">*</span>';
        if(reasonEl) reasonEl.placeholder="เช่น ประชุมคณะกรรมการ... หรือเลขที่หนังสือ/คำสั่ง (อย่างน้อย 10 ตัวอักษร)";
      }else if(cat==="EXTERNAL_REPRESENTATION"){
        if(label) label.innerHTML='สถานที่ / ภารกิจนอกสถานที่ <span class="required">*</span>';
        if(reasonEl) reasonEl.placeholder="เช่น นิเทศนักศึกษาฝึกประสบการณ์ที่... เวลา ... (อย่างน้อย 10 ตัวอักษร)";
      }else{
        if(label) label.innerHTML='เหตุผลที่ออกก่อนเวลา / ลืมสแกน Check-out <span class="required">*</span>';
        if(reasonEl) reasonEl.placeholder="ระบุเหตุผลอย่างน้อย 10 ตัวอักษร";
      }
    };
    coReqCategory?.addEventListener("change",syncSelfEarlyCoCategoryFields);
    syncSelfEarlyCoCategoryFields();

    const coReqPhoto=document.getElementById("coReqPhoto");
    if(coReqPhoto) coReqPhoto.onchange=async()=>{
      const preview=document.getElementById("coReqPhotoPreview");
      const file=coReqPhoto.files?.[0];
      if(!file){ selfEarlyCoPhotoPayload=null; if(preview) preview.innerHTML=""; return; }
      if(preview) preview.innerHTML='<span class="muted">กำลังย่อขนาดรูปภาพ…</span>';
      try{
        const compressed=await compressEvidenceImageFile(file);
        selfEarlyCoPhotoPayload={dataUrl:compressed.dataUrl,name:compressed.name};
        if(preview){
          preview.innerHTML=
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">'+
              '<img src="'+esc(compressed.dataUrl)+'" alt="ตัวอย่างรูปแนบ" style="max-height:84px;border-radius:6px;border:1px solid #cbd5e1">'+
              '<span class="muted">'+esc(compressed.name)+' ('+Math.max(1,Math.round(compressed.bytes/1024))+' KB)</span>'+
              '<button type="button" class="btn secondary mini" id="clearSelfCoPhotoBtn">ลบรูป</button>'+
            '</div>';
          document.getElementById("clearSelfCoPhotoBtn").onclick=()=>{
            selfEarlyCoPhotoPayload=null; coReqPhoto.value=""; preview.innerHTML="";
          };
        }
      }catch(e){
        selfEarlyCoPhotoPayload=null; coReqPhoto.value="";
        if(preview) preview.innerHTML='<div class="alert warn">'+esc(e?.message||"แนบรูปไม่สำเร็จ")+'</div>';
      }
    };

    const submitEarlyCheckoutReqBtn=document.getElementById("submitEarlyCheckoutReqBtn");
    if(submitEarlyCheckoutReqBtn) submitEarlyCheckoutReqBtn.onclick=async()=>{
      const attendanceId=document.getElementById("coRecord")?.value;
      const category=document.getElementById("coReqCategory")?.value||"OTHER";
      const teachCourse=String(document.getElementById("coReqTeachCourse")?.value||"").trim();
      const teachTime=String(document.getElementById("coReqTeachTime")?.value||"").trim();
      const freeReason=String(document.getElementById("coReqReason")?.value||"").trim();
      let reason=freeReason;
      if(category==="TEACHING"){
        const parts=[];
        if(teachCourse) parts.push("วิชา "+teachCourse);
        if(teachTime) parts.push("เวลา/ห้อง "+teachTime);
        if(freeReason) parts.push(freeReason);
        if(parts.length) reason="ติดงานสอน/คุมสอบ: "+parts.join(" • ");
      }
      const msg=document.getElementById("coReqMsg");
      if(!attendanceId){
        if(msg) msg.innerHTML='<div class="alert warn">กรุณาเลือกรายการ Check-in ของท่านด้านบนก่อนส่งคำขอ</div>';
        return;
      }
      if(reason.length<10){
        if(msg){
          msg.innerHTML='<div class="alert warn">'+
            (category==="TEACHING"
              ? 'กรุณากรอกรหัสวิชา/หมู่เรียน และเวลาสอน หรือระบุรายละเอียดอย่างน้อย 10 ตัวอักษร'
              : 'กรุณาระบุเหตุผลที่ออกก่อนเวลา/ลืมสแกนอย่างน้อย 10 ตัวอักษร')+
            '</div>';
        }
        return;
      }
      submitEarlyCheckoutReqBtn.disabled=true;
      try{
        const payload={attendanceId,category,reason};
        if(selfEarlyCoPhotoPayload) payload.evidenceImage=selfEarlyCoPhotoPayload;
        await api("/api/early-checkout-requests",{
          method:"POST",
          body:JSON.stringify(payload)
        });
        if(msg){
          msg.innerHTML='<div class="alert ok"><b>ส่งคำขอ Check-out กรณีพิเศษแล้ว</b><br>ระบบบันทึกเวลาที่แจ้งขอออกไว้แล้ว กรุณารอผู้จัดกิจกรรมกดยืนยัน (เวลาออกจะยึดตามเวลาที่ท่านกดส่งคำขอจริง)</div>';
        }
        setTimeout(()=>renderAttendance(v),650);
      }catch(e){
        if(!msg) return;
        if(e?.message==="QR_CHECKOUT_STILL_OPEN"){
          msg.innerHTML='<div class="alert warn"><b>ขณะนี้เปิดให้สแกน Check-out QR ปกติอยู่แล้ว</b><br>เปิดถึง '+esc(fmt(e.data?.checkoutCloseAt))+' กรุณาสแกน Dynamic Check-out QR ด้านบนได้เลย</div>';
        }else if(e?.message==="EARLY_CHECKOUT_REQUEST_ALREADY_PENDING"){
          msg.innerHTML='<div class="alert warn">ท่านมีคำขอ Check-out กรณีพิเศษสำหรับรายการนี้ที่รออนุมัติอยู่แล้ว กรุณารอผู้จัดกิจกรรมกดยืนยัน</div>';
        }else if(e?.message==="ALREADY_CHECKED_OUT"){
          msg.innerHTML='<div class="alert ok">รายการนี้ Check-out เรียบร้อยแล้ว ไม่ต้องส่งคำขอซ้ำ</div>';
        }else if(e?.message==="CHECKOUT_SELF_ONLY"){
          msg.innerHTML='<div class="alert bad">สามารถส่งคำขอ Check-out กรณีพิเศษได้เฉพาะรายการของตนเองเท่านั้น</div>';
        }else{
          msg.innerHTML=errorBox(e);
        }
      }finally{
        if(document.body.contains(submitEarlyCheckoutReqBtn)) syncRecordActions();
      }
    };

    const ciReqCategory=document.getElementById("ciReqCategory");
    const syncSelfLateCategoryFields=()=>{
      const cat=ciReqCategory?.value||"TEACHING";
      const teachFields=document.getElementById("ciReqTeachFields");
      const label=document.getElementById("ciReqReasonLabel");
      const reasonEl=document.getElementById("ciReqReason");
      if(teachFields) teachFields.hidden=cat!=="TEACHING";
      if(cat==="TEACHING"){
        if(label) label.textContent="หมายเหตุเพิ่มเติม (ไม่บังคับ หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว)";
        if(reasonEl) reasonEl.placeholder="หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว กดส่งคำขอได้ทันที หรือพิมพ์รายละเอียดเพิ่มที่นี่";
      }else if(cat==="OFFICIAL_DUTY"){
        if(label) label.innerHTML='รายละเอียดภารกิจราชการ / ประชุมซ้อน <span class="required">*</span>';
        if(reasonEl) reasonEl.placeholder="เช่น ประชุมคณะกรรมการ... หรือเลขที่หนังสือ/คำสั่ง (อย่างน้อย 10 ตัวอักษร)";
      }else if(cat==="EXTERNAL_REPRESENTATION"){
        if(label) label.innerHTML='สถานที่ / ภารกิจนอกสถานที่ <span class="required">*</span>';
        if(reasonEl) reasonEl.placeholder="เช่น นิเทศนักศึกษาฝึกประสบการณ์ที่... เวลา ... (อย่างน้อย 10 ตัวอักษร)";
      }else{
        if(label) label.innerHTML='เหตุผลมาสาย / เหตุจำเป็น <span class="required">*</span>';
        if(reasonEl) reasonEl.placeholder="ระบุเหตุผลอย่างน้อย 10 ตัวอักษร";
      }
    };
    ciReqCategory?.addEventListener("change",syncSelfLateCategoryFields);
    syncSelfLateCategoryFields();

    const ciReqPhoto=document.getElementById("ciReqPhoto");
    if(ciReqPhoto) ciReqPhoto.onchange=async()=>{
      const preview=document.getElementById("ciReqPhotoPreview");
      const file=ciReqPhoto.files?.[0];
      if(!file){ selfLatePhotoPayload=null; if(preview) preview.innerHTML=""; return; }
      if(preview) preview.innerHTML='<span class="muted">กำลังย่อขนาดรูปภาพ…</span>';
      try{
        const compressed=await compressEvidenceImageFile(file);
        selfLatePhotoPayload={dataUrl:compressed.dataUrl,name:compressed.name};
        if(preview){
          preview.innerHTML=
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">'+
              '<img src="'+esc(compressed.dataUrl)+'" alt="ตัวอย่างรูปแนบ" style="max-height:84px;border-radius:6px;border:1px solid #cbd5e1">'+
              '<span class="muted">'+esc(compressed.name)+' ('+Math.max(1,Math.round(compressed.bytes/1024))+' KB)</span>'+
              '<button type="button" class="btn secondary mini" id="clearSelfReqPhotoBtn">ลบรูป</button>'+
            '</div>';
          document.getElementById("clearSelfReqPhotoBtn").onclick=()=>{
            selfLatePhotoPayload=null; ciReqPhoto.value=""; preview.innerHTML="";
          };
        }
      }catch(e){
        selfLatePhotoPayload=null; ciReqPhoto.value="";
        if(preview) preview.innerHTML='<div class="alert warn">'+esc(e?.message||"แนบรูปไม่สำเร็จ")+'</div>';
      }
    };

    const submitLateReqBtn=document.getElementById("submitLateReqBtn");
    if(submitLateReqBtn) submitLateReqBtn.onclick=async()=>{
      const activityId=document.getElementById("ciAct")?.value;
      const category=document.getElementById("ciReqCategory")?.value||"OTHER";
      const teachCourse=String(document.getElementById("ciReqTeachCourse")?.value||"").trim();
      const teachTime=String(document.getElementById("ciReqTeachTime")?.value||"").trim();
      const freeReason=String(document.getElementById("ciReqReason")?.value||"").trim();
      let reason=freeReason;
      if(category==="TEACHING"){
        const parts=[];
        if(teachCourse) parts.push("วิชา "+teachCourse);
        if(teachTime) parts.push("เวลา/ห้อง "+teachTime);
        if(freeReason) parts.push(freeReason);
        if(parts.length) reason="ติดงานสอน/คุมสอบ: "+parts.join(" • ");
      }
      const msg=document.getElementById("ciReqMsg");
      if(!activityId){
        if(msg) msg.innerHTML='<div class="alert warn">กรุณาเลือกกิจกรรมก่อนส่งคำขอ</div>';
        return;
      }
      if(reason.length<10){
        if(msg){
          msg.innerHTML='<div class="alert warn">'+
            (category==="TEACHING"
              ? 'กรุณากรอกรหัสวิชา/หมู่เรียน และเวลาสอน หรือระบุรายละเอียดอย่างน้อย 10 ตัวอักษร'
              : 'กรุณาระบุเหตุผลมาสาย/ติดภารกิจอย่างน้อย 10 ตัวอักษร')+
            '</div>';
        }
        return;
      }
      submitLateReqBtn.disabled=true;
      try{
        const payload={activityId,category,reason};
        if(selfLatePhotoPayload) payload.evidenceImage=selfLatePhotoPayload;
        await api("/api/late-checkin-requests",{
          method:"POST",
          body:JSON.stringify(payload)
        });
        if(msg){
          msg.innerHTML='<div class="alert ok"><b>ส่งคำขอ Check-in มาสายแล้ว</b><br>กรุณาแจ้งผู้จัดกิจกรรมหน้าห้องเพื่อกดอนุมัติรับเข้างาน เมื่ออนุมัติแล้วตอนเลิกงานให้สแกน Check-out QR ตามปกติ</div>';
        }
        setTimeout(()=>renderAttendance(v),650);
      }catch(e){
        if(!msg) return;
        if(e?.message==="QR_CHECKIN_STILL_OPEN"){
          msg.innerHTML='<div class="alert warn"><b>ยังอยู่ในช่วงเวลา Check-in ปกติ</b><br>เปิดถึง '+esc(fmt(e.data?.checkinCloseAt))+' กรุณาสแกน Dynamic Check-in QR ด้านบนได้เลย</div>';
        }else if(e?.message==="QR_CHECKIN_NOT_OPEN"){
          msg.innerHTML='<div class="alert warn"><b>ยังไม่ถึงเวลาเปิด Check-in</b><br>เปิด '+esc(fmt(e.data?.checkinOpenAt))+' ถึง '+esc(fmt(e.data?.checkinCloseAt))+'</div>';
        }else if(e?.message==="ACTIVITY_ALREADY_ENDED"){
          msg.innerHTML='<div class="alert bad"><b>กิจกรรมสิ้นสุดเวลาไปแล้ว</b><br>สิ้นสุดเมื่อ '+esc(fmt(e.data?.endAt))+' ไม่สามารถส่งคำขอ Check-in มาสายย้อนหลังได้</div>';
        }else if(e?.message==="LATE_CHECKIN_REQUEST_ALREADY_PENDING"){
          msg.innerHTML='<div class="alert warn">ท่านมีคำขอ Check-in มาสายสำหรับกิจกรรมนี้ที่รออนุมัติอยู่แล้ว กรุณารอผู้จัดกิจกรรมกดยืนยัน</div>';
        }else if(e?.message==="ALREADY_CHECKED_IN"||e?.message==="ACTIVITY_ALREADY_COMPLETED"){
          msg.innerHTML='<div class="alert ok">ท่านมีรายการเข้าร่วมกิจกรรมนี้อยู่แล้ว ไม่ต้องส่งคำขอซ้ำ</div>';
        }else if(e?.message==="ACTIVITY_PARTICIPATION_NOT_ALLOWED"){
          msg.innerHTML='<div class="alert bad">บัญชีของท่านไม่อยู่ในกลุ่มหรือรายชื่อผู้มีสิทธิ์เข้าร่วมกิจกรรมนี้</div>';
        }else{
          msg.innerHTML=errorBox(e);
        }
      }finally{
        if(document.body.contains(submitLateReqBtn)) syncCheckinActions();
      }
    };

    const ciAssistCategory=document.getElementById("ciAssistCategory");
    const syncLateCategoryFields=()=>{
      const cat=ciAssistCategory?.value||"TEACHING";
      const teachFields=document.getElementById("ciTeachFields");
      const label=document.getElementById("ciAssistReasonLabel");
      const reasonEl=document.getElementById("ciAssistReason");
      if(teachFields) teachFields.hidden=cat!=="TEACHING";
      if(cat==="TEACHING"){
        if(label) label.textContent="หมายเหตุเพิ่มเติม (ไม่บังคับ หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว)";
        if(reasonEl) reasonEl.placeholder="หากกรอกรหัสวิชาและเวลาสอนด้านบนแล้ว กดบันทึกได้ทันที หรือพิมพ์รายละเอียดเพิ่มที่นี่";
      }else if(cat==="OFFICIAL_DUTY"){
        if(label) label.innerHTML='รายละเอียดภารกิจราชการ / ประชุมซ้อน <span class="required">*</span>';
        if(reasonEl) reasonEl.placeholder="เช่น ประชุมคณะกรรมการ... หรือเลขที่หนังสือ/คำสั่ง (อย่างน้อย 10 ตัวอักษร)";
      }else if(cat==="EXTERNAL_REPRESENTATION"){
        if(label) label.innerHTML='สถานที่ / ภารกิจนอกสถานที่ <span class="required">*</span>';
        if(reasonEl) reasonEl.placeholder="เช่น นิเทศนักศึกษาฝึกประสบการณ์ที่... เวลา ... (อย่างน้อย 10 ตัวอักษร)";
      }else{
        if(label) label.innerHTML='เหตุผลมาสาย / เหตุจำเป็น <span class="required">*</span>';
        if(reasonEl) reasonEl.placeholder="ระบุเหตุผลอย่างน้อย 10 ตัวอักษร";
      }
    };
    ciAssistCategory?.addEventListener("change",syncLateCategoryFields);
    syncLateCategoryFields();

    const ciAssistPhoto=document.getElementById("ciAssistPhoto");
    if(ciAssistPhoto) ciAssistPhoto.onchange=async()=>{
      const preview=document.getElementById("ciAssistPhotoPreview");
      const file=ciAssistPhoto.files?.[0];
      if(!file){ assistPhotoPayload=null; if(preview) preview.innerHTML=""; return; }
      if(preview) preview.innerHTML='<span class="muted">กำลังย่อขนาดรูปภาพ…</span>';
      try{
        const compressed=await compressEvidenceImageFile(file);
        assistPhotoPayload={dataUrl:compressed.dataUrl,name:compressed.name};
        if(preview){
          preview.innerHTML=
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">'+
              '<img src="'+esc(compressed.dataUrl)+'" alt="ตัวอย่างรูปแนบ" style="max-height:84px;border-radius:6px;border:1px solid #cbd5e1">'+
              '<span class="muted">'+esc(compressed.name)+' ('+Math.max(1,Math.round(compressed.bytes/1024))+' KB)</span>'+
              '<button type="button" class="btn secondary mini" id="clearAssistPhotoBtn">ลบรูป</button>'+
            '</div>';
          document.getElementById("clearAssistPhotoBtn").onclick=()=>{
            assistPhotoPayload=null; ciAssistPhoto.value=""; preview.innerHTML="";
          };
        }
      }catch(e){
        assistPhotoPayload=null; ciAssistPhoto.value="";
        if(preview) preview.innerHTML='<div class="alert warn">'+esc(e?.message||"แนบรูปไม่สำเร็จ")+'</div>';
      }
    };

    const storedAttendanceActivity=sessionStorage.getItem(SELECTED_ACTIVITY_KEY);
    const ciActivitySelect=document.getElementById("ciAct");
    if(storedAttendanceActivity&&ciActivitySelect&&[...ciActivitySelect.options].some(o=>o.value===storedAttendanceActivity)){
      ciActivitySelect.value=storedAttendanceActivity;
    }

    function syncCheckinActions(){
      const activity=activities.find(a=>a.id===ciActivitySelect?.value)||null;
      const immutable=Boolean(activity?.pilotClosedAt);
      const canOperateActivity=Boolean(activity&&(can("ADMIN")||canManageActivityClient(activity)));
      const lockMsg=document.getElementById("ciLockMsg");
      const controls=[
        document.getElementById("scanQrBtn"),
        document.getElementById("sameDeviceTestBtn"),
        document.getElementById("manualTokenBtn"),
        document.getElementById("ciBtn"),
        document.getElementById("submitLateReqBtn"),
        document.getElementById("ciReqCategory"),
        document.getElementById("ciReqTeachCourse"),
        document.getElementById("ciReqTeachTime"),
        document.getElementById("ciReqReason"),
        document.getElementById("ciReqPhoto"),
      ].filter(Boolean);
      controls.forEach(control=>{
        control.disabled=immutable;
        control.title=immutable?"กิจกรรมปิดแบบ Immutable แล้ว ไม่สามารถบันทึก Check-in เพิ่มได้":"";
      });
      const assistBtn=document.getElementById("assistCheckinBtn");
      const assistInputs=[
        document.getElementById("ciAssistUser"),
        document.getElementById("ciAssistCategory"),
        document.getElementById("ciTeachCourse"),
        document.getElementById("ciTeachTime"),
        document.getElementById("ciAssistReason"),
        document.getElementById("ciAssistPhoto"),
      ].filter(Boolean);
      if(assistBtn){
        assistBtn.disabled=immutable||!canOperateActivity||!activeUsers.length;
        assistBtn.title=immutable
          ? "กิจกรรมปิดแบบ Immutable แล้ว ไม่สามารถบันทึก Check-in เพิ่มได้"
          : (!canOperateActivity ? "เฉพาะผู้ดูแลระบบ ผู้จัดกิจกรรมหลัก หรือผู้จัดร่วมของกิจกรรมนี้เท่านั้น" : "");
      }
      assistInputs.forEach(el=>{ el.disabled=immutable||!canOperateActivity; });
      if(lockMsg){
        lockMsg.innerHTML=immutable
          ? '<div class="alert info"><b>กิจกรรมปิดแบบ Immutable แล้ว</b><br>Check-in/Check-out และหลักฐานของกิจกรรมนี้ถูกล็อกเพื่อรักษา Audit Trail</div>'
          : "";
      }
    }
    ciActivitySelect?.addEventListener("change",syncCheckinActions);
    syncCheckinActions();

    const dashboardState={
      activityId:document.getElementById("ciAct")?.value || activities[0]?.id || "",
      filter:"AUTO",
      search:"",
      page:1,
      pageSize:20
    };

    function renderAttendanceDashboard() {
      const host=document.getElementById("attendanceDashboard");
      if(!host) return;

      const activityOptions=activities.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===dashboardState.activityId?'selected':'')+'>'+esc(activityChoiceLabel(a))+'</option>').join("");
      const eventRows=rows.filter(r=>!dashboardState.activityId || (r.activity?.id||r.activityId)===dashboardState.activityId);
      const summary=attendanceSummary(eventRows);

      if(dashboardState.filter==="AUTO"){
        dashboardState.filter=(can("ADMIN","ORGANIZER","STAFF")&&summary.needsReview>0)?"NEEDS_REVIEW":"ALL";
      }

      const term=dashboardState.search.trim().toLowerCase();
      let filtered=eventRows.filter(r=>{
        if(!attendanceFilterMatch(r,dashboardState.filter)) return false;
        if(!term) return true;
        const hay=[r.user?.employeeId,r.user?.name,r.userId,r.guestParticipantId, r.guestParticipantId?"GUEST-"+r.guestParticipantId.slice(-8):""].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(term);
      });

      filtered=filtered.sort((a,b)=>{
        const ap=attendanceNeedsReview(a)?0:(!a.staffVerification?1:2);
        const bp=attendanceNeedsReview(b)?0:(!b.staffVerification?1:2);
        if(ap!==bp) return ap-bp;
        return new Date(b.checkinAt||0)-new Date(a.checkinAt||0);
      });

      const pages=Math.max(1,Math.ceil(filtered.length/dashboardState.pageSize));
      dashboardState.page=Math.min(Math.max(1,dashboardState.page),pages);
      const start=(dashboardState.page-1)*dashboardState.pageSize;
      const pageRows=filtered.slice(start,start+dashboardState.pageSize);

      const filters=[
        ["ALL","ทั้งหมด",summary.total],
        ["ACTIVE","กำลังเข้าร่วม",summary.active],
        ["CHECKED_OUT","ออกแล้ว",summary.checkedOut],
        ["WAIT_STAFF","รอเจ้าหน้าที่",eventRows.filter(r=>attendanceFilterMatch(r,"WAIT_STAFF")).length],
        ["NEEDS_REVIEW","ต้องตรวจสอบ",summary.needsReview],
        ["NOT_EVALUATED","ยังไม่ประเมิน",summary.notEvaluated],
        ["VERIFIED","รับรองแล้ว",summary.verified]
      ];

      host.innerHTML=
        '<div class="event-dashboard-head"><div><h2>ภาพรวมผู้เข้าร่วมรายกิจกรรม</h2><p class="muted">เลือกกิจกรรมก่อน แล้วดูเฉพาะรายการที่ต้องจัดการ — รายละเอียดแต่ละคนถูกยุบไว้เพื่อรองรับกิจกรรมที่มีผู้เข้าร่วมจำนวนมาก</p></div></div>'+
        '<div class="event-toolbar">'+
          '<div class="field"><label>กิจกรรม</label><select id="dashActivity">'+activityOptions+'</select></div>'+
          '<div class="field"><label>ค้นหารหัส/ชื่อบุคลากร</label><input id="dashSearch" value="'+esc(dashboardState.search)+'" placeholder="เช่น T004 หรือชื่อบุคลากร"></div>'+
        '</div>'+
        '<div class="event-summary-grid">'+
          '<div class="event-stat"><b>'+summary.total+'</b><span>รายการทั้งหมด</span></div>'+
          '<div class="event-stat"><b>'+summary.active+'</b><span>กำลังเข้าร่วม</span></div>'+
          '<div class="event-stat"><b>'+summary.checkedOut+'</b><span>ออกแล้ว</span></div>'+
          '<div class="event-stat"><b>'+summary.staff+'</b><span>Reviewer ยืนยัน</span></div>'+
          '<div class="event-stat alert-stat"><b>'+summary.needsReview+'</b><span>ต้องตรวจสอบ</span></div>'+
          '<div class="event-stat"><b>'+summary.verified+'</b><span>รับรองแล้ว</span></div>'+
        '</div>'+
        '<div class="filter-chips">'+filters.map(([key,label,count])=>
          '<button class="filter-chip '+(dashboardState.filter===key?'active':'')+'" data-filter="'+key+'">'+esc(label)+' <span>'+count+'</span></button>'
        ).join("")+'</div>'+
        '<div class="result-meta">แสดง '+pageRows.length+' จาก '+filtered.length+' รายการ'+
          (dashboardState.filter==="NEEDS_REVIEW"?'<span class="exception-note"> • โหมด Exception-first</span>':'')+
        '</div>'+
        '<div class="compact-list">'+
          (pageRows.length?pageRows.map(r=>compactAttendanceCard(r,can("ADMIN","ORGANIZER","STAFF"))).join(""):'<div class="empty">ไม่พบรายการตามตัวกรอง</div>')+
        '</div>'+
        '<div class="pagination">'+
          '<button class="btn secondary mini" id="dashPrev" '+(dashboardState.page<=1?'disabled':'')+'>ก่อนหน้า</button>'+
          '<span>หน้า '+dashboardState.page+' / '+pages+'</span>'+
          '<button class="btn secondary mini" id="dashNext" '+(dashboardState.page>=pages?'disabled':'')+'>ถัดไป</button>'+
        '</div>';

      document.getElementById("dashActivity").onchange=(e)=>{
        dashboardState.activityId=e.target.value;
        dashboardState.filter="AUTO";
        dashboardState.search="";
        dashboardState.page=1;
        renderAttendanceDashboard();
      };

      document.getElementById("dashSearch").oninput=(e)=>{
        dashboardState.search=e.target.value;
        dashboardState.page=1;
        renderAttendanceDashboard();
        const next=document.getElementById("dashSearch");
        if(next){ next.focus(); next.setSelectionRange(next.value.length,next.value.length); }
      };

      host.querySelectorAll(".filter-chip").forEach(btn=>btn.onclick=()=>{
        dashboardState.filter=btn.dataset.filter;
        dashboardState.page=1;
        renderAttendanceDashboard();
      });

      const prev=document.getElementById("dashPrev");
      const next=document.getElementById("dashNext");
      if(prev) prev.onclick=()=>{dashboardState.page--;renderAttendanceDashboard();};
      if(next) next.onclick=()=>{dashboardState.page++;renderAttendanceDashboard();};

      host.querySelectorAll(".dashManageBtn").forEach(btn=>btn.onclick=()=>{
        const select=document.getElementById("coRecord");
        if(select){
          select.value=btn.dataset.id;
          syncRecordActions();
          document.getElementById("recordActionsPanel")?.scrollIntoView({behavior:"smooth",block:"start"});
        }
      });

      host.querySelectorAll(".dashEvalBtn").forEach(btn=>btn.onclick=async()=>{
        btn.disabled=true;
        try{
          await api("/api/evidence/"+encodeURIComponent(btn.dataset.id)+"/evaluate",{method:"POST"});
          await renderAttendance(v);
        }catch(e){
          btn.disabled=false;
          alert(e.message);
        }
      });
    }

    renderAttendanceDashboard();

    async function stopScanner() {
      if (!qrScanner) return;
      try {
        const state = qrScanner.getState ? qrScanner.getState() : null;
        if (state !== 1) await qrScanner.stop();
      } catch {}
      try { await qrScanner.clear(); } catch {}
      qrScanner = null;
      scannerBusy = false;
      const panel = document.getElementById("scannerPanel");
      if (panel) panel.hidden = true;
    }

    async function performCheckin(token, source, testMode=false) {
      const msg = document.getElementById("ciMsg");
      if (!token) {
        msg.innerHTML = '<div class="alert warn">ยังไม่มีข้อมูล QR/Token</div>';
        return;
      }
      try {
        const result = await api("/api/attendance/checkin", {
          method:"POST",
          body:JSON.stringify({
            userId:document.getElementById("ciUser").value,
            token:String(token).trim(),
            scanSource:String(source||"QR"),
            testMode:Boolean(testMode)
          })
        });
        msg.innerHTML =
          '<div class="alert ok"><b>Check-in สำเร็จ</b><br>อ่านจาก '+esc(source||"QR")+
          ' • เวลา '+esc(fmt(result.attendance.checkinAt))+
          (testMode?'<br><b>สถานะ:</b> TEST/DEMO SCAN — ไม่ใช่การสแกนกล้องจริง':'')+
          '</div>';
        await stopScanner();
        setTimeout(() => renderAttendance(v), 900);
      } catch (e) {
        if (e?.message === "ALREADY_CHECKED_IN") {
          msg.innerHTML = '<div class="alert warn"><b>Check-in แล้ว</b><br>กิจกรรมนี้มีรายการ Check-in อยู่แล้ว จึงไม่สร้างรายการซ้ำ</div>';
        } else if (e?.message === "ACTIVITY_ALREADY_COMPLETED") {
          msg.innerHTML = '<div class="alert ok"><b>กิจกรรมนี้บันทึกเข้า–ออกแล้ว</b><br>ไม่ต้อง Check-in ซ้ำ ให้ดำเนินการ Reviewer Verification / Evidence Review ต่อ</div>';
        } else if (e?.message === "CHECKIN_SELF_ONLY" || e?.message === "PARTICIPANT_CAN_ONLY_CHECKIN_SELF") {
          msg.innerHTML = '<div class="alert bad"><b>Check-in ได้เฉพาะตนเอง</b><br>บัญชีที่ Login อยู่ต้องตรงกับผู้เข้าร่วมที่กำลัง Check-in</div>';
        } else if (e?.message === "QR_CHECKIN_NOT_OPEN") {
          msg.innerHTML = '<div class="alert warn"><b>ยังไม่ถึงเวลา Check-in</b><br>เปิด '+esc(fmt(e.data?.checkinOpenAt))+' ถึง '+esc(fmt(e.data?.checkinCloseAt))+'</div>';
          await stopScanner();
        } else if (e?.message === "QR_CHECKIN_CLOSED") {
          msg.innerHTML = '<div class="alert bad"><b>หมดเวลา Check-in แล้ว</b><br>หากติดงานสอนหรือภารกิจ กดเปิดกล่อง “🙋 ส่งคำขอ Check-in มาสายด้วยตนเอง” ด้านล่างเพื่อส่งคำขอพร้อมหลักฐานให้ผู้จัดอนุมัติรับเข้างาน</div>';
          await stopScanner();
        } else if (e?.message === "INVALID_OR_EXPIRED_DEMO_QR" || e?.message === "TOKEN_EXPIRED") {
          msg.innerHTML = '<div class="alert warn"><b>QR ใช้ไม่ได้หรือหมดอายุ</b><br>ให้สแกน Dynamic QR ใบล่าสุดอีกครั้ง</div>';
          await stopScanner();
        } else if (e?.message === "INVALID_DEMO_QR_CLOCK") {
          msg.innerHTML = '<div class="alert warn"><b>เวลาในอุปกรณ์ไม่สอดคล้องกัน</b><br>ตรวจการตั้งวันที่/เวลาอัตโนมัติของมือถือทั้งสองเครื่อง แล้วสแกนใหม่</div>';
          await stopScanner();
        } else {
          msg.innerHTML = errorBox(e);
        }
      }
    }

    document.getElementById("ciAct")?.addEventListener("change",(e)=>{
      dashboardState.activityId=e.target.value;
      dashboardState.filter="AUTO";
      dashboardState.page=1;
      renderAttendanceDashboard();
    });

    const assistCheckinBtn=document.getElementById("assistCheckinBtn");
    if(assistCheckinBtn) assistCheckinBtn.onclick=async()=>{
      const activityId=document.getElementById("ciAct")?.value;
      const userId=document.getElementById("ciAssistUser")?.value;
      const category=document.getElementById("ciAssistCategory")?.value||"OTHER";
      const teachCourse=String(document.getElementById("ciTeachCourse")?.value||"").trim();
      const teachTime=String(document.getElementById("ciTeachTime")?.value||"").trim();
      const freeReason=String(document.getElementById("ciAssistReason")?.value||"").trim();
      let reason=freeReason;
      if(category==="TEACHING"){
        const parts=[];
        if(teachCourse) parts.push("วิชา "+teachCourse);
        if(teachTime) parts.push("เวลา/ห้อง "+teachTime);
        if(freeReason) parts.push(freeReason);
        if(parts.length) reason="ติดงานสอน/คุมสอบ: "+parts.join(" • ");
      }
      const msg=document.getElementById("ciAssistMsg");
      if(!activityId||!userId){
        if(msg) msg.innerHTML='<div class="alert warn">กรุณาเลือกกิจกรรมและบุคลากรที่มาสาย</div>';
        return;
      }
      if(reason.length<10){
        if(msg){
          msg.innerHTML='<div class="alert warn">'+
            (category==="TEACHING"
              ? 'กรุณากรอกรหัสวิชา/หมู่เรียน และเวลาสอน หรือระบุรายละเอียดอย่างน้อย 10 ตัวอักษร'
              : 'กรุณาระบุเหตุผลมาสาย/ติดภารกิจอย่างน้อย 10 ตัวอักษร')+
            '</div>';
        }
        return;
      }
      assistCheckinBtn.disabled=true;
      try{
        const payload={activityId,userId,category,reason};
        if(assistPhotoPayload) payload.evidenceImage=assistPhotoPayload;
        const res=await api("/api/attendance/checkin-assist",{
          method:"POST",
          body:JSON.stringify(payload)
        });
        if(msg){
          msg.innerHTML='<div class="alert warn"><b>บันทึก Check-in มาสาย (กรณีพิเศษ) แล้ว</b><br>ประเภท: '+esc(checkinCategoryLabel(category))+
            ' • เวลาเข้า '+esc(fmt(res.attendance?.checkinAt))+
            ' (ช้ากว่ากำหนดปิด Check-in '+esc(String(res.lateMinutes ?? 0))+' นาที)'+
            (res.attendance?.hasCheckinEvidenceImage?' • 📎 แนบรูปหลักฐานแล้ว':'')+
            ' • รายการนี้จะถูกส่งเข้าคิว Human Review เสมอ</div>';
        }
        setTimeout(()=>renderAttendance(v),650);
      }catch(e){
        if(!msg) return;
        if(e?.message==="QR_CHECKIN_STILL_OPEN"){
          msg.innerHTML='<div class="alert warn"><b>ยังอยู่ในช่วงเวลา Check-in ปกติ</b><br>เปิดถึง '+esc(fmt(e.data?.checkinCloseAt))+' ให้ผู้เข้าร่วมสแกน Dynamic Check-in QR ด้วยตนเอง</div>';
        }else if(e?.message==="QR_CHECKIN_NOT_OPEN"){
          msg.innerHTML='<div class="alert warn"><b>ยังไม่ถึงเวลาเปิด Check-in</b><br>เปิด '+esc(fmt(e.data?.checkinOpenAt))+' ถึง '+esc(fmt(e.data?.checkinCloseAt))+'</div>';
        }else if(e?.message==="ACTIVITY_ALREADY_ENDED"){
          msg.innerHTML='<div class="alert bad"><b>กิจกรรมสิ้นสุดเวลาไปแล้ว</b><br>สิ้นสุดเมื่อ '+esc(fmt(e.data?.endAt))+' ไม่สามารถบันทึก Check-in มาสายย้อนหลังได้</div>';
        }else if(e?.message==="CHECKIN_EXCEPTION_REASON_REQUIRED"){
          msg.innerHTML='<div class="alert warn">กรุณาระบุเหตุผลมาสาย/ติดภารกิจอย่างน้อย 10 ตัวอักษร</div>';
        }else if(e?.message==="INVALID_EVIDENCE_IMAGE"||e?.message==="EVIDENCE_IMAGE_TOO_LARGE"){
          msg.innerHTML='<div class="alert warn">รูปหลักฐานไม่ถูกต้องหรือขนาดใหญ่เกิน 512 KB กรุณาเลือกรูป JPG/PNG/WebP ใหม่อีกครั้ง</div>';
        }else if(e?.message==="ACTIVITY_PARTICIPATION_NOT_ALLOWED"){
          msg.innerHTML='<div class="alert bad"><b>ไม่อยู่ในสิทธิ์เข้าร่วมกิจกรรมนี้</b><br>ตรวจสอบรายชื่อหรือหน่วยงานที่อนุญาตของกิจกรรม</div>';
        }else if(e?.message==="ALREADY_CHECKED_IN"||e?.message==="ACTIVITY_ALREADY_COMPLETED"){
          msg.innerHTML='<div class="alert ok">บุคลากรนี้มีรายการเข้าร่วมกิจกรรมนี้อยู่แล้ว ไม่สามารถบันทึกซ้ำได้</div>';
        }else if(e?.message==="OPERATIONAL_ACTIVITY_ASSIGNMENT_REQUIRED"){
          msg.innerHTML='<div class="alert bad">เฉพาะผู้ดูแลระบบ ผู้จัดกิจกรรมหลัก หรือผู้จัดร่วมของกิจกรรมนี้เท่านั้นที่บันทึก Check-in กรณีพิเศษได้</div>';
        }else{
          msg.innerHTML=errorBox(e);
        }
      }finally{
        if(document.body.contains(assistCheckinBtn)) syncCheckinActions();
      }
    };

    const sameDeviceTestBtn=document.getElementById("sameDeviceTestBtn");
    if(sameDeviceTestBtn) sameDeviceTestBtn.onclick=async()=>{
      const msg=document.getElementById("ciMsg");
      sameDeviceTestBtn.disabled=true;
      sameDeviceTestBtn.textContent="กำลังหา QR ล่าสุด…";
      try{
        const latest=await api("/api/demo/latest-qr?purpose=CHECKIN");
        const select=document.getElementById("ciAct");
        if(select && latest.activity){
          let option=[...select.options].find(o=>o.value===latest.activity.id);
          if(!option){
            option=document.createElement("option");
            option.value=latest.activity.id;
            option.textContent=latest.activity.title;
            select.appendChild(option);
          }
          select.value=latest.activity.id;
        }
        msg.innerHTML='<div class="alert">พบ QR ล่าสุดของ <b>'+esc(latest.activity?.title||"กิจกรรม")+'</b> กำลังจำลองการสแกน…</div>';
        await performCheckin(latest.token,"TEST/DEMO SCAN",true);
      }catch(e){
        if(e?.message==="DEMO_ACTIVE_QR_NOT_FOUND"){
          msg.innerHTML='<div class="alert warn"><b>ไม่พบ Dynamic QR ที่ยังใช้งานได้</b><br>เปิดอีกแท็บเป็นผู้จัดกิจกรรม → หน้า Dynamic QR แล้วสร้าง/หมุน QR ใหม่ จากนั้นกลับมากดปุ่มนี้ภายใน 45 วินาที</div>';
        }else{
          msg.innerHTML=errorBox(e);
        }
      }finally{
        if(document.body.contains(sameDeviceTestBtn)){
          sameDeviceTestBtn.disabled=false;
          sameDeviceTestBtn.textContent="🧪 ทดสอบ QR บนเครื่องนี้";
        }
      }
    };

    document.getElementById("manualTokenBtn").onclick = () => {
      const field = document.getElementById("tokenField");
      field.hidden = !field.hidden;
      if (!field.hidden) document.getElementById("ciToken").focus();
    };

    document.getElementById("ciBtn").onclick = async () => {
      await performCheckin(document.getElementById("ciToken").value, "Token ที่กรอก");
    };

    document.getElementById("scanQrBtn").onclick = async () => {
      const scanMsg = document.getElementById("qrScanMsg");
      const panel = document.getElementById("scannerPanel");
      panel.hidden = false;

      if (!window.isSecureContext) {
        scanMsg.innerHTML = '<div class="alert bad">กล้องต้องเปิดผ่าน HTTPS หรือ localhost</div>';
        return;
      }
      if (!window.Html5Qrcode) {
        scanMsg.innerHTML = '<div class="alert bad">โหลดตัวอ่าน QR ไม่สำเร็จ กรุณารีเฟรชหน้า</div>';
        return;
      }
      if (scannerBusy) return;

      scannerBusy = true;
      scanMsg.innerHTML = '<div class="alert">กำลังเปิดกล้อง…</div>';
      try {
        qrScanner = new Html5Qrcode("qrReader");
        await qrScanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 },
          async (decodedText) => {
            if (!scannerBusy) return;
            scannerBusy = false;
            scanMsg.innerHTML = '<div class="alert ok">อ่าน QR สำเร็จ กำลัง Check-in…</div>';
            const tokenBox = document.getElementById("ciToken");
            if (tokenBox) tokenBox.value = decodedText;
            await performCheckin(decodedText, "กล้องสแกน QR");
          },
          () => {}
        );
        scanMsg.innerHTML = '<div class="alert ok">กล้องพร้อมแล้ว — เล็ง QR ให้อยู่ในกรอบ</div>';
      } catch (e) {
        scannerBusy = false;
        qrScanner = null;
        const name = String(e?.name || "");
        const detail = String(e?.message || e || "");
        let hint = detail;
        if (/NotAllowed|Permission/i.test(name+" "+detail)) hint = "ไม่ได้รับอนุญาตให้ใช้กล้อง กรุณาอนุญาต Camera permission ในเบราว์เซอร์";
        if (/NotFound/i.test(name+" "+detail)) hint = "ไม่พบกล้องบนอุปกรณ์นี้";
        scanMsg.innerHTML = '<div class="alert bad"><b>เปิดกล้องไม่สำเร็จ</b><br>'+esc(hint)+'</div>';
      }
    };

    document.getElementById("stopQrBtn").onclick = stopScanner;

    async function stopCheckoutScanner(){
      if(!checkoutScanner)return;
      try{
        const state=checkoutScanner.getState?checkoutScanner.getState():null;
        if(state!==1)await checkoutScanner.stop();
      }catch{}
      try{await checkoutScanner.clear();}catch{}
      checkoutScanner=null;
      checkoutScannerBusy=false;
      const panel=document.getElementById("checkoutScannerPanel");
      if(panel)panel.hidden=true;
    }

    async function performCheckout(token,source,testMode=false){
      const id=document.getElementById("coRecord").value;
      const msg=document.getElementById("coMsg");
      if(!id)return msg.innerHTML='<div class="alert warn">ยังไม่มีรายการสำหรับ Check-out</div>';
      if(!token)return msg.innerHTML='<div class="alert warn">กรุณาสแกนหรือวาง Check-out QR Token ก่อน</div>';
      try{
        const result=await api("/api/attendance/"+encodeURIComponent(id)+"/checkout",{
          method:"POST",
          body:JSON.stringify({token:String(token).trim(),scanSource:String(source||"QR"),testMode:Boolean(testMode)})
        });
        msg.innerHTML='<div class="alert ok"><b>Check-out สำเร็จ</b><br>อ่านจาก '+esc(source||"QR")+
          ' • เวลา '+esc(fmt(result.attendance.checkoutAt))+
          (testMode?'<br><b>สถานะ:</b> TEST/DEMO SCAN — ไม่ใช่การสแกนกล้องจริง':'')+'</div>';
        await stopCheckoutScanner();
        setTimeout(()=>renderAttendance(v),650);
      }catch(e){
        if(e?.message==="ALREADY_CHECKED_OUT"){
          msg.innerHTML='<div class="alert ok">รายการนี้ Check-out ไปแล้ว ไม่ต้องทำซ้ำ</div>';
        }else if(e?.message==="CHECKOUT_QR_REQUIRED"){
          msg.innerHTML='<div class="alert warn"><b>ต้องใช้ Check-out QR</b><br>สแกน Dynamic QR ประเภท CHECKOUT ของกิจกรรมนี้</div>';
        }else if(e?.message==="QR_PURPOSE_MISMATCH"){
          msg.innerHTML='<div class="alert bad"><b>ใช้ QR ผิดประเภท</b><br>Check-out ต้องใช้ QR ประเภท CHECKOUT เท่านั้น</div>';
        }else if(e?.message==="CHECKOUT_QR_ACTIVITY_MISMATCH"){
          msg.innerHTML='<div class="alert bad"><b>QR เป็นคนละกิจกรรม</b><br>เลือก/สแกน Check-out QR ของกิจกรรมเดียวกับรายการนี้</div>';
        }else if(e?.message==="QR_CHECKOUT_NOT_OPEN"){
          msg.innerHTML='<div class="alert warn"><b>ยังไม่ถึงเวลา Check-out QR ปกติ</b><br>เปิด '+esc(fmt(e.data?.checkoutOpenAt))+' ถึง '+esc(fmt(e.data?.checkoutCloseAt))+' • หากต้องออกก่อนเวลาเพราะติดภารกิจ ให้เปิดเมนู <b>“🙋 ส่งคำขอ Check-out กรณีพิเศษ”</b> ด้านล่าง</div>';
        }else if(e?.message==="QR_CHECKOUT_CLOSED"){
          msg.innerHTML='<div class="alert bad"><b>หมดเวลา Check-out QR แล้ว</b><br>หากติดภารกิจหรือลืมสแกน ให้เปิดเมนู <b>“🙋 ส่งคำขอ Check-out กรณีพิเศษ”</b> ด้านล่างเพื่อให้ผู้จัดยืนยัน</div>';
        }else if(["INVALID_OR_EXPIRED_DEMO_QR","EXPIRED_TOKEN","TOKEN_EXPIRED"].includes(e?.message)){
          msg.innerHTML='<div class="alert warn"><b>Check-out QR หมดอายุ</b><br>สแกน Dynamic Check-out QR ใบล่าสุดอีกครั้ง</div>';
        }else{
          msg.innerHTML=errorBox(e);
        }
      }
    }

    function syncRecordActions() {
      const select=document.getElementById("coRecord");
      const scan=document.getElementById("coScanQrBtn");
      const testBtn=document.getElementById("sameDeviceCheckoutTestBtn");
      const manual=document.getElementById("coManualTokenBtn");
      const assist=document.getElementById("assistCheckoutBtn");
      const staff=document.getElementById("staffBtn");
      const voidBtn=document.getElementById("voidBtn");
      const co=document.getElementById("coBtn");
      const coReqBtn=document.getElementById("submitEarlyCheckoutReqBtn");
      const coReqInputs=[
        document.getElementById("coReqCategory"),
        document.getElementById("coReqTeachCourse"),
        document.getElementById("coReqTeachTime"),
        document.getElementById("coReqReason"),
        document.getElementById("coReqPhoto")
      ].filter(Boolean);
      const lockMsg=document.getElementById("recordLockMsg");
      if(!select)return;
      const selected=rows.find(r=>r.id===select.value);
      const done=Boolean(selected?.checkoutAt);
      const selectedActivity=selected
        ? activities.find(a=>a.id===(selected.activity?.id||selected.activityId)) || selected.activity || null
        : null;
      const immutableClosed=Boolean(selectedActivity?.pilotClosedAt);
      if(lockMsg){
        lockMsg.innerHTML=immutableClosed
          ? '<div class="alert info"><b>กิจกรรมถูกปิดแบบ Immutable แล้ว</b><br>รายการนี้อ่านอย่างเดียว ระบบไม่อนุญาต Check-out, Reviewer Verification, Void หรือการแก้หลักฐานย้อนหลัง</div>'
          : "";
      }
      const isSelf=Boolean(selected && (
        selected.userId===session?.id ||
        selected.user?.id===session?.id ||
        selected.user?.employeeId===session?.employeeId
      ));
      const canOperateSelected=Boolean(selectedActivity && (can("ADMIN") || canManageActivityClient(selectedActivity)));
      const isAssignedReviewer=Boolean(selectedActivity && (
        can("ADMIN") ||
        (can("STAFF") && (selectedActivity.roleAssignments||[]).some(x=>x.role==="VERIFIER"&&x.userId===session?.id))
      ));

      // Normal Dynamic QR checkout is always self-only.
      if(scan){
        scan.disabled=immutableClosed||!selected||done||!isSelf;
        scan.textContent=immutableClosed?"กิจกรรมปิดแล้ว • Check-out ถูกล็อก":(done?"Check-out แล้ว":(!isSelf?"Check-out ได้เฉพาะตนเอง":"📷 สแกน Check-out QR"));
        scan.title=immutableClosed?"กิจกรรมปิดแบบ Immutable แล้ว":(!isSelf?"Dynamic QR Check-out เป็นหลักฐานส่วนบุคคล ใช้แทนผู้อื่นไม่ได้":"");
      }
      if(testBtn){
        testBtn.disabled=immutableClosed||!selected||done||!isSelf;
        testBtn.title=immutableClosed?"กิจกรรมปิดแบบ Immutable แล้ว":(!isSelf?"ทดสอบ Check-out ได้เฉพาะ Attendance ของตนเอง":"");
      }
      if(manual){
        manual.disabled=immutableClosed||!selected||done||!isSelf;
        manual.title=immutableClosed?"กิจกรรมปิดแบบ Immutable แล้ว":(!isSelf?"กรอก Check-out Token ได้เฉพาะ Attendance ของตนเอง":"");
      }
      if(co){
        co.disabled=immutableClosed||!selected||done||!isSelf;
        co.title=immutableClosed?"กิจกรรมปิดแบบ Immutable แล้ว":(!isSelf?"ยืนยัน Check-out จาก Token ได้เฉพาะตนเอง":"");
      }
      const disableSelfEarlyCo=immutableClosed||!selected||done||!isSelf;
      if(coReqBtn){
        coReqBtn.disabled=disableSelfEarlyCo;
        coReqBtn.textContent=immutableClosed
          ? "กิจกรรมปิดแล้ว • ส่งคำขอไม่ได้"
          : (done
            ? "Check-out แล้ว"
            : (!isSelf ? "ส่งคำขอได้เฉพาะรายการของตนเอง" : "ส่งคำขอ Check-out กรณีพิเศษ (รอผู้จัดยืนยัน)"));
        coReqBtn.title=immutableClosed
          ? "กิจกรรมปิดแบบ Immutable แล้ว"
          : (done
            ? "รายการนี้ Check-out เรียบร้อยแล้ว"
            : (!isSelf ? "ส่งคำขอ Check-out กรณีพิเศษได้เฉพาะ Attendance ของตนเอง" : ""));
      }
      coReqInputs.forEach(el=>{ el.disabled=disableSelfEarlyCo; });

      // Assisted checkout is operational work: Owner / Co-organizer / ADMIN only.
      if(assist){
        assist.disabled=immutableClosed||!selected||done||!canOperateSelected;
        assist.title=immutableClosed?"กิจกรรมปิดแบบ Immutable แล้ว":(!canOperateSelected?"เฉพาะผู้จัดกิจกรรมหลัก/ผู้จัดร่วม/ADMIN ของกิจกรรมนี้":"");
      }

      // Reviewer may verify others only; never own Attendance.
      if(staff){
        staff.disabled=immutableClosed||!selected||Boolean(selected?.staffVerification)||!isAssignedReviewer||isSelf;
        staff.textContent=selected?.staffVerification?"Reviewer ยืนยันแล้ว":(immutableClosed?"กิจกรรมปิดแล้ว • Reviewer ถูกล็อก":(isSelf?"ห้ามยืนยันรายการตนเอง":"Reviewer ยืนยัน"));
        staff.title=immutableClosed?"กิจกรรมปิดแบบ Immutable แล้ว":(isSelf?"SELF_REVIEW_FORBIDDEN — Reviewer ห้ามยืนยัน Attendance ของตนเอง":(!isAssignedReviewer?"ไม่ได้รับมอบหมายเป็น Reviewer ของกิจกรรมนี้":""));
      }

      // Voiding is a reviewer/governance correction and also cannot target self.
      if(voidBtn){
        voidBtn.disabled=immutableClosed||!selected||!isAssignedReviewer||isSelf;
        voidBtn.title=immutableClosed?"กิจกรรมปิดแบบ Immutable แล้ว ไม่สามารถ Void Attendance ได้":(isSelf?"Reviewer ห้ามยกเลิก Attendance ของตนเอง":(!isAssignedReviewer?"ไม่ได้รับมอบหมายเป็น Reviewer ของกิจกรรมนี้":""));
      }
    }
    const refreshAttendanceRows=document.getElementById("refreshAttendanceRows");
    if(refreshAttendanceRows)refreshAttendanceRows.onclick=async()=>{
      refreshAttendanceRows.disabled=true;
      refreshAttendanceRows.textContent="กำลังรีเฟรช…";
      await renderAttendance(v);
    };

    document.getElementById("coRecord").onchange=syncRecordActions;
    syncRecordActions();

    document.getElementById("coManualTokenBtn").onclick=()=>{
      const field=document.getElementById("coTokenField");
      field.hidden=!field.hidden;
      if(!field.hidden)document.getElementById("coToken").focus();
    };

    document.getElementById("coBtn").onclick=async()=>{
      await performCheckout(document.getElementById("coToken").value,"Token ที่กรอก");
    };

    document.getElementById("coScanQrBtn").onclick=async()=>{
      const panel=document.getElementById("checkoutScannerPanel");
      const scanMsg=document.getElementById("checkoutQrScanMsg");
      panel.hidden=false;
      if(!window.isSecureContext){
        scanMsg.innerHTML='<div class="alert bad">กล้องต้องเปิดผ่าน HTTPS หรือ localhost</div>';return;
      }
      if(!window.Html5Qrcode){
        scanMsg.innerHTML='<div class="alert bad">โหลดตัวอ่าน QR ไม่สำเร็จ กรุณารีเฟรชหน้า</div>';return;
      }
      if(checkoutScannerBusy)return;
      checkoutScannerBusy=true;
      scanMsg.innerHTML='<div class="alert">กำลังเปิดกล้อง…</div>';
      try{
        checkoutScanner=new Html5Qrcode("checkoutQrReader");
        await checkoutScanner.start(
          {facingMode:"environment"},
          {fps:10,qrbox:{width:250,height:250},aspectRatio:1.0},
          async(decodedText)=>{
            if(!checkoutScannerBusy)return;
            checkoutScannerBusy=false;
            scanMsg.innerHTML='<div class="alert ok">อ่าน QR สำเร็จ กำลัง Check-out…</div>';
            const box=document.getElementById("coToken");if(box)box.value=decodedText;
            await performCheckout(decodedText,"กล้องสแกน Check-out QR");
          },
          ()=>{}
        );
        scanMsg.innerHTML='<div class="alert ok">กล้องพร้อมแล้ว — เล็ง CHECKOUT QR ให้อยู่ในกรอบ</div>';
      }catch(e){
        checkoutScannerBusy=false;checkoutScanner=null;
        const detail=String(e?.message||e||"");
        scanMsg.innerHTML='<div class="alert bad"><b>เปิดกล้องไม่สำเร็จ</b><br>'+esc(detail)+'</div>';
      }
    };

    document.getElementById("stopCheckoutQrBtn").onclick=stopCheckoutScanner;

    const sameDeviceCheckoutTestBtn=document.getElementById("sameDeviceCheckoutTestBtn");
    if(sameDeviceCheckoutTestBtn)sameDeviceCheckoutTestBtn.onclick=async()=>{
      const msg=document.getElementById("coMsg");
      sameDeviceCheckoutTestBtn.disabled=true;
      sameDeviceCheckoutTestBtn.textContent="กำลังหา Check-out QR…";
      try{
        const latest=await api("/api/demo/latest-qr?purpose=CHECKOUT");
        const matching=rows.find(r=>(r.activity?.id||r.activityId)===latest.activity?.id&&!r.checkoutAt);
        if(matching){
          document.getElementById("coRecord").value=matching.id;
          syncRecordActions();
        }
        msg.innerHTML='<div class="alert">พบ Check-out QR ล่าสุดของ <b>'+esc(latest.activity?.title||"กิจกรรม")+'</b> กำลังจำลองการสแกน…</div>';
        await performCheckout(latest.token,"TEST/DEMO CHECKOUT SCAN",true);
      }catch(e){
        if(e?.message==="DEMO_ACTIVE_QR_NOT_FOUND"){
          msg.innerHTML='<div class="alert warn"><b>ไม่พบ Check-out QR ที่ยังใช้งานได้</b><br>อีกแท็บให้ผู้จัดเลือก “QR สำหรับ Check-out” และสร้าง/หมุน QR ใหม่ในช่วง Check-out Window</div>';
        }else msg.innerHTML=errorBox(e);
      }finally{
        if(document.body.contains(sameDeviceCheckoutTestBtn)){
          sameDeviceCheckoutTestBtn.disabled=false;
          sameDeviceCheckoutTestBtn.textContent="🧪 ทดสอบ Check-out QR";
        }
      }
    };

    const assistCheckoutBtn=document.getElementById("assistCheckoutBtn");
    if(assistCheckoutBtn)assistCheckoutBtn.onclick=async()=>{
      const id=document.getElementById("coRecord").value;
      const msg=document.getElementById("coMsg");
      if(!id)return;
      const reason=prompt("ระบุเหตุผล Check-out กรณีพิเศษอย่างน้อย 10 ตัวอักษร เช่น ออกจากงานก่อนเวลาเพราะมีภารกิจราชการ");
      if(reason===null)return;
      if(reason.trim().length<10){
        msg.innerHTML='<div class="alert warn">กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร</div>';return;
      }
      try{
        await api("/api/attendance/"+encodeURIComponent(id)+"/checkout-assist",{
          method:"POST",body:JSON.stringify({reason:reason.trim()})
        });
        msg.innerHTML='<div class="alert warn"><b>บันทึก Check-out กรณีพิเศษแล้ว</b><br>รายการนี้ไม่มี Dynamic Checkout QR และจะถูกส่งให้ตรวจสอบหลักฐาน</div>';
        setTimeout(()=>renderAttendance(v),650);
      }catch(e){msg.innerHTML=errorBox(e);}
    };

    const voidBtn = document.getElementById("voidBtn");
    if (voidBtn) voidBtn.onclick = async () => {
      const id=document.getElementById("coRecord").value;
      const msg=document.getElementById("coMsg");
      if(!id) return;
      const reason=prompt("ระบุเหตุผลที่ยกเลิกรายการนี้ เช่น Check-in ซ้ำจากการทดสอบ");
      if(reason===null) return;
      if(reason.trim().length<5){
        msg.innerHTML='<div class="alert warn">กรุณาระบุเหตุผลอย่างน้อย 5 ตัวอักษร</div>';
        return;
      }
      try{
        await api("/api/attendance/"+encodeURIComponent(id)+"/void",{method:"POST",body:JSON.stringify({reason:reason.trim()})});
        msg.innerHTML='<div class="alert ok">ยกเลิกรายการผิดแล้ว และเก็บ Audit Trail ไว้</div>';
        setTimeout(()=>renderAttendance(v),450);
      }catch(e){msg.innerHTML=errorBox(e);}
    };

    const staffBtn = document.getElementById("staffBtn");
    if (staffBtn) staffBtn.onclick = async () => {
      const id = document.getElementById("coRecord").value;
      const msg = document.getElementById("coMsg");
      if (!id) return msg.innerHTML = '<div class="alert warn">ยังไม่มีรายการสำหรับยืนยัน</div>';
      const selected=rows.find(r=>r.id===id);
      let witness=false;
      if(selected?.guestParticipantId){
        witness=confirm("ยืนยันการตรวจสอบตัวตนผู้เข้าร่วม Guest ด้วยตนเอง ณ จุดกิจกรรมแล้วจริง ๆ? การถือ Guest Pass อย่างเดียวไม่เพียงพอ และระบบจะบันทึก Audit");
        if(!witness)return;
      }
      try {
        await api("/api/attendance/"+encodeURIComponent(id)+"/staff-verify", {method:"POST",body:JSON.stringify({guestIdentityWitnessed:witness})});
        msg.innerHTML = '<div class="alert ok">บันทึกการยืนยันโดยเจ้าหน้าที่แล้ว</div>';
        setTimeout(() => renderAttendance(v), 350);
      } catch (e) { msg.innerHTML = errorBox(e); }
    };

  }

  async function renderEvidence(v) {
    showLoading(v);
    const [rows,activities] = await Promise.all([loadAttendance(),loadActivities()]);
    const stored=sessionStorage.getItem(SELECTED_ACTIVITY_KEY);
    const state={
      activityId:stored&&activities.some(a=>a.id===stored)?stored:"ALL",
      search:""
    };

    function renderEvidenceList(){
      const activityRows=rows.filter(r=>state.activityId==="ALL"||(r.activity?.id||r.activityId)===state.activityId);
      const duplicateCount=activeDuplicateCount(activityRows);
      const term=state.search.trim().toLowerCase();
      const filteredRows=activityRows.filter(r=>{
        if(!term)return true;
        return [r.user?.employeeId,r.user?.name,r.activity?.title].filter(Boolean).join(" ").toLowerCase().includes(term);
      });
      const activityForRow=(r)=>activities.find(a=>a.id===(r.activity?.id||r.activityId))||r.activity||null;
      const isImmutableClosed=(r)=>Boolean(activityForRow(r)?.pilotClosedAt);
      const canEvaluateNow=(r)=>{
        if(r.checkoutAt)return true;
        const a=activityForRow(r);
        return Boolean(a && clientCheckoutWindowState(a).code==="QR_CHECKOUT_CLOSED");
      };
      const mutableFilteredRows=filteredRows.filter(r=>!isImmutableClosed(r)&&canEvaluateNow(r));
      const immutableFilteredRows=filteredRows.filter(r=>isImmutableClosed(r));

      const rowHtml = filteredRows.map(r => {
        const active=Boolean(r.checkinAt&&!r.checkoutAt);
        const c=active?null:effectiveConsistencyResult(r);
        const reasons=active?[]:[].concat(c?.missingCodes||[],c?.reasonCodes||[]);
        return '<tr><td>'+esc(((r.user?.employeeId||(r.guestParticipantId?"GUEST-"+r.guestParticipantId.slice(-8):"")))+" • "+((r.user?.name||(r.guestParticipantId?"Accountless participant":""))))+'</td>'+
          '<td>'+esc(r.activity?.title||"")+'</td>'+
          '<td>'+(r.qrValid?"✓":"✕")+'</td><td>'+(r.identityVerified?"✓":"✕")+'</td><td>'+(r.checkinAt?"✓":"✕")+'</td><td>'+(r.checkoutAt?"✓":"✕")+'</td>'+
          '<td>'+(r.checkoutQrValid?"✓":"✕")+'</td><td>'+(c?.durationRatio==null?"—":(Number(c.durationRatio)*100).toFixed(1)+"%")+'</td><td>'+(r.staffVerification?"✓":"✕")+'</td>'+
          '<td>'+statusBadge(evidenceStatusOf(r))+'</td><td>'+statusBadge(finalStatusOf(r))+'</td><td>'+esc(evidenceReasonText(reasons)||"—")+'</td>'+
          '<td>'+(can("ADMIN","ORGANIZER","STAFF")?(isImmutableClosed(r)
            ?'<button class="btn secondary mini" disabled title="กิจกรรมปิดแบบ Immutable แล้ว">ปิดกิจกรรมแล้ว • ประเมินซ้ำไม่ได้</button>'
            :(!canEvaluateNow(r)
              ?'<button class="btn secondary mini" disabled title="รอ Check-out ก่อนประเมินหลักฐาน">กำลังเข้าร่วม • รอ Check-out</button>'
              :'<button class="btn secondary mini evalOneEvidence" data-id="'+esc(r.id)+'">ประเมินรายการนี้</button>')):'—')+'</td></tr>';
      }).join("");

      const cards=filteredRows.map(r=>{
        const active=Boolean(r.checkinAt&&!r.checkoutAt);
        const c=active?null:effectiveConsistencyResult(r);
        const reasons=active?[]:[].concat(c?.missingCodes||[],c?.reasonCodes||[]);
        return '<article class="evidence-card"><div class="attendance-card-head"><div><b>'+esc((r.user?.employeeId||(r.guestParticipantId?"GUEST-"+r.guestParticipantId.slice(-8):"")))+'</b><div>'+esc((r.user?.name||(r.guestParticipantId?"Accountless participant":"")))+'</div></div>'+statusBadge(evidenceStatusOf(r))+'</div>'+
          '<div class="attendance-card-title">'+esc(r.activity?.title||"")+'</div>'+
          '<div class="evidence-grid"><span>Check-in QR <b>'+(r.qrValid?"✓":"✕")+'</b></span><span>ตัวตน <b>'+(r.identityVerified?"✓":"✕")+'</b></span>'+
          '<span>เข้า <b>'+(r.checkinAt?"✓":"✕")+'</b></span><span>ออก <b>'+(r.checkoutAt?"✓":"✕")+'</b></span>'+
          '<span>Check-out QR <b>'+(r.checkoutQrValid?"✓":"✕")+'</b></span>'+
          '<span>ระยะเวลา <b>'+(c?.durationRatio==null?"—":(Number(c.durationRatio)*100).toFixed(1)+"%")+'</b></span><span>Staff <b>'+(r.staffVerification?"✓":"✕")+'</b></span></div>'+
          '<div class="evidence-final">ผลตัดสินสุดท้าย '+statusBadge(finalStatusOf(r))+'</div>'+
          '<div class="muted">'+esc(evidenceReasonText(reasons)||"ยังไม่มีเหตุผลผิดปกติ")+'</div>'+
          (can("ADMIN","ORGANIZER","STAFF")?'<div class="actions">'+(isImmutableClosed(r)
            ?'<button class="btn secondary mini" disabled title="กิจกรรมปิดแบบ Immutable แล้ว">ปิดกิจกรรมแล้ว • ประเมินซ้ำไม่ได้</button>'
            :(!canEvaluateNow(r)
              ?'<button class="btn secondary mini" disabled title="รอ Check-out ก่อนประเมินหลักฐาน">กำลังเข้าร่วม • รอ Check-out</button>'
              :'<button class="btn secondary mini evalOneEvidence" data-id="'+esc(r.id)+'">ประเมินเฉพาะรายการนี้</button>'))+'</div>':'')+
          (isImmutableClosed(r)?'<div class="alert info"><b>กิจกรรมนี้ปิดแบบ Immutable แล้ว</b><br>ระบบล็อกการประเมินหลักฐานซ้ำ การแก้ Check-in/Check-out, Reviewer Verification และ Human Review เพื่อคง Audit Trail ของผลที่ปิดแล้ว</div>':'')+
          '</article>';
      }).join("");

      v.innerHTML =
        '<div class="panel"><div class="section-head"><div><h2>ตารางตรวจสอบหลักฐาน</h2><p class="muted"><b>ผลตรวจหลักฐานของระบบ</b> คือผลจากกฎตรวจสอบ ส่วน <b>ผลตัดสินสุดท้าย</b> คือผลจากผู้ตรวจสอบ — แยกกันเสมอ</p></div></div>'+
        '<div class="event-toolbar">'+
          '<div class="field"><label>กิจกรรม</label><select id="evidenceActivity"><option value="ALL">ทุกกิจกรรม</option>'+activities.map(a=>'<option value="'+esc(a.id)+'" '+(state.activityId===a.id?'selected':'')+'>'+esc(activityChoiceLabel(a))+'</option>').join("")+'</select></div>'+
          '<div class="field"><label>ค้นหารหัส/ชื่อบุคลากร</label><input id="evidenceSearch" value="'+esc(state.search)+'" placeholder="เช่น P001 หรือชื่อบุคลากร"></div>'+
        '</div>'+
        '<div class="result-meta">แสดง '+filteredRows.length+' จาก '+activityRows.length+' รายการในขอบเขตที่เลือก</div>'+
        (appMode==="demo"&&can("ADMIN")?'<div class="alert info"><b>ชุดทดสอบ Synthetic QA</b><br>ใช้สร้าง P002/P003 และเคสทดสอบหลายรูปแบบสำหรับตรวจ workflow เท่านั้น ข้อมูลชุดนี้ไม่ใช่ข้อมูลวิจัยจริงและไม่แก้รายการที่ Lock แล้ว<div class="actions"><button class="btn secondary" id="seedSyntheticQa">สร้างเคสทดสอบ Ground Truth</button></div><div id="seedSyntheticQaMsg"></div></div>':'')+
        (can("ADMIN","ORGANIZER","STAFF")?'<div class="actions"><button class="btn primary" id="evalFiltered" '+(!mutableFilteredRows.length||duplicateCount>0?'disabled':'')+'>'+(
          mutableFilteredRows.length?'ประเมินรายการที่กรองอยู่ ('+mutableFilteredRows.length+')':'ไม่มีรายการที่ประเมินซ้ำได้'
        )+'</button></div>':'')+
        (immutableFilteredRows.length?'<div class="alert info"><b>ล็อกแล้ว '+immutableFilteredRows.length+' รายการ</b><br>กิจกรรมถูกปิดแบบ Immutable จึงไม่สามารถประเมินหลักฐานซ้ำหรือแก้ผลย้อนหลังได้</div>':'')+
        (duplicateCount>0?'<div class="alert warn"><b>พบข้อมูลซ้ำ '+duplicateCount+' รายการในกิจกรรมที่เลือก</b><br>กรุณาไปเมนู “เข้า–ออก” แล้วใช้ “ยกเลิกรายการผิด” ก่อนประเมินหลักฐาน เพื่อไม่ให้ข้อมูลซ้ำเข้าสู่ Ground Truth/งานวิจัย</div>':'')+
        '<div class="table-wrap desktop-attendance"><table><thead><tr><th>บุคลากร</th><th>กิจกรรม</th><th>Check-in QR</th><th>ตัวตน</th><th>เข้า</th><th>ออก</th><th>Check-out QR</th><th>ระยะเวลา</th><th>เจ้าหน้าที่</th><th>ผลตรวจหลักฐานของระบบ</th><th>ผลตัดสินสุดท้าย</th><th>เหตุผล</th><th>ประเมิน</th></tr></thead><tbody>'+rowHtml+'</tbody></table></div>'+
        '<div class="attendance-cards">'+(cards||'<div class="empty">ไม่พบรายการตามตัวกรอง</div>')+'</div></div>';

      const seedSyntheticQa=document.getElementById("seedSyntheticQa");
      if(seedSyntheticQa)seedSyntheticQa.onclick=async()=>{
        const msg=document.getElementById("seedSyntheticQaMsg");
        seedSyntheticQa.disabled=true;
        seedSyntheticQa.textContent="กำลังสร้างเคสทดสอบ…";
        try{
          const result=await api("/api/demo/qa-cases",{method:"POST"});
          if(msg)msg.innerHTML='<div class="alert ok"><b>พร้อมทดสอบแล้ว</b><br>'+(result.idempotent?'ชุด Synthetic QA มีอยู่แล้ว ไม่สร้างซ้ำ':'สร้าง '+result.created+' เคสเรียบร้อย')+' • ไม่กระทบ Ground Truth ที่ Lock แล้ว</div>';
          sessionStorage.setItem(SELECTED_ACTIVITY_KEY,result.activityId);
          setTimeout(()=>renderEvidence(v),350);
        }catch(e){
          seedSyntheticQa.disabled=false;
          seedSyntheticQa.textContent="สร้างเคสทดสอบ Ground Truth";
          if(msg)msg.innerHTML=errorBox(e);
        }
      };

      const activitySelect=document.getElementById("evidenceActivity");
      if(activitySelect)activitySelect.onchange=e=>{
        state.activityId=e.target.value;
        if(state.activityId==="ALL")sessionStorage.removeItem(SELECTED_ACTIVITY_KEY);
        else sessionStorage.setItem(SELECTED_ACTIVITY_KEY,state.activityId);
        renderEvidenceList();
      };
      const search=document.getElementById("evidenceSearch");
      if(search)search.oninput=e=>{
        state.search=e.target.value;
        renderEvidenceList();
        const next=document.getElementById("evidenceSearch");
        if(next){next.focus();next.setSelectionRange(next.value.length,next.value.length);}
      };

      const evaluateOne=async(btn)=>{
        const attendanceId=btn.dataset.id;
        btn.disabled=true;
        btn.textContent="กำลังประเมิน…";
        try{
          const evaluated=await api("/api/evidence/"+encodeURIComponent(attendanceId)+"/evaluate",{method:"POST"});
          const status=evaluated?.result?.status||"";
          await renderEvidence(v);

          const feedback=document.createElement("div");
          feedback.id="evidenceEvalFeedback";
          feedback.className="alert "+(status==="COMPLETE"?"ok":"warn");
          const statusText=status==="COMPLETE"
            ?"หลักฐานครบ — ขั้นต่อไปให้ผู้ตรวจสอบบันทึก Human Review"
            :status==="REVIEW_REQUIRED"
              ?"ต้องตรวจสอบโดยมนุษย์ — มีเงื่อนไขที่ระบบไม่ควรรับรองอัตโนมัติ"
              :status==="INCOMPLETE"
                ?"หลักฐานยังไม่ครบ — ให้ผู้ตรวจสอบเปิด case เพื่อตัดสินใจ/ขอหลักฐานเพิ่ม"
                :"ประเมินหลักฐานเรียบร้อยแล้ว";
          feedback.innerHTML="<b>ประเมินรายการแล้ว</b><br>"+esc(statusText)+
            (can("ADMIN","STAFF")?'<div class="actions"><button class="btn primary mini" id="goHumanReviewFromEvidence">ไปตรวจสอบโดยมนุษย์</button></div>':"");
          v.prepend(feedback);
          document.getElementById("goHumanReviewFromEvidence")?.addEventListener("click",()=>setView("review"));
          feedback.scrollIntoView({behavior:"smooth",block:"center"});
        }catch(e){
          if(e.message==="ACTIVITY_PILOT_CLOSED_IMMUTABLE"){
            btn.disabled=true;
            btn.textContent="ปิดกิจกรรมแล้ว • ประเมินซ้ำไม่ได้";
            alert("กิจกรรมนี้ถูกปิดแบบ Immutable แล้ว จึงไม่สามารถประเมินหลักฐานซ้ำหรือแก้ไขย้อนหลังได้");
            return;
          }
          btn.disabled=false;
          btn.textContent="ประเมินเฉพาะรายการนี้";
          alert(e.message);
        }
      };
      v.querySelectorAll(".evalOneEvidence").forEach(btn=>btn.onclick=()=>evaluateOne(btn));

      const evalFiltered=document.getElementById("evalFiltered");
      if(evalFiltered)evalFiltered.onclick=async()=>{
        evalFiltered.disabled=true;
        evalFiltered.textContent="กำลังประเมิน "+mutableFilteredRows.length+" รายการ…";
        for(const r of mutableFilteredRows){try{await api("/api/evidence/"+encodeURIComponent(r.id)+"/evaluate",{method:"POST"});}catch{}}
        await renderEvidence(v);
      };
    }

    renderEvidenceList();
  }

  function participantEvidenceRequestState(r){
    const latest=(r.humanReviews||[])[0]||null;
    if(latest?.decision!=="REQUEST_EVIDENCE"){
      return {active:false,resolved:false,source:null,latest,participantResponse:null,requestedAt:0,respondedAt:0,evaluatedAt:0};
    }

    const requestedAt=latest.reviewedAt ? new Date(latest.reviewedAt).getTime() : 0;
    const response=r.participantResponse||null;
    const responseMatchesRequest=Boolean(
      response && (!response.requestReviewId || response.requestReviewId===latest.id)
    );
    const respondedAt=responseMatchesRequest&&response?.submittedAt
      ? new Date(response.submittedAt).getTime()
      : 0;
    const c=effectiveConsistencyResult(r);
    const blockers=c?[...(c.missingCodes||[]),...(c.reasonCodes||[])]:[];
    const evaluatedAt=c?.evaluatedAt ? new Date(c.evaluatedAt).getTime() : 0;
    const resolvedByResponse=Boolean(requestedAt && respondedAt>requestedAt);
    const resolvedByEvidence=Boolean(
      requestedAt &&
      c?.status==="COMPLETE" &&
      blockers.length===0 &&
      evaluatedAt>requestedAt
    );

    return {
      active:true,
      resolved:resolvedByResponse||resolvedByEvidence,
      source:resolvedByResponse?"PARTICIPANT_RESPONSE":resolvedByEvidence?"EVIDENCE_UPDATE":null,
      latest,
      participantResponse:responseMatchesRequest?response:null,
      requestedAt,
      respondedAt,
      evaluatedAt
    };
  }

  function reviewWorkflowStatus(r){
    if(r.checkinAt && !r.checkoutAt)return "ACTIVE";
    const latest=(r.humanReviews||[])[0]||null;
    if(finalStatusOf(r)==="VERIFIED")return "VERIFIED";
    if(finalStatusOf(r)==="OVERRIDE_VERIFIED")return "OVERRIDE_VERIFIED";
    if(finalStatusOf(r)==="REJECTED")return "REJECTED";
    if(latest?.decision==="REQUEST_EVIDENCE"){
      const requestState=participantEvidenceRequestState(r);
      return requestState.resolved ? "READY_DECISION" : "WAIT_PARTICIPANT";
    }
    if(latest?.decision==="CORRECT")return "RETURNED";
    const c=effectiveConsistencyResult(r);
    if(!c)return "NOT_READY";
    const blockers=[...(c.missingCodes||[]),...(c.reasonCodes||[])];
    if(blockers.length)return "PENDING_REVIEW";
    return "READY_DECISION";
  }

  function reviewWorkflowLabel(status){
    return ({
      PENDING_REVIEW:"รอตรวจ",
      WAIT_PARTICIPANT:"รอข้อมูลจากผู้เข้าร่วม",
      RETURNED:"ส่งกลับแก้ไข",
      READY_DECISION:"พร้อมตัดสิน",
      VERIFIED:"รับรองแล้ว",
      OVERRIDE_VERIFIED:"รับรองกรณีพิเศษ",
      REJECTED:"ไม่รับรอง",
      NOT_READY:"รอประเมินหลักฐาน",
      ACTIVE:"กำลังเข้าร่วม"
    })[status]||status;
  }

  function reviewAiRisk(prediction){
    const value=Number(prediction?.riskProbability);
    return Number.isFinite(value)?Math.max(0,Math.min(1,value)):null;
  }

  function reviewAiBadge(prediction){
    const risk=reviewAiRisk(prediction);
    if(risk===null)return '<span class="muted">ยังไม่มี AI score</span>';
    const flagged=prediction?.modelFlaggedForReview===true||prediction?.predictedLabel==="REVIEW_REQUIRED";
    return '<span class="status '+(flagged?"s-warn":"s-info")+'">AI Priority '+Math.round(risk*100)+'%</span>';
  }

  async function renderReview(v) {
    if (!can("ADMIN","STAFF")) throw new Error("FORBIDDEN");
    showLoading(v);
    let [rows,activities,xaiData]=await Promise.all([
      loadAttendance(),
      loadActivities(),
      api("/api/xai/queue").catch(()=>({deployedModel:null,records:[],decisionSupportOnly:true}))
    ]);
    if (can("STAFF")) {
      activities=activities.filter(a=>(a.roleAssignments||[]).some(x=>x.role==="VERIFIER"&&x.userId===session.id));
      const allowedActivityIds=new Set(activities.map(a=>a.id));
      rows=rows.filter(r=>allowedActivityIds.has(r.activity?.id||r.activityId));
    }
    const deployedModel=xaiData?.deployedModel||null;
    const riskByAttendance=new Map((xaiData?.records||[]).map(p=>[p.attendanceId,p]));
    const state={activityId:"ALL",filter:"PENDING",search:"",page:1,pageSize:20};
    const stored=sessionStorage.getItem(SELECTED_ACTIVITY_KEY);
    if(stored&&activities.some(a=>a.id===stored))state.activityId=stored;
    let personalScanner=null,personalScannerBusy=false;

    v.innerHTML=
      '<div class="panel"><div class="section-head"><div><h2>Human Review Queue</h2>'+
      '<p class="muted">Review Queue เป็นวิธีหลัก • Personal QR ใช้เพียงค้นหา/เปิด case เมื่อบุคคลอยู่ตรงหน้า ไม่ต้องสแกนครบทุกคน</p>'+
      (can("STAFF")
        ? '<div class="alert info"><b>ขอบเขต Reviewer:</b> แสดงเฉพาะกิจกรรมที่ ORG/ADMIN มอบหมายบัญชีนี้เป็น VERIFIER เท่านั้น'+(activities.length?'':'<br><b>ขณะนี้ยังไม่มีกิจกรรมที่ได้รับมอบหมาย</b>')+'</div>'
        : '<div class="alert info"><b>ADMIN:</b> มองเห็นทุกกิจกรรมและสามารถตรวจสอบในฐานะ governance override ได้</div>')+
      '</div>'+
      '<div class="hint">'+(deployedModel?'<b>AI prioritization:</b> ใช้ '+esc(deployedModel.version)+' เรียงลำดับ case ที่รอดำเนินการตาม risk probability เท่านั้น — AI ไม่ตัดสินผลแทนผู้ตรวจ':'<b>AI prioritization:</b> ยังไม่มี deployed model หรือ prediction ที่พร้อมใช้ Queue จะทำงานจาก workflow/evidence ตามปกติ')+'</div>'+
      '<div class="actions"><button class="btn primary" id="scanPersonalQrBtn">📷 สแกน Personal QR</button><button class="btn secondary" id="manualPersonalQrBtn">วาง Personal QR Token</button></div></div>'+
      '<div id="personalScanPanel" class="scanner-panel" hidden><div class="scanner-head"><div><b>สแกน Personal QR</b><br><span class="muted">ระบบจะค้นหา record ของบุคคลใน Review Queue</span></div><button class="btn secondary mini" id="stopPersonalQrBtn">ปิดกล้อง</button></div><div id="personalQrReader" class="qr-reader"></div><div id="personalScanMsg"></div></div>'+
      '<div id="personalTokenField" class="field" hidden><label>Personal QR Token</label><textarea id="personalQrToken" placeholder="วาง token จาก QR ประจำตัว"></textarea><div class="actions"><button class="btn secondary" id="resolvePersonalQrBtn">ค้นหา Case</button></div></div>'+
      '<div id="reviewQueue"></div></div><div id="reviewDetail"></div>';

    function pendingStatus(s){return ["PENDING_REVIEW","WAIT_PARTICIPANT","RETURNED","READY_DECISION"].includes(s);}
    function renderQueue(){
      const host=document.getElementById("reviewQueue");
      const term=state.search.trim().toLowerCase();
      const scopedRows=rows.filter(r=>state.activityId==="ALL"||(r.activity?.id||r.activityId)===state.activityId);
      let filtered=scopedRows
        .filter(r=>{
          const s=reviewWorkflowStatus(r);
          if(state.filter==="PENDING")return pendingStatus(s);
          if(state.filter==="HISTORY")return ["VERIFIED","OVERRIDE_VERIFIED","REJECTED"].includes(s);
          if(state.filter==="WAIT_PARTICIPANT")return s==="WAIT_PARTICIPANT";
          if(state.filter==="NOT_READY")return s==="NOT_READY";
          return true;
        }).filter(r=>{
          if(!term)return true;
          return [r.user?.employeeId,r.user?.name,r.activity?.title].filter(Boolean).join(" ").toLowerCase().includes(term);
        });
      filtered.sort((a,b)=>{
        const sa=reviewWorkflowStatus(a),sb=reviewWorkflowStatus(b);
        const pa=pendingStatus(sa),pb=pendingStatus(sb);
        if(pa!==pb)return pa?-1:1;
        if(pa&&pb){
          const ra=reviewAiRisk(riskByAttendance.get(a.id));
          const rb=reviewAiRisk(riskByAttendance.get(b.id));
          if(ra!==null||rb!==null){
            const diff=(rb??-1)-(ra??-1);
            if(Math.abs(diff)>1e-12)return diff;
          }
        }
        const rank={PENDING_REVIEW:0,WAIT_PARTICIPANT:1,RETURNED:2,READY_DECISION:3,NOT_READY:4,REJECTED:5,OVERRIDE_VERIFIED:6,VERIFIED:7};
        return (rank[sa]??9)-(rank[sb]??9)||new Date(b.checkinAt||0)-new Date(a.checkinAt||0);
      });
      const pages=Math.max(1,Math.ceil(filtered.length/state.pageSize));
      state.page=Math.min(Math.max(1,state.page),pages);
      const pageRows=filtered.slice((state.page-1)*state.pageSize,state.page*state.pageSize);
      const pendingCount=scopedRows.filter(r=>pendingStatus(reviewWorkflowStatus(r))).length;
      const emptyReviewMessage=(()=>{
        if(term) return "ไม่พบ case ที่ตรงกับคำค้นหาในขอบเขตที่เลือก";
        if(state.filter==="PENDING") return "ยังไม่มีรายการที่ต้อง Human Review ในกิจกรรมนี้";
        if(state.filter==="WAIT_PARTICIPANT") return "ยังไม่มีรายการที่รอข้อมูลจากผู้เข้าร่วม";
        if(state.filter==="NOT_READY") return "ยังไม่มีรายการที่รอประเมินหลักฐาน";
        if(state.filter==="HISTORY") return "ยังไม่มีประวัติการตัดสินในขอบเขตที่เลือก";
        if(!scopedRows.length) return "ยังไม่มี Attendance ในขอบเขตกิจกรรมที่เลือก";
        return "ไม่มี case ตามตัวกรองที่เลือก";
      })();

      host.innerHTML=
        '<div class="result-meta"><b>สรุปตามกิจกรรมที่เลือก:</b> '+(state.activityId==="ALL"?"ทุกกิจกรรม":esc(activities.find(a=>a.id===state.activityId)?.title||"กิจกรรมที่เลือก"))+'</div>'+
        '<div class="event-summary-grid review-summary"><div class="event-stat alert-stat"><b>'+pendingCount+'</b><span>รอดำเนินการ</span></div>'+
        '<div class="event-stat"><b>'+scopedRows.filter(r=>reviewWorkflowStatus(r)==="WAIT_PARTICIPANT").length+'</b><span>รอข้อมูล</span></div>'+
        '<div class="event-stat"><b>'+scopedRows.filter(r=>reviewWorkflowStatus(r)==="VERIFIED").length+'</b><span>รับรองแล้ว</span></div>'+
        '<div class="event-stat"><b>'+scopedRows.filter(r=>reviewWorkflowStatus(r)==="OVERRIDE_VERIFIED").length+'</b><span>กรณีพิเศษ</span></div>'+
        '<div class="event-stat"><b>'+scopedRows.filter(r=>reviewWorkflowStatus(r)==="REJECTED").length+'</b><span>ไม่รับรอง</span></div></div>'+
        '<div class="event-toolbar"><div class="field"><label>กิจกรรม</label><select id="reviewActivity"><option value="ALL">ทุกกิจกรรม</option>'+activities.map(a=>'<option value="'+a.id+'" '+(state.activityId===a.id?'selected':'')+'>'+esc(activityChoiceLabel(a))+'</option>').join("")+'</select></div>'+
        '<div class="field"><label>ค้นหา</label><input id="reviewSearch" value="'+esc(state.search)+'" placeholder="รหัส / ชื่อ / กิจกรรม"></div></div>'+
        '<div class="filter-chips">'+[
          ["PENDING","รอดำเนินการ"],["WAIT_PARTICIPANT","รอข้อมูล"],["NOT_READY","รอประเมิน"],["HISTORY","ประวัติ"],["ALL","ทั้งหมด"]
        ].map(([k,l])=>'<button class="filter-chip '+(state.filter===k?'active':'')+'" data-rvf="'+k+'">'+l+'</button>').join("")+'</div>'+
        '<div class="result-meta">แสดง '+pageRows.length+' จาก '+filtered.length+' case • Human Review แบบ Exception-first'+(deployedModel?' • Pending queue เรียงตาม AI risk จากมากไปน้อย':'')+'</div>'+
        '<div class="compact-list">'+(pageRows.length?pageRows.map((r,rowIndex)=>{
          const c=effectiveConsistencyResult(r);
          const blockers=[...(c?.missingCodes||[]),...(c?.reasonCodes||[])];
          const status=reviewWorkflowStatus(r);
          const prediction=riskByAttendance.get(r.id)||null;
          return '<details class="attendance-compact review-case" '+(rowIndex===0&&pendingStatus(status)?'open':'')+'><summary><span class="compact-person"><b>'+esc((r.user?.employeeId||(r.guestParticipantId?"GUEST-"+r.guestParticipantId.slice(-8):"")))+'</b><span>'+esc((r.user?.name||(r.guestParticipantId?"Accountless participant":"")))+'</span></span>'+
            '<span class="compact-time">'+esc(r.activity?.title||"")+'</span><span class="compact-state"><span class="status '+(pendingStatus(status)?"s-bad":"s-info")+'">'+esc(reviewWorkflowLabel(status))+'</span>'+reviewAiBadge(prediction)+'</span></summary>'+
            '<div class="compact-detail"><div class="compact-evidence-grid"><span><b>เข้า</b>'+fmt(r.checkinAt)+'</span><span><b>ออก</b>'+fmt(r.checkoutAt)+'</span><span><b>Check-out QR</b>'+(r.checkoutQrValid?"✓":"✕")+'</span><span><b>Reviewer</b>'+(r.staffVerification?"✓":"✕")+'</span><span><b>ผลระบบ</b>'+statusBadge(evidenceStatusOf(r))+'</span><span><b>Final</b>'+statusBadge(finalStatusOf(r))+'</span><span><b>AI Priority</b>'+(prediction?Math.round(reviewAiRisk(prediction)*100)+'% • '+esc(prediction.predictedLabel):'—')+'</span></div>'+
            '<div class="compact-reason"><b>ข้อที่ต้องตรวจ:</b> '+esc(evidenceReasonText(blockers)||"ไม่มี")+'</div>'+
            '<div class="actions"><button class="btn primary mini rvOpen" data-id="'+r.id+'">'+(["VERIFIED","OVERRIDE_VERIFIED","REJECTED"].includes(status)?"ดูประวัติการตัดสิน":"เปิดตรวจสอบ")+'</button></div></div></details>';
        }).join(""):'<div class="empty">'+esc(emptyReviewMessage)+'</div>')+'</div>'+
        '<div class="pagination"><button class="btn secondary mini" id="rvPrev" '+(state.page<=1?'disabled':'')+'>ก่อนหน้า</button><span>หน้า '+state.page+' / '+pages+'</span><button class="btn secondary mini" id="rvNext" '+(state.page>=pages?'disabled':'')+'>ถัดไป</button></div>';

      document.getElementById("reviewActivity").onchange=e=>{state.activityId=e.target.value;state.page=1;renderQueue();};
      document.getElementById("reviewSearch").oninput=e=>{state.search=e.target.value;state.page=1;renderQueue();const n=document.getElementById("reviewSearch");if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length);}};
      host.querySelectorAll("[data-rvf]").forEach(b=>b.onclick=()=>{state.filter=b.dataset.rvf;state.page=1;renderQueue();});
      document.getElementById("rvPrev").onclick=()=>{state.page--;renderQueue();};
      document.getElementById("rvNext").onclick=()=>{state.page++;renderQueue();};
      host.querySelectorAll(".rvOpen").forEach(btn=>btn.onclick=()=>showReviewDetail(btn.dataset.id,rows,riskByAttendance,deployedModel));
    }
    renderQueue();

    async function resolvePersonalToken(token){
      const msg=document.getElementById("personalScanMsg");
      if(!token){msg.innerHTML='<div class="alert warn">ยังไม่มี Personal QR Token</div>';return;}
      try{
        const data=await api("/api/personal-qr/resolve",{
          method:"POST",
          body:JSON.stringify({token:String(token).trim(),activityId:state.activityId==="ALL"?null:state.activityId})
        });
        const matches=(data.attendance||[]).filter(x=>rows.some(r=>r.id===x.id));
        const preferred=matches.find(r=>pendingStatus(reviewWorkflowStatus(r)))||matches[0];
        if(!preferred){
          msg.innerHTML='<div class="alert warn"><b>'+esc(data.user?.employeeId+" • "+data.user?.name)+'</b><br>ไม่พบ case ในขอบเขตกิจกรรมที่เลือก ใช้ Review Queue ค้นหาย้อนหลังได้</div>';
          return;
        }
        state.search=data.user?.employeeId||"";
        state.filter="ALL";
        state.page=1;
        renderQueue();
        msg.innerHTML='<div class="alert ok">พบ '+esc(data.user?.employeeId+" • "+data.user?.name)+' และเปิด case ที่ตรงกันแล้ว</div>';
        showReviewDetail(preferred.id,rows,riskByAttendance,deployedModel);
        document.getElementById("reviewDetail")?.scrollIntoView({behavior:"smooth",block:"start"});
        await stopPersonalScanner();
      }catch(e){msg.innerHTML=errorBox(e);}
    }

    async function stopPersonalScanner(){
      if(!personalScanner)return;
      try{const s=personalScanner.getState?personalScanner.getState():null;if(s!==1)await personalScanner.stop();}catch{}
      try{await personalScanner.clear();}catch{}
      personalScanner=null;personalScannerBusy=false;
      const panel=document.getElementById("personalScanPanel");if(panel)panel.hidden=true;
    }

    document.getElementById("manualPersonalQrBtn").onclick=()=>{
      const f=document.getElementById("personalTokenField");f.hidden=!f.hidden;if(!f.hidden)document.getElementById("personalQrToken").focus();
    };
    document.getElementById("resolvePersonalQrBtn").onclick=()=>resolvePersonalToken(document.getElementById("personalQrToken").value);
    document.getElementById("stopPersonalQrBtn").onclick=stopPersonalScanner;
    document.getElementById("scanPersonalQrBtn").onclick=async()=>{
      const panel=document.getElementById("personalScanPanel"),msg=document.getElementById("personalScanMsg");
      panel.hidden=false;
      if(!window.isSecureContext){msg.innerHTML='<div class="alert bad">กล้องต้องเปิดผ่าน HTTPS หรือ localhost</div>';return;}
      if(!window.Html5Qrcode){msg.innerHTML='<div class="alert bad">โหลดตัวอ่าน QR ไม่สำเร็จ</div>';return;}
      if(personalScannerBusy)return;
      personalScannerBusy=true;msg.innerHTML='<div class="alert">กำลังเปิดกล้อง…</div>';
      try{
        personalScanner=new Html5Qrcode("personalQrReader");
        await personalScanner.start({facingMode:"environment"},{fps:10,qrbox:{width:250,height:250},aspectRatio:1.0},async decoded=>{
          if(!personalScannerBusy)return;personalScannerBusy=false;
          msg.innerHTML='<div class="alert ok">อ่าน Personal QR สำเร็จ กำลังค้นหา case…</div>';
          await resolvePersonalToken(decoded);
        },()=>{});
        msg.innerHTML='<div class="alert ok">กล้องพร้อมแล้ว — สแกน QR ประจำตัวของบุคลากร</div>';
      }catch(e){personalScannerBusy=false;personalScanner=null;msg.innerHTML='<div class="alert bad"><b>เปิดกล้องไม่สำเร็จ</b><br>'+esc(e?.message||e)+'</div>';}
    };
  }

  function showReviewDetail(id, rows, riskByAttendance=new Map(), deployedModel=null) {
    const r=rows.find(x=>x.id===id); if(!r)return;
    const prediction=riskByAttendance.get(r.id)||null;
    const c=effectiveConsistencyResult(r);
    const missing=[].concat(c?.missingCodes||[]);
    const reasons=[].concat(c?.reasonCodes||[]);
    const blockers=[...missing,...reasons];
    const evaluated=Boolean(c);
    const selfReview=Boolean(session && (r.user?.id===session.id || r.userId===session.id));
    const canNormalVerify=evaluated&&blockers.length===0&&c.status==="COMPLETE"&&!selfReview;
    const workflowStatus=reviewWorkflowStatus(r);
    const requestState=participantEvidenceRequestState(r);
    const readOnlyHistory=["VERIFIED","OVERRIDE_VERIFIED","REJECTED"].includes(workflowStatus);
    const latestReview=(r.humanReviews||[])[0]||null;
    const responseForDisplay=requestState.participantResponse||(!requestState.active?r.participantResponse:null);
    const reviewerDisplay=latestReview?.reviewer
      ? [latestReview.reviewer.employeeId,latestReview.reviewer.name].filter(Boolean).join(" • ")
      : (latestReview?.reviewerId||"—");
    const decisionLabel=({
      VERIFY:"รับรองปกติ",
      OVERRIDE_VERIFY:"รับรองเป็นกรณีพิเศษ",
      CORRECT:"แก้ไข/ส่งกลับ",
      REQUEST_EVIDENCE:"ขอหลักฐานเพิ่ม",
      REJECT:"ไม่รับรอง"
    })[latestReview?.decision]||latestReview?.decision||"—";
    const box=document.getElementById("reviewDetail");
    if(!box)return;
    const started=new Date().toISOString();

    box.innerHTML=
      '<div class="panel"><h2>'+(readOnlyHistory?'ประวัติการตัดสิน':'ตรวจสอบรายการ')+'</h2><p><b>'+esc((r.user?.name||(r.guestParticipantId?"Accountless participant":"")))+'</b> • '+esc(r.activity?.title||"")+'</p>'+
      '<div class="review-status-grid"><div><small>ผลตรวจหลักฐานของระบบ</small>'+statusBadge(evidenceStatusOf(r))+'</div><div><small>ผลตัดสินสุดท้าย</small>'+statusBadge(finalStatusOf(r))+'</div></div>'+
      (prediction?'<div class="hint"><b>AI Decision Support • Priority #'+esc(prediction.priorityRank||"—")+'</b><br>Risk probability <b>'+Math.round(reviewAiRisk(prediction)*100)+'%</b> • '+statusBadge(prediction.predictedLabel)+' • Model '+esc(prediction.modelVersion||deployedModel?.version||"—")+'<div style="margin-top:8px">'+formatExplanation(prediction.explanation)+'</div><small>ใช้เพื่อจัดลำดับและช่วยอธิบายการตรวจเท่านั้น ไม่ใช่ข้อสรุปเชิงสาเหตุ และไม่เปลี่ยนผลรับรองอัตโนมัติ</small></div>':'<div class="hint"><b>AI Decision Support:</b> ยังไม่มี prediction สำหรับ case นี้ การตัดสินยังอิงหลักฐานและ Human Review ตามปกติ</div>')+
      '<div class="timeline"><div><b>เวลาเข้า</b> — '+fmt(r.checkinAt)+'</div><div><b>วิธี Check-in</b> — '+esc(r.checkinMethod||(r.qrValid?"DYNAMIC_QR":"—"))+' / QR '+(r.qrValid?"✓":"✕")+'</div>'+
      (r.checkinExceptionCategory?'<div><b>ประเภทเหตุผลมาสาย</b> — '+esc(checkinCategoryLabel(r.checkinExceptionCategory))+'</div>':'')+
      (r.checkinExceptionReason?'<div><b>เหตุผล Check-in มาสาย (กรณีพิเศษ)</b> — '+esc(r.checkinExceptionReason)+'</div>':'')+
      (r.hasCheckinEvidenceImage
        ? '<div><b>หลักฐานภาพประกอบ (Check-in)</b> — <button type="button" class="btn secondary mini viewEvidenceImageBtn" data-attendance-id="'+esc(r.id)+'" data-source="checkin" data-host="reviewCheckinImgHost">📎 ดูรูปหลักฐานแนบ</button><div id="reviewCheckinImgHost" hidden></div></div>'
        : '')+
      '<div><b>เวลาออก</b> — '+fmt(r.checkoutAt)+'</div><div><b>วิธี Check-out</b> — '+esc(r.checkoutMethod||"—")+' / QR '+(r.checkoutQrValid?"✓":"✕")+'</div>'+
      (r.checkoutExceptionCategory?'<div><b>ประเภทเหตุผล Check-out กรณีพิเศษ</b> — '+esc(checkinCategoryLabel(r.checkoutExceptionCategory))+'</div>':'')+
      (r.checkoutExceptionReason?'<div><b>เหตุผล Check-out กรณีพิเศษ</b> — '+esc(r.checkoutExceptionReason)+'</div>':'')+
      (r.hasCheckoutEvidenceImage
        ? '<div><b>หลักฐานภาพประกอบ (Check-out)</b> — <button type="button" class="btn secondary mini viewEvidenceImageBtn" data-attendance-id="'+esc(r.id)+'" data-source="checkout" data-host="reviewCheckoutImgHost">📎 ดูรูปหลักฐานแนบ (Check-out)</button><div id="reviewCheckoutImgHost" hidden></div></div>'
        : '')+
      '<div><b>Reviewer ยืนยัน</b> — '+(r.staffVerification?fmt(r.staffVerification.verifiedAt):"ไม่มี")+'</div>'+
      '<div><b>ข้อที่ต้องตรวจ</b> — '+esc(evidenceReasonText(blockers)||"ไม่มี")+'</div></div>'+
      (requestState.active&&requestState.source==="EVIDENCE_UPDATE"
        ? '<div class="alert ok"><b>คำขอข้อมูลเดิมสิ้นสุดแล้ว</b><br>หลักฐานถูกปรับปรุงและประเมินใหม่จนหลักฐานครบหลังคำขอ จึงพร้อมตัดสินโดยไม่ต้องรอผู้เข้าร่วม</div>'
        : (responseForDisplay?.submittedAt
          ? '<div class="alert ok"><b>ข้อมูลเพิ่มเติมจากผู้เข้าร่วม</b><br>'+esc(responseForDisplay.response||"")+
            (responseForDisplay.hasEvidenceImage
              ? '<div style="margin-top:8px"><button type="button" class="btn secondary mini viewEvidenceImageBtn" data-attendance-id="'+esc(r.id)+'" data-source="response" data-host="reviewResponseImgHost">📎 ดูรูปหลักฐานที่ผู้เข้าร่วมส่งเพิ่ม</button><div id="reviewResponseImgHost" hidden></div></div>'
              : '')+
            '<br><small>ส่งเมื่อ '+fmt(responseForDisplay.submittedAt)+'</small></div>'
          : (workflowStatus==="WAIT_PARTICIPANT"?'<div class="alert warn"><b>กำลังรอข้อมูลจากผู้เข้าร่วม</b></div>':"")))+
      '<div class="hint"><b>Personal QR เป็นทางเลือกสำหรับค้นหา case เท่านั้น</b> หากบุคคลกลับไปแล้ว ให้ตรวจจาก Review Queue และหลักฐานที่มีได้ตามปกติ</div>'+
      (selfReview&&!readOnlyHistory?'<div class="alert bad"><b>เคสของคุณเอง — ห้าม Self-review</b><br>คุณยังเข้าร่วมกิจกรรมและมี Attendance ได้ตามปกติ แต่ต้องให้ Reviewer คนอื่นที่ได้รับมอบหมายเป็นผู้ยืนยัน/ตัดสินรายการนี้</div>':'')+
      (readOnlyHistory
        ? '<div class="alert ok"><b>เคสนี้มีผลตัดสินสุดท้ายแล้ว — อ่านอย่างเดียว</b><br>ระบบไม่แสดงปุ่มตัดสินซ้ำในหน้า History เพื่อรักษาความถูกต้องของ Audit Trail</div>'+
          '<div class="timeline review-history-detail">'+
            '<div><b>การตัดสินล่าสุด</b> — '+esc(decisionLabel)+'</div>'+
            '<div><b>ผู้ตรวจสอบ</b> — '+esc(reviewerDisplay)+'</div>'+
            '<div><b>เวลาตัดสิน</b> — '+fmt(latestReview?.reviewedAt)+'</div>'+
            '<div><b>เหตุผล</b> — '+esc(latestReview?.reason||"—")+'</div>'+
          '</div>'
        : (!evaluated?'<div class="alert warn"><b>ยังประเมินหลักฐานไม่ได้</b><br>กลับไปหน้า “หลักฐาน” และประเมินรายการนี้ก่อนการตรวจสอบโดยมนุษย์</div>':'')+
          (evaluated&&blockers.length?'<div class="alert warn"><b>รับรองปกติไม่ได้</b><br>'+esc(evidenceReasonText(blockers))+
            '<details class="tech-inline"><summary>ดูรหัสทางเทคนิค</summary><code>'+esc(blockers.join(" • "))+'</code></details></div>':'')+
          '<div class="field" style="margin-top:14px"><label>เหตุผล/หมายเหตุการตัดสินใจ <span class="required">*</span></label><textarea id="rvReason" placeholder="ระบุเหตุผลทุกครั้ง เพื่อให้ตรวจสอบย้อนหลังได้"></textarea><small class="muted">บังคับกรอกสำหรับทุกผลตัดสิน รวมถึง “รับรองปกติ”</small></div>'+
          '<div class="actions">'+
            '<button class="btn ok" data-dec="VERIFY" '+(!canNormalVerify?'disabled':'')+'>รับรองปกติ</button>'+
            '<button class="btn secondary" data-dec="CORRECT" '+(!evaluated||selfReview?'disabled':'')+'>แก้ไข/ส่งกลับ</button>'+
            '<button class="btn warn" data-dec="REQUEST_EVIDENCE" '+(!evaluated||selfReview?'disabled':'')+'>ขอหลักฐานเพิ่ม</button>'+
            '<button class="btn bad" data-dec="REJECT" '+(!evaluated||selfReview?'disabled':'')+'>ไม่รับรอง</button>'+
            (can("ADMIN","STAFF")&&evaluated&&blockers.length?'<button class="btn override" data-dec="OVERRIDE_VERIFY" '+(selfReview?'disabled':'')+' title="ใช้เมื่อยังมี blocker แต่ผู้ตรวจสอบมีหลักฐานและเหตุผลเพียงพอ">รับรองเป็นกรณีพิเศษ</button>':'')+
          '</div><div id="rvMsg"></div>')+
      '</div>';

    wireEvidenceImageViewer(box);
    box.scrollIntoView({behavior:"smooth",block:"start"});

    if(readOnlyHistory||selfReview)return;

    box.querySelectorAll("[data-dec]").forEach(btn=>btn.onclick=async()=>{
      const decision=btn.dataset.dec;
      const reason=document.getElementById("rvReason").value.trim();
      if(reason.length<3){
        document.getElementById("rvMsg").innerHTML='<div class="alert warn">กรุณาระบุเหตุผลการตัดสินใจทุกครั้ง เพื่อให้ตรวจสอบย้อนหลังได้</div>';return;
      }
      if(decision==="OVERRIDE_VERIFY"&&reason.length<10){
        document.getElementById("rvMsg").innerHTML='<div class="alert warn">การรับรองเป็นกรณีพิเศษต้องระบุเหตุผลอย่างน้อย 10 ตัวอักษร</div>';return;
      }
      const seconds=Math.max(1,Math.round((Date.now()-new Date(started).getTime())/1000));
      try{
        const result=await api("/api/reviews/"+encodeURIComponent(id),{method:"POST",body:JSON.stringify({decision,reason,reviewStartedAt:started,reviewDurationSeconds:seconds})});
        document.getElementById("rvMsg").innerHTML='<div class="alert ok">บันทึกผลแล้ว: '+esc(result.finalEvidenceStatus)+'</div>';
        setTimeout(()=>renderReview(document.getElementById("view")),450);
      }catch(e){document.getElementById("rvMsg").innerHTML=errorBox(e);}
    });
  }

  async function renderGroundTruth(v, preferredRecordId = null) {
    if (!can("ADMIN","STAFF")) throw new Error("FORBIDDEN");
    showLoading(v);
    const data = await api("/api/ground-truth/queue");
    const rows = data.records || [];
    const reasonCodes = ["MISSING_QR","MISSING_IDENTITY","MISSING_CHECKOUT","MISSING_STAFF_VERIFICATION","SHORT_DURATION","DUPLICATE_SCAN","TEMPORAL_CONFLICT","STAFF_WITHOUT_CHECKIN","OTHER"];

    const visibleLabels = (r) => [
      ...(r.groundTruthLabels || []),
      ...(r.externalGroundTruthLabels || []).map((x) => ({
        ...x,
        reviewerType:"EXTERNAL_BLIND",
        reviewerSlot:x.reviewerSlot || x.invite?.reviewerSlot || "?",
      })),
    ];
    const withTwo = rows.filter(r => visibleLabels(r).length >= 2).length;
    const labelSignature = (x) => JSON.stringify([
      x.target || "",
      [...new Set(x.reasonCodes || [])].sort()
    ]);
    const disagreements = can("ADMIN") ? rows.filter(r => {
      const labels = visibleLabels(r);
      const signatures = [...new Set(labels.map(labelSignature))];
      return labels.length >= 2 && signatures.length > 1;
    }).length : "—";
    const adjudicated = rows.filter(r => r.groundTruthCase?.status === "ADJUDICATED").length;
    const locked = rows.filter(r => r.groundTruthCase?.status === "LOCKED").length;

    v.innerHTML =
      '<div class="grid cards">'+
      card("ระเบียน Ground Truth",rows.length)+
      card("มี ≥2 labels",can("ADMIN")?withTwo:"ซ่อนเพื่อความอิสระ")+
      card("ไม่ตรงกัน",disagreements)+
      card("Adjudicated",adjudicated)+
      card("Locked",locked)+
      '</div>'+
      '<div class="panel"><h2>Ground Truth Workspace</h2>'+
      '<div class="hint"><b>Blinded independent labeling:</b> ผู้ประเมิน STAFF เห็นเฉพาะฉลากของตนเอง และ API ไม่ส่ง AI prediction หรือผล Rule Consistency มาที่หน้านี้</div>'+
      '<div class="hint"><b>Eligibility guard:</b> แสดงเฉพาะ Attendance ที่พร้อมติดป้ายแล้ว — Check-out เสร็จ หรือพ้น Check-out Window แล้ว และผู้ประเมินจะไม่เห็น Attendance ของตนเอง</div>'+
      (rows.length ? '<div class="field"><label>เลือกระเบียน</label><select id="gtRecord">'+rows.map(r => '<option value="'+r.id+'">'+esc((r.user?.employeeId||(r.guestParticipantId?"GUEST-"+r.guestParticipantId.slice(-8):(r.userId||"CASE-"+r.id.slice(-8))))+" • "+(r.activity?.title||""))+'</option>').join("")+'</select></div>'+
      '<div id="gtForm"></div>' : '<div class="empty">ยังไม่มีระเบียนสำหรับสร้าง Ground Truth</div>')+
      '</div>';

    if (!rows.length) return;

    const recordSelect = document.getElementById("gtRecord");
    if (preferredRecordId && rows.some(x => x.id === preferredRecordId)) {
      recordSelect.value = preferredRecordId;
    }

    const verifyGroundTruthState = async (attendanceId, expectedStatus) => {
      const fresh = await api("/api/ground-truth/queue");
      const saved = (fresh.records || []).find(x => x.id === attendanceId);
      if (!saved) throw new Error("GROUND_TRUTH_RECORD_NOT_FOUND_AFTER_SAVE");
      if (expectedStatus && saved.groundTruthCase?.status !== expectedStatus) {
        throw new Error("GROUND_TRUTH_STATE_NOT_PERSISTED");
      }
      return saved;
    };

    const renderForm = () => {
      const r = rows.find(x => x.id === document.getElementById("gtRecord").value);
      const internalLabels = r.groundTruthLabels || [];
      const externalLabels = (r.externalGroundTruthLabels || []).map((x) => ({
        ...x,
        reviewerType:"EXTERNAL_BLIND",
        reviewerSlot:x.reviewerSlot || x.invite?.reviewerSlot || "?",
      }));
      const labels = [...internalLabels, ...externalLabels];
      const mine = internalLabels.find(x => x.reviewerId === session.id);
      const gtCase = r.groundTruthCase || null;
      const lockedCase = gtCase?.status === "LOCKED";

      const rawEvidence =
        '<div class="evidence-strip">'+
          '<span>QR '+(r.qrValid?"✓":"✕")+'</span>'+
          '<span>ตัวตน '+(r.identityVerified?"✓":"✕")+'</span>'+
          '<span>เข้า '+(r.checkinAt?fmt(r.checkinAt):"—")+'</span>'+
          '<span>ออก '+(r.checkoutAt?fmt(r.checkoutAt):"—")+'</span>'+
          '<span>Reviewer '+(r.staffVerification?"✓":"✕")+'</span>'+
          '<span>Scan '+esc(r.scanAttempts ?? 0)+' ครั้ง</span>'+
        '</div>';

      let adminPanel = "";
      let adminAdjudicationEligible = false;
      let directLockEligible = false;
      if (can("ADMIN")) {
        const signatures = [...new Set(labels.map(labelSignature))];
        const hasMinimumIndependentLabels = labels.length >= 2;
        const hasDisagreement = hasMinimumIndependentLabels && signatures.length > 1;
        const hasAgreement = hasMinimumIndependentLabels && signatures.length === 1;
        adminAdjudicationEligible = hasDisagreement && !lockedCase;
        directLockEligible = hasAgreement && !lockedCase;

        const agreement = !hasMinimumIndependentLabels
          ? "ยังไม่สามารถ Adjudicate ได้ — ต้องมี Independent Labels อย่างน้อย 2 รายการก่อน"
          : hasAgreement
            ? "ผู้ประเมินสอดคล้องกัน — ไม่จำเป็นต้อง Adjudicate สามารถ Lock Ground Truth ได้"
            : "พบความเห็นไม่ตรงกัน — ต้องทำ Admin Adjudication ก่อน Lock Ground Truth";

        const labelRows = labels.length ? labels.map((x,i) => {
          const reviewerName = x.reviewerType === "EXTERNAL_BLIND"
            ? "Blind Reviewer " + esc(x.reviewerSlot || "?")
            : "Internal Reviewer " + (i+1);
          return '<tr><td>'+reviewerName+'</td><td>'+esc(x.target)+'</td><td>'+esc((x.reasonCodes||[]).join(" • ")||"—")+'</td></tr>';
        }).join("") : '<tr><td colspan="3">ยังไม่มีฉลาก</td></tr>';

        const adjudicatedReady = gtCase?.status === "ADJUDICATED";
        const canLockNow = !lockedCase && (directLockEligible || adjudicatedReady);
        const disableAdjudicationFields = adminAdjudicationEligible ? "" : " disabled";

        const latestBlindBatch = (r.blindReviewBatches || [])[0] || null;
        const blindBatchOpen = Boolean(
          latestBlindBatch &&
          latestBlindBatch.status === "OPEN" &&
          !latestBlindBatch.revokedAt &&
          new Date(latestBlindBatch.expiresAt).getTime() > Date.now()
        );
        const blindReviewPanel =
          '<hr><h3>External Blind Review — ไม่ต้องมีบัญชี ACTIVA-AI</h3>'+
          '<div class="hint"><b>ใช้เมื่อไม่มี STAFF account เพิ่ม:</b> ระบบสร้าง one-time links สำหรับคนจริง 2 คน โดยแต่ละคนเห็นเฉพาะ Raw Evidence และไม่เห็น AI, Rule Consistency หรือผลของอีกคน</div>'+
          '<div class="hint"><b>ข้อกำหนดงานวิจัย:</b> Reviewer A และ Reviewer B ต้องเป็นคนละคนจริง ๆ การเปิดสองลิงก์โดยคนเดียวไม่ถือเป็น independent review</div>'+
          (latestBlindBatch
            ? '<div class="alert '+(latestBlindBatch.status==="COMPLETED"?"ok":blindBatchOpen?"info":"warn")+'"><b>Blind batch ล่าสุด:</b> '+esc(latestBlindBatch.status)+
              ' • ส่งแล้ว '+esc(latestBlindBatch.submittedCount||0)+'/2 • หมดอายุ '+esc(fmt(latestBlindBatch.expiresAt))+'</div>'
            : '<div class="hint">ยังไม่มี External Blind Review batch สำหรับรายการนี้</div>')+
          '<div class="form-grid"><div class="field"><label>อายุลิงก์ (ชั่วโมง)</label><input id="blindExpiryHours" type="number" min="1" max="168" value="24"></div></div>'+
          '<div class="actions">'+
            '<button class="btn secondary" id="blindBatchBtn">'+(blindBatchOpen?'สร้างลิงก์ใหม่แทนชุดเดิม':'สร้าง Reviewer A/B Links')+'</button>'+
            '<button class="btn secondary" id="blindRefreshBtn">↻ รีเฟรชสถานะ</button>'+
          '</div><div id="blindBatchMsg"></div>';

        adminPanel = blindReviewPanel+
          '<hr><h3>ส่วนผู้ตัดสินข้อขัดแย้ง (Admin Adjudication)</h3>'+
          '<p>'+statusBadge(gtCase?.status || "OPEN")+' <span class="muted">'+esc(agreement)+'</span></p>'+
          '<div class="table-wrap"><table><thead><tr><th>ฉลาก</th><th>Target</th><th>Reason Codes</th></tr></thead><tbody>'+labelRows+'</tbody></table></div>'+
          '<div class="form-grid" style="margin-top:14px">'+
            '<div class="field"><label>Final Target หลัง adjudication</label><select id="adjTarget"'+disableAdjudicationFields+'><option value="NO_REVIEW_REQUIRED">NO_REVIEW_REQUIRED</option><option value="REVIEW_REQUIRED">REVIEW_REQUIRED</option></select></div>'+
            '<div class="field"><label>Reason Codes สุดท้าย (คั่นด้วย comma)</label><input id="adjReasons"'+disableAdjudicationFields+' placeholder="เช่น SHORT_DURATION,MISSING_CHECKOUT"></div>'+
            '<div class="field full"><label>บันทึกเหตุผลการ adjudication</label><textarea id="adjNotes"'+disableAdjudicationFields+' placeholder="ใช้เมื่อ Independent Labels ไม่ตรงกัน"></textarea></div>'+
          '</div>'+
          '<div class="actions">'+
            '<button class="btn primary" id="adjBtn" '+(adminAdjudicationEligible?'':'disabled')+'>Adjudicate</button>'+
            '<button class="btn ok" id="lockBtn" '+(canLockNow?'':'disabled')+'>Lock Ground Truth</button>'+
          '</div>'+
          (!hasMinimumIndependentLabels?'<div class="alert warn">ต้องมี Independent Labels จากผู้ประเมินอิสระอย่างน้อย 2 คนก่อน จึงจะตัดสินขั้น Ground Truth ได้</div>':'')+
          (hasAgreement?'<div class="alert ok">ฉลากสอดคล้องกันครบถ้วน — Lock ได้โดยตรง โดยไม่สร้าง Adjudication record</div>':'')+
          '<div id="adjMsg"></div>';
      }

      document.getElementById("gtForm").innerHTML =
        '<h3>Raw Evidence สำหรับผู้ประเมิน</h3>'+rawEvidence+
        '<p class="muted">ไม่แสดง Risk Probability, AI Recommendation หรือ Rule-Based Evidence Status ในพื้นที่นี้</p>'+
        '<h3>การติดป้ายโดยผู้ประเมิน</h3>'+
        '<div class="field"><label>Final Target</label><select id="gtTarget" '+(lockedCase?'disabled':'')+'><option value="NO_REVIEW_REQUIRED">NO_REVIEW_REQUIRED</option><option value="REVIEW_REQUIRED">REVIEW_REQUIRED</option></select></div>'+
        '<h3>Reason Codes (เลือกได้หลายข้อ)</h3><div class="policy">'+reasonCodes.map(code => '<label class="check"><input type="checkbox" class="gtReason" value="'+code+'" '+(lockedCase?'disabled':'')+'> '+code+'</label>').join("")+'</div>'+
        '<div class="field" style="margin-top:12px"><label>หมายเหตุ</label><textarea id="gtNotes" '+(lockedCase?'disabled':'')+'></textarea></div>'+
        '<div class="actions"><button class="btn primary" id="gtSave" '+(lockedCase?'disabled':'')+'>บันทึก Independent Label</button></div><div id="gtMsg"></div>'+
        (lockedCase?'<div class="alert ok">Ground Truth นี้ถูก LOCK แล้ว ไม่สามารถแก้ฉลากหรือ adjudicate ซ้ำได้</div>':'')+
        adminPanel;

      if (mine) {
        document.getElementById("gtTarget").value = mine.target;
        document.getElementById("gtNotes").value = mine.notes || "";
        document.querySelectorAll(".gtReason").forEach(ch => ch.checked = (mine.reasonCodes || []).includes(ch.value));
      }
      if (gtCase?.finalTarget && document.getElementById("adjTarget")) {
        document.getElementById("adjTarget").value = gtCase.finalTarget;
        document.getElementById("adjReasons").value = (gtCase.reasonCodes || []).join(",");
        document.getElementById("adjNotes").value = gtCase.notes || "";
      }

      const saveBtn = document.getElementById("gtSave");
      if (saveBtn && !lockedCase) saveBtn.onclick = async () => {
        const selected = [...document.querySelectorAll(".gtReason:checked")].map(x => x.value);
        try {
          await api("/api/ground-truth/"+encodeURIComponent(r.id)+"/labels", {
            method:"POST",
            body:JSON.stringify({
              target:document.getElementById("gtTarget").value,
              reasonCodes:selected,
              notes:document.getElementById("gtNotes").value.trim()
            })
          });
          const saved = await verifyGroundTruthState(r.id, null);
          const savedMine = (saved.groundTruthLabels || []).find(x => x.reviewerId === session.id);
          if (!savedMine) throw new Error("GROUND_TRUTH_LABEL_NOT_PERSISTED");
          document.getElementById("gtMsg").innerHTML = '<div class="alert ok">บันทึก Independent Label แล้ว และตรวจสอบข้อมูลที่บันทึกสำเร็จ</div>';
          setTimeout(() => renderGroundTruth(document.getElementById("view"), r.id), 350);
        } catch (e) { document.getElementById("gtMsg").innerHTML = errorBox(e); }
      };

      const blindRefreshBtn = document.getElementById("blindRefreshBtn");
      if (blindRefreshBtn) blindRefreshBtn.onclick = () => renderGroundTruth(document.getElementById("view"), r.id);

      const blindBatchBtn = document.getElementById("blindBatchBtn");
      if (blindBatchBtn && !lockedCase) blindBatchBtn.onclick = async () => {
        const msg = document.getElementById("blindBatchMsg");
        const currentBatch = (r.blindReviewBatches || [])[0] || null;
        const replaceActive = Boolean(
          currentBatch &&
          currentBatch.status === "OPEN" &&
          !currentBatch.revokedAt &&
          new Date(currentBatch.expiresAt).getTime() > Date.now()
        );
        if (replaceActive && !confirm("มี Blind Review links ที่ยังใช้งานได้ การสร้างใหม่จะยกเลิกลิงก์เดิมที่ยังไม่ส่งผล ยืนยันหรือไม่")) return;

        const expiresHours = Number(document.getElementById("blindExpiryHours")?.value || 24);
        blindBatchBtn.disabled = true;
        try {
          const result = await api("/api/ground-truth/"+encodeURIComponent(r.id)+"/blind-batch", {
            method:"POST",
            body:JSON.stringify({ expiresHours, replaceActive })
          });
          const linkHtml = (result.links || []).map((item) => {
            const full = location.origin + item.path;
            return '<div class="field"><label>Reviewer '+esc(item.reviewerSlot)+'</label>'+
              '<input class="blindLinkValue" data-slot="'+esc(item.reviewerSlot)+'" value="'+esc(full)+'" readonly>'+
              '<button class="btn secondary mini copyBlindLink" data-slot="'+esc(item.reviewerSlot)+'">คัดลอกลิงก์ Reviewer '+esc(item.reviewerSlot)+'</button></div>';
          }).join("");
          msg.innerHTML =
            '<div class="alert warn"><b>ลิงก์จะแสดงครั้งนี้ครั้งเดียว</b><br>ส่ง Reviewer A และ B ให้คนละคนจริง ๆ และอย่าเปิดลิงก์แทนผู้ประเมิน</div>'+
            linkHtml+
            '<div class="hint">Raw token ไม่ถูกบันทึกในฐานข้อมูล; server เก็บเฉพาะ SHA-256 hash และลิงก์ใช้ส่งผลได้ครั้งเดียว</div>';
          msg.querySelectorAll(".copyBlindLink").forEach((button) => {
            button.onclick = async () => {
              const slot = button.dataset.slot;
              const input = msg.querySelector('.blindLinkValue[data-slot="'+CSS.escape(slot)+'"]');
              try {
                await navigator.clipboard.writeText(input.value);
                button.textContent = "คัดลอกแล้ว ✓";
              } catch {
                input.select();
                document.execCommand("copy");
                button.textContent = "คัดลอกแล้ว ✓";
              }
            };
          });
        } catch (e) {
          msg.innerHTML = errorBox(e);
          blindBatchBtn.disabled = false;
        }
      };

      const adjBtn = document.getElementById("adjBtn");
      if (adjBtn && !lockedCase) adjBtn.onclick = async () => {
        if (!adminAdjudicationEligible) {
          document.getElementById("adjMsg").innerHTML = '<div class="alert warn">Adjudication ใช้เฉพาะเมื่อมี Independent Labels อย่างน้อย 2 คนและผลไม่ตรงกัน</div>';
          return;
        }
        const codes = document.getElementById("adjReasons").value.split(",").map(x=>x.trim()).filter(Boolean);
        try {
          await api("/api/ground-truth/"+encodeURIComponent(r.id)+"/adjudicate", {
            method:"POST",
            body:JSON.stringify({
              finalTarget:document.getElementById("adjTarget").value,
              reasonCodes:codes,
              notes:document.getElementById("adjNotes").value.trim()
            })
          });
          await verifyGroundTruthState(r.id, "ADJUDICATED");
          document.getElementById("adjMsg").innerHTML = '<div class="alert ok">Adjudication บันทึกสำเร็จและตรวจสอบสถานะแล้ว พร้อมสำหรับการ Lock</div>';
          setTimeout(() => renderGroundTruth(document.getElementById("view"), r.id), 350);
        } catch (e) { document.getElementById("adjMsg").innerHTML = errorBox(e); }
      };

      const lockBtn = document.getElementById("lockBtn");
      if (lockBtn) lockBtn.onclick = async () => {
        if (!confirm("ยืนยัน Lock Ground Truth? หลัง Lock จะไม่แก้ label/adjudication ใน prototype นี้")) return;
        try {
          await api("/api/ground-truth/"+encodeURIComponent(r.id)+"/lock", {method:"POST"});
          await verifyGroundTruthState(r.id, "LOCKED");
          document.getElementById("adjMsg").innerHTML = '<div class="alert ok">LOCK Ground Truth สำเร็จ และตรวจสอบสถานะ LOCKED จากข้อมูลที่บันทึกแล้ว</div>';
          setTimeout(() => renderGroundTruth(document.getElementById("view"), r.id), 350);
        } catch (e) { document.getElementById("adjMsg").innerHTML = errorBox(e); }
      };
    };

    document.getElementById("gtRecord").onchange = renderForm;
    renderForm();
  }

  async function renderReadiness(v) {
    if (!can("ADMIN")) throw new Error("FORBIDDEN");
    showLoading(v);
    const data = await api("/api/ml/readiness");
    const c = data.counts || {};
    const mr = data.modelReadiness || {};
    const locked = Number(c.lockedCount || 0);
    const adjudicatedEver = Number(c.adjudicatedEverCount || c.adjudicatedCount || 0);
    const positive = Number(c.reviewLocked || 0);
    const negative = Number(c.noReviewLocked || 0);
    const offlinePassed = Boolean(mr.offlineEvaluationPassed);
    const deploymentPassed = Boolean(mr.deploymentReviewPassed);
    const latestModel = mr.latestModel || null;
    const deployedModel = mr.deployedModel || null;
    const modelSummary = latestModel
      ? '<div class="hint"><b>Model Registry:</b> '+esc(latestModel.version||"-")+' · '+esc(latestModel.modelFamily||"-")+' · '+esc(latestModel.status||"-")+' · '+esc(latestModel.dataProvenance||"-")+'</div>'
      : '<div class="hint"><b>Model Registry:</b> ยังไม่มีผล Offline ML Evaluation ที่นำเข้าระบบ</div>';
    const aiNotice = data.syntheticDemo
      ? '<div class="alert warn"><b>DEMO / SYNTHETIC:</b> Gate 5 สามารถสะท้อนการทดสอบ pipeline ได้ แต่ Gate 6 จะไม่เปิด Production AI จากข้อมูลสังเคราะห์</div>'
      : (data.aiEnabled
          ? '<div class="alert ok"><b>AI decision support พร้อมใช้งาน</b> จากโมเดล empirical ที่ผ่าน Evaluation → Approval → Deployment โดยผลตัดสินสุดท้ายยังเป็นของมนุษย์</div>'
          : '<div class="hint"><b>AI ยังไม่เปิดใช้งานในระบบสด</b> ต้องมี empirical model ที่ผ่าน Evaluation → Approval → Deployment ก่อน</div>');

    v.innerHTML =
      '<div class="grid cards">'+
        card("Independent Labels",c.labelCount||0)+
        card("Adjudicated (ทั้งหมด)",adjudicatedEver)+
        card("รอ Lock",c.adjudicatedCount||0)+
        card("Locked",locked)+
        card("REVIEW_REQUIRED",positive)+
        card("NO_REVIEW_REQUIRED",negative)+
      '</div>'+
      '<div class="panel"><h2>AI Readiness Gate</h2>'+
        '<div class="hint"><b>Phase 3 empirical-only:</b> จำนวนด้านบนไม่รวม QA_TEST / UNCLASSIFIED แม้จะมี 2 labels หรือ LOCKED; ดูข้อมูล QA ได้ใน Ground Truth Workspace แต่จะไม่รวมใน research dataset</div>'+
        '<div class="research-gate">'+
          gate("1","Independent Labels",Number(c.labelCount||0)>0)+
          gate("2","Adjudication",adjudicatedEver>0)+
          gate("3","Ground Truth Lock",locked>0)+
          gate("4","มีข้อมูลทั้ง 2 classes",positive>0 && negative>0)+
          gate("5","Offline ML Evaluation",offlinePassed)+
          gate("6","Deployment Review",deploymentPassed)+
        '</div>'+
        aiNotice+modelSummary+
        '<div class="hint">จำนวน record ที่เพียงพอสำหรับงานวิจัยต้องกำหนดจาก protocol/sample planning ไม่ใช่จากตัวเลขคงที่ในระบบ</div>'+
        '<div class="actions"><button class="btn primary" id="mlDownload" '+(locked? "":"disabled")+'>ดาวน์โหลด Locked ML Dataset (JSON)</button></div>'+
        '<div id="mlMsg"></div>'+
      '</div>'+
      '<div class="panel"><h2>Phase 3 Planning Cohort</h2>'+
        '<div class="hint"><b>Scope = EMPIRICAL_ONLY:</b> ไม่รวม QA_TEST / UNCLASSIFIED ทุกกรณี</div>'+
        '<div class="hint"><b>Aggregate only:</b> ใช้สำหรับวางแผน sample size เท่านั้น ไม่แสดงรหัสบุคลากร ชื่อ หรืออีเมล และไม่ใช่ผล AI</div>'+
        '<div class="hint"><b>Final-test firewall:</b> record ที่อยู่ใน planning snapshot จะถูกกำหนดเป็น development-only หลัง sample plan ถูก freeze</div>'+
        '<div class="form-grid" style="margin-top:12px">'+
          '<div class="field"><label>Planning cutoff</label><input id="p3PlanningCutoff" type="datetime-local"></div>'+
        '</div>'+
        '<div class="actions"><button class="btn secondary" id="p3PlanningLoad" '+(data.syntheticDemo? "disabled":"")+'>คำนวณ Planning Snapshot</button><button class="btn secondary" id="p3PlanningDownload" disabled>ดาวน์โหลด Snapshot JSON</button></div>'+
        (data.syntheticDemo?'<div class="alert warn">Demo/Synthetic Mode ไม่สามารถใช้เป็น empirical planning cohort ได้</div>':'')+
        '<div id="p3PlanningMsg"></div>'+
      '</div>'+
      '<div class="panel"><h2>Model Evaluation Plan</h2>'+
        '<p>เมื่อข้อมูลพร้อม จะเปรียบเทียบ Logistic Regression, Random Forest และ Gradient Boosting โดยเลือก model family จาก validation set และกัน final test set ออกจากการปรับโมเดล</p>'+
        '<p class="muted">Metrics: Precision, Recall/Sensitivity, Specificity, F1, ROC-AUC, PR-AUC, Brier Score, Calibration และ 95% CI ตาม analysis protocol</p>'+
      '</div>';

    let phase3PlanningSnapshot = null;
    const p3Load = document.getElementById("p3PlanningLoad");
    const p3Download = document.getElementById("p3PlanningDownload");
    if (p3Load && !data.syntheticDemo) p3Load.onclick = async () => {
      const msg = document.getElementById("p3PlanningMsg");
      try {
        const raw = document.getElementById("p3PlanningCutoff").value;
        const query = raw ? ("?lockedBefore="+encodeURIComponent(new Date(raw).toISOString())) : "";
        const snap = await api("/api/ml/planning-summary"+query);
        phase3PlanningSnapshot = snap;
        const s = snap.counts || {};
        const prevalence = s.anticipatedReviewRequiredPrevalence == null ? "-" : (Number(s.anticipatedReviewRequiredPrevalence)*100).toFixed(2)+"%";
        msg.innerHTML =
          '<div class="grid cards" style="margin-top:12px">'+
            card("Locked records",s.lockedCount||0)+
            card("REVIEW_REQUIRED",s.reviewRequired||0)+
            card("NO_REVIEW_REQUIRED",s.noReviewRequired||0)+
            card("Prevalence",prevalence)+
            card("Unique participants",s.uniqueParticipants||0)+
            card("Unique events",s.uniqueEvents||0)+
            card("Activity type levels",s.activityTypeLevels||0)+
          '</div>'+
          '<div class="alert warn"><b>Planning cutoff:</b> '+esc(snap.snapshotCutoffUtc||"-")+'<br>ข้อมูลใน snapshot นี้ต้องเป็น development-only หากนำไปใช้กำหนด sample plan</div>'+
          '<div class="hint"><b>Activity types:</b> '+esc((snap.activityTypes||[]).join(", ")||"-")+'</div>';
        if (p3Download) p3Download.disabled = false;
      } catch (e) { msg.innerHTML = errorBox(e); }
    };
    if (p3Download) p3Download.onclick = () => {
      if (!phase3PlanningSnapshot) return;
      download("activa-phase3-planning-snapshot.json", JSON.stringify(phase3PlanningSnapshot,null,2), "application/json");
    };

    const btn = document.getElementById("mlDownload");
    if (btn && locked) btn.onclick = async () => {
      try {
        const dataset = await api("/api/ml/dataset");
        download("activa-locked-ml-dataset.json", JSON.stringify(dataset,null,2), "application/json");
        document.getElementById("mlMsg").innerHTML = '<div class="alert ok">ดาวน์โหลดชุดข้อมูล LOCKED Ground Truth แล้ว</div>';
      } catch (e) { document.getElementById("mlMsg").innerHTML = errorBox(e); }
    };
  }

  function gate(number, label, passed) {
    return '<div class="gate '+(passed?'pass':'pending')+'"><span>'+esc(number)+'</span><div><b>'+esc(label)+'</b><small>'+(passed?'ผ่านขั้นนี้แล้ว':'ยังไม่ผ่าน/ยังไม่ประเมิน')+'</small></div></div>';
  }

  async function renderModels(v) {
    if (!can("ADMIN")) throw new Error("FORBIDDEN");
    showLoading(v);
    const data = await api("/api/models");
    const models = data.models || [];

    v.innerHTML =
      '<div class="panel"><h2>Model Evaluation Registry</h2>'+
      '<div class="hint"><b>Governance gate:</b> Evaluation → Approval → Deployment แยกจากกันชัดเจน การ import ผลประเมินไม่ทำให้โมเดลใช้งานอัตโนมัติ</div>'+
      '<div class="form-grid">'+
        field("Model Version","mVersion","เช่น ACTIVA-LR-2026-01")+
        field("Model Family","mFamily","logistic_regression")+
        '<div class="field"><label>Data Provenance</label><select id="mProv"><option value="EMPIRICAL_LOCKED_GROUND_TRUTH">EMPIRICAL_LOCKED_GROUND_TRUTH</option><option value="SYNTHETIC_CI_ONLY">SYNTHETIC_CI_ONLY</option></select></div>'+
        field("Selected Metric","mMetric","validation_pr_auc")+
        field("Selected Metric Value","mMetricValue","0.0000","number")+
        '<div class="field full"><label>Evaluation JSON</label><textarea id="mEval" style="min-height:220px" placeholder=\'{"validation_metrics_by_model":{},"final_test_metrics":{},"calibration_curve":{},"permutation_importance":[]}\'></textarea></div>'+
        '<div class="field full"><label>หมายเหตุ</label><textarea id="mNotes" placeholder="ข้อจำกัด การใช้ข้อมูล และเงื่อนไขการประเมิน"></textarea></div>'+
      '</div>'+
      '<div class="actions"><button class="btn primary" id="mImport">Import Evaluation Result</button></div><div id="mMsg"></div></div>'+
      '<div class="panel"><h2>โมเดลที่ลงทะเบียน</h2>'+modelTable(models)+'</div>'+
      '<div class="panel"><h2>Offline Prediction Pipeline</h2>'+
      '<div class="hint">1) Deploy โมเดลที่ผ่าน governance → 2) ดาวน์โหลด inference features → 3) รัน predict_records.py แบบ offline → 4) นำ prediction bundle กลับมา import</div>'+
      '<div class="actions"><button class="btn secondary" id="inferDownload">ดาวน์โหลด Inference Dataset</button></div>'+
      '<div class="field" style="margin-top:14px"><label>Prediction Bundle JSON</label><input id="predictionFile" type="file" accept=".json,application/json"></div>'+
      '<div class="actions"><button class="btn primary" id="predictionImport">Import Prediction Bundle</button></div>'+
      '<div id="predictionMsg"></div></div>';

    document.getElementById("mImport").onclick = async () => {
      const msg = document.getElementById("mMsg");
      try {
        const parsed = JSON.parse(document.getElementById("mEval").value || "{}");
        const finalTest = parsed.final_test_metrics || parsed.testMetrics || null;
        const validation = parsed.validation_metrics_by_model || parsed.validationMetrics || parsed;
        const result = await api("/api/models/import-evaluation", {
          method:"POST",
          body:JSON.stringify({
            version:document.getElementById("mVersion").value.trim(),
            modelFamily:document.getElementById("mFamily").value.trim(),
            dataProvenance:document.getElementById("mProv").value,
            selectedMetric:document.getElementById("mMetric").value.trim(),
            selectedMetricValue:Number(document.getElementById("mMetricValue").value || 0),
            validationMetrics:validation,
            testMetrics:finalTest,
            calibration:parsed.calibration_curve || parsed.calibration || null,
            explainability:parsed.permutation_importance || parsed.explainability || null,
            notes:document.getElementById("mNotes").value.trim()
          })
        });
        msg.innerHTML = '<div class="alert ok">Import '+esc(result.model.version)+' แล้ว สถานะ '+esc(result.model.status)+'</div>';
        setTimeout(()=>renderModels(v),350);
      } catch (e) { msg.innerHTML = errorBox(e); }
    };

    document.querySelectorAll(".approveModel").forEach(btn => btn.onclick = async () => {
      try {
        await api("/api/models/"+encodeURIComponent(btn.dataset.id)+"/approve",{method:"POST"});
        await renderModels(v);
      } catch (e) { alert(e.message); }
    });
    document.querySelectorAll(".deployModel").forEach(btn => btn.onclick = async () => {
      if (!confirm("ยืนยัน Deploy โมเดลนี้เป็น decision-support model? Human reviewer ยังเป็นผู้ตัดสินสุดท้าย")) return;
      try {
        await api("/api/models/"+encodeURIComponent(btn.dataset.id)+"/deploy",{method:"POST"});
        await renderModels(v);
      } catch (e) { alert(e.message); }
    });

    const inferBtn = document.getElementById("inferDownload");
    if (inferBtn) inferBtn.onclick = async () => {
      const msg = document.getElementById("predictionMsg");
      try {
        const dataset = await api("/api/ml/inference-dataset");
        if (!dataset.deployedModel) {
          msg.innerHTML = '<div class="alert warn">ยังไม่มีโมเดลที่ Deploy</div>';
          return;
        }
        download(
          "activa-inference-"+dataset.deployedModel.version+".json",
          JSON.stringify(dataset,null,2),
          "application/json"
        );
        msg.innerHTML = '<div class="alert ok">ดาวน์โหลด inference dataset แล้ว '+esc(dataset.records.length)+' ระเบียน</div>';
      } catch (e) { msg.innerHTML = errorBox(e); }
    };

    const importBtn = document.getElementById("predictionImport");
    if (importBtn) importBtn.onclick = async () => {
      const msg = document.getElementById("predictionMsg");
      const file = document.getElementById("predictionFile").files?.[0];
      if (!file) {
        msg.innerHTML = '<div class="alert warn">กรุณาเลือก Prediction Bundle JSON</div>';
        return;
      }
      try {
        const payload = JSON.parse(await file.text());
        if (!payload.modelVersion || !Array.isArray(payload.predictions)) {
          throw new Error("INVALID_PREDICTION_BUNDLE");
        }
        const result = await api("/api/predictions/import-batch", {
          method:"POST",
          body:JSON.stringify({
            modelVersion:payload.modelVersion,
            predictions:payload.predictions
          })
        });
        msg.innerHTML = '<div class="alert ok">Import prediction สำเร็จ '+esc(result.importedCount)+' ระเบียน • '+esc(result.modelVersion)+'</div>';
      } catch (e) { msg.innerHTML = errorBox(e); }
    };
  }

  function modelTable(models) {
    if (!models.length) return '<div class="empty">ยังไม่มีผลประเมินโมเดลที่ลงทะเบียน</div>';
    return '<div class="table-wrap"><table><thead><tr><th>Version</th><th>Family</th><th>Provenance</th><th>Status</th><th>Metric</th><th>Test Metrics</th><th>Governance</th></tr></thead><tbody>'+
      models.map(m => {
        const tm = m.testMetrics || {};
        const metricText = [m.selectedMetric, m.selectedMetricValue].filter(x=>x!==null&&x!=="").join(": ");
        const tests = ["precision","recall_sensitivity","specificity","f1","roc_auc","pr_auc","brier_score"]
          .filter(k => tm[k] !== undefined && tm[k] !== null)
          .map(k => k+"="+Number(tm[k]).toFixed(3)).join(" • ");
        const actions = m.status==="EVALUATED"
          ? '<button class="btn mini ok approveModel" data-id="'+m.id+'">Approve</button>'
          : m.status==="APPROVED"
            ? '<button class="btn mini primary deployModel" data-id="'+m.id+'">Deploy</button>'
            : '—';
        return '<tr><td><b>'+esc(m.version)+'</b></td><td>'+esc(m.modelFamily)+'</td><td>'+esc(m.dataProvenance)+'</td><td>'+statusBadge(m.status)+'</td><td>'+esc(metricText||"—")+'</td><td>'+esc(tests||"—")+'</td><td>'+actions+'</td></tr>';
      }).join("")+'</tbody></table></div>';
  }

  async function renderXai(v) {
    if (!can("ADMIN","STAFF")) throw new Error("FORBIDDEN");
    showLoading(v);
    const data = await api("/api/xai/queue");
    const records = data.records || [];
    const model = data.deployedModel;

    if (!model) {
      v.innerHTML = '<div class="panel"><h2>AI/XAI Review</h2><div class="hint">ยังไม่มีโมเดลที่ผ่าน Approval และ Deployment ดังนั้นระบบจะไม่แสดง Risk Probability</div></div>';
      return;
    }

    v.innerHTML =
      '<div class="panel"><h2>AI/XAI Review Workspace</h2>'+
      '<div class="hint"><b>Decision support only:</b> AI จัดลำดับความเสี่ยงและแสดงเหตุผลเพื่อช่วยตรวจสอบเท่านั้น ไม่เปลี่ยนสถานะบุคลากรโดยอัตโนมัติ</div>'+
      '<p><b>Deployed Model:</b> '+esc(model.version)+' • '+esc(model.modelFamily)+' • '+statusBadge(model.status)+'</p>'+
      '<div class="table-wrap"><table><thead><tr><th>Priority</th><th>ผู้เข้าร่วม</th><th>กิจกรรม</th><th>Risk</th><th>Prediction</th><th>คำอธิบาย</th><th>Human Decision</th></tr></thead><tbody>'+
      records.map(p => {
        const r = p.attendance || {};
        const explanation = formatExplanation(p.explanation);
        const decision = r.humanReviews?.[0]?.decision || "ยังไม่ตัดสิน";
        return '<tr><td><b>#'+esc(p.priorityRank||"—")+'</b></td><td>'+esc(((r.user?.employeeId||(r.guestParticipantId?"GUEST-"+r.guestParticipantId.slice(-8):"")))+" • "+((r.user?.name||(r.guestParticipantId?"Accountless participant":""))))+'</td>'+
          '<td>'+esc(r.activity?.title||r.activityId||"")+'</td>'+
          '<td><b>'+Math.round(Number(p.riskProbability)*100)+'%</b></td>'+
          '<td>'+statusBadge(p.predictedLabel)+'</td>'+
          '<td>'+explanation+'</td>'+
          '<td>'+esc(decision)+'</td></tr>';
      }).join("")+'</tbody></table></div>'+
      '<p class="muted">คำอธิบายเป็น predictive explanation ของโมเดล ไม่ใช่ข้อสรุปเชิงสาเหตุ และไม่ใช่ข้อกล่าวหาเกี่ยวกับบุคคล</p></div>';
  }

  function formatExplanation(explanation) {
    if (!explanation) return "—";
    if (Array.isArray(explanation)) {
      return explanation.slice(0,5).map(x => {
        if (typeof x === "string") return '<div>• '+esc(x)+'</div>';
        const feature = x.label || x.feature || "feature";
        const contribution = x.contribution === undefined ? "" : " ("+Number(x.contribution).toFixed(3)+")";
        return '<div>• '+esc(feature+contribution)+'</div>';
      }).join("");
    }
    if (Array.isArray(explanation.reasons)) {
      return explanation.reasons.slice(0,5).map(x => '<div>• '+esc(typeof x==="string"?x:(x.label||x.feature||JSON.stringify(x)))+'</div>').join("");
    }
    return '<code>'+esc(JSON.stringify(explanation))+'</code>';
  }

  async function renderAudit(v) {
    if (!can("ADMIN")) throw new Error("FORBIDDEN");
    showLoading(v);
    const data = await api("/api/audit");
    const logs = data.logs || [];

    const actionOptions = [...new Set(logs.map(x=>x.action).filter(Boolean))].sort();
    const actorOptions = [...new Set(logs.map(x=>x.actor?.employeeId).filter(Boolean))].sort();

    v.innerHTML =
      '<div class="panel"><div class="section-head"><div><h2>Audit Trail</h2>'+
      '<p class="muted">บันทึกว่าใครทำอะไร เมื่อไร กับรายการใด โดยไม่แก้ไขประวัติย้อนหลัง</p></div>'+
      '<span class="badge">'+esc(logs.length)+' เหตุการณ์</span></div>'+
      '<div class="audit-filters">'+
        '<div class="field"><label>ค้นหา</label><input id="auditSearch" placeholder="P001, ชื่อกิจกรรม, เหตุการณ์..."></div>'+
        '<div class="field"><label>ผู้ดำเนินการ</label><select id="auditActor"><option value="">ทั้งหมด</option>'+actorOptions.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("")+'</select></div>'+
        '<div class="field"><label>เหตุการณ์</label><select id="auditAction"><option value="">ทั้งหมด</option>'+actionOptions.map(x=>'<option value="'+esc(x)+'">'+esc(auditActionLabel(x))+'</option>').join("")+'</select></div>'+
      '</div>'+
      '<div id="auditResults"></div></div>';

    const renderResults = () => {
      const q = document.getElementById("auditSearch").value.trim().toLowerCase();
      const actor = document.getElementById("auditActor").value;
      const action = document.getElementById("auditAction").value;

      const filtered = logs.filter(x => {
        if (actor && x.actor?.employeeId !== actor) return false;
        if (action && x.action !== action) return false;
        if (!q) return true;
        const hay = [
          x.action, auditActionLabel(x.action), x.actor?.employeeId, x.actor?.name,
          x.entityType, x.entityId, x.context?.participant?.employeeId,
          x.context?.participant?.name, x.context?.activity?.title,
          JSON.stringify(x.metadata||{})
        ].join(" ").toLowerCase();
        return hay.includes(q);
      });

      document.getElementById("auditResults").innerHTML =
        (filtered.length ? auditDesktopTable(filtered) + auditMobileCards(filtered) : '<div class="empty">ไม่พบเหตุการณ์ตามตัวกรอง</div>');
    };

    ["auditSearch","auditActor","auditAction"].forEach(id=>{
      const el=document.getElementById(id);
      el.addEventListener(id==="auditSearch"?"input":"change",renderResults);
    });
    renderResults();
  }

  function auditActionLabel(code) {
    const map = {
      CHECKIN:"เช็กอิน",
      CHECKOUT:"เช็กเอาต์",
      QR_ISSUED:"สร้าง Dynamic QR",
      STAFF_VERIFIED:"Reviewer ยืนยัน",
      EVIDENCE_EVALUATED:"ประเมินหลักฐาน",
      HUMAN_REVIEW:"บันทึกผลการตรวจสอบโดยมนุษย์",
      MANUAL_OVERRIDE_VERIFIED:"รับรองเป็นกรณีพิเศษ",
      FINAL_DECISION_INVALIDATED:"ยกเลิกผลตัดสินเดิม",
      ATTENDANCE_VOIDED_BY_REVIEWER:"ยกเลิกรายการผิด",
      GROUND_TRUTH_LABEL:"บันทึกฉลาก Ground Truth",
      GROUND_TRUTH_ADJUDICATED:"ตัดสิน Ground Truth",
      GROUND_TRUTH_LOCKED:"ล็อก Ground Truth",
      MODEL_EVALUATION_IMPORTED:"นำเข้าผลประเมินโมเดล",
      MODEL_APPROVED:"อนุมัติโมเดล",
      MODEL_DEPLOYED:"นำโมเดลไปใช้",
      AI_PREDICTION_IMPORTED:"นำเข้าผลพยากรณ์ AI",
      AI_PREDICTION_BATCH_IMPORTED:"นำเข้าผลพยากรณ์ AI แบบชุด",
      ACTIVITY_CREATED:"สร้างกิจกรรม",
      USER_CREATED:"เพิ่มบุคลากร",
      USER_UPDATED:"แก้ไขข้อมูลบุคลากร",
      USER_STATUS_CHANGED:"เปลี่ยนสถานะบัญชี",
      USER_IMPORT:"นำเข้าบุคลากรแบบชุด",
      ACTIVITY_PERMISSION_GRANTED:"เพิ่มสิทธิ์กิจกรรม",
      ACTIVITY_PERMISSION_UPDATED:"ปรับสิทธิ์กิจกรรม",
      ACTIVITY_PERMISSION_REVOKED:"ถอนสิทธิ์กิจกรรม",
      ACTIVITY_ASSIGNMENTS_UPDATED:"ปรับผู้รับผิดชอบกิจกรรม",
      ACTIVITY_PARTICIPATION_UPDATED:"ปรับเงื่อนไขผู้เข้าร่วมกิจกรรม",
      STAFF_ASSISTED_LATE_CHECKIN:"บันทึก Check-in มาสาย (เจ้าหน้าที่ช่วย)",
      LATE_CHECKIN_REQUESTED:"ส่งคำขอ Check-in มาสายด้วยตนเอง",
      LATE_CHECKIN_REQUEST_APPROVED:"อนุมัติคำขอ Check-in มาสาย",
      LATE_CHECKIN_REQUEST_REJECTED:"ไม่อนุมัติคำขอ Check-in มาสาย",
      EARLY_CHECKOUT_REQUESTED:"ส่งคำขอ Check-out กรณีพิเศษ",
      EARLY_CHECKOUT_REQUEST_APPROVED:"อนุมัติคำขอ Check-out กรณีพิเศษ",
      EARLY_CHECKOUT_REQUEST_REJECTED:"ไม่อนุมัติคำขอ Check-out กรณีพิเศษ"
    };
    return map[code] || String(code || "ไม่ระบุ");
  }

  function auditReasonLabel(code) {
    const map = {
      SHORT_DURATION:"ระยะเวลาเข้าร่วมไม่ถึงเกณฑ์",
      MISSING_QR:"ไม่มีหลักฐาน QR",
      MISSING_IDENTITY:"ยังไม่ยืนยันตัวตน",
      MISSING_CHECKIN:"ไม่มี Check-in",
      MISSING_CHECKOUT:"ไม่มี Check-out",
      MISSING_DURATION:"ไม่มีข้อมูลระยะเวลา",
      MISSING_STAFF_VERIFICATION:"ยังไม่มีการยืนยันโดยเจ้าหน้าที่",
      MISSING_SIGNATURE:"ยังไม่มีหลักฐานลายเซ็น",
      DUPLICATE_SCAN:"พบการสแกนซ้ำ",
      TEMPORAL_CONFLICT:"ข้อมูลเวลาขัดแย้ง",
      STAFF_WITHOUT_CHECKIN:"มี Reviewer Verification แต่ไม่มี Check-in"
    };
    return map[code] || code;
  }

  function auditMetadataLines(x) {
    const m=x.metadata||{};
    const rows=[];
    if (m.decision) rows.push(["การตัดสินใจ", auditDecisionLabel(m.decision)]);
    if (m.reason) rows.push(["เหตุผลผู้ตรวจ", String(m.reason)]);
    if (Array.isArray(m.blockers) && m.blockers.length) rows.push(["ข้อที่ต้องตรวจ", m.blockers.map(auditReasonLabel).join(" • ")]);
    const previousFinalStatus=m.previousFinalStatus??m.previousFinal;
    if (previousFinalStatus !== undefined && previousFinalStatus !== null) rows.push(["สถานะเดิม", String(previousFinalStatus||"ยังไม่มีผลตัดสิน")]);
    if (m.finalEvidenceStatus) rows.push(["สถานะสุดท้าย", String(m.finalEvidenceStatus)]);
    if (m.systemEvidenceStatus) rows.push(["ผลตรวจหลักฐานของระบบ", String(m.systemEvidenceStatus)]);
    if (m.status) rows.push(["สถานะ", String(m.status)]);
    if (m.ruleVersion) rows.push(["กฎที่ใช้", String(m.ruleVersion)]);
    if (m.finalTarget) rows.push(["Ground Truth", String(m.finalTarget)]);
    if (m.modelVersion) rows.push(["Model", String(m.modelVersion)]);
    if (m.riskProbability !== undefined) rows.push(["Risk", Math.round(Number(m.riskProbability)*100)+"%"]);
    if (m.durationMinutes !== undefined) rows.push(["ระยะเวลา", String(m.durationMinutes)+" นาที"]);
    if (m.attendancePercentage !== undefined) rows.push(["สัดส่วนเข้าร่วม", Number(m.attendancePercentage).toFixed(1)+"%"]);
    return rows;
  }

  function auditDecisionLabel(code) {
    const map={
      VERIFY:"รับรองปกติ",
      OVERRIDE_VERIFY:"รับรองเป็นกรณีพิเศษ",
      CORRECT:"แก้ไข/ส่งกลับ",
      REQUEST_EVIDENCE:"ขอหลักฐานเพิ่ม",
      REJECT:"ไม่รับรอง"
    };
    return map[code]||String(code||"");
  }

  function auditDesktopTable(logs) {
    return '<div class="table-wrap desktop-attendance"><table><thead><tr><th>เวลา</th><th>ผู้ดำเนินการ</th><th>เหตุการณ์</th><th>บุคลากร/กิจกรรม</th><th>รายละเอียด</th></tr></thead><tbody>'+
      logs.map(x=>{
        const ctx=x.context||{};
        const meta=auditMetadataLines(x).map(([k,val])=>'<div><b>'+esc(k)+':</b> '+esc(val)+'</div>').join("");
        return '<tr><td>'+fmt(x.createdAt)+'</td>'+
          '<td>'+esc(x.actor?x.actor.employeeId+" • "+x.actor.name:"SYSTEM")+'</td>'+
          '<td><b>'+esc(auditActionLabel(x.action))+'</b><div class="audit-code">'+esc(x.action||"")+'</div></td>'+
          '<td>'+esc(ctx.participant?.employeeId||"—")+'<br>'+esc(ctx.activity?.title||x.entityType+" / "+x.entityId)+'</td>'+
          '<td>'+ (meta || '<span class="muted">ไม่มีรายละเอียดเพิ่มเติม</span>') +'</td></tr>';
      }).join("")+'</tbody></table></div>';
  }

  function auditMobileCards(logs) {
    return '<div class="audit-cards">'+logs.map(x=>{
      const ctx=x.context||{};
      const metaRows=auditMetadataLines(x);
      const summary=metaRows.length
        ? metaRows.map(([k,val])=>'<div class="audit-detail-row"><span>'+esc(k)+'</span><b>'+esc(val)+'</b></div>').join("")
        : '<div class="muted">ไม่มีรายละเอียดเพิ่มเติม</div>';
      return '<article class="audit-card">'+
        '<div class="audit-card-top"><div><div class="audit-time">'+fmt(x.createdAt)+'</div><h3>'+esc(auditActionLabel(x.action))+'</h3></div>'+
        '<span class="badge">'+esc(x.actor?.employeeId||"SYSTEM")+'</span></div>'+
        '<div class="audit-person"><b>ผู้ดำเนินการ:</b> '+esc(x.actor?x.actor.name:"ระบบ")+'</div>'+
        (ctx.participant?'<div class="audit-context"><div><small>บุคลากร</small><b>'+esc(ctx.participant.employeeId+" • "+ctx.participant.name)+'</b></div>'+
          '<div><small>กิจกรรม</small><b>'+esc(ctx.activity?.title||"—")+'</b></div></div>':'')+
        summary+
        '<details class="audit-more"><summary>ดูข้อมูลทางเทคนิค</summary>'+
          '<div><b>Action code:</b> <code>'+esc(x.action||"")+'</code></div>'+
          '<div><b>Entity:</b> <code>'+esc(x.entityType+" / "+x.entityId)+'</code></div>'+
          '<pre>'+esc(JSON.stringify(x.metadata||{},null,2))+'</pre>'+
        '</details></article>';
    }).join("")+'</div>';
  }

  
  function toCsv(rows) {
    if (!rows.length) return "";
    const headers = Object.keys(rows[0]);
    return [headers.join(",")].concat(rows.map(r => headers.map(k => {
      const raw = Array.isArray(r[k]) || (r[k] && typeof r[k] === "object") ? JSON.stringify(r[k]) : String(r[k] ?? "");
      return '"'+raw.replace(/"/g,'""')+'"';
    }).join(","))).join("\n");
  }

  function download(name, content, type) {
    const blob = new Blob([content], {type});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  async function renderResearch(v) {
    if (!can("ADMIN")) throw new Error("FORBIDDEN");
    showLoading(v);
    const data = await api("/api/research/export");
    const rows = data.records || [];
    v.innerHTML =
      '<div class="panel"><h2>Research Dataset Export</h2>'+
      '<p>ชุดข้อมูลส่งออกลดการระบุตัวบุคคลด้วย participant_hash และแยกข้อมูลปฏิบัติการออกจากชุดวิเคราะห์วิจัย</p>'+
      '<div class="grid cards">'+card("Records",rows.length)+card("De-identified",data.deidentified?"Yes":"No")+'</div>'+
      '<div class="actions"><button class="btn primary" id="csvBtn">ดาวน์โหลด CSV</button><button class="btn secondary" id="jsonBtn">ดาวน์โหลด JSON</button></div>'+
      '<div class="hint">ช่อง AI prediction/risk probability จะยังว่างจนกว่าจะล็อก Ground Truth, train/validation/test และผ่านการประเมินโมเดล</div></div>';

    document.getElementById("csvBtn").onclick = () => download("activa-research-v022.csv", toCsv(rows), "text/csv;charset=utf-8");
    document.getElementById("jsonBtn").onclick = () => download("activa-research-v022.json", JSON.stringify(rows,null,2), "application/json");
  }

  render();
})();
