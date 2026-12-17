import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential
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
  onDisconnect,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBd-4B6V-fo9ANff3yQygJbpoHoVsnkndA",
  authDomain: "aljoker-120d2.firebaseapp.com",
  databaseURL: "https://aljoker-120d2-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "aljoker-120d2",
  storageBucket: "aljoker-120d2.firebasestorage.app",
  messagingSenderId: "322911105440",
  appId: "1:322911105440:web:282756b26ba0fc684eb4c5",
  measurementId: "G-R99G696P7M"
};

const app = initializeApp(firebaseConfig);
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
  "lvaVSWtvi7Sde1zunqIEoKgo0s52",
  "HttZeRrp3AgIvIjP6u5vfDEmjQw2"
];
const ONLINE_TIMEOUT_MS = 180000;
const PRIMARY_OWNER = OWNER_UIDS[0];

let stopOnlineUsers = null;
let privateOpenToken = 0;
let activityInterval = null;
let refreshUiInterval = null;

let latestUsersMap = {};
let latestPrivateChatsMap = {};
const memoryPublicMessages = [];
const memoryPrivateMessagesByChat = new Map();
const filteredChatIds = new Set();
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

let rawPrivLockMe = false, rawPrivLockOther = false, allowPrivMe = false, allowPrivOther = false;
let rawMediaLockMe = false, rawMediaLockOther = false, allowMediaMe = false, allowMediaOther = false;
let denyPrivMe = false, denyPrivOther = false, denyMediaMe = false, denyMediaOther = false;
let stopAllowWatchers = [];
function recomputeLocks() {
  isPrivateLockedByMe = (rawPrivLockMe && !allowPrivMe) || denyPrivMe;
  isPrivateLockedByOther = (rawPrivLockOther && !allowPrivOther) || denyPrivOther;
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
  return Boolean(uid && moderatorsMap && moderatorsMap[uid] === true);
}

function canModerate(uid) {
  return isOwner(uid) || isModerator(uid);
}

function getUserRoleBadge(uid) {
  if (isOwner(uid)) return " 👑 (أدمن)";
  if (isModerator(uid)) return " 🛡️ (مشرف)";
  return "";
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
        isPrivateBlockedByMe = Boolean(snap.val());
        updatePrivateAccessUi();
      }
    );

    stopPrivateBlockByOther = onValue(
      ref(db, "privateBlocks/" + otherUid + "/" + myUid),
      snap => {
        isPrivateBlockedByOther = Boolean(snap.val());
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
  if (window.__jokerFriendsBlock && await window.__jokerFriendsBlock(myUid, otherUid)) return false;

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

  isPrivateBlockedByMe = Boolean(bMe.exists() && bMe.val());
  isPrivateBlockedByOther = Boolean(bOther.exists() && bOther.val());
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
  const ts = normalizeTimestamp(profile.lastSeen);
  if (!ts) return true;
  return (Date.now() - ts) <= ONLINE_TIMEOUT_MS;
}

function hasRealMessageContent(msg) {
  if (!msg || typeof msg !== "object") return false;
  const hasText = typeof msg.text === "string" && msg.text.trim().length > 0;
  const hasImage = msg.type === "image" && Boolean(msg.imageData);
  const hasAudio = msg.type === "audio" && Boolean(msg.audioData);
  return hasText || hasImage || hasAudio;
}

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
      width: auto !important;
      height: auto !important;
      max-width: 100vw !important;
      max-height: 100dvh !important;
      object-fit: contain !important;
      margin: 0 !important;
      transform: none !important;
    }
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

function getPrivateMessageReadStatus() {
  return false;
}

function createTicksElement(isRead) {
  const ticksEl = document.createElement("span");
  ticksEl.className = "message-ticks" + (isRead ? " read" : "");
  ticksEl.textContent = "✓✓";
  ticksEl.setAttribute("aria-label", isRead ? "مقروءة" : "مرسلة");
  return ticksEl;
}

function refreshPrivateMessageTicks() {}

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

function removeMemoryMessage(scope, messageId, chatId = null) {
  if (scope === "private") {
    const list = memoryPrivateMessagesByChat.get(chatId || currentPrivateChat);
    if (list) {
      const idx = list.findIndex(item => item.id === messageId);
      if (idx !== -1) list.splice(idx, 1);
    }
  } else {
    const idx = memoryPublicMessages.findIndex(item => item.id === messageId);
    if (idx !== -1) memoryPublicMessages.splice(idx, 1);
  }
}

async function removeUserFromPrivateListIfEmpty(chatId, otherUid, myUid) {
  if (!chatId || !myUid) return;

  memoryPrivateMessagesByChat.delete(chatId);
  if (otherUid) {
    delete unreadCountBySender[otherUid];
  }
  if (latestPrivateChatsMap[chatId]) {
    delete latestPrivateChatsMap[chatId];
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
      border-radius:12px; padding:6px; min-width:170px; display:none; box-shadow:0 8px 24px rgba(0,0,0,.45); }
    #msgMenu button { display:block; width:100%; padding:10px 12px; background:none; border:0;
      color:#fff; text-align:right; font-size:15px; font-family:inherit; border-radius:8px; }
    #msgMenu button:active { background:#243061; }
    #msgMenu button.danger { color:#ff8a8a; }
  `;
  document.head.appendChild(st);
})();

const msgMenuEl = document.createElement("div");
msgMenuEl.id = "msgMenu";
document.body.appendChild(msgMenuEl);
function hideMsgMenu() { msgMenuEl.style.display = "none"; }
document.addEventListener("click", e => { if (!msgMenuEl.contains(e.target)) hideMsgMenu(); });
document.addEventListener("touchstart", e => { if (!msgMenuEl.contains(e.target)) hideMsgMenu(); }, { passive: true });

async function isMutedNow(uid) {
  try {
    const snap = await get(ref(db, "mutes/" + uid));
    const until = Number(snap.val() || 0);
    return until > Date.now() ? until : 0;
  } catch (_) { return 0; }
}

async function deleteMessageById(scope, messageId) {
  removeMemoryMessage(scope, messageId, currentPrivateChat);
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

  if (!mine) {
    items.push(["🚩 بلاغ", async () => {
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

  if (mine || (staff && !isPrivate)) {
    items.push(["🗑 مسح", async () => {
      if (!confirm("مسح الرسالة؟")) return;
      try { await deleteMessageById(scope, messageId); }
      catch (err) { alert("❌ تعذر المسح: " + err.message); }
    }, "danger"]);
  }

  if (staff && !isPrivate) {
    items.push(["📌 تثبيت", () => {
      alert("✅ تم تثبيت الرسالة محلياً في هذه الجلسة.");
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
      items.push(["⛔ حظر", async () => {
        if (!confirm("حظر " + (data.name || "العضو") + " من الموقع؟")) return;
        const reason = prompt("السبب (اختياري):", "") || "";
        try { await banUserFromSite(data.uid, reason); alert("✅ تم الحظر."); }
        catch (err) { alert("❌ تعذر الحظر: " + err.message); }
      }, "danger"]);
    }
  }

  msgMenuEl.innerHTML = "";
  items.forEach(([label, fn, cls]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    if (cls) b.className = cls;
    b.onclick = () => { hideMsgMenu(); fn(); };
    msgMenuEl.appendChild(b);
  });
  msgMenuEl.style.display = "block";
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
