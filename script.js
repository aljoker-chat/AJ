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
  onChildRemoved,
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

function reportRuntimeError(msg) {

  function showRuntimeError(msg) {
  const target = $("message") || $("chatNotice");
  if (target) target.textContent = msg;
}

window.addEventListener("error", event => {
  showRuntimeError("خطأ في الكود: " + event.message + " (سطر " + (event.lineno || 0) + ")");
});

window.addEventListener("unhandledrejection", event => {
  const reason = event.reason && event.reason.message ? event.reason.message : String(event.reason || "خطأ غير متوقع");
  showRuntimeError("خطأ غير متوقع: " + reason);
});
  const target = $("message") || $("chatNotice");
  if (target) {
    target.textContent = msg;
  }
}

window.addEventListener("error", event => {
  const fileName = event.filename ? event.filename.split("/").pop() : "script.js";
  reportRuntimeError(`خطأ في الكود: ${event.message} (${fileName}:${event.lineno || 0})`);
});

window.addEventListener("unhandledrejection", event => {
  const reason = event.reason && event.reason.message
    ? event.reason.message
    : String(event.reason || "خطأ غير متوقع");
  reportRuntimeError("خطأ غير متوقع: " + reason);
});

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

const OWNER_UID = "6wTRSXCRNRZ5JgX9n9MpxF7v2fP2";
const ONLINE_TIMEOUT_MS = 120000;

let stopMessages = null;
let stopOnlineUsers = null;
let stopPrivateChats = null;
let stopPrivateMessages = null;
let stopOtherReadWatcher = null;
let stopUnreadWatchers = [];
let stopLastMessageWatchers = [];
let activityInterval = null;
let refreshUiInterval = null;

let latestUsersMap = {};
let latestPrivateChatsMap = {};
let lastMessageByChatId = {};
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

let moderatorsMap = {};
let siteBansMap = {};
let stopModeratorsWatcher = null;
let stopSiteBansWatcher = null;
let stopCurrentUserBanWatcher = null;
let stopReportsWatcher = null;

const SOUND_PREF_KEY = "aljoker_private_sound_muted";
let isPrivateSoundMuted = safeGetStorage(SOUND_PREF_KEY) === "true";
let jokerAudioCtx = null;
let lastNotificationSoundAt = 0;

function isOwner(uid) {
  return Boolean(uid && OWNER_UID && uid === OWNER_UID);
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
        <strong>ضد: ${(item && item.reportedName) || "مستخدم"}</strong>
        <span style="font-size:0.75rem; color:var(--wa-muted);">${timeStr}</span>
      </div>
      <div style="color:var(--wa-muted); font-size:0.78rem; margin-bottom:4px;">
        المُبلّغ: ${(item && item.reporterName) || "مستخدم"}
      </div>
      <div style="margin-bottom:8px; color:var(--wa-text);">السبب: ${(item && item.reason) || "-"}</div>
      <button type="button" data-del-report="${reportId}" style="
        background: rgba(239, 68, 68, 0.18);
        color: #FCA5A5;
        border: 1px solid rgba(239, 68, 68, 0.35);
        padding: 5px 10px;
        font-size: 0.78rem;
        border-radius: 7px;
        cursor: pointer;
      ">حذف البلاغ</button>
    `;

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
          await signOut(auth);
        } catch (_) {}
        setViewMode("auth");
      }
    });
  }
}

async function grantModeratorRole(targetUid) {
  if (!currentUser || !isOwner(currentUser.uid)) {
    setModStatus("الأدمن فقط يمكنه تعيين المشرفين.");
    return;
  }
  const cleanUid = (targetUid || "").trim();
  if (!cleanUid || cleanUid === OWNER_UID) {
    setModStatus("أدخل UID صحيح لعضو غير الأدمن.");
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
  const cleanUid = (targetUid || "").trim();
  if (!cleanUid) {
    setModStatus("أدخل UID صحيح.");
    return;
  }

  await remove(ref(db, "moderators/" + cleanUid));
  setModStatus("تم سحب صلاحية الإشراف.");
}

async function banUserFromSite(targetUid, reason) {
  if (!currentUser || !canModerate(currentUser.uid)) {
    setModStatus("ليس لديك صلاحية الحظر.");
    return;
  }
  const cleanUid = (targetUid || "").trim();
  if (!cleanUid) {
    setModStatus("أدخل UID صحيح للعضو.");
    return;
  }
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
