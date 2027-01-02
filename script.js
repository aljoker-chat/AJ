import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-analytics.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  updatePassword
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  getDatabase,
  ref,
  push,
  set,
  get,
  update,
  remove,
  onValue,
  onChildAdded,
  onChildChanged,
  onChildRemoved,
  onDisconnect,
  serverTimestamp,
  query,
  limitToLast
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyCyJlqb6J32DSQZyX9cdXDHO-GVUVieOG4",
  authDomain: "aljoker-e05e9.firebaseapp.com",
  databaseURL: "https://aljoker-e05e9-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "aljoker-e05e9",
  storageBucket: "aljoker-e05e9.firebasestorage.app",
  messagingSenderId: "1029352341023",
  appId: "1:1029352341023:web:1230a01d0ae32c7c2e1f2a",
  measurementId: "G-BQLMRGW4M0"
};

const app = initializeApp(firebaseConfig);
isSupported().then(ok => { if (ok) getAnalytics(app); }).catch(() => {});
const auth = getAuth(app);
const db = getDatabase(app);

const $ = id => document.getElementById(id);

function safeGetStorage(key) {
  try {
    return window.localStorage ? window.localStorage.getItem(key) : null;
  } catch (_) {
    return null;
  }
}

function safeSetStorage(key, value) {
  try {
    if (window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch (_) {}
}

let currentUser = null;
let currentName = "";
let currentPrivateChat = null;
let currentPrivateOtherUid = null;
let currentPrivateOtherName = "";
let activeChatUid = null;

const OWNER_UIDS = [
  "lvaVSWtvi7Sde1zunqIEoKgo0s52"
];
const ONLINE_TIMEOUT_MS = 600000;
// اسم "ALJOKER" بيظهر لصاحب الموقع الأساسي بس (أول UID في القايمة)، وأي أدمن تاني بيظهر باسمه
const PRIMARY_OWNER = OWNER_UIDS[0];

let stopMessages = null;
let stopOnlineUsers = null;
let stopPrivateChats = null;
let stopPrivateMessages = null;
let privateOpenToken = 0;   // بيمنع محادثة قديمة من إنها تفضل شغالة وتبعت رسايلها في المحادثة المفتوحة
let stopOtherReadWatcher = null;
let stopUnreadWatchers = [];
const unreadWatchByChat = new Map(); // chatId -> { unsub, otherUid, seen, ready, lastSnap }
let stopLastMessageWatchers = [];
let activityInterval = null;
let refreshUiInterval = null;

let latestUsersMap = {};
let latestPrivateChatsMap = {};
let lastMessageByChatId = {};
const filteredChatIds = new Set();   // محادثات جديدة بدأت بكلام مسيء (رسائل مصفّاة)
let showFilteredRequests = false;
let unreadCountBySender = {};
let privateTabBaseText = $("privateTab") ? $("privateTab").textContent.trim() : "الخاص";

let profileSaving = false;
let loginRunning = false;
let sendingPrivateImage = false;
let selectedBroadcastUids = new Set();
let sendingPublicMessage = false;
let publicReplyTo = null;
let privateReplyTo = null;

let stopPrivateBlockByMe = null;
let stopPrivateBlockByOther = null;
let stopPrivateLockByMe = null;
let stopPrivateLockByOther = null;

let isPrivateBlockedByMe = false;
let isPrivateBlockedByOther = false;
let isPrivateLockedByMe = false;
let isPrivateLockedByOther = false;
let stopMediaLockByMe = null;
let stopMediaLockByOther = null;
let isMediaLockedByMe = false;
let isMediaLockedByOther = false;

// القفل الفعلي = القفل العام (من الإعدادات) ما لم يكن فيه "سماح" لشخص معين من داخل المحادثة
let rawPrivLockMe = false, rawPrivLockOther = false, allowPrivMe = false, allowPrivOther = false;
let rawMediaLockMe = false, rawMediaLockOther = false, allowMediaMe = false, allowMediaOther = false;
// قفل مخصوص لشخص معين (من قايمة ⋮ جوه المحادثة) حتى لو القفل العام مفتوح
let denyPrivMe = false, denyPrivOther = false, denyMediaMe = false, denyMediaOther = false;
let stopAllowWatchers = [];
function recomputeLocks() {
  isPrivateLockedByMe = (rawPrivLockMe && !allowPrivMe) || denyPrivMe;
  // الأدمن بيعدّي من قفل الخاص
  isPrivateLockedByOther = !isOwner(currentUser && currentUser.uid) && ((rawPrivLockOther && !allowPrivOther) || denyPrivOther);
  isMediaLockedByMe = (rawMediaLockMe && !allowMediaMe) || denyMediaMe;
  isMediaLockedByOther = (rawMediaLockOther && !allowMediaOther) || denyMediaOther;
}
let lastSentText = "";
let lastSentAt = 0;
let scrollRaf = 0;

let moderatorsMap = {};
let siteBansMap = {};
let stopModeratorsWatcher = null;
let stopSiteBansWatcher = null;
let stopCurrentUserBanWatcher = null;
let stopReportsWatcher = null;
let stopWarningsWatcher = null;

const SOUND_PREF_KEY = "aljoker_private_sound_muted";
let isPrivateSoundMuted = safeGetStorage(SOUND_PREF_KEY) === "true";
let jokerAudioCtx = null;
let lastNotificationSoundAt = 0;

function isOwner(uid) {
  return Boolean(uid && OWNER_UIDS.includes(uid));
}

function isModerator(uid) {
  if (window.__modLocked === uid) return false;
  return Boolean(uid && moderatorsMap && moderatorsMap[uid] === true);
}

function canModerate(uid) {
  return isOwner(uid) || isModerator(uid);
}

function getUserRoleBadge(uid) {
  if (isOwner(uid)) return " 👑 (صاحب الموقع)";
  if (isModerator(uid)) return " 🛡️ (مشرف)";
  return "";
}

function canAskRename(uid) {
  const me = currentUser && currentUser.uid;
  if (!me || !uid || uid === me || isOwner(uid) || !window.__jokerAskRename) return false;
  return isOwner(me) || (isModerator(me) && !isModerator(uid));
}

function setModStatus(text) {
  if ($("moderationStatus")) {
    $("moderationStatus").textContent = text;
  }
}

function setBroadcastStatus(text) {
  if ($("broadcastStatus")) {
    $("broadcastStatus").textContent = text;
  }
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function warnUser(targetUid, targetName, text) {
  if (!currentUser || !isOwner(currentUser.uid)) {
    alert("الأدمن فقط يمكنه إرسال تحذير.");
    return;
  }
  if (!targetUid || targetUid === "unknown" || isOwner(targetUid)) {
    alert("لا يمكن إرسال تحذير لهذا الحساب (البلاغ مفيهوش بيانات العضو).");
    return;
  }
  await push(ref(db, "warnings/" + targetUid), {
    text: text || "تم توجيه تحذير لك من الإدارة بسبب مخالفة. التكرار قد يؤدي للحظر.",
    by: currentUser.uid,
    at: Date.now()
  });
  setModStatus("تم إرسال تحذير إلى " + (targetName || "العضو") + " ⚠️");
  alert("✅ تم إرسال التحذير إلى " + (targetName || "العضو"));
}

function renderReportsAdminBox(reportsData) {
  const listEl = $("reportsAdminList");
  if (!listEl) return;

  if (!reportsData || typeof reportsData !== "object") {
    listEl.innerHTML = `<p style="margin:0; font-size:0.82rem; color:var(--wa-muted);">لا توجد بلاغات حالياً.</p>`;
    return;
  }

  const entries = Object.entries(reportsData).reverse();
  if (entries.length === 0) {
    listEl.innerHTML = `<p style="margin:0; font-size:0.82rem; color:var(--wa-muted);">لا توجد بلاغات حالياً.</p>`;
    return;
  }

  listEl.innerHTML = "";
  entries.forEach(([reportId, item]) => {
    const card = document.createElement("div");
    card.style.cssText = `
      background: var(--wa-panel);
      border: 1px solid var(--wa-border);
      border-radius: 10px;
      padding: 9px 10px;
      font-size: 0.84rem;
    `;

    const timeStr = item && item.createdAt
      ? new Date(item.createdAt).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })
      : "";

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:4px;">
        <strong>ضد: ${escapeHtml((item && item.reportedName) || "مستخدم")}</strong>
        <span style="font-size:0.75rem; color:var(--wa-muted);">${timeStr}</span>
      </div>
      <div style="color:var(--wa-muted); font-size:0.78rem; margin-bottom:4px;">
        المُبلّغ: ${escapeHtml((item && item.reporterName) || "مستخدم")}
      </div>
      <div style="margin-bottom:8px; color:var(--wa-text);">السبب: ${escapeHtml((item && item.reason) || "-")}</div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
      <button type="button" data-warn-report="${escapeHtml(reportId)}" style="
        background: rgba(245, 158, 11, 0.18);
        color: #FCD34D;
        border: 1px solid rgba(245, 158, 11, 0.4);
        padding: 5px 10px;
        font-size: 0.78rem;
        border-radius: 7px;
        cursor: pointer;
      ">⚠️ تحذير</button>
      <button type="button" data-ban-report="${escapeHtml(reportId)}" style="
        background: rgba(239, 68, 68, 0.28);
        color: #FECACA;
        border: 1px solid rgba(239, 68, 68, 0.5);
        padding: 5px 10px;
        font-size: 0.78rem;
        border-radius: 7px;
        cursor: pointer;
      ">🚫 حظر</button>
      <button type="button" data-del-report="${reportId}" style="
        background: rgba(239, 68, 68, 0.18);
        color: #FCA5A5;
        border: 1px solid rgba(239, 68, 68, 0.35);
        padding: 5px 10px;
        font-size: 0.78rem;
        border-radius: 7px;
        cursor: pointer;
      ">حذف البلاغ</button>
      </div>
    `;

    card.querySelector("[data-warn-report]").addEventListener("click", async () => {
      try {
        await warnUser(item && item.reportedUid, item && item.reportedName);
      } catch (err) {
        alert("❌ تعذر إرسال التحذير: " + err.message);
      }
    });

    card.querySelector("[data-ban-report]").addEventListener("click", async () => {
      const who = (item && item.reportedName) || "هذا العضو";
      if (!confirm("حظر " + who + " من الموقع؟")) return;
      try {
        await banUserFromSite(item && item.reportedUid, item && item.reason);
        alert("✅ تم حظر " + who);
      } catch (err) {
        alert("❌ تعذر الحظر: " + err.message);
      }
    });

    card.querySelector("[data-del-report]").addEventListener("click", async () => {
      try {
        await remove(ref(db, "reports/" + reportId));
      } catch (err) {
        setModStatus("تعذر حذف البلاغ: " + err.message);
      }
    });

    listEl.appendChild(card);
  });
}

function initReportsBox(myUid) {
  const modPanel = document.querySelector(".moderation-panel");
  if (!modPanel) return;

  if (!document.getElementById("reportsAdminBox")) {
    const box = document.createElement("div");
    box.id = "reportsAdminBox";
    box.style.marginTop = "12px";
    box.style.paddingTop = "10px";
    box.style.borderTop = "1px solid rgba(233, 237, 239, 0.12)";
    box.innerHTML = `
      <h4 style="margin:0 0 8px; font-size:0.95rem; color:var(--wa-accent-hover);">🚩 البلاغات الواردة</h4>
      <div id="reportsAdminList" style="display:flex; flex-direction:column; gap:8px;">
        <p style="margin:0; font-size:0.82rem; color:var(--wa-muted);">جاري تحميل البلاغات...</p>
      </div>
    `;
    modPanel.appendChild(box);
  }

  if (typeof stopReportsWatcher === "function") {
    stopReportsWatcher();
    stopReportsWatcher = null;
  }

  if (!myUid || !isOwner(myUid)) {
    const listEl = $("reportsAdminList");
    if (listEl) {
      listEl.innerHTML = `<p style="margin:0; font-size:0.82rem; color:var(--wa-muted);">متاح للأدمن فقط.</p>`;
    }
    return;
  }

  stopReportsWatcher = onValue(
    ref(db, "reports"),
    snap => {
      renderReportsAdminBox(snap.val());
    },
    err => {
      const listEl = $("reportsAdminList");
      if (listEl) {
        listEl.innerHTML = `<p style="margin:0; font-size:0.82rem; color:var(--wa-muted);">تعذر تحميل البلاغات: ${err.message}</p>`;
      }
    }
  );
}

function updateModerationPanelUi() {
  if ($("modTargetUidInput")) $("modTargetUidInput").placeholder = "اكتب اسم العضو (أو الـ UID) لتعيينه أو سحب الإشراف...";
  if ($("banUidInput")) $("banUidInput").placeholder = "اكتب اسم العضو (أو الـ UID) لحظره من الموقع...";
  const panel = $("moderationPanel");
  const adminOnlyBox = $("adminModControls");
  const myUid = currentUser ? currentUser.uid : null;
  const hasStaffAccess = canModerate(myUid);

  if (panel) {
    panel.hidden = !hasStaffAccess;
    panel.style.display = hasStaffAccess ? "block" : "none";
  }

  if (adminOnlyBox) {
    adminOnlyBox.hidden = !isOwner(myUid);
    adminOnlyBox.style.display = isOwner(myUid) ? "block" : "none";
  }

  if ($("clearPublicChatBtn")) {
    $("clearPublicChatBtn").hidden = !hasStaffAccess;
  }
}

function stopRolesAndBansWatchers() {
  if (typeof stopModeratorsWatcher === "function") stopModeratorsWatcher();
  if (typeof stopSiteBansWatcher === "function") stopSiteBansWatcher();
  if (typeof stopCurrentUserBanWatcher === "function") stopCurrentUserBanWatcher();
  if (typeof stopReportsWatcher === "function") stopReportsWatcher();
  if (typeof stopWarningsWatcher === "function") stopWarningsWatcher();

  stopWarningsWatcher = null;
  stopModeratorsWatcher = null;
  stopSiteBansWatcher = null;
  stopCurrentUserBanWatcher = null;
  stopReportsWatcher = null;
}

function startRolesAndBansWatchers(myUid) {
  stopRolesAndBansWatchers();
  updateModerationPanelUi();
  initReportsBox(myUid);

  stopModeratorsWatcher = onValue(
    ref(db, "moderators"),
    snap => {
      moderatorsMap = snap.val() || {};
      updateModerationPanelUi();
      if (myUid) renderOnlineUsers(myUid);
    },
    err => {
      updateModerationPanelUi();
      setModStatus("تعذر متابعة المشرفين: " + err.message);
    }
  );

  stopSiteBansWatcher = onValue(
    ref(db, "siteBans"),
    snap => {
      siteBansMap = snap.val() || {};
    },
    err => setModStatus("تعذر متابعة قائمة الحظر: " + err.message)
  );

  if (myUid && !isOwner(myUid)) {
    const shownKey = "aljoker_shown_warnings_" + myUid;
    let shown = [];
    try { shown = JSON.parse(safeGetStorage(shownKey) || "[]"); } catch (_) { shown = []; }

    stopWarningsWatcher = onChildAdded(
      ref(db, "warnings/" + myUid),
      snap => {
        if (shown.includes(snap.key)) return;
        shown.push(snap.key);
        safeSetStorage(shownKey, JSON.stringify(shown.slice(-50)));
        const data = snap.val() || {};
        alert("⚠️ تحذير من الإدارة:\n" + (data.text || "تم توجيه تحذير لك."));
      },
      () => {}
    );
  }

  if (myUid) {
    stopCurrentUserBanWatcher = onValue(ref(db, "siteBans/" + myUid), async snap => {
      if (snap.exists() && !isOwner(myUid)) {
        const banData = snap.val() || {};
        alert(
          "تم حظرك من دخول الشات." +
            (banData.reason ? "\nالسبب: " + banData.reason : "")
        );
        try {
          await update(ref(db, "publicProfiles/" + myUid), {
            online: false,
            lastSeen: serverTimestamp()
          });
        } catch (_) {}
        try { await signOut(auth); } catch (_) {}
        setViewMode("auth");
      }
    });
  }
}

// يقبل اسم العضو أو الـ UID ويرجّع الـ UID
function resolveTargetUid(input) {
  const raw = (input || "").trim();
  if (!raw) return { error: "اكتب اسم العضو أو الـ UID." };

  const users = latestUsersMap || {};
  if (users[raw]) return { uid: raw };

  const wanted = raw.toLowerCase();
  const matches = Object.entries(users).filter(([, data]) =>
    data && typeof data.name === "string" && data.name.trim().toLowerCase() === wanted
  );

  if (matches.length === 1) return { uid: matches[0][0] };
  if (matches.length > 1) return { error: "فيه أكتر من عضو بنفس الاسم، استخدم الـ UID." };

  if (raw.length >= 20 && !raw.includes(" ")) return { uid: raw };
  return { error: "مفيش عضو بالاسم ده. اكتب الاسم زي ما هو ظاهر في قايمة الأعضاء." };
}

async function grantModeratorRole(targetUid) {
  if (!currentUser || !isOwner(currentUser.uid)) {
    setModStatus("الأدمن فقط يمكنه تعيين المشرفين.");
    return;
  }
  const resolvedGrant = resolveTargetUid(targetUid);
  if (resolvedGrant.error) { setModStatus(resolvedGrant.error); return; }
  const cleanUid = resolvedGrant.uid;
  if (!cleanUid || isOwner(cleanUid)) {
    setModStatus("اختار عضو غير الأدمن.");
    return;
  }

  await set(ref(db, "moderators/" + cleanUid), true);
  setModStatus("تم تعيين العضو مشرفاً بنجاح 🛡️");
}

async function revokeModeratorRole(targetUid) {
  if (!currentUser || !isOwner(currentUser.uid)) {
    setModStatus("الأدمن فقط يمكنه سحب الإشراف.");
    return;
  }
  const resolvedRevoke = resolveTargetUid(targetUid);
  if (resolvedRevoke.error) { setModStatus(resolvedRevoke.error); return; }
  const cleanUid = resolvedRevoke.uid;

  await remove(ref(db, "moderators/" + cleanUid));
  setModStatus("تم سحب صلاحية الإشراف.");
}

async function banUserFromSite(targetUid, reason) {
  if (!currentUser || !canModerate(currentUser.uid)) {
    setModStatus("ليس لديك صلاحية الحظر.");
    return;
  }
  const resolvedBan = resolveTargetUid(targetUid);
  if (resolvedBan.error) { setModStatus(resolvedBan.error); return; }
  const cleanUid = resolvedBan.uid;
  if (isOwner(cleanUid)) {
    setModStatus("لا يمكن حظر الأدمن.");
    return;
  }
  if (!isOwner(currentUser.uid) && isModerator(cleanUid)) {
    setModStatus("المشرف لا يمكنه حظر مشرف آخر؛ تواصل مع الأدمن.");
    return;
  }

  await set(ref(db, "siteBans/" + cleanUid), {
    reason: (reason || "").trim(),
    bannedBy: currentUser.uid,
    bannedAt: Date.now()
  });

  await update(ref(db, "publicProfiles/" + cleanUid), {
    online: false,
    lastSeen: serverTimestamp()
  });

  setModStatus("تم حظر العضو من الموقع بنجاح.");
}

async function unbanUserFromSite(targetUid) {
  if (!currentUser || !canModerate(currentUser.uid)) {
    setModStatus("ليس لديك صلاحية فك الحظر.");
    return;
  }
  const resolvedUnban = resolveTargetUid(targetUid);
  if (resolvedUnban.error) { setModStatus(resolvedUnban.error); return; }
  const cleanUid = resolvedUnban.uid;

  await remove(ref(db, "siteBans/" + cleanUid));
  setModStatus("تم فك الحظر العام عن العضو.");
}

if ($("grantModBtn")) {
  $("grantModBtn").onclick = () => {
    const uidVal = $("modTargetUidInput") ? $("modTargetUidInput").value : "";
    grantModeratorRole(uidVal).catch(err => setModStatus(err.message));
  };
}

if ($("revokeModBtn")) {
  $("revokeModBtn").onclick = () => {
    const uidVal = $("modTargetUidInput") ? $("modTargetUidInput").value : "";
    revokeModeratorRole(uidVal).catch(err => setModStatus(err.message));
  };
}

if ($("banSiteUserBtn")) {
  $("banSiteUserBtn").onclick = () => {
    const uidVal = $("banUidInput") ? $("banUidInput").value : "";
    const reasonVal = $("banReasonInput") ? $("banReasonInput").value : "";
    banUserFromSite(uidVal, reasonVal).catch(err => setModStatus(err.message));
  };
}

if ($("unbanSiteUserBtn")) {
  $("unbanSiteUserBtn").onclick = () => {
    const uidVal = $("banUidInput") ? $("banUidInput").value : "";
    unbanUserFromSite(uidVal).catch(err => setModStatus(err.message));
  };
}

function stopPrivateAccessWatchers() {
  if (typeof stopPrivateBlockByMe === "function") stopPrivateBlockByMe();
  if (typeof stopPrivateBlockByOther === "function") stopPrivateBlockByOther();
  if (typeof stopPrivateLockByMe === "function") stopPrivateLockByMe();
  if (typeof stopPrivateLockByOther === "function") stopPrivateLockByOther();
  if (typeof stopMediaLockByMe === "function") stopMediaLockByMe();
  if (typeof stopMediaLockByOther === "function") stopMediaLockByOther();
  stopAllowWatchers.forEach(f => { try { f(); } catch (_) {} });
  stopAllowWatchers = [];
  stopMediaLockByMe = null;
  stopMediaLockByOther = null;

  stopPrivateBlockByMe = null;
  stopPrivateBlockByOther = null;
  stopPrivateLockByMe = null;
  stopPrivateLockByOther = null;
}

function updatePrivateAccessUi() {
  const blockBtn = $("blockPrivateUserBtn");
  ensureLockButtons();
  const lockBtn = $("lockPrivateBtn");
  const mediaBtn = $("lockMediaBtn");
  const noticeEl = $("privateStatusNotice");
  const inputEl = $("privateMessageInput");
  const sendBtn = $("sendPrivateBtn");
  const imgBtn = $("privateImageBtn");

  if (blockBtn) {
    blockBtn.disabled = !currentUser || !currentPrivateOtherUid;
    blockBtn.textContent = isPrivateBlockedByMe ? "✅ فك حظر المستخدم" : "🚫 حظر المستخدم";
  }

  // قفل/فتح الخاص والوسائط مع هذا الشخص بالذات (بيشتغل سواء القفل العام شغال أو لأ)
  if (lockBtn) {
    lockBtn.hidden = !currentPrivateOtherUid;
    lockBtn.disabled = !currentUser;
    lockBtn.textContent = isPrivateLockedByMe ? "🔓 فتح الخاص مع هذا الشخص" : "🔒 قفل الخاص مع هذا الشخص";
  }

  if (mediaBtn) {
    mediaBtn.hidden = !currentPrivateOtherUid;
    mediaBtn.disabled = !currentUser;
    mediaBtn.textContent = isMediaLockedByMe ? "🔓 فتح الوسائط مع هذا الشخص" : "🖼️ قفل الوسائط مع هذا الشخص";
  }

  let reason = "";
  if (isPrivateBlockedByMe) {
    reason = "لقد قمت بحظر هذا المستخدم في الخاص.";
  } else if (isPrivateBlockedByOther) {
    reason = "تم حظرك من مراسلة هذا المستخدم في الخاص.";
  } else if (isPrivateLockedByMe) {
    reason = "أنت قافل الخاص مع هذا الشخص. افتحه من القائمة ⋮ عشان تتراسلوا.";
  } else if (isPrivateLockedByOther) {
    reason = "هذا المستخدم قافل الخاص حالياً.";
  }

  const isLockedOrBlocked = Boolean(reason);

  if (noticeEl) {
    noticeEl.textContent = reason;
    noticeEl.style.display = isLockedOrBlocked ? "block" : "none";
  }

  if (inputEl) {
    inputEl.disabled = isLockedOrBlocked;
    inputEl.placeholder = isLockedOrBlocked
      ? "الخاص مقفول أو محظور"
      : "اكتب رسالتك الخاصة...";
  }

  if (sendBtn) {
    sendBtn.disabled = isLockedOrBlocked;
  }

  if (imgBtn) {
    imgBtn.disabled = isLockedOrBlocked || isMediaLockedByMe || isMediaLockedByOther || sendingPrivateImage;
    imgBtn.title = (isMediaLockedByMe || isMediaLockedByOther) ? "الوسائط مقفولة" : "";
  }
}

function startPrivateAccessWatchers(myUid, otherUid) {
  stopPrivateAccessWatchers();

  isPrivateBlockedByMe = false;
  isPrivateBlockedByOther = false;
  isPrivateLockedByMe = false;
  isPrivateLockedByOther = false;
  isMediaLockedByMe = false;
  isMediaLockedByOther = false;
  rawPrivLockMe = rawPrivLockOther = allowPrivMe = allowPrivOther = false;
  rawMediaLockMe = rawMediaLockOther = allowMediaMe = allowMediaOther = false;
  denyPrivMe = denyPrivOther = denyMediaMe = denyMediaOther = false;

  if (!myUid) {
    updatePrivateAccessUi();
    return;
  }

  if (otherUid) {
    stopPrivateBlockByMe = onValue(
      ref(db, "privateBlocks/" + myUid + "/" + otherUid),
      snap => {
        isPrivateBlockedByMe = Boolean(snap.val()) && !isOwner(otherUid);
        updatePrivateAccessUi();
      }
    );

    stopPrivateBlockByOther = onValue(
      ref(db, "privateBlocks/" + otherUid + "/" + myUid),
      snap => {
        isPrivateBlockedByOther = Boolean(snap.val()) && !isOwner(myUid);
        updatePrivateAccessUi();
      }
    );

    const watchAllow = (path, setter) => {
      stopAllowWatchers.push(onValue(ref(db, path), snap => {
        setter(Boolean(snap.val()));
        recomputeLocks();
        updatePrivateAccessUi();
      }, () => {}));
    };
    watchAllow("privateAllow/" + myUid + "/" + otherUid, v => { allowPrivMe = v; });
    watchAllow("privateAllow/" + otherUid + "/" + myUid, v => { allowPrivOther = v; });
    watchAllow("mediaAllow/" + myUid + "/" + otherUid, v => { allowMediaMe = v; });
    watchAllow("mediaAllow/" + otherUid + "/" + myUid, v => { allowMediaOther = v; });
    watchAllow("privateDeny/" + myUid + "/" + otherUid, v => { denyPrivMe = v; });
    watchAllow("privateDeny/" + otherUid + "/" + myUid, v => { denyPrivOther = v; });
    watchAllow("mediaDeny/" + myUid + "/" + otherUid, v => { denyMediaMe = v; });
    watchAllow("mediaDeny/" + otherUid + "/" + myUid, v => { denyMediaOther = v; });

    stopMediaLockByOther = onValue(
      ref(db, "mediaLock/" + otherUid),
      snap => {
        rawMediaLockOther = Boolean(snap.val());
        recomputeLocks();
        updatePrivateAccessUi();
      }
    );

    stopPrivateLockByOther = onValue(
      ref(db, "privateLock/" + otherUid),
      snap => {
        rawPrivLockOther = Boolean(snap.val());
        recomputeLocks();
        updatePrivateAccessUi();
      }
    );
  }

  stopMediaLockByMe = onValue(
    ref(db, "mediaLock/" + myUid),
    snap => {
      rawMediaLockMe = Boolean(snap.val());
      recomputeLocks();
      updatePrivateAccessUi();
    }
  );

  stopPrivateLockByMe = onValue(
    ref(db, "privateLock/" + myUid),
    snap => {
      rawPrivLockMe = Boolean(snap.val());
      recomputeLocks();
      updatePrivateAccessUi();
    }
  );

  updatePrivateAccessUi();
}

async function canSendPrivateMessage(myUid, otherUid) {
  if (!myUid || !otherUid) return false;
  if (!isOwner(myUid) && window.__jokerFriendsBlock && await window.__jokerFriendsBlock(myUid, otherUid)) return false;

  const safeGet = p => get(ref(db, p)).catch(() => null);
  const [bMe, bOther, lMe, lOther, aMe, aOther, dMe, dOther] = await Promise.all([
    get(ref(db, "privateBlocks/" + myUid + "/" + otherUid)),
    get(ref(db, "privateBlocks/" + otherUid + "/" + myUid)),
    get(ref(db, "privateLock/" + myUid)),
    get(ref(db, "privateLock/" + otherUid)),
    safeGet("privateAllow/" + myUid + "/" + otherUid),
    safeGet("privateAllow/" + otherUid + "/" + myUid),
    safeGet("privateDeny/" + myUid + "/" + otherUid),
    safeGet("privateDeny/" + otherUid + "/" + myUid)
  ]);

  isPrivateBlockedByMe = Boolean(bMe.exists() && bMe.val()) && !isOwner(otherUid);
  isPrivateBlockedByOther = Boolean(bOther.exists() && bOther.val()) && !isOwner(myUid);
  rawPrivLockMe = Boolean(lMe.exists() && lMe.val());
  rawPrivLockOther = Boolean(lOther.exists() && lOther.val());
  allowPrivMe = Boolean(aMe && aMe.exists() && aMe.val());
  allowPrivOther = Boolean(aOther && aOther.exists() && aOther.val());
  denyPrivMe = Boolean(dMe && dMe.exists() && dMe.val());
  denyPrivOther = Boolean(dOther && dOther.exists() && dOther.val());
  recomputeLocks();

  updatePrivateAccessUi();

  return !(
    isPrivateBlockedByMe ||
    isPrivateBlockedByOther ||
    isPrivateLockedByMe ||
    isPrivateLockedByOther
  );
}

async function canSendPrivateMedia(myUid, otherUid) {
  if (window.__jokerMediaBlock && window.__jokerMediaBlock(otherUid)) return false;
  if (!(await canSendPrivateMessage(myUid, otherUid))) return false;
  const safeGetM = p => get(ref(db, p)).catch(() => null);
  const [mMe, mOther, amMe, amOther, dmMe, dmOther] = await Promise.all([
    get(ref(db, "mediaLock/" + myUid)),
    get(ref(db, "mediaLock/" + otherUid)),
    safeGetM("mediaAllow/" + myUid + "/" + otherUid),
    safeGetM("mediaAllow/" + otherUid + "/" + myUid),
    safeGetM("mediaDeny/" + myUid + "/" + otherUid),
    safeGetM("mediaDeny/" + otherUid + "/" + myUid)
  ]);
  rawMediaLockMe = Boolean(mMe.exists() && mMe.val());
  rawMediaLockOther = Boolean(mOther.exists() && mOther.val());
  allowMediaMe = Boolean(amMe && amMe.exists() && amMe.val());
  allowMediaOther = Boolean(amOther && amOther.exists() && amOther.val());
  denyMediaMe = Boolean(dmMe && dmMe.exists() && dmMe.val());
  denyMediaOther = Boolean(dmOther && dmOther.exists() && dmOther.val());
  recomputeLocks();
  updatePrivateAccessUi();
  if (isMediaLockedByMe) {
    showPrivateStatus("أنت قافل الوسائط مع هذا الشخص. افتحها من القائمة ⋮");
    return false;
  }
  if (isMediaLockedByOther) {
    showPrivateStatus("هذا المستخدم قافل الوسائط حالياً.");
    return false;
  }
  return true;
}

// يضيف زرّي قفل الرسائل وقفل الوسائط في قائمة ⋮ لو مش موجودين في الـ HTML
function ensureLockButtons() {
  const menu = $("privateMenu");
  if (!menu) return;
  if (!$("lockPrivateBtn")) {
    const b = document.createElement("button");
    b.id = "lockPrivateBtn";
    b.type = "button";
    b.onclick = toggleMessageLock;
    menu.appendChild(b);
  }
  if (!$("lockMediaBtn")) {
    const b = document.createElement("button");
    b.id = "lockMediaBtn";
    b.type = "button";
    b.onclick = toggleMediaLock;
    menu.appendChild(b);
  }
}

// قفل/فتح الخاص أو الوسائط مع الشخص اللي في المحادثة (بيشتغل مع القفل العام أو من غيره)
async function togglePersonLock(kind) {
  if (!currentUser || !currentPrivateOtherUid) return;
  const me = currentUser.uid, other = currentPrivateOtherUid;
  const pre = kind === "media" ? "media" : "private";
  const allowRef = ref(db, pre + "Allow/" + me + "/" + other);
  const denyRef = ref(db, pre + "Deny/" + me + "/" + other);
  const lockedNow = kind === "media" ? isMediaLockedByMe : isPrivateLockedByMe;
  const globalLock = kind === "media" ? rawMediaLockMe : rawPrivLockMe;
  try {
    if (lockedNow) {
      await remove(denyRef);
      if (globalLock) await set(allowRef, true);
    } else {
      await remove(allowRef);
      if (!globalLock) await set(denyRef, true);
    }
    if ($("privateMenu")) $("privateMenu").hidden = true;
  } catch (error) {
    showPrivateStatus("تعذر تحديث القفل: " + error.message);
  }
}
function toggleMessageLock() { return togglePersonLock("private"); }
function toggleMediaLock() { return togglePersonLock("media"); }

// منع السبام: نفس النص خلال 10 ثواني أو رسالتين أسرع من ثانية
function isSpam(text) {
  const now = Date.now();
  if (now - lastSentAt < 1000) return true;
  if (text && text === lastSentText && now - lastSentAt < 10000) return true;
  lastSentText = text;
  lastSentAt = now;
  return false;
}

function scrollToBottomSoon(el) {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    el.scrollTop = el.scrollHeight;
  });
}

if ($("blockPrivateUserBtn")) {
  $("blockPrivateUserBtn").onclick = async () => {
    if (!currentUser || !currentPrivateOtherUid) return;
    const blockRef = ref(
      db,
      "privateBlocks/" + currentUser.uid + "/" + currentPrivateOtherUid
    );

    try {
      if (isPrivateBlockedByMe) {
        await remove(blockRef);
      } else {
        if (isOwner(currentPrivateOtherUid)) {
          showPrivateStatus("لا يمكن حظر الأدمن.");
          if ($("privateMenu")) $("privateMenu").hidden = true;
          return;
        }
        const ok = confirm("هل تريد حظر هذا المستخدم في المحادثة الخاصة؟");
        if (!ok) return;
        await set(blockRef, true);
      }
      if ($("privateMenu")) $("privateMenu").hidden = true;
    } catch (error) {
      showPrivateStatus("تعذر تحديث حالة الحظر: " + error.message);
    }
  };
}

ensureLockButtons();
if ($("lockPrivateBtn")) $("lockPrivateBtn").onclick = toggleMessageLock;
if ($("lockMediaBtn")) $("lockMediaBtn").onclick = toggleMediaLock;

function updateSoundToggleUi() {
  const btn = $("toggleSoundBtn");
  if (!btn) return;
  btn.textContent = isPrivateSoundMuted ? "🔇 الصوت مكتوم" : "🔊 الصوت مفعل";
  btn.classList.toggle("muted", isPrivateSoundMuted);
}

function playSoftPrivateMessageSound() {
  if (window.__jokerSndOther && !window.__jokerSndOther()) return;
  if (isPrivateSoundMuted) return;

  const now = Date.now();
  if (now - lastNotificationSoundAt < 900) return;
  lastNotificationSoundAt = now;

  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!jokerAudioCtx) {
      jokerAudioCtx = new AudioContextClass();
    }
    if (jokerAudioCtx.state === "suspended") {
      jokerAudioCtx.resume().catch(() => {});
    }

    const startTime = jokerAudioCtx.currentTime;
    const osc = jokerAudioCtx.createOscillator();
    const gain = jokerAudioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(660, startTime);
    osc.frequency.exponentialRampToValueAtTime(880, startTime + 0.11);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.4, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);

    osc.connect(gain);
    gain.connect(jokerAudioCtx.destination);

    osc.start(startTime);
    osc.stop(startTime + 0.23);
  } catch (_) {}
}

if ($("toggleSoundBtn")) {
  updateSoundToggleUi();
  $("toggleSoundBtn").onclick = () => {
    isPrivateSoundMuted = !isPrivateSoundMuted;
    safeSetStorage(SOUND_PREF_KEY, String(isPrivateSoundMuted));
    updateSoundToggleUi();

    if (!isPrivateSoundMuted) {
      lastNotificationSoundAt = 0;
      playSoftPrivateMessageSound();
    }
  };
}

function selectMessageForReply(scope, messageId, data) {
  const isPrivate = scope === "private";
  const preview = $(isPrivate ? "privateReplyPreview" : "publicReplyPreview");
  const textElement = $(isPrivate ? "privateReplyText" : "publicReplyText");
  const inputElement = $(isPrivate ? "privateMessageInput" : "messageInput");

  if (!preview || !textElement) return;

  const replyData = {
    id: messageId || "",
    uid: data.uid || "",
    name: data.name || "عضو",
    text: data.text || (data.type === "image" ? "📷 صورة" : data.type === "audio" ? "🎤 رسالة صوتية" : "")
  };

  if (isPrivate) {
    privateReplyTo = replyData;
  } else {
    publicReplyTo = replyData;
  }

  textElement.textContent = replyData.name + ": " + replyData.text;
  preview.hidden = false;

  if (inputElement) {
    inputElement.focus();
  }
}

function clearReply(scope) {
  const isPrivate = scope === "private";

  if (isPrivate) {
    privateReplyTo = null;
  } else {
    publicReplyTo = null;
  }

  const preview = $(isPrivate ? "privateReplyPreview" : "publicReplyPreview");
  const textElement = $(isPrivate ? "privateReplyText" : "publicReplyText");

  if (preview) preview.hidden = true;
  if (textElement) textElement.textContent = "";
}

if ($("cancelPublicReply")) {
  $("cancelPublicReply").onclick = () => clearReply("public");
}

if ($("cancelPrivateReply")) {
  $("cancelPrivateReply").onclick = () => clearReply("private");
}

function setViewMode(mode) {
  const authEl = $("authSection");
  const chatEl = $("chatSection");
  const isChat = mode === "chat";

  if (authEl) {
    authEl.hidden = isChat;
    authEl.style.display = isChat ? "none" : "flex";
  }

  if (chatEl) {
    chatEl.hidden = !isChat;
    chatEl.style.display = isChat ? "block" : "";
  }
}

function getChatId(uidA, uidB) {
  return [uidA, uidB].sort().join("_");
}

function normalizeTimestamp(value) {
  if (typeof value === "number" && !Number.isNaN(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
    const fromDate = Date.parse(value);
    if (!Number.isNaN(fromDate)) return fromDate;
  }
  return null;
}

function isUserActuallyOnline(profile) {
  if (!profile || profile.online !== true) return false;
  if (profile.adminHidden === true) return false;   // الأدمن مخفي دايمًا (الإخفاء للأدمن بس)
  const ts = normalizeTimestamp(profile.lastSeen);
  if (!ts) return true;
  // بنقارن بوقت السيرفر، عشان لو ساعة الموبايل متقدمة أو متأخرة ما يتلخبطش الظهور
  return (Date.now() + (window.__srvOff || 0) - ts) <= ONLINE_TIMEOUT_MS;
}

// جوه الخاص: الأدمن المخفي يظهر "متصل" عادي (قايمة المتصلين زي ما هي)
function isOnlineInChat(profile) {
  return isUserActuallyOnline(profile && { ...profile, adminHidden: false });
}

function hasRealMessageContent(msg) {
  if (!msg || typeof msg !== "object") return false;
  const hasText = typeof msg.text === "string" && msg.text.trim().length > 0;
  const hasImage = msg.type === "image" && Boolean(msg.imageData);
  const hasAudio = msg.type === "audio" && Boolean(msg.audioData);
  return hasText || hasImage || hasAudio;
}

// تظبيط عرض الصورة المكبّرة: تتحط كلها في الشاشة بدل ما تتكبّر وتتقص
(function injectLightboxFix() {
  const st = document.createElement("style");
  st.textContent = `
    #imageLightbox {
      position: fixed;
      inset: 0;
      z-index: 100000;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      background: rgba(0, 0, 0, 0.92);
    }
    #imageLightbox[hidden] { display: none !important; }
    #imageLightbox #lightboxImg {
      width: 100vw !important;
      height: 100dvh !important;
      max-width: 100vw !important;
      max-height: 100dvh !important;
      object-fit: contain !important;
      margin: 0 !important;
    }
    #imageLightbox #closeLightboxBtn { position: fixed; top: 14px; left: 14px; z-index: 100002; }
  `;
  document.head.appendChild(st);
})();

function openImageLightbox(src) {
  if (!src) return;
  const lightbox = $("imageLightbox");
  const lightboxImg = $("lightboxImg");
  if (!lightbox || !lightboxImg) return;

  lightboxImg.src = src;
  lightbox.hidden = false;
}

function closeImageLightbox() {
  const lightbox = $("imageLightbox");
  const lightboxImg = $("lightboxImg");
  if (lightbox) lightbox.hidden = true;
  if (lightboxImg) lightboxImg.src = "";
}

if ($("closeLightboxBtn")) {
  $("closeLightboxBtn").onclick = closeImageLightbox;
}

if ($("imageLightbox")) {
  $("imageLightbox").addEventListener("click", event => {
    if (event.target === $("imageLightbox")) {
      closeImageLightbox();
    }
  });
}

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeImageLightbox();
  }
});

function makeLoginEmail(name) {
  let hash = 2166136261;
  const value = name.trim().toLowerCase();

  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  return "joker" + (hash >>> 0).toString(16) + "@aljoker-login.com";
}

// فاصل التاريخ بين الرسايل: "اليوم" / "أمس" / التاريخ، عشان الرسالة القديمة تبان قديمة
function dayKeyOf(ts) {
  const d = new Date(normalizeTimestamp(ts) || Date.now());
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}
function dayLabelOf(ts) {
  const d = new Date(normalizeTimestamp(ts) || Date.now());
  const now = new Date();
  const yest = new Date(now.getTime() - 86400000);
  if (dayKeyOf(ts) === dayKeyOf(now.getTime())) return "اليوم";
  if (dayKeyOf(ts) === dayKeyOf(yest.getTime())) return "أمس";
  return d.toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}
let clockOffset = 0;
window.__now = () => Date.now() + clockOffset;
onValue(ref(db, ".info/serverTimeOffset"), s => { clockOffset = Number(s.val()) || 0; });
function appendWithDay(container, row, ts) {
  const now = window.__now ? window.__now() : Date.now();
  const t = normalizeTimestamp(ts) || now;
  const start = new Date(Math.min(t, now)).setHours(0, 0, 0, 0);
  const lastStart = Math.max(0, ...[...container.querySelectorAll(".message-row[data-day]")].map(r => Number(r.dataset.day) || 0));
  const wrongClock = t > now + 600000;
  row.dataset.day = String(wrongClock ? lastStart : start);
  if (!wrongClock && start > lastStart) {
    const sep = document.createElement("div");
    sep.className = "x-daysep";
    sep.textContent = dayLabelOf(t);
    sep.style.cssText = "align-self:center;margin:6px 0;padding:3px 12px;font-size:11.5px;border-radius:999px;background:rgba(0,0,0,.45);color:#fff";
    container.appendChild(sep);
  }
  container.appendChild(row);
}

function formatMessageTime(timestamp) {
  const ts = normalizeTimestamp(timestamp);
  if (!ts) {
    return new Date().toLocaleTimeString("ar-EG", {
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleTimeString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatLastSeen(lastSeen, isOnline) {
  if (isOnline) return "متصل الآن";
  const ts = normalizeTimestamp(lastSeen);
  if (!ts) return "غير متصل";

  const diffSeconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSeconds < 60) return "آخر ظهور منذ ثوانٍ";

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return "آخر ظهور منذ " + diffMinutes + " د";

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return "آخر ظهور منذ " + diffHours + " س";

  const diffDays = Math.floor(diffHours / 24);
  return "آخر ظهور منذ " + diffDays + " ي";
}

function formatUnreadLabel(count) {
  const n = Number(count) || 0;
  if (n <= 0) return "";
  if (n === 1) return "1 رسالة";
  if (n === 2) return "2 رسالة";
  return `${n} رسائل`;
}

function formatLastMessagePreview(msg, myUid) {
  if (!hasRealMessageContent(msg)) return "";
  const prefix = msg.uid && myUid && msg.uid === myUid ? "أنت: " : "";
  const body =
    msg.type === "audio"
      ? "🎤 رسالة صوتية"
      : msg.type === "image"
        ? msg.text
          ? "📷 " + msg.text
          : "📷 صورة"
        : msg.text || "";
  return prefix + body;
}

function normalizeSearchText(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[\u064B-\u065F]/g, "");
}

function createTimeElement(timestamp) {
  const timeEl = document.createElement("span");
  timeEl.className = "message-time";
  timeEl.textContent = formatMessageTime(timestamp);
  return timeEl;
}

function getPrivateMessageReadStatus(msgTime, chatId, otherUid) {
  if (!otherUid) return false;

  const otherChatMeta =
    latestPrivateChatsMap[chatId] && latestPrivateChatsMap[chatId].otherLastReadAt
      ? Number(latestPrivateChatsMap[chatId].otherLastReadAt)
      : 0;

  const otherUserProfile = latestUsersMap[otherUid];
  const otherLastSeen = otherUserProfile
    ? Number(normalizeTimestamp(otherUserProfile.lastSeen) || 0)
    : 0;

  const effectiveReadAt = Math.max(otherChatMeta, otherLastSeen);
  const normalizedMsgTime = Number(normalizeTimestamp(msgTime) || 0);

  return effectiveReadAt > 0 && normalizedMsgTime > 0 && normalizedMsgTime <= effectiveReadAt;
}

function createTicksElement(isRead) {
  const ticksEl = document.createElement("span");
  ticksEl.className = "message-ticks" + (isRead ? " read" : "");
  ticksEl.textContent = "✓✓";
  ticksEl.setAttribute("aria-label", isRead ? "مقروءة" : "مرسلة");
  return ticksEl;
}

function refreshPrivateMessageTicks() {
  if (!currentPrivateChat || !currentPrivateOtherUid || !$("privateMessages")) return;

  const rows = $("privateMessages").querySelectorAll(".message-row.sent");
  rows.forEach(row => {
    const msgTime = Number(row.getAttribute("data-msg-time") || 0);
    const ticksEl = row.querySelector(".message-ticks");
    if (!ticksEl) return;

    const isRead = !(window.__jokerReceiptsOff && window.__jokerReceiptsOff(currentPrivateOtherUid)) && getPrivateMessageReadStatus(
      msgTime,
      currentPrivateChat,
      currentPrivateOtherUid
    );
    ticksEl.classList.toggle("read", isRead);
    ticksEl.setAttribute("aria-label", isRead ? "مقروءة" : "مرسلة");
  });
}

function scrollToQuotedMessage(targetMsgId, scope) {
  if (!targetMsgId) return;

  const container =
    scope === "private" ? $("privateMessages") : $("messages");
  if (!container) return;

  const targetRow = container.querySelector(
    `.message-row[data-msg-id="${CSS.escape(targetMsgId)}"]`
  );
  if (!targetRow) return;

  targetRow.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });

  targetRow.classList.remove("highlight-target");
  void targetRow.offsetWidth;
  targetRow.classList.add("highlight-target");

  setTimeout(() => {
    targetRow.classList.remove("highlight-target");
  }, 2000);
}

async function removeUserFromPrivateListIfEmpty(chatId, otherUid, myUid) {
  if (!chatId || !myUid) return;

  delete lastMessageByChatId[chatId];
  if (otherUid) {
    delete unreadCountBySender[otherUid];
  }
  if (latestPrivateChatsMap[chatId]) {
    delete latestPrivateChatsMap[chatId];
  }

  try {
    await set(ref(db, "userChats/" + myUid + "/" + chatId), null);
  } catch (_) {}

  if (isOwner(myUid) && otherUid) {
    try {
      await set(ref(db, "userChats/" + otherUid + "/" + chatId), null);
      await set(ref(db, "privateChats/" + chatId), null);
    } catch (_) {}
  }

  updatePrivateTabNotification();
  renderOnlineUsers(myUid);
  renderPrivateChatsList();
}


// ===== قايمة الضغطة الطويلة على الرسالة =====
(function injectMsgMenuStyle() {
  const st = document.createElement("style");
  st.textContent = `
    .message { -webkit-user-select:none; user-select:none; -webkit-touch-callout:none; }
    #msgMenu { position:fixed; z-index:99999; background:#151d3b; border:1px solid #2a3560;
      border-radius:18px; padding:8px; width:min(300px, calc(100vw - 16px)); box-sizing:border-box; max-height:calc(100dvh - 16px); overflow-y:auto; direction:rtl; display:none; box-shadow:0 8px 24px rgba(0,0,0,.45); }
    #msgMenu button { display:block; width:100%; padding:10px 12px; background:none; border:0;
      color:#fff; text-align:right; font-size:15px; font-family:inherit; border-radius:8px; }
    #msgMenu button:active { background:#243061; }
    #msgMenu button.danger { color:#ff8a8a; }
    #msgMenu .mm-reacts { display:flex; justify-content:space-between; border-bottom:1px solid #2a3560; margin-bottom:6px; padding-bottom:6px; }
    #msgMenu .mm-reacts button { width:auto; padding:4px; font-size:24px; }
    #msgMenu .mm-reacts button.active { background:#33407a; }
  `;
  document.head.appendChild(st);
})();

const msgMenuEl = document.createElement("div");
msgMenuEl.id = "msgMenu";
document.body.appendChild(msgMenuEl);
function hideMsgMenu() { msgMenuEl.style.display = "none"; }
let lastMenuEvent = null;
document.addEventListener("click", e => { if (e !== lastMenuEvent && !msgMenuEl.contains(e.target)) hideMsgMenu(); });
document.addEventListener("scroll", e => { if (e.target !== msgMenuEl) hideMsgMenu(); }, true);
document.addEventListener("touchstart", e => { if (!msgMenuEl.contains(e.target)) hideMsgMenu(); }, { passive: true });

async function isMutedNow(uid) {
  try {
    const snap = await get(ref(db, "mutes/" + uid));
    const until = Number(snap.val() || 0);
    return until > Date.now() ? until : 0;
  } catch (_) { return 0; }
}

async function deleteMessageById(scope, messageId) {
  const path = scope === "private"
    ? "privateChats/" + currentPrivateChat + "/messages/" + messageId
    : "messages/" + messageId;
  await remove(ref(db, path));
  const box = $(scope === "private" ? "privateMessages" : "messages");
  const row = box && box.querySelector('.message-row[data-msg-id="' + CSS.escape(messageId) + '"]');
  if (row) row.remove();
}

function openMessageMenu(x, y, scope, messageId, data, doReply) {
  if (!currentUser || !messageId) return;
  const isPrivate = scope === "private";
  const mine = data.uid === currentUser.uid;
  const staff = canModerate(currentUser.uid);
  const targetIsOwner = isOwner(data.uid);
  const items = [];

  items.push(["↩ رد", doReply]);
  if (data.text) items.push(["📋 نسخ", () => navigator.clipboard && navigator.clipboard.writeText(data.text)]);

  if (!mine && !isPrivate && data.uid && !window.__noDm) {
    items.push(["💬 مراسلة خاصة", () => openPrivateChat(data.uid, data.name || "عضو")]);
  }
  if (!mine && data.uid && !targetIsOwner) {
    items.push(["🚫 حظر " + (data.name || "العضو"), async () => {
      if (!confirm("تحظر " + (data.name || "العضو") + " من مراسلتك الخاصة؟")) return;
      try { await set(ref(db, "privateBlocks/" + currentUser.uid + "/" + data.uid), true); alert("✅ تم الحظر."); }
      catch (err) { alert("❌ تعذر الحظر: " + err.message); }
    }, "danger"]);
  }

  if (!mine) {
    items.push(["🚩 إبلاغ عن الرسالة", async () => {
      const reason = prompt("اكتب سبب الإبلاغ عن (" + (data.name || "عضو") + "):");
      if (!reason || !reason.trim()) return;
      try {
        await push(ref(db, canModerate(data.uid) ? "reportsAdmin" : "reports"), {
          reporterUid: currentUser.uid,
          reporterName: currentName || "مستخدم",
          reportedUid: data.uid || "unknown",
          reportedName: data.name || "مستخدم",
          reason: reason.trim(),
          messageId,
          messageText: (data.text || "").slice(0, 300),
          scope,
          chatId: isPrivate ? currentPrivateChat : null,
          status: "pending",
          createdAt: Date.now()
        });
        alert("✅ تم إرسال البلاغ للإدارة.");
      } catch (err) { alert("❌ تعذر إرسال البلاغ: " + err.message); }
    }]);
  }

  items.push(["🙈 مسح من عندي", () => {
    const h = hiddenStore();
    h.ids[messageId] = 1;
    if (!saveHidden(h)) return;
    const box = $(isPrivate ? "privateMessages" : "messages");
    const row = box && box.querySelector('.message-row[data-msg-id="' + CSS.escape(messageId) + '"]');
    if (row) row.style.display = "none";
  }]);

  if (mine || (staff && !isPrivate)) {
    items.push(["🗑 مسح للكل", async () => {
      if (!confirm("الرسالة هتتمسح عند الكل. متأكد؟")) return;
      try { await deleteMessageById(scope, messageId); }
      catch (err) { alert("❌ تعذر المسح: " + err.message); }
    }, "danger"]);
  }

  if (staff && !isPrivate) {
    items.push(["📌 تثبيت", async () => {
      try {
        await set(ref(db, "pinned"), {
          id: messageId, text: data.text || "", name: data.name || "عضو",
          uid: data.uid || "", by: currentUser.uid, at: Date.now()
        });
        alert("✅ تم تثبيت الرسالة.");
      } catch (err) { alert("❌ تعذر التثبيت: " + err.message); }
    }]);

    if (!mine && !targetIsOwner) {
      items.push(["🔇 كتم", async () => {
        const m = parseInt(prompt("كتم " + (data.name || "العضو") + " كام دقيقة؟", "10"), 10);
        if (!m || m < 1) return;
        try {
          await set(ref(db, "mutes/" + data.uid), Date.now() + m * 60000);
          alert("✅ تم الكتم " + m + " دقيقة.");
        } catch (err) { alert("❌ تعذر الكتم: " + err.message); }
      }]);
      items.push(["⛔ حظر من الموقع", async () => {
        if (!confirm("حظر " + (data.name || "العضو") + " من الموقع؟")) return;
        const reason = prompt("السبب (اختياري):", "") || "";
        try { await banUserFromSite(data.uid, reason); alert("✅ تم الحظر."); }
        catch (err) { alert("❌ تعذر الحظر: " + err.message); }
      }, "danger"]);
    }
  }

  if (!isPrivate && window.__pubItems) items.push(...window.__pubItems(data));
  if (!mine && data.uid && canAskRename(data.uid)) {
    items.push(["✏️ اطلب تغيير الاسم", () => window.__jokerAskRename(data.uid, data.name)]);
  }

  window.__lastMsg = (data.name || "عضو") + (data.text ? ": «" + String(data.text).slice(0, 80) + "»" : data.type === "image" ? ": (صورة)" : data.type === "audio" ? ": (تسجيل)" : "");
  msgMenuEl.innerHTML = "";
  items.forEach(([label, fn, cls]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    if (cls) b.className = cls;
    b.onclick = () => { hideMsgMenu(); fn(); };
    msgMenuEl.appendChild(b);
  });
  const row = $(isPrivate ? "privateMessages" : "messages")?.querySelector('.message-row[data-msg-id="' + CSS.escape(messageId) + '"]');
  const myReact = (row && row._reactions || {})[currentUser.uid];
  const reacts = document.createElement("div");
  reacts.className = "mm-reacts";
  (window.__jokerReactList ? window.__jokerReactList() : REACTION_EMOJIS.slice(0, 6)).forEach(emoji => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = emoji;
    if (emoji === myReact) b.className = "active";
    b.onclick = () => { hideMsgMenu(); setMyReaction(scope, messageId, emoji, myReact); };
    reacts.appendChild(b);
  });
  reacts.style.flexWrap = "wrap";
  msgMenuEl.prepend(reacts);
  msgMenuEl.style.display = "block";
  msgMenuEl.scrollTop = 0;
  const w = msgMenuEl.offsetWidth || 180, h = msgMenuEl.offsetHeight || 200;
  msgMenuEl.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + "px";
  msgMenuEl.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + "px";
}

function attachReplyInteractions(bubbleEl, rowEl, iconEl, scope, messageId, data) {
  let startX = 0;
  let startY = 0;
  let currentOffsetX = 0;
  let isSwiping = false;
  let pressTimer = null;
  const SWIPE_THRESHOLD = 55;

  const triggerReply = () => {
    selectMessageForReply(scope, messageId, data);
  };

  const resetBubblePosition = () => {
    bubbleEl.style.transform = "translateX(0px)";
    if (iconEl) {
      iconEl.style.opacity = "0";
      iconEl.style.transform = "translateY(-50%) scale(0.85)";
    }
  };

  bubbleEl.addEventListener("mousedown", e => {
    if (e.button !== 0 || e.target.tagName === "IMG") return;
    const mx = e.clientX, my = e.clientY;
    pressTimer = setTimeout(() => {
      openMessageMenu(mx, my, scope, messageId, data, triggerReply);
    }, 500);
  });
  bubbleEl.addEventListener("contextmenu", e => e.preventDefault());

  bubbleEl.addEventListener("mouseup", () => {
    clearTimeout(pressTimer);
  });

  bubbleEl.addEventListener("mouseleave", () => {
    clearTimeout(pressTimer);
  });

  bubbleEl.addEventListener("touchstart", e => {
    if (!e.touches || e.touches.length === 0) return;
    const touch = e.touches[0];
    startX = touch.clientX;
    startY = touch.clientY;
    currentOffsetX = 0;
    isSwiping = false;

    pressTimer = setTimeout(() => {
      if (!isSwiping) {
        openMessageMenu(startX, startY, scope, messageId, data, triggerReply);
      }
    }, 500);
  }, { passive: true });

  bubbleEl.addEventListener("touchmove", e => {
    if (!e.touches || e.touches.length === 0) return;
    const touch = e.touches[0];
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;

    if (Math.abs(dy) > 18 && !isSwiping) {
      clearTimeout(pressTimer);
      return;
    }

    if (Math.abs(dx) > 12) {
      isSwiping = true;
      clearTimeout(pressTimer);
      currentOffsetX = Math.max(-75, Math.min(75, dx));
      bubbleEl.style.transform = `translateX(${currentOffsetX}px)`;

      const progress = Math.min(1, Math.abs(currentOffsetX) / SWIPE_THRESHOLD);
      if (iconEl) {
        iconEl.style.opacity = String(progress);
        iconEl.style.transform = `translateY(-50%) scale(${0.85 + progress * 0.2})`;
      }
    }
  }, { passive: true });

  bubbleEl.addEventListener("touchend", () => {
    clearTimeout(pressTimer);
    if (isSwiping && Math.abs(currentOffsetX) >= SWIPE_THRESHOLD) {
      triggerReply();
    }
    resetBubblePosition();
    isSwiping = false;
    currentOffsetX = 0;
  });

  bubbleEl.addEventListener("touchcancel", () => {
    clearTimeout(pressTimer);
    resetBubblePosition();
    isSwiping = false;
    currentOffsetX = 0;
  });
}

// ===== تفاعلات الإيموجي على الرسائل =====
const REACTION_EMOJIS = ["❤️", "😂", "😮", "😢", "🔥", "👏", "👍"];

(function injectReactionStyles() {
  const st = document.createElement("style");
  st.textContent = `
    #reactBar {
      display: none;
      position: fixed;
      z-index: 99999;
      align-items: center;
      gap: 2px;
      padding: 5px 8px;
      border-radius: 26px;
      background: #1c2229;
      border: 1px solid rgba(255,255,255,0.16);
      box-shadow: 0 6px 20px rgba(0,0,0,0.45);
    }
    #reactBar .react-pick {
      all: unset;
      box-sizing: border-box;
      cursor: pointer;
      font-size: 22px;
      line-height: 1;
      padding: 5px 6px;
      border-radius: 50%;
    }
    #reactBar .react-pick.active { background: rgba(162,155,254,0.35); }
    .reactions-row {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 4px;
    }
    .reactions-row .reaction-chip {
      all: unset;
      box-sizing: border-box;
      cursor: pointer;
      font-size: 12px;
      line-height: 1.5;
      padding: 1px 7px;
      border-radius: 12px;
      background: rgba(255,255,255,0.1);
      border: 1px solid rgba(255,255,255,0.18);
    }
    .reactions-row .reaction-chip.mine {
      background: rgba(162,155,254,0.28);
      border-color: #a29bfe;
    }
  `;
  document.head.appendChild(st);
})();

const reactBarEl = document.createElement("div");
reactBarEl.id = "reactBar";
document.body.appendChild(reactBarEl);

let lastReactOpenEvent = null;
function hideReactBar() { reactBarEl.style.display = "none"; }
document.addEventListener("click", e => {
  if (e === lastReactOpenEvent) return;
  if (!reactBarEl.contains(e.target)) hideReactBar();
});
document.addEventListener("scroll", hideReactBar, true);

async function setMyReaction(scope, messageId, emoji, currentMine) {
  if (!currentUser || !messageId || !(window.__jokerReactOk ? window.__jokerReactOk(emoji) : REACTION_EMOJIS.includes(emoji))) return;
  const base = scope === "private"
    ? "privateChats/" + currentPrivateChat + "/messages/" + messageId + "/reactions/" + currentUser.uid
    : "messages/" + messageId + "/reactions/" + currentUser.uid;
  try {
    if (currentMine === emoji) await remove(ref(db, base));
    else await set(ref(db, base), emoji);
  } catch (err) {
    alert("❌ تعذر وضع التفاعل: " + err.message);
  }
}

function renderReactions(row, reactions) {
  const bubble = row && row.querySelector(".message");
  if (!bubble) return;
  const map = reactions && typeof reactions === "object" ? reactions : {};
  row._reactions = map;

  const counts = new Map();
  Object.values(map).forEach(e => {
    if (window.__jokerReactOk ? window.__jokerReactOk(e) : REACTION_EMOJIS.includes(e)) counts.set(e, (counts.get(e) || 0) + 1);
  });

  let box = bubble.querySelector(".reactions-row");
  if (!counts.size) {
    if (box) box.remove();
    return;
  }
  if (!box) {
    box = document.createElement("div");
    box.className = "reactions-row";
    bubble.appendChild(box);
  }
  box.innerHTML = "";
  const mine = currentUser ? map[currentUser.uid] : null;
  counts.forEach((n, emoji) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "reaction-chip" + (mine === emoji ? " mine" : "");
    chip.dataset.emoji = emoji;
    chip.textContent = n > 1 ? emoji + " " + n : emoji;
    box.appendChild(chip);
  });
}

function openReactBar(e, bubble, row, scope, messageId) {
  lastReactOpenEvent = e;
  const mine = currentUser ? (row._reactions || {})[currentUser.uid] : null;
  reactBarEl.innerHTML = "";
  (window.__jokerReactList ? window.__jokerReactList() : REACTION_EMOJIS).forEach(emoji => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "react-pick" + (mine === emoji ? " active" : "");
    b.textContent = emoji;
    b.onclick = ev => {
      ev.stopPropagation();
      hideReactBar();
      setMyReaction(scope, messageId, emoji, mine);
    };
    reactBarEl.appendChild(b);
  });
  reactBarEl.style.display = "flex";
  const r = bubble.getBoundingClientRect();
  const w = reactBarEl.offsetWidth || 260, h = reactBarEl.offsetHeight || 44;
  let top = r.top - h - 6;
  if (top < 8) top = r.bottom + 6;
  let left = r.left + r.width / 2 - w / 2;
  left = Math.max(8, Math.min(left, innerWidth - w - 8));
  top = Math.max(8, Math.min(top, innerHeight - h - 8));
  reactBarEl.style.left = left + "px";
  reactBarEl.style.top = top + "px";
}

function attachReactionTap(bubble, row, scope, messageId, data) {
  bubble.addEventListener("click", e => {
    if (!currentUser || !messageId) return;
    const mine = (row._reactions || {})[currentUser.uid];

    const chip = e.target.closest(".reaction-chip");
    if (chip) {
      setMyReaction(scope, messageId, chip.dataset.emoji, mine);
      return;
    }
    // الصورة والصوت والاقتباس ليهم تصرفهم الخاص
    if (e.target.closest("img, audio, .quoted-reply-box, a, button")) return;
    // لو قائمة الضغط المطوّل مفتوحة أو فيه نص متحدد، متفتحش الإيموجي
    if (msgMenuEl.style.display === "block") { lastMenuEvent = e; return; }
    const sel = window.getSelection && window.getSelection();
    if (sel && String(sel).length > 0) return;

    lastMenuEvent = e;
    openMessageMenu(e.clientX, e.clientY, scope, messageId, data, () => selectMessageForReply(scope, messageId, data));
  });
}

// "مسح من عندي": بيتحفظ على الجهاز ده بس ومفيش حاجة بتتمسح من قاعدة البيانات
function hiddenStore() {
  try { return JSON.parse(localStorage.getItem("hidden_" + currentUser.uid)) || { ids: {}, cleared: {} }; }
  catch (_) { return { ids: {}, cleared: {} }; }
}
function saveHidden(h) {
  try { localStorage.setItem("hidden_" + currentUser.uid, JSON.stringify(h)); return true; }
  catch (_) { alert("❌ المتصفح مش قادر يحفظ المسح"); return false; }
}
function buildMessageElement(messageId, data, scope) {
  const row = buildMessageElementRaw(messageId, data, scope);
  const h = hiddenStore();
  const upTo = scope === "private" ? h.cleared[currentPrivateChat] : null;
  if (h.ids[messageId] || (upTo && messageId <= upTo)) row.style.display = "none";
  return row;
}
function buildMessageElementRaw(messageId, data, scope) {
  const isSent = currentUser && data.uid === currentUser.uid;

  const row = document.createElement("div");
  row.className = "message-row " + (isSent ? "sent" : "received");
  if (messageId) {
    row.setAttribute("data-msg-id", messageId);
  }
  if (data.uid) row.setAttribute("data-uid", data.uid);

  const swipeIcon = document.createElement("span");
  swipeIcon.className = "swipe-reply-icon";
  swipeIcon.textContent = "↩";

  const bubble = document.createElement("div");
  bubble.className = "message";

  if (data.replyTo && (data.replyTo.name || data.replyTo.text)) {
    const quoteBox = document.createElement("div");
    quoteBox.className = "quoted-reply-box";

    const quoteSender = document.createElement("span");
    quoteSender.className = "quoted-reply-sender";
    quoteSender.textContent = data.replyTo.name || "عضو";

    const quoteText = document.createElement("span");
    quoteText.className = "quoted-reply-text";
    quoteText.textContent = data.replyTo.text || "";

    quoteBox.append(quoteSender, quoteText);

    if (data.replyTo.id) {
      quoteBox.addEventListener("click", e => {
        e.stopPropagation();
        scrollToQuotedMessage(data.replyTo.id, scope);
      });

      quoteBox.addEventListener("touchstart", e => {
        e.stopPropagation();
      }, { passive: true });
    }

    bubble.appendChild(quoteBox);
  }

  if (data.replyTo && typeof data.replyTo.text === "string" && data.replyTo.text.indexOf("📖") === 0) {
    const sc = document.createElement("div");
    sc.className = "story-comment-tag";
    sc.style.cssText = "font-size:11px;opacity:.8;margin-bottom:3px";
    sc.textContent = isSent ? "💬 تعليقك على القصة" : "💬 علّق على قصة";
    bubble.appendChild(sc);
  }
  const sender = document.createElement("strong");
  sender.textContent = (data.name || "عضو") + getUserRoleBadge(data.uid);
  bubble.appendChild(sender);

  if (data.type === "image" && data.imageData) {
    bubble.classList.add("has-image");

    const img = document.createElement("img");
    img.src = data.imageData;
    img.alt = "صورة";
    img.className = "chat-image";
    img.onclick = e => {
      e.stopPropagation();
      openImageLightbox(data.imageData);
    };
    bubble.appendChild(img);

    if (data.text) {
      const caption = document.createElement("div");
      caption.className = "message-with-text";
      caption.textContent = data.text;
      bubble.appendChild(caption);
    }
  } else if (data.type === "audio" && data.audioData) {
    const au = document.createElement("audio");
    au.controls = true;
    // منع زرار التحميل وقايمة الضغط المطوّل على الصوت (حماية خصوصية)
    au.setAttribute("controlsList", "nodownload noplaybackrate");
    au.disableRemotePlayback = true;
    au.addEventListener("contextmenu", e => e.preventDefault());
    au.preload = "none";
    au.src = data.audioData;
    au.className = "chat-audio";
    // عشان السحب على المشغّل ما يتحسبش رد على الرسالة
    ["touchstart", "touchmove", "mousedown"].forEach(ev =>
      au.addEventListener(ev, e => e.stopPropagation(), { passive: true })
    );
    bubble.appendChild(au);
  } else {
    const content = document.createElement("span");
    content.textContent = data.text || "";
    bubble.appendChild(content);
  }

  const metaEl = document.createElement("span");
  metaEl.className = "message-meta";
  metaEl.appendChild(createTimeElement(data.time));

  if (scope === "private" && isSent) {
    const isRead = getPrivateMessageReadStatus(
      data.time,
      currentPrivateChat,
      currentPrivateOtherUid
    );
    metaEl.appendChild(createTicksElement(isRead));
    row.setAttribute("data-msg-time", String(normalizeTimestamp(data.time) || data.time || 0));
  }

  bubble.appendChild(metaEl);

  // منع مسح الرسالة الفردية نهائياً؛ مسح المحادثة كاملة متاح فقط
  attachReplyInteractions(bubble, row, swipeIcon, scope, messageId, data);

  row.append(swipeIcon, bubble);
  attachReactionTap(bubble, row, scope, messageId, data);
  renderReactions(row, data.reactions);
  return row;
}

async function touchActivity(uid) {
  if (!uid) return;
  try {
    await update(ref(db, "publicProfiles/" + uid), {
      online: true,
      lastSeen: serverTimestamp()
    });
  } catch (_) {}
}

function showMessage(text) {
  if ($("message")) $("message").textContent = text;
}

function showChatNotice(text) {
  if ($("chatNotice")) $("chatNotice").textContent = text;
}

function showPrivateStatus(text) {
  if ($("privateChatStatus")) $("privateChatStatus").textContent = text;
}

function showPage(page) {
  const pages = [
    { id: "onlinePage", active: page === "online", display: "block" },
    { id: "privatePage", active: page === "private", display: "block" },
    { id: "privateChatPage", active: page === "privateChat", display: "flex" },
    { id: "publicPage", active: page === "public", display: "block" }
  ];

  pages.forEach(item => {
    const el = $(item.id);
    if (!el) return;
    el.hidden = !item.active;
    el.style.display = item.active ? item.display : "none";
  });

  if ($("privateMenu")) $("privateMenu").hidden = true;
  if (page === "online") updateModerationPanelUi();
}

if ($("onlineTab")) $("onlineTab").onclick = () => showPage("online");
if ($("privateTab")) $("privateTab").onclick = () => showPage("private");
if ($("publicTab")) $("publicTab").onclick = () => showPage("public");

if ($("onlineSearchInput")) {
  $("onlineSearchInput").addEventListener("input", () => {
    if (currentUser) renderOnlineUsers(currentUser.uid);
  });
}

if ($("privateSearchInput")) {
  $("privateSearchInput").addEventListener("input", () => {
    renderPrivateChatsList();
  });
}

if ($("backToPrivateBtn")) {
  $("backToPrivateBtn").onclick = () => {
    privateOpenToken++;
    if (stopPrivateMessages) {
      stopPrivateMessages();
      stopPrivateMessages = null;
    }

    if (stopOtherReadWatcher) {
      stopOtherReadWatcher();
      stopOtherReadWatcher = null;
    }

    const leavingChat = currentPrivateChat;
    const leavingUid = currentPrivateOtherUid;
    const leavingKey = lastPrivateMsgKey;
    clearTimeout(window.__readT);

    stopPrivateAccessWatchers();
    currentPrivateChat = null;
    currentPrivateOtherUid = null;
    currentPrivateOtherName = "";
    clearReply("private");
    showPrivateStatus("");
    updatePrivateAccessUi();
    showPage("private");
    if (leavingChat && leavingUid) markPrivateChatAsRead(leavingUid, leavingChat, leavingKey);
  };
}

function clearUnreadWatchers() {
  stopUnreadWatchers.forEach(unsub => {
    if (typeof unsub === "function") unsub();
  });
  stopUnreadWatchers = [];
  unreadWatchByChat.clear();
  filteredChatIds.clear();
  unreadCountBySender = {};
  updatePrivateTabNotification();
}

function clearLastMessageWatchers() {
  stopLastMessageWatchers.forEach(unsub => {
    if (typeof unsub === "function") unsub();
  });
  stopLastMessageWatchers = [];
  lastMessageByChatId = {};
}

function stopAllListeners() {
  if (stopMessages) stopMessages();
  if (stopOnlineUsers) stopOnlineUsers();
  if (stopPrivateChats) stopPrivateChats();
  if (stopPrivateMessages) stopPrivateMessages();
  if (stopOtherReadWatcher) stopOtherReadWatcher();
  stopPrivateAccessWatchers();
  stopRolesAndBansWatchers();
  clearUnreadWatchers();
  clearLastMessageWatchers();

  if (activityInterval) {
    clearInterval(activityInterval);
    activityInterval = null;
  }

  if (refreshUiInterval) {
    clearInterval(refreshUiInterval);
    refreshUiInterval = null;
  }

  stopMessages = null;
  stopOnlineUsers = null;
  stopPrivateChats = null;
  stopPrivateMessages = null;
  stopOtherReadWatcher = null;
}

function updatePrivateTabNotification() {
  const tab = $("privateTab");
  if (!tab) return;

  const totalUnread = Object.values(unreadCountBySender).reduce(
    (sum, val) => sum + (Number(val) || 0),
    0
  );

  if (totalUnread > 0) {
    tab.classList.add("has-unread");
    tab.textContent = `${privateTabBaseText} (${totalUnread})`;
  } else {
    tab.classList.remove("has-unread");
    tab.textContent = privateTabBaseText;
  }
}

// آخر رسالة اتفتحت في المحادثة الخاصة الحالية (بنقارن بالـ key مش بالوقت، عشان فرق الساعة بين الأجهزة)
let lastPrivateMsgKey = null;

async function markPrivateChatAsRead(otherUid, chatId, lastKey) {
  if (!currentUser || !otherUid) return;
  const resolvedChatId = chatId || getChatId(currentUser.uid, otherUid);

  unreadCountBySender[otherUid] = 0;
  updatePrivateTabNotification();
  renderOnlineUsers(currentUser.uid);
  renderPrivateChatsList();

  let key = lastKey || null;
  if (!key) {
    try {
      const last = await get(query(ref(db, "privateChats/" + resolvedChatId + "/messages"), limitToLast(1)));
      last.forEach(c => { key = c.key; });
    } catch (_) {}
  }

  const upd = { lastReadAt: Date.now() };
  const prevKey = String((latestPrivateChatsMap[resolvedChatId] || {}).lastReadKey || "");
  if (key && key > prevKey) upd.lastReadKey = key;

  try {
    await update(ref(db, "userChats/" + currentUser.uid + "/" + resolvedChatId), upd);
  } catch (_) {}
}

function applyUnreadSnapshot(myUid, chatId, w, snap, fromListener) {
  let lastMsg = null;
  let lastTime = -1;
  let unread = 0;
  let hasNewIncomingMsg = false;
  const otherUid = w.otherUid;

  const lastReadAt = Number(
    (latestPrivateChatsMap[chatId] && latestPrivateChatsMap[chatId].lastReadAt) || 0
  );
  const lastReadKey = String(
    (latestPrivateChatsMap[chatId] && latestPrivateChatsMap[chatId].lastReadKey) || ""
  );

  let totalMsgs = 0, iSent = false, badIncoming = false;

  snap.forEach(childSnap => {
    const msg = childSnap.val();
    const isNew = !w.seen.has(childSnap.key);
    if (fromListener) w.seen.add(childSnap.key);
    if (!hasRealMessageContent(msg)) return;

    totalMsgs++;
    if (msg.uid === myUid) iSent = true;
    else if (!badIncoming && typeof msg.text === "string" && window.__jokerHasBad && window.__jokerHasBad(msg.text)) badIncoming = true;

    const msgTime = Number(msg.time || 0);
    if (msgTime >= lastTime) {
      lastTime = msgTime;
      lastMsg = msg;
    }

    const isUnreadMsg = lastReadKey ? childSnap.key > lastReadKey : msgTime > lastReadAt;
    if (currentPrivateChat !== chatId && msg.uid !== myUid && isUnreadMsg) {
      unread++;
      // الصوت بس لرسالة وصلت فعلاً بعد ما الاستماع بدأ (مش للرسايل القديمة)
      if (fromListener && w.ready && isNew) hasNewIncomingMsg = true;
    }
  });

  // محادثة جديدة بدأها الطرف التاني بكلام مسيء ولسه ما رديتش عليها → رسائل مصفّاة (بدون صوت أو عدّاد)
  const filterOn = Boolean(window.__jokerPrefs && window.__jokerPrefs.filterReq);
  if (filterOn && !iSent && badIncoming && totalMsgs < 5) {
    filteredChatIds.add(chatId);
    unread = 0;
    hasNewIncomingMsg = false;
  } else {
    filteredChatIds.delete(chatId);
  }

  if (lastMsg) {
    lastMessageByChatId[chatId] = lastMsg;
  } else {
    delete lastMessageByChatId[chatId];
  }

  if (currentPrivateChat === chatId) {
    unreadCountBySender[otherUid] = 0;
  } else {
    const prevUnread = unreadCountBySender[otherUid] || 0;
    unreadCountBySender[otherUid] = unread;

    if (unread > prevUnread && hasNewIncomingMsg) {
      playSoftPrivateMessageSound();
    }
  }

  updatePrivateTabNotification();
  renderOnlineUsers(myUid);
  renderPrivateChatsList();
}

function syncUnreadListeners(myUid, chatsMap) {
  // بنراقب أحدث 12 محادثة بس (غيرهم قديم) عشان نوفّر نت
  const entries = Object.entries(chatsMap || {})
    .filter(([, meta]) => meta && meta.otherUid && meta.otherUid !== myUid)
    .sort((p, q) => (Number(q[1].updatedAt) || 0) - (Number(p[1].updatedAt) || 0))
    .slice(0, 12);
  const wanted = new Set(entries.map(([chatId]) => chatId));

  // شيل المحادثات اللي اتمسحت بس
  for (const [chatId, w] of Array.from(unreadWatchByChat.entries())) {
    if (!wanted.has(chatId)) {
      try { w.unsub && w.unsub(); } catch (_) {}
      unreadWatchByChat.delete(chatId);
      filteredChatIds.delete(chatId);
      delete lastMessageByChatId[chatId];
      if (w.otherUid) delete unreadCountBySender[w.otherUid];
    }
  }

  entries.forEach(([chatId, chatMeta]) => {
    const existing = unreadWatchByChat.get(chatId);
    if (existing) {
      // الاستماع شغال بالفعل: بس نعيد الحساب محلياً (من غير تحميل تاني وبدون صوت)
      if (existing.lastSnap) applyUnreadSnapshot(myUid, chatId, existing, existing.lastSnap, false);
      return;
    }

    const w = { unsub: null, otherUid: chatMeta.otherUid, seen: new Set(), ready: false, lastSnap: null };
    unreadWatchByChat.set(chatId, w);

    const msgsRef = query(ref(db, "privateChats/" + chatId + "/messages"), limitToLast(5));
    w.unsub = onValue(msgsRef, snap => {
      w.lastSnap = snap;
      applyUnreadSnapshot(myUid, chatId, w, snap, true);
      w.ready = true;
    });
    stopUnreadWatchers.push(w.unsub);
  });
}

function compressImageToBase64(file, maxWidth = 700, quality = 0.6) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = event => {
      const img = new Image();

      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL("image/jpeg", quality));
      };

      img.onerror = () => reject(new Error("تعذر قراءة الصورة"));
      img.src = event.target.result;
    };

    reader.onerror = () => reject(new Error("فشل تحميل ملف الصورة"));
    reader.readAsDataURL(file);
  });
}

if ($("saveProfileBtn")) {
  $("saveProfileBtn").onclick = async () => {
    if (profileSaving) return;

    const name = $("name") ? $("name").value.trim() : "";
    const age = $("age") ? Number($("age").value) : 0;
    const gender = $("gender") ? $("gender").value : "";
    const password = $("password") ? $("password").value : "";

    if (!name) {
      showMessage("اكتب اسمك الأول");
      return;
    }

    if (!Number.isInteger(age) || age < 1 || age > 120) {
      showMessage("اكتب عمرك بشكل صحيح");
      return;
    }

    if (password.length < 6) {
      showMessage("كلمة السر لازم تكون 6 أحرف على الأقل");
      return;
    }

    if (currentUser && !currentUser.isAnonymous) {
      showMessage("أنت مسجل بالفعل في حساب");
      return;
    }

    profileSaving = true;
    $("saveProfileBtn").disabled = true;

    try {
      const email = makeLoginEmail(name);
      const credential = EmailAuthProvider.credential(email, password);

      let result;

      if (currentUser && currentUser.isAnonymous) {
        result = await linkWithCredential(currentUser, credential);
      } else {
        result = await createUserWithEmailAndPassword(auth, email, password);
      }

      currentUser = result.user;
      currentName = name;

      await set(ref(db, "publicProfiles/" + currentUser.uid), {
        name: name,
        age: age,
        gender: gender || "",
        guest: !!($("guestChk") && $("guestChk").checked),
        online: true,
        lastSeen: serverTimestamp()
      });

      const privateUserRef = ref(db, "privateUsers/" + currentUser.uid);
      const oldPrivateUser = await get(privateUserRef);

      if (oldPrivateUser.exists()) {
        await update(privateUserRef, {
          age: age,
          gender: gender || "",
          lastSeen: serverTimestamp()
        });
      } else {
        await set(privateUserRef, {
          age: age,
          gender: gender || "",
          createdAt: Date.now(),
          lastSeen: serverTimestamp()
        });
      }

      setViewMode("chat");
      await startChat(currentUser);

      showMessage("");
      if ($("password")) $("password").value = "";
    } catch (error) {
      if (error.code === "auth/credential-already-in-use") {
        showMessage("اسم المستخدم مستخدم بالفعل");
      } else if (error.code === "auth/weak-password") {
        showMessage("كلمة السر ضعيفة");
      } else if (error.code === "auth/email-already-in-use") {
        showMessage("هذا الاسم مستخدم بالفعل");
      } else {
        showMessage("تعذر إنشاء الحساب: " + error.message);
      }
    } finally {
      profileSaving = false;
      if ($("saveProfileBtn")) $("saveProfileBtn").disabled = false;
    }
  };
}

// الدخول بالجيميل: للحسابات اللي ربطت جيميل قبل كده
let googleChecking = false;
let googleLib = null;
import("https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js").then(m => { googleLib = m; }).catch(() => {});

if ($("loginBtn")) {
  const gBtn = document.createElement("button");
  gBtn.type = "button";
  gBtn.textContent = "دخول بحساب جيميل المربوط";
  $("loginBtn").insertAdjacentElement("afterend", gBtn);

  gBtn.onclick = async () => {
    if (!googleLib) { showMessage("استنى ثانية وجرّب تاني"); return; }
    googleChecking = true;
    gBtn.disabled = true;
    try {
      const provider = new googleLib.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await googleLib.signInWithPopup(auth, provider);
      const user = result.user;
      const snap = await get(ref(db, "publicProfiles/" + user.uid + "/name"));
      if (!snap.exists()) {
        // الجيميل ده مش مربوط بحساب في الشات: ما نسيبش حساب فاضي
        if (googleLib.getAdditionalUserInfo(result).isNewUser) await user.delete();
        else await signOut(auth);
        showMessage("الجيميل ده مش مربوط بأي حساب في الشات");
        return;
      }
      const ban = await get(ref(db, "siteBans/" + user.uid));
      if (ban.exists() && !isOwner(user.uid)) {
        await signOut(auth);
        showMessage("حسابك محظور من دخول الشات.");
        return;
      }
      currentUser = user;
      currentName = snap.val();
      setViewMode("chat");
      await startChat(user);
      showMessage("");
      const pw = prompt("اسم حسابك: " + currentName + "\nلو ناسي كلمة السر اكتب واحدة جديدة (6 أحرف على الأقل)، أو اضغط إلغاء");
      if (pw) {
        if (pw.length < 6) alert("كلمة السر قصيرة، ما اتغيرتش");
        else {
          try { await googleLib.updatePassword(user, pw); alert("✅ كلمة السر اتغيرت"); }
          catch (err) { alert("❌ تعذر تغيير كلمة السر: " + err.message); }
        }
      }
    } catch (err) {
      showMessage("تعذر الدخول بجيميل: " + err.message);
    } finally {
      googleChecking = false;
      gBtn.disabled = false;
    }
  };
}

if ($("loginBtn")) {
  $("loginBtn").onclick = async () => {
    showMessage("جاري تسجيل الدخول...");
    if (loginRunning) return;

    const name = $("name") ? $("name").value.trim() : "";
    const password = $("password") ? $("password").value : "";

    if (!name) {
      showMessage("اكتب اسم المستخدم");
      return;
    }

    if (!password) {
      showMessage("اكتب كلمة السر");
      return;
    }

    loginRunning = true;
    $("loginBtn").disabled = true;

    try {
      const email = makeLoginEmail(name);
      const result = await signInWithEmailAndPassword(auth, email, password);
      currentUser = result.user;
      if (await checkExpired(result.user)) return;

      const snapshot = await get(ref(db, "publicProfiles/" + currentUser.uid));

      if (!snapshot.exists()) {
        showMessage("الحساب موجود لكن بيانات الملف الشخصي غير موجودة");
        return;
      }

      currentName = snapshot.val().name;

      setViewMode("chat");
      await startChat(currentUser);

      if ($("password")) $("password").value = "";
      showMessage("");
    } catch (error) {
      if (
        error.code === "auth/invalid-credential" ||
        error.code === "auth/wrong-password" ||
        error.code === "auth/user-not-found"
      ) {
        showMessage("اسم المستخدم أو كلمة السر غير صحيحة");
      } else {
        showMessage("تعذر تسجيل الدخول: " + error.message);
      }
    } finally {
      loginRunning = false;
      if ($("loginBtn")) $("loginBtn").disabled = false;
    }
  };
}

onAuthStateChanged(auth, async user => {
  if (googleChecking) return;
  currentUser = user;

  stopAllListeners();
  activeChatUid = null;
  currentPrivateChat = null;
  currentPrivateOtherUid = null;
  currentPrivateOtherName = "";
  updateModerationPanelUi();

  if (!user) {
    setViewMode("auth");
    return;
  }

  try {
    const banSnap = await get(ref(db, "siteBans/" + user.uid));
    if (banSnap.exists() && !isOwner(user.uid)) {
      const banData = banSnap.val() || {};
      await signOut(auth);
      setViewMode("auth");
      showMessage(
        "حسابك محظور من دخول الشات." +
          (banData.reason ? " السبب: " + banData.reason : "")
      );
      return;
    }

    if (await checkExpired(user)) return;

    const snapshot = await get(ref(db, "publicProfiles/" + user.uid));
    currentName = (snapshot.exists() && snapshot.val().name) ? snapshot.val().name : (isOwner(user.uid) ? "الأدمن" : currentName);
    // اللي داخل من غير اسم بس
    if (!isOwner(user.uid) && !/\p{L}/u.test((snapshot.exists() && snapshot.val().name) || "")) {
      const girl = snapshot.exists() && snapshot.val().gender === "female";
      const nick = girl ? "العبيطه" : "العبيط";
      if (!/\p{L}/u.test(currentName || "") || currentName === "العبيط" || currentName === "العبيطه") {
        currentName = nick;
        const hello = girl ? "أهلا يا عبيطه، نورتي ونورتي الشات 🙈" : "أهلا يا عبيط، نورت ونورت الشات 🙈";
        const picked = (prompt(hello + "\nغيّر اسمك واكتب اسم جديد:") || "").trim().slice(0, 20);
        if (/\p{L}/u.test(picked) && !/[اأإ]دمن|admin|joker|الجوكر|عبيط/i.test(picked)) {
          try { await update(ref(db, "publicProfiles/" + user.uid), { name: picked }); currentName = picked; }
          catch (e) { alert("تعذر حفظ الاسم: " + e.message); }
        }
      }
    }

    setViewMode("chat");
    await startChat(user);
  } catch (error) {
    setViewMode("auth");
    showMessage("تعذر تحميل الحساب: " + error.message);
  }
});

function renderPrivateChatsList() {
  const list = $("privateChatsList");
  if (!list) return;

  list.innerHTML = "";
  const query = normalizeSearchText(
    $("privateSearchInput") ? $("privateSearchInput").value : ""
  );

  const entries = Object.entries(latestPrivateChatsMap || {}).filter(([chatId, data]) => {
    const preview = formatLastMessagePreview(
      lastMessageByChatId[chatId],
      currentUser && currentUser.uid
    );
    if (!preview) return false;
    if (window.__jokerHideNonFriend && window.__jokerHideNonFriend(data && data.otherUid)) return false;
    if (!query) return true;
    return normalizeSearchText(data && data.otherName).includes(query);
  });

  if (entries.length === 0) {
    const emptyEl = document.createElement("p");
    emptyEl.className = "empty-search-notice";
    emptyEl.textContent = query
      ? "لا توجد محادثات مطابقة للبحث"
      : "لسه مفيش محادثات خاصة";
    list.appendChild(emptyEl);
    return;
  }

  // آخر نشاط = أحدث وقت بين تحديث المحادثة وآخر رسالة فيها (عشان الترتيب يتحدّث حتى لو تحديث المحادثة اتأخر)
  const activityOf = (chatId, data) => {
    const lm = lastMessageByChatId[chatId];
    const lmTime = Number(lm && (lm.time || lm.createdAt)) || 0;
    return Math.max(Number(data && data.updatedAt) || 0, lmTime);
  };
  entries.sort(([ca, a], [cb, b]) => {
    const pinA = a && a.pinned === true, pinB = b && b.pinned === true;
    if (pinA !== pinB) return pinA ? -1 : 1;   // المحادثات المثبتة فوق دايمًا
    // الرسايل اللي لسه متقراتش فوق، وبعدها الأحدث في الكلام
    const uA = a && a.otherUid ? (unreadCountBySender[a.otherUid] || 0) : 0;
    const uB = b && b.otherUid ? (unreadCountBySender[b.otherUid] || 0) : 0;
    if ((uA > 0) !== (uB > 0)) return uA > 0 ? -1 : 1;
    return activityOf(cb, b) - activityOf(ca, a);
  });

  const renderEntry = ([chatId, data]) => {
    const otherUid = data.otherUid;
    const otherProfile = otherUid ? latestUsersMap[otherUid] : null;
    const isOnline = isOnlineInChat(otherProfile);
    const lastSeenText = formatLastSeen(
      otherProfile && otherProfile.lastSeen,
      isOnline
    );

    const unreadCount = otherUid ? (unreadCountBySender[otherUid] || 0) : 0;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "private-chat-item";
    if (otherUid) button.setAttribute("data-user-id", otherUid);
    button.setAttribute("data-chat-id", chatId);
    if (unreadCount > 0) button.classList.add("has-unread");

    const topRow = document.createElement("div");
    topRow.className = "private-chat-top";

    const labelSpan = document.createElement("span");
    labelSpan.textContent = "♠ " + (data.otherName || "عضو");
    topRow.appendChild(labelSpan);

    if (unreadCount > 0) {
      const badge = document.createElement("span");
      badge.className = "unread-count-badge";
      badge.textContent = formatUnreadLabel(unreadCount);
      topRow.appendChild(badge);
    }

    button.appendChild(topRow);

    const previewText = formatLastMessagePreview(
      lastMessageByChatId[chatId],
      currentUser && currentUser.uid
    );
    if (previewText) {
      const lastMsgEl = document.createElement("span");
      lastMsgEl.className = "private-chat-last-msg";
      lastMsgEl.textContent = previewText;
      button.appendChild(lastMsgEl);
    }

    button.onclick = () => {
      openPrivateChat(otherUid, data.otherName || "عضو");
    };

    list.appendChild(button);
  };

  const normalEntries = entries.filter(([id]) => !filteredChatIds.has(id));
  const filteredEntries = entries.filter(([id]) => filteredChatIds.has(id));
  normalEntries.forEach(renderEntry);

  if (filteredEntries.length) {
    const head = document.createElement("button");
    head.type = "button";
    head.className = "private-chat-item filtered-head";
    head.textContent = (showFilteredRequests ? "▾ " : "◂ ") + "🛡️ رسائل مصفّاة (" + filteredEntries.length + ")";
    head.onclick = () => { showFilteredRequests = !showFilteredRequests; renderPrivateChatsList(); };
    list.appendChild(head);
    if (showFilteredRequests) {
      const note = document.createElement("p");
      note.className = "empty-search-notice";
      note.textContent = "محادثات جديدة بدأت بكلام غير لائق. لو رديت عليها هترجع لرسايلك العادية.";
      list.appendChild(note);
      filteredEntries.forEach(renderEntry);
    }
  }
}

// بصمة اللي بيظهر في القوايم: لو ما اتغيّرتش مفيش داعي نعيد الرسم
function usersVisibleSig(users) {
  const parts = [];
  for (const id in users) {
    const d = users[id] || {};
    parts.push(id + "|" + (isUserActuallyOnline(d) ? 1 : 0) + "|" + (d.adminHidden === true ? 1 : 0) + "|" + (d.name || "") + "|" + (d.age || "") + "|" + (d.gender || "") + "|" + (d.country || "") + "|" + (d.photo ? d.photo.length : 0));
  }
  return parts.join(";") + "#" + JSON.stringify(unreadCountBySender || {}) + "#" + ($("onlineSearchInput") ? $("onlineSearchInput").value : "") + "#" + (currentPrivateOtherUid || "");
}

function renderOnlineUsers(currentUid) {
  const container = $("onlineUsers");
  if (!container) return;

  const users = latestUsersMap || {};
  if (window.__jokerMaskSeen) window.__jokerMaskSeen(users);
  container.innerHTML = "";
  if ($("broadcastTargets")) $("broadcastTargets").innerHTML = "";

  if (currentPrivateOtherUid && $("privateChatStatus")) {
    const targetProfile = users[currentPrivateOtherUid];
    if (targetProfile) {
      $("privateChatStatus").textContent = formatLastSeen(
        targetProfile.lastSeen,
        isOnlineInChat(targetProfile)
      );
    }
  }

  refreshPrivateMessageTicks();
  renderPrivateChatsList();

  let count = 0;
  const onlineQuery = normalizeSearchText(
    $("onlineSearchInput") ? $("onlineSearchInput").value : ""
  );

  const sortedUsers = Object.entries(users).sort(([uidA], [uidB]) => {
    const unreadA = unreadCountBySender[uidA] || 0;
    const unreadB = unreadCountBySender[uidB] || 0;
    if (unreadA > 0 && unreadB === 0) return -1;
    if (unreadB > 0 && unreadA === 0) return 1;
    return 0;
  });

  sortedUsers.forEach(([uid, data]) => {
    if (!isUserActuallyOnline(data)) return;
    if (data.adminHidden === true && uid !== currentUid) return;   // الأدمن مخفي من القايمة

    const displayName =
      uid === PRIMARY_OWNER ? "ALJOKER صاحب الموقع" : (data.name || "عضو");
    if (onlineQuery && !normalizeSearchText(displayName).includes(onlineQuery)) {
      return;
    }

    count++;

    const unreadCount = unreadCountBySender[uid] || 0;

    const row = document.createElement("div");
    row.className = "online-user online-user-card";
    row.setAttribute("data-user-id", uid);
    if (unreadCount > 0) {
      row.classList.add("has-unread");
    }

    const dot = document.createElement("span");
    dot.className = "online-dot";

    const username = document.createElement("span");
    username.className = "online-name user-name";

    const statusText = formatLastSeen(data.lastSeen, true);

    username.textContent =
      (uid === PRIMARY_OWNER
        ? "♠ ALJOKER"
        : data.name || "عضو") +
      getUserRoleBadge(uid);

    // سطر السن والنوع تحت الاسم (منفصل عشان زخرفة الاسم ما تأثرش عليه)
    const genderText = data.gender === "female" ? "👧 بنت" : data.gender === "male" ? "👦 ولد" : "";
    const meta = document.createElement("small");
    meta.className = "online-meta";
    meta.textContent = [genderText, data.age ? data.age + " سنة" : ""].filter(Boolean).join(" • ") || "السن والنوع مش متسجلين";
    const metaColor = data.gender === "female" ? "#FF7AB8" : data.gender === "male" ? "#5DB8FF" : "#9aa4c0";
    meta.style.cssText = "display:block;font-size:12px;font-weight:600;line-height:1.5;text-shadow:none;" +
      "color:" + metaColor + ";-webkit-text-fill-color:" + metaColor;
    username.appendChild(meta);

    row.append(dot, username);

    if (canAskRename(uid)) {
      const rn = document.createElement("button");
      rn.type = "button";
      rn.textContent = "✏️";
      rn.title = "اطلب تغيير الاسم";
      rn.style.cssText = "margin-inline-start:auto;background:none;border:0;font-size:18px;padding:6px 10px;cursor:pointer";
      rn.onclick = e => { e.stopPropagation(); window.__jokerAskRename(uid, data.name); };
      row.appendChild(rn);
    }

    if (unreadCount > 0) {
      const badge = document.createElement("span");
      badge.className = "unread-count-badge";
      badge.textContent = formatUnreadLabel(unreadCount);
      row.appendChild(badge);
    }

    if (uid !== currentUid) {
      row.style.cursor = "pointer";
      row.onclick = () => {
        openPrivateChat(uid, data.name || "عضو");
      };

      if ($("broadcastTargets")) {
        const label = document.createElement("label");
        label.className = "broadcast-target-item";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = selectedBroadcastUids.has(uid);
        checkbox.onchange = () => {
          if (checkbox.checked) {
            selectedBroadcastUids.add(uid);
          } else {
            selectedBroadcastUids.delete(uid);
          }
        };

        const span = document.createElement("span");
        span.textContent = data.name || "عضو";

        label.append(checkbox, span);
        $("broadcastTargets").appendChild(label);
      }
    }

    container.appendChild(row);
  });

  if (count === 0) {
    const emptyEl = document.createElement("p");
    emptyEl.className = "empty-search-notice";
    emptyEl.textContent = onlineQuery
      ? "لا يوجد متصلون يطابقون البحث"
      : "لا يوجد أعضاء متصلون حالياً";
    container.appendChild(emptyEl);
  }
}

async function openPrivateChat(otherUid, otherName) {
  if (!currentUser || !otherUid || otherUid === currentUser.uid) return;
  const openToken = ++privateOpenToken;

  if (stopPrivateMessages) {
    stopPrivateMessages();
    stopPrivateMessages = null;
  }
  if (stopOtherReadWatcher) {
    stopOtherReadWatcher();
    stopOtherReadWatcher = null;
  }

  const chatId = getChatId(currentUser.uid, otherUid);
  currentPrivateChat = chatId;
  currentPrivateOtherUid = otherUid;
  currentPrivateOtherName = otherName || "عضو";
  clearReply("private");
  showPrivateStatus("");

  if ($("privateChatTitle")) {
    $("privateChatTitle").textContent = "♠ " + currentPrivateOtherName;
  }

  if ($("privateChatStatus")) {
    const targetProfile = latestUsersMap[otherUid];
    if (targetProfile) {
      $("privateChatStatus").textContent = formatLastSeen(
        targetProfile.lastSeen,
        isOnlineInChat(targetProfile)
      );
    }
  }

  showPage("privateChat");
  startPrivateAccessWatchers(currentUser.uid, otherUid);
  await markPrivateChatAsRead(otherUid, chatId);
  if (openToken !== privateOpenToken || currentPrivateChat !== chatId) return;

  const msgsContainer = $("privateMessages");
  if (msgsContainer) {
    msgsContainer.innerHTML = "";
    msgsContainer.dataset.chat = chatId;            // كل رسالة تتضاف لازم تكون تبع المحادثة دي
  }
  if (window.__resetPrivCursor) window.__resetPrivCursor();

  lastPrivateMsgKey = null;
  const msgsRef = query(ref(db, "privateChats/" + chatId + "/messages"), limitToLast(30));
  const seenPrivate = new Set();
  stopPrivateMessages = onChildAdded(msgsRef, snap => {
    if (openToken !== privateOpenToken || currentPrivateChat !== chatId) return;
    const data = snap.val();
    if (!hasRealMessageContent(data) || !msgsContainer) return;

    if (seenPrivate.has(snap.key)) return;
    seenPrivate.add(snap.key);
    if (snap.key > (lastPrivateMsgKey || "")) lastPrivateMsgKey = snap.key;

    if (msgsContainer.dataset.chat !== chatId) return;
    const row = buildMessageElement(snap.key, data, "private");
    appendWithDay(msgsContainer, row, data.time);
    while (msgsContainer.children.length > 150) msgsContainer.removeChild(msgsContainer.firstChild);
    scrollToBottomSoon(msgsContainer);

    if (data.uid !== currentUser.uid) {
      clearTimeout(window.__readT);
      window.__readT = setTimeout(() => markPrivateChatAsRead(otherUid, chatId, lastPrivateMsgKey), 500);
    }
  });

  const stopPrivRemoved = onChildRemoved(msgsRef, async snap => {
    if (!msgsContainer || openToken !== privateOpenToken) return;
    const row = msgsContainer.querySelector('.message-row[data-msg-id="' + CSS.escape(snap.key) + '"]');
    if (!row) return;
    // لو الرسالة لسه موجودة (خرجت بس من آخر 30) ما تتمسحش من الشاشة
    const still = await get(ref(db, "privateChats/" + chatId + "/messages/" + snap.key)).catch(() => null);
    if (still && !still.exists()) row.remove();
  });
  const stopPrivChanged = onChildChanged(msgsRef, snap => {
    if (!msgsContainer || openToken !== privateOpenToken) return;
    const row = msgsContainer.querySelector('.message-row[data-msg-id="' + CSS.escape(snap.key) + '"]');
    const d = snap.val();
    if (row && d) renderReactions(row, d.reactions);
  });
  const prevStopPriv = stopPrivateMessages;
  stopPrivateMessages = () => { if (prevStopPriv) prevStopPriv(); stopPrivRemoved(); stopPrivChanged(); };

  stopOtherReadWatcher = onValue(
    ref(db, "userChats/" + otherUid + "/" + chatId + "/lastReadAt"),
    snap => {
      if (!latestPrivateChatsMap[chatId]) latestPrivateChatsMap[chatId] = {};
      latestPrivateChatsMap[chatId].otherLastReadAt = Number(snap.val() || 0);
      refreshPrivateMessageTicks();
    }
  );
}

async function sendPublicMessage() {
  if (!currentUser || sendingPublicMessage) return;
  const input = $("messageInput");
  const text = input ? input.value.trim() : "";
  if (!text) return;
  if (window.__jokerCheckText && !window.__jokerCheckText(text, "public")) return;
  if (isSpam(text)) {
    showChatNotice("استنى شوية قبل ما تبعت تاني.");
    return;
  }

  const mutedUntil = await isMutedNow(currentUser.uid);
  if (mutedUntil) {
    showChatNotice("أنت مكتوم لحد " + new Date(mutedUntil).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }));
    return;
  }

  sendingPublicMessage = true;
  try {
    const payload = {
      uid: currentUser.uid,
      name: currentName || "عضو",
      text,
      time: window.__now ? window.__now() : Date.now()
    };
    if (publicReplyTo) {
      payload.replyTo = publicReplyTo;
    }
    await push(ref(db, "messages"), payload);
    if (input) input.value = "";
    clearReply("public");
  } catch (err) {
    showChatNotice("تعذر إرسال الرسالة: " + err.message);
  } finally {
    sendingPublicMessage = false;
  }
}

async function sendPrivateMessage() {
  if (!currentUser || !currentPrivateChat || !currentPrivateOtherUid) return;
  const chatId = currentPrivateChat;
  const otherUid = currentPrivateOtherUid;
  const input = $("privateMessageInput");
  const text = input ? input.value.trim() : "";
  if (!text) return;
  if (window.__jokerCheckText && !window.__jokerCheckText(text, "private")) return;

  const allowed = await canSendPrivateMessage(currentUser.uid, otherUid);
  if (!allowed) return;
  if (await isMutedNow(currentUser.uid)) {
    showPrivateStatus("أنت مكتوم حالياً.");
    return;
  }
  if (isSpam(text)) {
    showPrivateStatus("استنى شوية قبل ما تبعت تاني.");
    return;
  }

  const otherProfile = latestUsersMap[otherUid] || {};
  const otherName = otherProfile.name || currentPrivateOtherName || "عضو";

  try {
    const payload = {
      uid: currentUser.uid,
      name: currentName || "عضو",
      text,
      time: window.__now ? window.__now() : Date.now()
    };
    if (privateReplyTo) {
      payload.replyTo = privateReplyTo;
    }

    await push(ref(db, "privateChats/" + chatId + "/messages"), payload);

    await Promise.all([
      update(ref(db, "userChats/" + currentUser.uid + "/" + chatId), {
        otherUid,
        otherName,
        updatedAt: Date.now()
      }),
      update(ref(db, "userChats/" + otherUid + "/" + chatId), {
        otherUid: currentUser.uid,
        otherName: currentName || "عضو",
        updatedAt: Date.now()
      })
    ]);

    if (input) input.value = "";
    clearReply("private");
  } catch (err) {
    showPrivateStatus("تعذر إرسال الرسالة الخاصة: " + err.message);
  }
}

if ($("sendBtn")) {
  $("sendBtn").onclick = sendPublicMessage;
}
if ($("messageInput")) {
  $("messageInput").addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendPublicMessage();
    }
  });
}

if ($("sendPrivateBtn")) {
  $("sendPrivateBtn").onclick = sendPrivateMessage;
}
if ($("privateMessageInput")) {
  $("privateMessageInput").addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendPrivateMessage();
    }
  });
}

if ($("privateImageBtn") && $("privateImageInput")) {
  $("privateImageBtn").onclick = () => {
    if (sendingPrivateImage) return;
    $("privateImageInput").click();
  };

  $("privateImageInput").onchange = async e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file || !currentUser || !currentPrivateChat || !currentPrivateOtherUid) return;

    const allowed = await canSendPrivateMedia(currentUser.uid, currentPrivateOtherUid);
    if (!allowed) return;
    if (window.__jokerCheckText && !window.__jokerCheckText(($("privateMessageInput") || {}).value || "", "private")) return;
    if (window.__jokerCheckImage && !(await window.__jokerCheckImage(file, "private"))) return;

    sendingPrivateImage = true;
    updatePrivateAccessUi();
    try {
      const imageData = await window.__toCloud(await compressImageToBase64(file));
      const caption = $("privateMessageInput") ? $("privateMessageInput").value.trim() : "";
      const payload = {
        uid: currentUser.uid,
        name: currentName || "عضو",
        type: "image",
        imageData,
        to: currentPrivateOtherUid,
        text: caption,
        time: window.__now ? window.__now() : Date.now()
      };
      if (privateReplyTo) {
        payload.replyTo = privateReplyTo;
      }

      await push(ref(db, "privateChats/" + currentPrivateChat + "/messages"), payload);
      await Promise.all([
        update(ref(db, "userChats/" + currentUser.uid + "/" + currentPrivateChat), {
          otherUid: currentPrivateOtherUid,
          otherName: (latestUsersMap[currentPrivateOtherUid] && latestUsersMap[currentPrivateOtherUid].name) || currentPrivateOtherName || "عضو",
          updatedAt: Date.now()
        }),
        update(ref(db, "userChats/" + currentPrivateOtherUid + "/" + currentPrivateChat), {
          otherUid: currentUser.uid,
          otherName: currentName || "عضو",
          updatedAt: Date.now()
        })
      ]);
      if ($("privateMessageInput")) $("privateMessageInput").value = "";
      clearReply("private");
    } catch (err) {
      showPrivateStatus("تعذر إرسال الصورة: " + err.message);
    } finally {
      sendingPrivateImage = false;
      updatePrivateAccessUi();
    }
  };
}

if ($("sendBroadcastBtn")) {
  $("sendBroadcastBtn").onclick = async () => {
    if (!currentUser) return;
    const text = $("broadcastInput") ? $("broadcastInput").value.trim() : "";
    if (!text) {
      setBroadcastStatus("اكتب نص الرسالة الجماعية الأول.");
      return;
    }
    const targets = Array.from(selectedBroadcastUids).filter(uid => uid && uid !== currentUser.uid);
    if (targets.length === 0) {
      setBroadcastStatus("حدد عضواً واحداً على الأقل من قائمة المتصلين.");
      return;
    }

    try {
      for (const targetUid of targets) {
        const chatId = getChatId(currentUser.uid, targetUid);
        const targetName = (latestUsersMap[targetUid] && latestUsersMap[targetUid].name) || "عضو";
        await push(ref(db, "privateChats/" + chatId + "/messages"), {
          uid: currentUser.uid,
          name: currentName || "عضو",
          text,
          time: window.__now ? window.__now() : Date.now()
        });
        await Promise.all([
          update(ref(db, "userChats/" + currentUser.uid + "/" + chatId), {
            otherUid: targetUid,
            otherName: targetName,
            updatedAt: Date.now()
          }),
          update(ref(db, "userChats/" + targetUid + "/" + chatId), {
            otherUid: currentUser.uid,
            otherName: currentName || "عضو",
            updatedAt: Date.now()
          })
        ]);
      }
      if ($("broadcastInput")) $("broadcastInput").value = "";
      setBroadcastStatus(`تم إرسال الرسالة إلى ${targets.length} عضو.`);
    } catch (err) {
      setBroadcastStatus("تعذر الإرسال الجماعي: " + err.message);
    }
  };
}

if ($("deleteCurrentPrivateBtn")) {
  $("deleteCurrentPrivateBtn").onclick = () => {
    if (!currentUser || !currentPrivateChat) return;
    if (!confirm("مسح المحادثة من عندك إنت بس؟")) return;
    const h = hiddenStore();
    // كل الرسائل لحد آخر رسالة ظاهرة دلوقتي تتخفي عندك، والجديد يظهر عادي
    if (lastPrivateMsgKey) h.cleared[currentPrivateChat] = lastPrivateMsgKey;
    if (!saveHidden(h)) return;
    if ($("privateMenu")) $("privateMenu").hidden = true;
    if ($("backToPrivateBtn")) $("backToPrivateBtn").click();
    else showPage("private");
  };
}

if ($("clearPublicChatBtn")) {
  $("clearPublicChatBtn").onclick = async () => {
    if (!currentUser || !canModerate(currentUser.uid)) return;
    if (!confirm("هل تريد مسح جميع رسائل الشات العام؟")) return;
    try {
      await remove(ref(db, "messages"));
      if ($("messages")) $("messages").innerHTML = "";
    } catch (err) {
      showChatNotice("تعذر مسح الشات العام: " + err.message);
    }
  };
}

if ($("logoutBtn")) {
  $("logoutBtn").onclick = async () => {
    if (currentUser && await leaveAsGuest()) return;
    try {
      if (currentUser) {
        await update(ref(db, "publicProfiles/" + currentUser.uid), {
          online: false,
          lastSeen: serverTimestamp()
        });
      }
      await signOut(auth);
      setViewMode("auth");
    } catch (err) {
      showChatNotice("تعذر تسجيل الخروج: " + err.message);
    }
  };
}

async function startChat(user) {
  if (!user || activeChatUid === user.uid) return;
  activeChatUid = user.uid;

  if ($("welcome")) {
    $("welcome").textContent = "أهلاً بك يا " + (currentName || "عضو") + getUserRoleBadge(user.uid) + " | UID: " + user.uid + " | " + (canModerate(user.uid) ? "صلاحيات: نعم" : "صلاحيات: لا");
  }

  updateModerationPanelUi();
  startRolesAndBansWatchers(user.uid);
  startPrivateAccessWatchers(user.uid, null);

  const presenceRef = ref(db, "publicProfiles/" + user.uid);
  try {
    await update(presenceRef, {
      online: true,
      lastSeen: serverTimestamp()
    });
    onDisconnect(presenceRef).update({
      online: false,
      lastSeen: serverTimestamp()
    });
  } catch (_) {}

  if (activityInterval) clearInterval(activityInterval);
  activityInterval = setInterval(() => touchActivity(user.uid), 240000);

  if (refreshUiInterval) clearInterval(refreshUiInterval);
  refreshUiInterval = setInterval(() => {
    renderOnlineUsers(user.uid);
  }, 30000);

  // لما الناس تكتر، كل نبضة من أي عضو كانت بتعمل إعادة رسم كاملة للقوايم (وده سبب الهنج).
  // دلوقتي: التحديثات بتتجمّع (مرة كل 4 ثواني بالكتير) ولو مفيش حاجة ظاهرة اتغيّرت مفيش رسم.
  let profRenderTimer = null, lastProfRender = 0, lastProfSig = "";
  stopOnlineUsers = onValue(ref(db, "publicProfiles"), snap => {
    latestUsersMap = snap.val() || {};
    if (profRenderTimer) return;
    const wait = Math.max(0, 4000 - (Date.now() - lastProfRender));
    profRenderTimer = setTimeout(() => {
      profRenderTimer = null;
      lastProfRender = Date.now();
      const sig = usersVisibleSig(latestUsersMap);
      if (sig === lastProfSig) return;
      lastProfSig = sig;
      renderOnlineUsers(user.uid);
    }, wait);
  });

  stopPrivateChats = onValue(ref(db, "userChats/" + user.uid), snap => {
    latestPrivateChatsMap = snap.val() || {};
    syncUnreadListeners(user.uid, latestPrivateChatsMap);
    renderPrivateChatsList();
  });

  const publicContainer = $("messages");
  if (publicContainer) publicContainer.innerHTML = "";

  const publicRef = ref(db, "messages");
  const seenPublic = new Set();
  stopMessages = onChildAdded(query(publicRef, limitToLast(40)), snap => {
    const data = snap.val();
    if (!hasRealMessageContent(data) || !publicContainer) return;
    if (seenPublic.has(snap.key)) return;
    seenPublic.add(snap.key);
    const row = buildMessageElement(snap.key, data, "public");
    appendWithDay(publicContainer, row, data.time);
    while (publicContainer.children.length > 150) publicContainer.removeChild(publicContainer.firstChild);
    scrollToBottomSoon(publicContainer);
  });

  onChildChanged(query(publicRef, limitToLast(40)), snap => {
    if (!publicContainer) return;
    const row = publicContainer.querySelector(`.message-row[data-msg-id="${CSS.escape(snap.key)}"]`);
    const d = snap.val();
    if (row && d) renderReactions(row, d.reactions);
  });

  onChildRemoved(query(publicRef, limitToLast(40)), async snap => {
    if (!publicContainer) return;
    const row = publicContainer.querySelector(`.message-row[data-msg-id="${CSS.escape(snap.key)}"]`);
    if (!row) return;
    const still = await get(ref(db, "messages/" + snap.key)).catch(() => null);
    if (still && !still.exists()) row.remove();
  });

  showPage("online");
}

const privateMenuBtn = document.getElementById("privateMenuBtn");
const privateMenu = document.getElementById("privateMenu");

if (privateMenuBtn && privateMenu) {
  privateMenuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    privateMenu.hidden = !privateMenu.hidden;
  });

  privateMenu.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  document.addEventListener("click", () => {
    privateMenu.hidden = true;
  });
}

async function reportPrivateChat(reportedUid, reportedName) {
  if (!currentUser) {
    alert("سجل دخول الأول عشان تبعت بلاغ.");
    return;
  }

  const safeTargetName = reportedName || currentPrivateOtherName || "مستخدم";
  const safeTargetUid = reportedUid || currentPrivateOtherUid || "unknown";
  const reason = prompt(`اكتب سبب الإبلاغ عن (${safeTargetName}):`);

  if (!reason || !reason.trim()) return;

  try {
    await push(ref(db, canModerate(safeTargetUid) ? "reportsAdmin" : "reports"), {
      reporterUid: currentUser.uid,
      reporterName: currentName || "مستخدم",
      reportedUid: safeTargetUid,
      reportedName: safeTargetName,
      reason: reason.trim(),
      status: "pending",
      createdAt: Date.now()
    });
    alert("✅ تم إرسال البلاغ للإدارة بنجاح.");
    if (privateMenu) privateMenu.hidden = true;
  } catch (error) {
    alert("❌ تعذر إرسال البلاغ: " + error.message);
  }
}

if (privateMenu) {
  const reportBtn =
    document.getElementById("reportPrivateUserBtn") ||
    document.getElementById("reportPrivateBtn") ||
    Array.from(privateMenu.querySelectorAll("button")).find((btn) =>
      btn.textContent.includes("إبلاغ") || btn.textContent.includes("الإبلاغ")
    );

  if (reportBtn) {
    reportBtn.addEventListener("click", () => {
      reportPrivateChat(currentPrivateOtherUid, currentPrivateOtherName);
    });
  }
}

// ===== ربط ملف features.js (الإعدادات / البلاغات / الحظر / GIF) =====
window.__jokerRefreshChats = () => {
  if (currentUser) syncUnreadListeners(currentUser.uid, latestPrivateChatsMap);
};

// تغيير كلمة السر: بيتأكد من الكلمة القديمة الأول، وبعدين بيغيّرها في Firebase Auth
window.__jokerChangePwd = async (oldPw, newPw) => {
  if (!auth.currentUser) throw new Error("لازم تكون داخل حسابك");
  if (!newPw || newPw.length < 6) throw new Error("كلمة السر الجديدة لازم تكون 6 حروف على الأقل");
  const cred = EmailAuthProvider.credential(auth.currentUser.email, oldPw);
  await reauthenticateWithCredential(auth.currentUser, cred);
  await updatePassword(auth.currentUser, newPw);
};
window.__jokerOpenPrivate = (u, n) => openPrivateChat(u, n);
onValue(ref(db, ".info/serverTimeOffset"), snap => { window.__srvOff = Number(snap.val()) || 0; }, () => {});
window.__jokerCtx = () => ({
  currentUser, currentName, currentPrivateChat, currentPrivateOtherUid,
  currentPrivateOtherName, latestUsersMap, moderatorsMap, ownerUids: OWNER_UIDS,
  getOtherUnread: () => Object.keys(unreadCountBySender).reduce((n, u) => (u === currentPrivateOtherUid ? n : n + (Number(unreadCountBySender[u]) || 0)), 0),
  privateReplyTo, buildMessageElement, isMutedNow, canSendPrivateMessage, canSendPrivateMedia, showPrivateStatus, clearReply, getChatId
});

// ===== الدخول المؤقت (زائر) =====
const GUEST_DAYS = 3;
const quiet = p => p.catch(() => {});
async function removeContent(uids) {
  const [st, ms] = await Promise.all([get(ref(db, "stories")), get(ref(db, "messages"))]);
  for (const [id, x] of Object.entries(st.val() || {}))
    if (x && uids.has(x.uid)) await quiet(remove(ref(db, "stories/" + id)));
  for (const [id, x] of Object.entries(ms.val() || {}))
    if (x && uids.has(x.uid)) await quiet(remove(ref(db, "messages/" + id)));
}
// ورقة تأكيد الخروج من تحت: بترجع null لو العضو لغى
function askLogout(staff) {
  const needPw = !staff && currentUser.providerData.some(p => p.providerId === "password");
  return new Promise(done => {
    if (document.getElementById("logoutSheet")) return done(null);
    const box = document.createElement("div");
    box.id = "logoutSheet";
    box.dir = "rtl";
    box.style.cssText = "position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,.6);backdrop-filter:blur(5px);display:flex;align-items:flex-end;justify-content:center";
    const btn = "display:block;width:100%;padding:16px;margin-top:10px;border:0;border-radius:16px;color:#fff;font-size:17px;font-weight:bold";
    box.innerHTML = '<style>@keyframes spin{to{transform:rotate(360deg)}}</style>' +
      '<div style="width:100%;max-width:480px;box-sizing:border-box;background:#1e293b;color:#fff;border-radius:26px 26px 0 0;padding:14px 16px calc(env(safe-area-inset-bottom,0px) + 16px);text-align:center">' +
      '<div style="width:40px;height:4px;border-radius:4px;background:#475569;margin:0 auto 22px"></div>' +
      '<div style="width:64px;height:64px;border-radius:50%;background:rgba(248,113,113,.15);margin:0 auto;display:flex;align-items:center;justify-content:center">' +
      '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg></div>' +
      '<h3 style="margin:16px 0 8px">تسجيل الخروج؟</h3><p style="color:#94a3b8;line-height:1.8;margin:0 0 14px"></p>' +
      '<button type="button" style="' + btn + ';background:#b91c1c">تسجيل الخروج</button>' +
      '<button type="button" style="' + btn + ';background:#334155">إلغاء</button></div>';
    const text = box.querySelector("p");
    text.textContent = staff
      ? "هتخرج من حسابك على هذا الجهاز."
      : "⚠️ كل بياناتك هتتمسح من قاعدة البيانات: حسابك ورسايلك وقصصك ونقاطك وغرفك، ومش هتقدر ترجع لنفس الحساب.";
    const pw = document.createElement("input");
    if (needPw) {
      pw.type = "password";
      pw.placeholder = "اكتب كلمة السر للتأكيد";
      pw.style.cssText = "width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:16px";
      text.after(pw);
    }
    const [ok, cancel] = box.querySelectorAll("button");
    cancel.onclick = () => { box.remove(); done(null); };
    ok.onclick = async () => {
      if (needPw && !pw.value) return pw.focus();
      ok.disabled = cancel.disabled = true;
      ok.innerHTML = '<span style="display:inline-block;width:16px;height:16px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;animation:spin .8s linear infinite;vertical-align:middle;margin-inline-end:10px"></span>تسجيل الخروج';
      if (needPw) {
        try {
          await reauthenticateWithCredential(currentUser, EmailAuthProvider.credential(currentUser.email, pw.value));
        } catch (_) {
          ok.disabled = cancel.disabled = false;
          ok.textContent = "تسجيل الخروج";
          text.textContent = "❌ كلمة السر غلط أو النت قاطع. جرّب تاني.";
          return;
        }
      }
      done(box);
    };
    document.body.appendChild(box);
  });
}

// يمسح كل بيانات العضو الحالي
async function wipeSelf(uid) {
    await quiet(removeContent(new Set([uid])));
    const chats = await get(ref(db, "userChats/" + uid));
    for (const id of Object.keys(chats.val() || {})) {
      const msgs = await get(ref(db, "privateChats/" + id + "/messages")).catch(() => null);
      if (msgs) {
        const all = Object.entries(msgs.val() || {});
        for (const [mid, m] of all.filter(x => x[1] && x[1].uid === uid))
          await quiet(remove(ref(db, "privateChats/" + id + "/messages/" + mid)));
        // لو المحادثة ما فضلش فيها حاجة من الطرف التاني نشيلها كلها
        if (all.every(x => x[1] && x[1].uid === uid)) {
          const other = id.split("_").find(x => x !== uid);
          await quiet(remove(ref(db, "privateChats/" + id)));
          if (other) await quiet(remove(ref(db, "userChats/" + other + "/" + id)));
        }
      }
      await quiet(remove(ref(db, "userChats/" + uid + "/" + id)));
    }
    const rooms = await get(ref(db, "uRooms")).catch(() => null);
    for (const [rid, r] of Object.entries((rooms && rooms.val()) || {})) {
      if (!r || r.owner !== uid) continue;
      for (const path of ["uRoomMsgs/", "uRoomMembers/", "uRoomReqs/", "uRooms/"]) await quiet(remove(ref(db, path + rid)));
    }
    // ما يتكتبش أي حاجة باسمه بعد المسح
    for (const path of ["publicProfiles/", "publicPresence/"]) await quiet(onDisconnect(ref(db, path + uid)).cancel());
    for (const path of ["wallet/", "profileMusic/", "userMedia/", "publicSenders/", "publicPresence/", "privateUsers/"])
      await quiet(remove(ref(db, path + uid)));
    await remove(ref(db, "publicProfiles/" + uid));
    await quiet(remove(ref(db, "nameRequests/" + uid)));
}

// قانون الغياب: 3 أيام. العدّ للأعضاء القدام يبدأ من يوم تطبيق القانون
const RULE_START = new Date(2027, 0, 1).getTime();
const isAway = p => !!p && typeof p.lastSeen === "number" &&
  Math.max(p.lastSeen, RULE_START) < Date.now() - GUEST_DAYS * 86400000;
const expiryChecks = {};
function checkExpired(user) {
  if (!expiryChecks[user.uid]) expiryChecks[user.uid] = (async () => {
    const uid = user.uid;
    if (profileSaving || isOwner(uid)) return false;
    const [snap, mod] = await Promise.all([get(ref(db, "publicProfiles/" + uid)), get(ref(db, "moderators/" + uid))]);
    if (mod.val() === true) return false;
    const old = Date.now() - new Date(user.metadata.creationTime).getTime() > GUEST_DAYS * 86400000;
    if (snap.exists() ? !isAway(snap.val()) : !old) return false;
    await wipeSelf(uid);
    try { await user.delete(); } catch (_) { await quiet(signOut(auth)); }
    setViewMode("auth");
    showMessage("حسابك اتمسح لأنك غبت أكتر من 3 أيام. تقدر تعمل حساب جديد.");
    return true;
  })().finally(() => setTimeout(() => delete expiryChecks[user.uid], 5000));
  return expiryChecks[user.uid];
}

// أي عضو بيدوس خروج: نمسح بياناته وحسابه (ما عدا الأدمن والمشرفين)
async function leaveAsGuest() {
  const user = currentUser, uid = user.uid;
  const staff = canModerate(uid);
  const sheet = await askLogout(staff);
  if (!sheet) return true;
  if (staff) { sheet.remove(); return false; }
  try {
    await wipeSelf(uid);
  } catch (err) {
    sheet.remove();
    alert("تعذر مسح البيانات، جرّب تاني: " + err.message);
    return true;
  }
  try { await user.delete(); } catch (_) { await quiet(signOut(auth)); }
  location.reload();
  return true;
}
// بيشتغل عند صاحب الموقع بس، مرة في اليوم: يمسح الغايبين (ما عدا الإدارة والمحظورين)
async function sweepGuests() {
  if (Date.now() - Number(localStorage.getItem("guestSweep") || 0) < 86400000) return;
  const [all, bans, mods] = await Promise.all([get(ref(db, "publicProfiles")), get(ref(db, "siteBans")), get(ref(db, "moderators"))]);
  const banned = bans.val() || {}, staff = mods.val() || {};
  const old = Object.entries(all.val() || {}).filter(([id, p]) =>
    isAway(p) && !banned[id] && !staff[id] && !isOwner(id));
  if (old.length) await quiet(removeContent(new Set(old.map(x => x[0]))));
  for (const [id] of old) {
    for (const path of ["wallet/", "publicProfiles/"]) await quiet(remove(ref(db, path + id)));
  }
  localStorage.setItem("guestSweep", String(Date.now()));
}
(function siteRules() {
  const name = $("name");
  if (!name) return;
  const box = document.createElement("div");
  box.dir = "rtl";
  box.style.cssText = "text-align:right;font-size:13px;line-height:1.9;margin:8px 0;padding:10px 14px;border-radius:12px;border:1px solid #f59e0b;background:rgba(245,158,11,.12)";
  box.innerHTML = "<b>📜 قوانين الموقع</b><br>١. الاسم لازم يكون اسم شخص.<br>٢. اللي يغيب 3 أيام حسابه وكل بياناته هتتمسح.<br>٣. تسجيل الخروج بيمسح حسابك وبياناتك.";
  name.insertAdjacentElement("beforebegin", box);
})();
setTimeout(() => { if (currentUser && isOwner(currentUser.uid)) quiet(sweepGuests()); }, 20000);
