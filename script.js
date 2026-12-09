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
  serverTimestamp,
  query,
  limitToLast,
  increment,
  orderByKey,
  endBefore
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
  "AG5UvSwpqhZC9x9ncbRKOfp0qFu2",
  "6wTRSXCRNRZ5JgX9n9MpxF7v2fP2"
];
const ONLINE_TIMEOUT_MS = 120000;

let stopMessages = null;
let stopOnlineUsers = null;
let stopPrivateChats = null;
let stopPrivateMessages = null;
let stopOtherReadWatcher = null;
let stopPrivateStatusWatcher = null;
let privateOldestMessageKey = null;
let privateOlderMessagesButton = null;
let privateOlderMessagesLoading = false;
let stopUnreadWatchers = [];
let stopLastMessageWatchers = [];
let activityInterval = null;
let refreshUiInterval = null;
let stopConnectionWatcher = null;
let stopPeerPresenceWatcher = null;
let localFirebaseConnected = true;
let localBrowserOnline = typeof navigator === "undefined" ? true : navigator.onLine;
let peerIsOnline = null;
let connectionBanner = null;

let latestUsersMap = {};
let latestPrivateChatsMap = {};
let lastMessageByChatId = {};
let unreadCountBySender = {};
let privateTabBaseText = $("privateTab") ? $("privateTab").textContent.trim().replace(/\s*\(\d+\)\s*$/, "") : "الخاص";
if (!privateTabBaseText) privateTabBaseText = "الخاص";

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
let stopChatPrivateLockByMe = null;
let stopChatPrivateLockByOther = null;
let stopChatMediaLockByMe = null;
let stopChatMediaLockByOther = null;
let isChatPrivateLockedByMe = false;
let isChatPrivateLockedByOther = false;
let isChatMediaLockedByMe = false;
let isChatMediaLockedByOther = false;
let isChatPrivateAllowedByMe = false;
let isChatPrivateAllowedByOther = false;
let isChatMediaAllowedByMe = false;
let isChatMediaAllowedByOther = false;
let stopChatPrivateAllowByMe = null, stopChatPrivateAllowByOther = null;
let stopChatMediaAllowByMe = null, stopChatMediaAllowByOther = null;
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
          await signOut(auth);
        } catch (_) {}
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
  if (typeof stopChatPrivateLockByMe === "function") stopChatPrivateLockByMe();
  if (typeof stopChatPrivateLockByOther === "function") stopChatPrivateLockByOther();
  if (typeof stopChatMediaLockByMe === "function") stopChatMediaLockByMe();
  if (typeof stopChatMediaLockByOther === "function") stopChatMediaLockByOther();
  if (typeof stopChatPrivateAllowByMe === "function") stopChatPrivateAllowByMe();
  if (typeof stopChatPrivateAllowByOther === "function") stopChatPrivateAllowByOther();
  if (typeof stopChatMediaAllowByMe === "function") stopChatMediaAllowByMe();
  if (typeof stopChatMediaAllowByOther === "function") stopChatMediaAllowByOther();
  stopMediaLockByMe = null;
  stopMediaLockByOther = null;
  stopChatPrivateLockByMe = null;
  stopChatPrivateLockByOther = null;
  stopChatMediaLockByMe = null;
  stopChatMediaLockByOther = null;
  stopChatPrivateAllowByMe = stopChatPrivateAllowByOther = null;
  stopChatMediaAllowByMe = stopChatMediaAllowByOther = null;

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
    lockBtn.disabled = !currentUser;
    lockBtn.textContent = isChatPrivateAllowedByMe ? "🔒 قفل الخاص لهذا الشخص" : "🔓 فتح الخاص لهذا الشخص";
  }

  if (mediaBtn) {
    mediaBtn.disabled = !currentUser;
    mediaBtn.textContent = isChatMediaAllowedByMe ? "🔒 قفل الوسائط لهذا الشخص" : "🖼️ فتح الوسائط لهذا الشخص";
  }

  let reason = "";
  if (isPrivateBlockedByMe) {
    reason = "لقد قمت بحظر هذا المستخدم في الخاص.";
  } else if (isPrivateBlockedByOther) {
    reason = "تم حظرك من مراسلة هذا المستخدم في الخاص.";
  } else if (isPrivateLockedByMe && !isChatPrivateAllowedByMe) {
    reason = "أنت قافل الخاص على الكل. افتح الخاص لهذا الشخص من القائمة ⋮.";
  } else if (isPrivateLockedByOther && !isChatPrivateAllowedByOther) {
    reason = "هذا المستخدم قافل الخاص على الكل.";
  } else if (isChatPrivateLockedByMe || isChatPrivateLockedByOther) {
    reason = "الخاص مقفول في هذه المحادثة.";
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
    const mediaLocked = (isMediaLockedByMe && !isChatMediaAllowedByMe) || (isMediaLockedByOther && !isChatMediaAllowedByOther) || isChatMediaLockedByMe || isChatMediaLockedByOther;
    imgBtn.disabled = isLockedOrBlocked || mediaLocked || sendingPrivateImage;
    imgBtn.title = mediaLocked ? "الوسائط مقفولة في هذه المحادثة أو من الإعدادات" : "";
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
  isChatPrivateLockedByMe = false;
  isChatPrivateLockedByOther = false;
  isChatMediaLockedByMe = false;
  isChatMediaLockedByOther = false;
  isChatPrivateAllowedByMe = isChatPrivateAllowedByOther = false;
  isChatMediaAllowedByMe = isChatMediaAllowedByOther = false;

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

    stopMediaLockByOther = onValue(
      ref(db, "mediaLock/" + otherUid),
      snap => {
        isMediaLockedByOther = Boolean(snap.val());
        updatePrivateAccessUi();
      }
    );

    stopPrivateLockByOther = onValue(
      ref(db, "privateLock/" + otherUid),
      snap => {
        isPrivateLockedByOther = Boolean(snap.val());
        updatePrivateAccessUi();
      }
    );
  }

  stopMediaLockByMe = onValue(
    ref(db, "mediaLock/" + myUid),
    snap => {
      isMediaLockedByMe = Boolean(snap.val());
      updatePrivateAccessUi();
    }
  );

  stopPrivateLockByMe = onValue(
    ref(db, "privateLock/" + myUid),
    snap => {
      isPrivateLockedByMe = Boolean(snap.val());
      updatePrivateAccessUi();
    }
  );

  if (otherUid) {
    const chatId = getChatId(myUid, otherUid);
    stopChatPrivateLockByMe = onValue(
      ref(db, "privateChatLocks/" + chatId + "/" + myUid + "/private"),
      snap => { isChatPrivateLockedByMe = Boolean(snap.val()); updatePrivateAccessUi(); }
    );
    stopChatPrivateLockByOther = onValue(
      ref(db, "privateChatLocks/" + chatId + "/" + otherUid + "/private"),
      snap => { isChatPrivateLockedByOther = Boolean(snap.val()); updatePrivateAccessUi(); }
    );
    stopChatMediaLockByMe = onValue(
      ref(db, "privateChatLocks/" + chatId + "/" + myUid + "/media"),
      snap => { isChatMediaLockedByMe = Boolean(snap.val()); updatePrivateAccessUi(); }
    );
    stopChatMediaLockByOther = onValue(
      ref(db, "privateChatLocks/" + chatId + "/" + otherUid + "/media"),
      snap => { isChatMediaLockedByOther = Boolean(snap.val()); updatePrivateAccessUi(); }
    );
    stopChatPrivateAllowByMe = onValue(ref(db, "privateChatLocks/" + chatId + "/" + myUid + "/allowPrivate"), snap => { isChatPrivateAllowedByMe = snap.val() === true; updatePrivateAccessUi(); });
    stopChatPrivateAllowByOther = onValue(ref(db, "privateChatLocks/" + chatId + "/" + otherUid + "/allowPrivate"), snap => { isChatPrivateAllowedByOther = snap.val() === true; updatePrivateAccessUi(); });
    stopChatMediaAllowByMe = onValue(ref(db, "privateChatLocks/" + chatId + "/" + myUid + "/allowMedia"), snap => { isChatMediaAllowedByMe = snap.val() === true; updatePrivateAccessUi(); });
    stopChatMediaAllowByOther = onValue(ref(db, "privateChatLocks/" + chatId + "/" + otherUid + "/allowMedia"), snap => { isChatMediaAllowedByOther = snap.val() === true; updatePrivateAccessUi(); });
  }

  updatePrivateAccessUi();
}

async function canSendPrivateMessage(myUid, otherUid) {
  if (!myUid || !otherUid) return false;
  const chatId = getChatId(myUid, otherUid);
  const [bMe,bOther,lMe,lOther,chatLockMe,chatLockOther,allowMe,allowOther] = await Promise.all([
    get(ref(db,"privateBlocks/"+myUid+"/"+otherUid)), get(ref(db,"privateBlocks/"+otherUid+"/"+myUid)),
    get(ref(db,"privateLock/"+myUid)), get(ref(db,"privateLock/"+otherUid)),
    get(ref(db,"privateChatLocks/"+chatId+"/"+myUid+"/private")), get(ref(db,"privateChatLocks/"+chatId+"/"+otherUid+"/private")),
    get(ref(db,"privateChatLocks/"+chatId+"/"+myUid+"/allowPrivate")), get(ref(db,"privateChatLocks/"+chatId+"/"+otherUid+"/allowPrivate"))
  ]);
  isPrivateBlockedByMe=Boolean(bMe.val()); isPrivateBlockedByOther=Boolean(bOther.val());
  isPrivateLockedByMe=Boolean(lMe.val()); isPrivateLockedByOther=Boolean(lOther.val());
  isChatPrivateLockedByMe=Boolean(chatLockMe.val()); isChatPrivateLockedByOther=Boolean(chatLockOther.val());
  isChatPrivateAllowedByMe=allowMe.val()===true; isChatPrivateAllowedByOther=allowOther.val()===true;
  updatePrivateAccessUi();
  return !(isPrivateBlockedByMe || isPrivateBlockedByOther || isChatPrivateLockedByMe || isChatPrivateLockedByOther ||
    (isPrivateLockedByMe && !isChatPrivateAllowedByMe) || (isPrivateLockedByOther && !isChatPrivateAllowedByOther));
}

async function canSendPrivateMedia(myUid, otherUid) {
  if (!(await canSendPrivateMessage(myUid, otherUid))) return false;
  const chatId=getChatId(myUid,otherUid);
  const [mMe,mOther,mChatMe,mChatOther,aMe,aOther]=await Promise.all([
    get(ref(db,"mediaLock/"+myUid)),get(ref(db,"mediaLock/"+otherUid)),
    get(ref(db,"privateChatLocks/"+chatId+"/"+myUid+"/media")),get(ref(db,"privateChatLocks/"+chatId+"/"+otherUid+"/media")),
    get(ref(db,"privateChatLocks/"+chatId+"/"+myUid+"/allowMedia")),get(ref(db,"privateChatLocks/"+chatId+"/"+otherUid+"/allowMedia"))
  ]);
  isMediaLockedByMe=Boolean(mMe.val()); isMediaLockedByOther=Boolean(mOther.val());
  isChatMediaLockedByMe=Boolean(mChatMe.val()); isChatMediaLockedByOther=Boolean(mChatOther.val());
  isChatMediaAllowedByMe=aMe.val()===true; isChatMediaAllowedByOther=aOther.val()===true;
  updatePrivateAccessUi();
  if ((isMediaLockedByMe && !isChatMediaAllowedByMe) || (isMediaLockedByOther && !isChatMediaAllowedByOther) || isChatMediaLockedByMe || isChatMediaLockedByOther) {
    showPrivateStatus("الوسائط مقفولة. افتحها لهذا الشخص بشكل مستقل من القائمة ⋮"); return false;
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
    b.onclick = toggleChatMessageLock;
    menu.appendChild(b);
  }
  if (!$("lockMediaBtn")) {
    const b = document.createElement("button");
    b.id = "lockMediaBtn";
    b.type = "button";
    b.onclick = toggleChatMediaLock;
    menu.appendChild(b);
  }
}

async function toggleChatMessageLock() {
  if (!currentUser || !currentPrivateChat || !currentPrivateOtherUid) return;
  try {
    const lockRef = ref(db, "privateChatLocks/" + currentPrivateChat + "/" + currentUser.uid + "/allowPrivate");
    await set(lockRef, !isChatPrivateAllowedByMe);
    if ($("privateMenu")) $("privateMenu").hidden = true;
    showPrivateStatus(!isChatPrivateAllowedByMe ? "تم فتح الخاص لهذا الشخص فقط." : "تم إغلاق استثناء الخاص لهذا الشخص.");
  } catch (error) {
    showPrivateStatus("تعذر تحديث قفل الرسائل: " + error.message);
  }
}

async function toggleChatMediaLock() {
  if (!currentUser || !currentPrivateChat || !currentPrivateOtherUid) return;
  try {
    const lockRef = ref(db, "privateChatLocks/" + currentPrivateChat + "/" + currentUser.uid + "/allowMedia");
    await set(lockRef, !isChatMediaAllowedByMe);
    if ($("privateMenu")) $("privateMenu").hidden = true;
    showPrivateStatus(!isChatMediaAllowedByMe ? "تم فتح الوسائط لهذا الشخص فقط." : "تم إغلاق استثناء الوسائط لهذا الشخص.");
  } catch (error) {
    showPrivateStatus("تعذر تحديث قفل الوسائط: " + error.message);
  }
}

async function toggleMessageLock() {
  if (!currentUser) return;
  try {
    await set(ref(db, "privateLock/" + currentUser.uid), !isPrivateLockedByMe);
    if ($("privateMenu")) $("privateMenu").hidden = true;
  } catch (error) {
    showPrivateStatus("تعذر تحديث قفل الرسائل: " + error.message);
  }
}

async function toggleMediaLock() {
  if (!currentUser) return;
  try {
    await set(ref(db, "mediaLock/" + currentUser.uid), !isMediaLockedByMe);
    if ($("privateMenu")) $("privateMenu").hidden = true;
  } catch (error) {
    showPrivateStatus("تعذر تحديث قفل الوسائط: " + error.message);
  }
}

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
if ($("lockPrivateBtn")) $("lockPrivateBtn").onclick = toggleChatMessageLock;
if ($("lockMediaBtn")) $("lockMediaBtn").onclick = toggleChatMediaLock;

function updateSoundToggleUi() {
  const btn = $("toggleSoundBtn");
  if (!btn) return;
  btn.textContent = isPrivateSoundMuted ? "🔇 الصوت مكتوم" : "🔊 الصوت مفعل";
  btn.classList.toggle("muted", isPrivateSoundMuted);
}

function playSoftPrivateMessageSound() {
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
    gain.gain.linearRampToValueAtTime(0.06, startTime + 0.02);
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
    text: data.text || (data.type === "image" ? "📷 صورة" : "")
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
  return hasText || hasImage;
}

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
    msg.type === "image"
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

function getPrivateMessageReadStatus(msgTime, chatId, otherUid, messageData) {
  if (!otherUid) return false;
  const messageReadAt = Number(messageData && messageData.readAt || 0);
  const otherChatMeta = Number(
    latestPrivateChatsMap[chatId] && latestPrivateChatsMap[chatId].otherLastReadAt || 0
  );
  const normalizedMsgTime = Number(normalizeTimestamp(msgTime) || 0);
  return messageReadAt > 0 || (otherChatMeta > 0 && normalizedMsgTime > 0 && normalizedMsgTime <= otherChatMeta);
}

function createTicksElement(status) {
  const ticksEl = document.createElement("span");
  ticksEl.className = "message-ticks status-" + (status || "sent");
  ticksEl.textContent = status === "delivered" || status === "read" ? "✓✓" : "✓";
  ticksEl.setAttribute("aria-label", status === "read" ? "مقروءة" : status === "delivered" ? "تم التسليم" : "مرسلة");
  ticksEl.style.cssText = "display:inline-block;margin-inline-start:4px;font-size:12px;letter-spacing:-3px;color:" + (status === "read" ? "#53bdeb" : "#aebac1") + ";font-weight:700;";
  return ticksEl;
}

function refreshPrivateMessageTicks() {
  if (!currentPrivateChat || !currentPrivateOtherUid || !$("privateMessages")) return;
  const rows = $("privateMessages").querySelectorAll(".message-row.sent");
  rows.forEach(row => {
    const ticksEl = row.querySelector(".message-ticks");
    if (!ticksEl) return;
    const isRead = row.getAttribute("data-read") === "1" || getPrivateMessageReadStatus(
      row.getAttribute("data-msg-time"), currentPrivateChat, currentPrivateOtherUid
    );
    const isDelivered = row.getAttribute("data-delivered") === "1" || isRead;
    const status = isRead ? "read" : isDelivered ? "delivered" : "sent";
    ticksEl.className = "message-ticks status-" + status;
    ticksEl.textContent = status === "sent" ? "✓" : "✓✓";
    ticksEl.style.color = status === "read" ? "#53bdeb" : "#aebac1";
    ticksEl.setAttribute("aria-label", status === "read" ? "مقروءة" : status === "delivered" ? "تم التسليم" : "مرسلة");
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
    pressTimer = setTimeout(() => {
      triggerReply();
    }, 500);
  });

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
        triggerReply();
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

function buildMessageElement(messageId, data, scope) {
  const isSent = currentUser && data.uid === currentUser.uid;

  const row = document.createElement("div");
  row.className = "message-row " + (isSent ? "sent" : "received");
  if (messageId) {
    row.setAttribute("data-msg-id", messageId);
  }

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
  } else {
    const content = document.createElement("span");
    content.textContent = data.text || "";
    bubble.appendChild(content);
  }

  const metaEl = document.createElement("span");
  metaEl.className = "message-meta";
  metaEl.appendChild(createTimeElement(data.time));

  if (scope === "private" && isSent) {
    const isRead = Boolean(data.readAt) || getPrivateMessageReadStatus(data.time, currentPrivateChat, currentPrivateOtherUid, data);
    const isDelivered = Boolean(data.deliveredAt) || isRead;
    const status = isRead ? "read" : isDelivered ? "delivered" : "sent";
    metaEl.appendChild(createTicksElement(status));
    row.setAttribute("data-msg-time", String(normalizeTimestamp(data.time) || data.time || 0));
    row.setAttribute("data-delivered", isDelivered ? "1" : "0");
    row.setAttribute("data-read", isRead ? "1" : "0");
  }

  bubble.appendChild(metaEl);

  // منع مسح الرسالة الفردية نهائياً؛ مسح المحادثة كاملة متاح فقط
  attachReplyInteractions(bubble, row, swipeIcon, scope, messageId, data);

  row.append(swipeIcon, bubble);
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
    if (stopPrivateMessages) {
      stopPrivateMessages();
      stopPrivateMessages = null;
    }

    if (stopOtherReadWatcher) {
      stopOtherReadWatcher();
      stopOtherReadWatcher = null;
    }

    stopPrivateAccessWatchers();
    currentPrivateChat = null;
    currentPrivateOtherUid = null;
    currentPrivateOtherName = "";
    clearReply("private");
    showPrivateStatus("");
    updatePrivateAccessUi();
    showPage("private");
  };
}

function clearUnreadWatchers() {
  stopUnreadWatchers.forEach(unsub => {
    if (typeof unsub === "function") unsub();
  });
  stopUnreadWatchers = [];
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
  if (stopConnectionWatcher) { stopConnectionWatcher(); stopConnectionWatcher = null; }
  if (stopPeerPresenceWatcher) { stopPeerPresenceWatcher(); stopPeerPresenceWatcher = null; }
  peerIsOnline = null;
  if (stopMessages) stopMessages();
  if (stopOnlineUsers) stopOnlineUsers();
  if (stopPrivateChats) stopPrivateChats();
  if (stopPrivateMessages) stopPrivateMessages();
  if (stopOtherReadWatcher) stopOtherReadWatcher();
  if (stopPrivateStatusWatcher) stopPrivateStatusWatcher();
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
  stopPrivateStatusWatcher = null;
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

async function markPrivateChatAsRead(otherUid, chatId) {
  if (!currentUser || !otherUid) return;
  const resolvedChatId = chatId || getChatId(currentUser.uid, otherUid);
  const readAt = Date.now();
  unreadCountBySender[otherUid] = 0;
  if (!latestPrivateChatsMap[resolvedChatId]) latestPrivateChatsMap[resolvedChatId] = {};
  latestPrivateChatsMap[resolvedChatId].lastReadAt = readAt;
  latestPrivateChatsMap[resolvedChatId].unreadCount = 0;
  updatePrivateTabNotification();
  renderOnlineUsers(currentUser.uid);
  renderPrivateChatsList();
  try {
    await update(ref(db, "userChats/" + currentUser.uid + "/" + resolvedChatId), {
      lastReadAt: readAt,
      unreadCount: 0
    });
  } catch (_) {}
}

async function recordPrivateChatMessage(chatId, senderUid, recipientUid, senderName, recipientName, payload) {
  if (!chatId || !senderUid || !recipientUid || !payload) return;
  const time = Number(payload.time) || Date.now();
  const common = {
    updatedAt: time,
    lastMessageText: payload.type === "image"
      ? (payload.text && payload.text.trim() ? payload.text.trim() : "")
      : (payload.text || ""),
    lastMessageTime: time,
    lastMessageUid: senderUid,
    lastMessageType: payload.type || "text"
  };
  lastMessageByChatId[chatId] = {
    uid: senderUid,
    text: payload.text || "",
    type: payload.type || "text",
    imageData: payload.type === "image" ? true : undefined,
    time
  };
  await Promise.all([
    update(ref(db, "userChats/" + senderUid + "/" + chatId), {
      ...common, otherUid: recipientUid, otherName: recipientName || "عضو"
    }),
    update(ref(db, "userChats/" + recipientUid + "/" + chatId), {
      ...common, otherUid: senderUid, otherName: senderName || "عضو", unreadCount: increment(1)
    })
  ]);
}

function syncUnreadListeners(myUid, chatsMap) {
  clearUnreadWatchers();
  clearLastMessageWatchers();
  Object.entries(chatsMap || {}).forEach(([chatId, chatMeta]) => {
    const meta = chatMeta || {};
    const otherUid = meta.otherUid;
    if (!otherUid || otherUid === myUid) return;
    const hasCounter = meta.unreadCount !== undefined && meta.unreadCount !== null;
    unreadCountBySender[otherUid] = currentPrivateChat === chatId
      ? 0 : (hasCounter ? Math.max(0, Number(meta.unreadCount) || 0) : 0);
    if (meta.lastMessageTime) {
      lastMessageByChatId[chatId] = {
        uid: meta.lastMessageUid || "",
        text: meta.lastMessageText || "",
        type: meta.lastMessageType || "text",
        imageData: meta.lastMessageType === "image" ? true : undefined,
        time: Number(meta.lastMessageTime) || 0
      };
          if (meta.lastMessageTime) {
      lastMessageByChatId[chatId] = {
        uid: meta.lastMessageUid || "",
        text: meta.lastMessageText || "",
        type: meta.lastMessageType || "text",
        imageData: meta.lastMessageType === "image" ? true : undefined,
        time: Number(meta.lastMessageTime) || 0
      };
    } else {
      // للمحادثات القديمة فقط: قراءة آخر 100 رسالة كحد أقصى، وليس كامل السجل.
      const legacyRef = query(ref(db, "privateChats/" + chatId + "/messages"), orderByKey(), limitToLast(100));
      const unsub = onValue(legacyRef, snap => {
        let lastMsg = null;
        let unread = 0;
        const lastReadAt = Number(meta.lastReadAt || 0);
        snap.forEach(child => {
          const msg = child.val();
          if (!hasRealMessageContent(msg)) return;
          if (!lastMsg || Number(msg.time || 0) >= Number(lastMsg.time || 0)) lastMsg = msg;
          if (msg.uid !== myUid && Number(msg.time || 0) > lastReadAt) unread++;
        });
        if (lastMsg) lastMessageByChatId[chatId] = lastMsg;
        else delete lastMessageByChatId[chatId];
        if (currentPrivateChat !== chatId && !hasCounter) unreadCountBySender[otherUid] = unread;
        updatePrivateTabNotification();
        renderOnlineUsers(myUid);
        renderPrivateChatsList();
      });
      stopLastMessageWatchers.push(unsub);
    }

    }
    // للمحادثات القديمة فقط: قراءة آخر 100 رسالة كحد أقصى، وليس كامل السجل.
    const legacyRef = query(ref(db, "privateChats/" + chatId + "/messages"), orderByKey(), limitToLast(100));
    const unsub = onValue(legacyRef, snap => {
      let lastMsg = null;
      let unread = 0;
      const lastReadAt = Number(meta.lastReadAt || 0);
      snap.forEach(child => {
        const msg = child.val();
        if (!hasRealMessageContent(msg)) return;
        if (!lastMsg || Number(msg.time || 0) >= Number(lastMsg.time || 0)) lastMsg = msg;
        if (msg.uid !== myUid && Number(msg.time || 0) > lastReadAt) unread++;
      });
      if (lastMsg) lastMessageByChatId[chatId] = lastMsg;
      else delete lastMessageByChatId[chatId];
      if (currentPrivateChat !== chatId && !hasCounter) unreadCountBySender[otherUid] = unread;
      updatePrivateTabNotification();
      renderOnlineUsers(myUid);
      renderPrivateChatsList();
    });
    stopLastMessageWatchers.push(unsub);
  });
  updatePrivateTabNotification();
  renderOnlineUsers(myUid);
  renderPrivateChatsList();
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

    const snapshot = await get(ref(db, "publicProfiles/" + user.uid));
    currentName = (snapshot.exists() && snapshot.val().name) ? snapshot.val().name : "الأدمن";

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

  entries.sort(([, a], [, b]) => {
    const unreadA = a && a.otherUid ? (unreadCountBySender[a.otherUid] || 0) : 0;
    const unreadB = b && b.otherUid ? (unreadCountBySender[b.otherUid] || 0) : 0;
    if (unreadA > 0 && unreadB === 0) return -1;
    if (unreadB > 0 && unreadA === 0) return 1;
    return (Number(b && b.updatedAt) || 0) - (Number(a && a.updatedAt) || 0);
  });

  entries.forEach(([chatId, data]) => {
    const otherUid = data.otherUid;
    const otherProfile = otherUid ? latestUsersMap[otherUid] : null;
    const isOnline = isUserActuallyOnline(otherProfile);
    const lastSeenText = formatLastSeen(
      otherProfile && otherProfile.lastSeen,
      isOnline
    );

    const unreadCount = otherUid ? (unreadCountBySender[otherUid] || 0) : 0;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "private-chat-item";
    if (otherUid) button.setAttribute("data-user-id", otherUid);
    if (unreadCount > 0) button.classList.add("has-unread");

    const topRow = document.createElement("div");
    topRow.className = "private-chat-top";

    const labelSpan = document.createElement("span");
    labelSpan.textContent = "♠ " + (data.otherName || "عضو") + " • " + lastSeenText;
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
  });
}

function renderOnlineUsers(currentUid) {
  const container = $("onlineUsers");
  if (!container) return;

  const users = latestUsersMap || {};
  container.innerHTML = "";
  if ($("broadcastTargets")) $("broadcastTargets").innerHTML = "";

  if (currentPrivateOtherUid && $("privateChatStatus")) {
    const targetProfile = users[currentPrivateOtherUid];
    if (targetProfile) {
      $("privateChatStatus").textContent = formatLastSeen(
        targetProfile.lastSeen,
        isUserActuallyOnline(targetProfile)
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

    const displayName =
      isOwner(uid) ? "ALJOKER صاحب الموقع" : (data.name || "عضو");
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
      (isOwner(uid)
        ? "♠ ALJOKER"
        : data.name || "عضو") +
      getUserRoleBadge(uid) +
      (data.age ? " (" + data.age + " سنة)" : " (السن غير محدد)") +
      " • " +
      statusText +
      (uid === currentUid ? " (أنت)" : "");

    row.append(dot, username);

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

  if (stopPrivateMessages) {
    stopPrivateMessages();
    stopPrivateMessages = null;
  }
  if (stopOtherReadWatcher) { stopOtherReadWatcher(); stopOtherReadWatcher = null; }
  if (stopPrivateStatusWatcher) { stopPrivateStatusWatcher(); stopPrivateStatusWatcher = null; }

  const chatId = getChatId(currentUser.uid, otherUid);
  currentPrivateChat = chatId;
  currentPrivateOtherUid = otherUid;
  currentPrivateOtherName = otherName || "عضو";
  watchPrivatePeerConnection(otherUid);
  ensureConnectionBanner();
  renderConnectionBanner();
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
        isUserActuallyOnline(targetProfile)
      );
    }
  }

  showPage("privateChat");
  startPrivateAccessWatchers(currentUser.uid, otherUid);
  await markPrivateChatAsRead(otherUid, chatId);

  const msgsContainer = $("privateMessages");
  if (msgsContainer) msgsContainer.innerHTML = "";
  privateOldestMessageKey = null;
  privateOlderMessagesLoading = false;

  // تحميل الرسائل على دفعات: لا نحذف أي رسالة من قاعدة البيانات أو من سجل العرض.
  if (msgsContainer) {
    if (privateOlderMessagesButton) privateOlderMessagesButton.remove();
    privateOlderMessagesButton = document.createElement("button");
    privateOlderMessagesButton.type = "button";
    privateOlderMessagesButton.textContent = "تحميل الرسائل الأقدم";
    privateOlderMessagesButton.style.cssText = "display:block;margin:8px auto;padding:8px 14px;border-radius:18px;border:1px solid #52616b;background:#202c33;color:#fff;font-size:13px;cursor:pointer";
    privateOlderMessagesButton.onclick = async () => {
      if (privateOlderMessagesLoading || !privateOldestMessageKey || currentPrivateChat !== chatId) return;
      privateOlderMessagesLoading = true;
      privateOlderMessagesButton.disabled = true;
      privateOlderMessagesButton.textContent = "جاري تحميل الرسائل...";
      const oldHeight = msgsContainer.scrollHeight;
      const oldTop = msgsContainer.scrollTop;
      try {
        const olderRef = query(
          ref(db, "privateChats/" + chatId + "/messages"),
          orderByKey(),
          endBefore(privateOldestMessageKey),
          limitToLast(60)
        );
        const olderSnap = await get(olderRef);
        if (currentPrivateChat !== chatId) return;
        const fragment = document.createDocumentFragment();
        const olderRows = [];
        olderSnap.forEach(child => {
          const data = child.val();
          if (hasRealMessageContent(data)) olderRows.push({ key: child.key, data });
        });
        olderRows.forEach(item => {
          const row = buildMessageElement(item.key, item.data, "private");
          fragment.appendChild(row);
        });
        if (olderRows.length) {
          msgsContainer.insertBefore(fragment, msgsContainer.firstChild);
          privateOldestMessageKey = olderRows[0].key;
          requestAnimationFrame(() => {
            msgsContainer.scrollTop = oldTop + (msgsContainer.scrollHeight - oldHeight);
          });
        }
        if (olderRows.length < 60) {
          privateOlderMessagesButton.textContent = "دي أقدم الرسائل الموجودة";
          privateOlderMessagesButton.disabled = true;
        } else {
          privateOlderMessagesButton.textContent = "تحميل الرسائل الأقدم";
          privateOlderMessagesButton.disabled = false;
        }
      } catch (err) {
        privateOlderMessagesButton.textContent = "تعذر التحميل - اضغط للمحاولة تاني";
        privateOlderMessagesButton.disabled = false;
      } finally {
        privateOlderMessagesLoading = false;
      }
    };
    msgsContainer.parentNode.insertBefore(privateOlderMessagesButton, msgsContainer);
  }

  const msgsRef = query(ref(db, "privateChats/" + chatId + "/messages"), orderByKey(), limitToLast(60));
  const seenPrivate = new Set();
  stopPrivateMessages = onChildAdded(msgsRef, snap => {
    if (currentPrivateChat !== chatId) return;
    const data = snap.val();
    if (!hasRealMessageContent(data) || !msgsContainer) return;

    if (seenPrivate.has(snap.key)) return;
    seenPrivate.add(snap.key);
    if (!privateOldestMessageKey) privateOldestMessageKey = snap.key;

    const row = buildMessageElement(snap.key, data, "private");
    msgsContainer.appendChild(row);
    scrollToBottomSoon(msgsContainer);

    if (data.uid !== currentUser.uid) {
      if (!data.deliveredAt) update(ref(db, "privateChats/" + chatId + "/messages/" + snap.key), { deliveredAt: Date.now() }).catch(() => {});
      markPrivateChatAsRead(otherUid, chatId);
    }
  });

  // متابعة حالات القراءة والتسليم لآخر الرسائل فقط لتجنب قراءة سجل ضخم بالكامل.
  stopPrivateStatusWatcher = onValue(query(
    ref(db, "privateChats/" + chatId + "/messages"), orderByKey(), limitToLast(150)
  ), snap => {
    const container = $("privateMessages");
    if (!container) return;
    snap.forEach(child => {
      const msg = child.val() || {};
      if (msg.uid !== currentUser.uid) return;
      const row = container.querySelector('.message-row[data-msg-id="' + child.key + '"]');
      if (!row) return;
      row.setAttribute("data-delivered", msg.deliveredAt ? "1" : "0");
      row.setAttribute("data-read", msg.readAt ? "1" : "0");
    });
    refreshPrivateMessageTicks();
  });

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
  if (isSpam(text)) {
    showChatNotice("استنى شوية قبل ما تبعت تاني.");
    return;
  }

  sendingPublicMessage = true;
  try {
    const payload = {
      uid: currentUser.uid,
      name: currentName || "عضو",
      text,
      time: Date.now()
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
  const input = $("privateMessageInput");
  const text = input ? input.value.trim() : "";
  if (!text) return;

  const allowed = await canSendPrivateMessage(currentUser.uid, currentPrivateOtherUid);
  if (!allowed) return;
  if (isSpam(text)) {
    showPrivateStatus("استنى شوية قبل ما تبعت تاني.");
    return;
  }

  const chatId = currentPrivateChat;
  const otherUid = currentPrivateOtherUid;
  const otherProfile = latestUsersMap[otherUid] || {};
  const otherName = otherProfile.name || currentPrivateOtherName || "عضو";

  try {
    const payload = {
      uid: currentUser.uid,
      name: currentName || "عضو",
      text,
      time: Date.now()
    };
    if (privateReplyTo) {
      payload.replyTo = privateReplyTo;
    }

    await push(ref(db, "privateChats/" + chatId + "/messages"), payload);
    await recordPrivateChatMessage(chatId, currentUser.uid, otherUid, currentName || "عضو", otherName, payload);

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

    sendingPrivateImage = true;
    updatePrivateAccessUi();
    try {
      const imageData = await compressImageToBase64(file);
      const caption = $("privateMessageInput") ? $("privateMessageInput").value.trim() : "";
      const payload = {
        uid: currentUser.uid,
        name: currentName || "عضو",
        type: "image",
        imageData,
        text: caption,
        time: Date.now()
      };
      if (privateReplyTo) {
        payload.replyTo = privateReplyTo;
      }

      await push(ref(db, "privateChats/" + currentPrivateChat + "/messages"), payload);
      await recordPrivateChatMessage(
        currentPrivateChat, currentUser.uid, currentPrivateOtherUid, currentName || "عضو",
        (latestUsersMap[currentPrivateOtherUid] && latestUsersMap[currentPrivateOtherUid].name) || currentPrivateOtherName || "عضو", payload
      );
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
        const broadcastPayload = { uid: currentUser.uid, name: currentName || "عضو", text, time: Date.now() };
        await push(ref(db, "privateChats/" + chatId + "/messages"), broadcastPayload);
        await recordPrivateChatMessage(chatId, currentUser.uid, targetUid, currentName || "عضو", targetName, broadcastPayload);
      }
      if ($("broadcastInput")) $("broadcastInput").value = "";
      setBroadcastStatus(`تم إرسال الرسالة إلى ${targets.length} عضو.`);
    } catch (err) {
      setBroadcastStatus("تعذر الإرسال الجماعي: " + err.message);
    }
  };
}

if ($("deleteCurrentPrivateBtn")) {
  $("deleteCurrentPrivateBtn").onclick = async () => {
    if (!currentUser || !currentPrivateChat) return;
    if (!confirm("هل تريد مسح هذه المحادثة الخاصة بالكامل؟")) return;
    try {
      await remove(ref(db, "privateChats/" + currentPrivateChat + "/messages"));
      await removeUserFromPrivateListIfEmpty(currentPrivateChat, currentPrivateOtherUid, currentUser.uid);
      if ($("privateMenu")) $("privateMenu").hidden = true;
      if ($("backToPrivateBtn")) {
        $("backToPrivateBtn").click();
      } else {
        showPage("private");
      }
    } catch (err) {
      showPrivateStatus("تعذر مسح المحادثة: " + err.message);
    }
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

function ensureConnectionBanner() {
  const messages = $("privateMessages");
  if (!messages) return null;
  if (connectionBanner && connectionBanner.isConnected) return connectionBanner;

  connectionBanner = document.getElementById("jokerConnectionBanner");
  if (!connectionBanner) {
    connectionBanner = document.createElement("div");
    connectionBanner.id = "jokerConnectionBanner";
    connectionBanner.setAttribute("role", "status");
    connectionBanner.setAttribute("aria-live", "polite");
    connectionBanner.style.cssText = "display:none;margin:8px 10px;padding:10px 12px;border-radius:10px;font-size:13px;line-height:1.6;background:#3a2c12;color:#ffe0a3;border:1px solid #8a6727;white-space:pre-line;";
    messages.parentNode.insertBefore(connectionBanner, messages);
  }
  return connectionBanner;
}

function renderConnectionBanner() {
  const banner = ensureConnectionBanner();
  if (!banner) return;
  const lines = [];

  if (!localBrowserOnline) {
    lines.push("⚠️ الإنترنت عندك مفصول. جاري انتظار رجوع الشبكة...");
  } else if (!localFirebaseConnected) {
    lines.push("⚠️ الاتصال بالسيرفر ضعيف أو منقطع. جاري إعادة الاتصال...");
  }

  if (currentPrivateOtherUid && peerIsOnline === false) {
    lines.push("🔴 " + (currentPrivateOtherName || "الطرف الآخر") + " غير متصل حاليًا.");
  }

  if (lines.length) {
    banner.textContent = lines.join("\n");
    banner.style.display = "block";
  } else {
    banner.textContent = "";
    banner.style.display = "none";
  }
}

function startConnectionMonitor(uid) {
  if (stopConnectionWatcher) stopConnectionWatcher();

  localBrowserOnline = typeof navigator === "undefined" ? true : navigator.onLine;
  stopConnectionWatcher = onValue(ref(db, ".info/connected"), async snap => {
    localFirebaseConnected = snap.val() === true;
    renderConnectionBanner();

    if (localFirebaseConnected && uid && currentUser && currentUser.uid === uid) {
      const presenceRef = ref(db, "publicProfiles/" + uid);
      try {
        await onDisconnect(presenceRef).update({
          online: false,
          lastSeen: serverTimestamp()
        });
        await update(presenceRef, {
          online: true,
          lastSeen: serverTimestamp()
        });
      } catch (_) {}
    }
  });
}

function watchPrivatePeerConnection(otherUid) {
  if (stopPeerPresenceWatcher) {
    stopPeerPresenceWatcher();
    stopPeerPresenceWatcher = null;
  }
  peerIsOnline = null;
  if (!otherUid) {
    renderConnectionBanner();
    return;
  }
  stopPeerPresenceWatcher = onValue(ref(db, "publicProfiles/" + otherUid), snap => {
    const profile = snap.val() || {};
    peerIsOnline = isUserActuallyOnline(profile);
    renderConnectionBanner();
  });
}

if (!window.__jokerConnectionEventsBound) {
  window.__jokerConnectionEventsBound = true;
  window.addEventListener("offline", () => {
    localBrowserOnline = false;
    renderConnectionBanner();
  });
  window.addEventListener("online", () => {
    localBrowserOnline = true;
    renderConnectionBanner();
  });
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

  startConnectionMonitor(user.uid);

  if (activityInterval) clearInterval(activityInterval);
  activityInterval = setInterval(() => touchActivity(user.uid), 45000);

  if (refreshUiInterval) clearInterval(refreshUiInterval);
  refreshUiInterval = setInterval(() => {
    renderOnlineUsers(user.uid);
  }, 30000);

  stopOnlineUsers = onValue(ref(db, "publicProfiles"), snap => {
    latestUsersMap = snap.val() || {};
    renderOnlineUsers(user.uid);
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
  stopMessages = onChildAdded(query(publicRef, limitToLast(80)), snap => {
    const data = snap.val();
    if (!hasRealMessageContent(data) || !publicContainer) return;
    if (seenPublic.has(snap.key)) return;
    seenPublic.add(snap.key);
    const row = buildMessageElement(snap.key, data, "public");
    publicContainer.appendChild(row);
    while (publicContainer.children.length > 150) publicContainer.removeChild(publicContainer.firstChild);
    scrollToBottomSoon(publicContainer);
  });

  onChildRemoved(publicRef, snap => {
    if (!publicContainer) return;
    const row = publicContainer.querySelector(`.message-row[data-msg-id="${CSS.escape(snap.key)}"]`);
    if (row) row.remove();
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
    await push(ref(db, "reports"), {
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
window.__jokerCtx = () => ({
  currentUser, currentName, currentPrivateChat, currentPrivateOtherUid,
  currentPrivateOtherName, latestUsersMap, moderatorsMap, ownerUids: OWNER_UIDS,
  privateReplyTo, canSendPrivateMessage, canSendPrivateMedia, showPrivateStatus, clearReply, getChatId, recordPrivateChatMessage, toggleMessageLock, toggleMediaLock, isPrivateLockedByMe, isMediaLockedByMe
});
