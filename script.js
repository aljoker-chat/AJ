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

// ضع هنا الـ UID الخاص بحسابك الحالي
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
  });

  setModStatus("تم حظر العضو من الموقع بنجاح.");
}

async function unbanUserFromSite(targetUid) {
  if (!currentUser || !canModerate(currentUser.uid)) {
    setModStatus("ليس لديك صلاحية فك الحظر.");
    return;
  }
  const cleanUid = (targetUid || "").trim();
  if (!cleanUid) {
    setModStatus("أدخل UID صحيح.");
    return;
  }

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

  stopPrivateBlockByMe = null;
  stopPrivateBlockByOther = null;
  stopPrivateLockByMe = null;
  stopPrivateLockByOther = null;
}

function updatePrivateAccessUi() {
  const blockBtn = $("blockPrivateUserBtn");
  const lockBtn = $("lockPrivateBtn");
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
    lockBtn.textContent = isPrivateLockedByMe ? "🔓 فتح الخاص" : "🔒 قفل الخاص";
  }

  let reason = "";
  if (isPrivateBlockedByMe) {
    reason = "لقد قمت بحظر هذا المستخدم في الخاص.";
  } else if (isPrivateBlockedByOther) {
    reason = "تم حظرك من مراسلة هذا المستخدم في الخاص.";
  } else if (isPrivateLockedByMe) {
    reason = "أنت قافل الخاص حالياً. اضغط «فتح الخاص» للمراسلة.";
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
    imgBtn.disabled = isLockedOrBlocked || sendingPrivateImage;
  }
}

function startPrivateAccessWatchers(myUid, otherUid) {
  stopPrivateAccessWatchers();

  isPrivateBlockedByMe = false;
  isPrivateBlockedByOther = false;
  isPrivateLockedByMe = false;
  isPrivateLockedByOther = false;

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

    stopPrivateLockByOther = onValue(
      ref(db, "privateLock/" + otherUid),
      snap => {
        isPrivateLockedByOther = Boolean(snap.val());
        updatePrivateAccessUi();
      }
    );
  }

  stopPrivateLockByMe = onValue(
    ref(db, "privateLock/" + myUid),
    snap => {
      isPrivateLockedByMe = Boolean(snap.val());
      updatePrivateAccessUi();
    }
  );

  updatePrivateAccessUi();
}

async function canSendPrivateMessage(myUid, otherUid) {
  if (!myUid || !otherUid) return false;

  const [bMe, bOther, lMe, lOther] = await Promise.all([
    get(ref(db, "privateBlocks/" + myUid + "/" + otherUid)),
    get(ref(db, "privateBlocks/" + otherUid + "/" + myUid)),
    get(ref(db, "privateLock/" + myUid)),
    get(ref(db, "privateLock/" + otherUid))
  ]);

  isPrivateBlockedByMe = Boolean(bMe.exists() && bMe.val());
  isPrivateBlockedByOther = Boolean(bOther.exists() && bOther.val());
  isPrivateLockedByMe = Boolean(lMe.exists() && lMe.val());
  isPrivateLockedByOther = Boolean(lOther.exists() && lOther.val());

  updatePrivateAccessUi();

  return !(
    isPrivateBlockedByMe ||
    isPrivateBlockedByOther ||
    isPrivateLockedByMe ||
    isPrivateLockedByOther
  );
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

if ($("lockPrivateBtn")) {
  $("lockPrivateBtn").onclick = async () => {
    if (!currentUser) return;
    const lockRef = ref(db, "privateLock/" + currentUser.uid);

    try {
      await set(lockRef, !isPrivateLockedByMe);
      if ($("privateMenu")) $("privateMenu").hidden = true;
    } catch (error) {
      showPrivateStatus("تعذر تحديث قفل الخاص: " + error.message);
    }
  };
}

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

    const isRead = getPrivateMessageReadStatus(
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
    const isRead = getPrivateMessageReadStatus(
      data.time,
      currentPrivateChat,
      currentPrivateOtherUid
    );
    metaEl.appendChild(createTicksElement(isRead));
    row.setAttribute("data-msg-time", String(normalizeTimestamp(data.time) || data.time || 0));
  }

  bubble.appendChild(metaEl);

  // تم تعطيل حذف الرسالة الفردية نهائياً؛ الحذف متاح للمحادثة كاملة فقط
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

if ($
