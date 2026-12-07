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
let activeChatUid = null;
const OWNER_UID = "AG5UvSwpqhZC9x9ncbRKOfp0qFu2";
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

// حالة حظر الخاص وقفل الخاص
let stopPrivateBlockByMe = null;
let stopPrivateBlockByOther = null;
let stopPrivateLockByMe = null;
let stopPrivateLockByOther = null;

let isPrivateBlockedByMe = false;
let isPrivateBlockedByOther = false;
let isPrivateLockedByMe = false;
let isPrivateLockedByOther = false;

// حالة المشرفين والحظر العام
let moderatorsMap = {};
let siteBansMap = {};
let stopModeratorsWatcher = null;
let stopSiteBansWatcher = null;
let stopCurrentUserBanWatcher = null;

// إعدادات الصوت والإشعارات
const SOUND_PREF_KEY = "aljoker_private_sound_muted";
let isPrivateSoundMuted = safeGetStorage(SOUND_PREF_KEY) === "true";
let jokerAudioCtx = null;
let lastNotificationSoundAt = 0;

function isOwner(uid) {
  return Boolean(uid && uid === OWNER_UID);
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

function updateModerationPanelUi() {
  const panel = $("moderationPanel");
  const adminOnlyBox = $("adminModControls");
  const myUid = currentUser ? currentUser.uid : null;
  const hasStaffAccess = canModerate(myUid);

  if (panel) {
    panel.hidden = !hasStaffAccess;
  }

  if (adminOnlyBox) {
    adminOnlyBox.hidden = !isOwner(myUid);
  }

  if ($("clearPublicChatBtn")) {
    $("clearPublicChatBtn").hidden = !hasStaffAccess;
  }
}

function stopRolesAndBansWatchers() {
  if (typeof stopModeratorsWatcher === "function") stopModeratorsWatcher();
  if (typeof stopSiteBansWatcher === "function") stopSiteBansWatcher();
  if (typeof stopCurrentUserBanWatcher === "function") stopCurrentUserBanWatcher();

  stopModeratorsWatcher = null;
  stopSiteBansWatcher = null;
  stopCurrentUserBanWatcher = null;
}

function startRolesAndBansWatchers(myUid) {
  stopRolesAndBansWatchers();

  stopModeratorsWatcher = onValue(ref(db, "moderators"), snap => {
    moderatorsMap = snap.val() || {};
    updateModerationPanelUi();
    if (myUid) renderOnlineUsers(myUid);
  });

  stopSiteBansWatcher = onValue(ref(db, "siteBans"), snap => {
    siteBansMap = snap.val() || {};
  });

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
    blockBtn.textContent = isPrivateBlockedByMe ? "✅ فك الحظر" : "🚫 حظر";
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
    chatEl.style.display = isChat ? "block" : "none";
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

  if (myUid === OWNER_UID && otherUid) {
    try {
      await set(ref(db, "userChats/" + otherUid + "/" + chatId), null);
      await set(ref(db, "privateChats/" + chatId), null);
    } catch (_) {}
  }

  updatePrivateTabNotification();
  renderOnlineUsers(myUid);
  renderPrivateChatsList();
}

async function deletePrivateMessage(messageId) {
  if (!currentUser || !currentPrivateChat || !messageId) return;

  const confirmed = confirm("هل تريد حذف هذه الرسالة نهائياً؟");
  if (!confirmed) return;

  const chatId = currentPrivateChat;
  const otherUid = currentPrivateOtherUid;
  const myUid = currentUser.uid;

  try {
    await remove(
      ref(db, "privateChats/" + chatId + "/messages/" + messageId)
    );

    const rowEl = $("privateMessages")
      ? $("privateMessages").querySelector(
          `.message-row[data-msg-id="${CSS.escape(messageId)}"]`
        )
      : null;
    if (rowEl) {
      rowEl.remove();
    }

    const remainingSnap = await get(
      ref(db, "privateChats/" + chatId + "/messages")
    );
    let hasRemainingMsgs = false;

    if (remainingSnap.exists()) {
      remainingSnap.forEach(childSnap => {
        if (hasRealMessageContent(childSnap.val())) {
          hasRemainingMsgs = true;
        }
      });
    }

    if (!hasRemainingMsgs) {
      await removeUserFromPrivateListIfEmpty(chatId, otherUid, myUid);

      if ($("backToPrivateBtn")) {
        $("backToPrivateBtn").click();
      }
    }
  } catch (error) {
    showPrivateStatus("تعذر حذف الرسالة: " + error.message);
  }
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
    if (e.button !== 0 || e.target.tagName === "IMG" || e.target.closest(".delete-msg-btn")) return;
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

  const canDeletePublicMsg =
    scope === "public" &&
    messageId &&
    currentUser &&
    (data.uid === currentUser.uid || canModerate(currentUser.uid));

  if (canDeletePublicMsg) {
    const deletePublicBtn = document.createElement("button");
    deletePublicBtn.type = "button";
    deletePublicBtn.className = "delete-msg-btn";
    deletePublicBtn.textContent = "🗑";
    deletePublicBtn.title = "حذف الرسالة";
    deletePublicBtn.setAttribute("aria-label", "حذف الرسالة");

    deletePublicBtn.addEventListener("touchstart", e => {
      e.stopPropagation();
    }, { passive: true });

    deletePublicBtn.addEventListener("click", async e => {
      e.stopPropagation();
      if (!confirm("هل تريد حذف هذه الرسالة من الشات العام؟")) return;
      try {
        await remove(ref(db, "messages/" + messageId));
        row.remove();
      } catch (error) {
        showChatNotice("تعذر حذف الرسالة: " + error.message);
      }
    });

    bubble.appendChild(deletePublicBtn);
  }

  const canDeletePrivateMsg =
    scope === "private" &&
    messageId &&
    currentUser &&
    (data.uid === currentUser.uid || isOwner(currentUser.uid));

  if (canDeletePrivateMsg) {
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "delete-msg-btn";
    deleteBtn.textContent = "🗑";
    deleteBtn.title = "حذف الرسالة";
    deleteBtn.setAttribute("aria-label", "حذف الرسالة");

    deleteBtn.addEventListener("touchstart", e => {
      e.stopPropagation();
    }, { passive: true });

    deleteBtn.addEventListener("click", e => {
      e.stopPropagation();
      deletePrivateMessage(messageId);
    });

    bubble.appendChild(deleteBtn);
  }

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
  if ($("onlinePage")) $("onlinePage").hidden = page !== "online";
  if ($("privatePage")) $("privatePage").hidden = page !== "private";
  if ($("privateChatPage")) $("privateChatPage").hidden = page !== "privateChat";
  if ($("publicPage")) $("publicPage").hidden = page !== "public";
}

if ($("onlineTab")) $("onlineTab").onclick = () => showPage("online");
if ($("privateTab")) $("privateTab").onclick = () => showPage("private");
if ($("publicTab")) $("publicTab").onclick = () => showPage("public");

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

async function markPrivateChatAsRead(otherUid, chatId) {
  if (!currentUser || !otherUid) return;
  const resolvedChatId = chatId || getChatId(currentUser.uid, otherUid);

  unreadCountBySender[otherUid] = 0;
  updatePrivateTabNotification();
  renderOnlineUsers(currentUser.uid);
  renderPrivateChatsList();

  try {
    await update(ref(db, "userChats/" + currentUser.uid + "/" + resolvedChatId), {
      lastReadAt: Date.now()
    });
  } catch (_) {}
}

function syncUnreadListeners(myUid, chatsMap) {
  clearUnreadWatchers();
  clearLastMessageWatchers();
  const entries = Object.entries(chatsMap || {});

  entries.forEach(([chatId, chatMeta]) => {
    const otherUid = chatMeta && chatMeta.otherUid;
    if (!otherUid || otherUid === myUid) return;

    const msgsRef = ref(db, "privateChats/" + chatId + "/messages");

    const unsub = onValue(msgsRef, snap => {
      let lastMsg = null;
      let lastTime = -1;
      let unread = 0;
      let hasNewIncomingMsg = false;

      const lastReadAt = Number(
        (latestPrivateChatsMap[chatId] && latestPrivateChatsMap[chatId].lastReadAt) || 0
      );

      snap.forEach(childSnap => {
        const msg = childSnap.val();
        if (!hasRealMessageContent(msg)) return;

        const msgTime = Number(msg.time || 0);
        if (msgTime >= lastTime) {
          lastTime = msgTime;
          lastMsg = msg;
        }

        if (currentPrivateChat !== chatId && msg.uid !== myUid && msgTime > lastReadAt) {
          unread++;
          if (msgTime > Date.now() - 8000) {
            hasNewIncomingMsg = true;
          }
        }
      });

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
    });

    stopUnreadWatchers.push(unsub);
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

    if (!snapshot.exists() || !snapshot.val().name) {
      setViewMode("auth");
      return;
    }

    currentName = snapshot.val().name;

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
      uid === OWNER_UID ? "ALJOKER صاحب الموقع" : (data.name || "عضو");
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
      (uid === OWNER_UID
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

async function startChat(user) {
  if (activeChatUid === user.uid) return;

  activeChatUid = user.uid;

  try {
    startRolesAndBansWatchers(user.uid);
    updateModerationPanelUi();

    const userRef = ref(db, "publicProfiles/" + user.uid);
    const onlineRef = ref(db, "publicProfiles/" + user.uid + "/online");
    const lastSeenRef = ref(db, "publicProfiles/" + user.uid + "/lastSeen");

    try {
      await onDisconnect(onlineRef).set(false);
      await onDisconnect(lastSeenRef).set(serverTimestamp());
    } catch (_) {}

    await update(userRef, {
      online: true,
      lastSeen: serverTimestamp()
    });

    activityInterval = setInterval(() => {
      if (currentUser && currentUser.uid === user.uid) {
        touchActivity(user.uid);
      }
    }, 30000);

    refreshUiInterval = setInterval(() => {
      if (currentUser && currentUser.uid === user.uid) {
        renderOnlineUsers(user.uid);
      }
    }, 15000);

    if ($("clearPublicChatBtn")) {
      $("clearPublicChatBtn").hidden = !canModerate(user.uid);
    }

    if ($("welcome")) {
      $("welcome").textContent = "أهلاً يا " + currentName;

      if (!$("secureAccountBtn")) {
        const secureBtn = document.createElement("button");
        secureBtn.id = "secureAccountBtn";
        secureBtn.textContent = "🔐 تأمين حسابي بكلمة سر";
        secureBtn.style.cssText =
          "display:block;width:100%;margin:10px 0;padding:12px;border-radius:10px;";

        $("welcome").after(secureBtn);

        secureBtn.onclick = async () => {
          if (!currentUser || !currentUser.isAnonymous) {
            showChatNotice("حسابك مربوط بالفعل بكلمة سر");
            return;
          }

          const password = prompt("اكتب كلمة سر من 6 أحرف على الأقل:");
          if (!password) return;

          if (password.length < 6) {
            alert("كلمة السر لازم تكون 6 أحرف على الأقل");
            return;
          }

          try {
            const email = makeLoginEmail(currentName);
            const credential = EmailAuthProvider.credential(email, password);

            const result = await linkWithCredential(currentUser, credential);
            currentUser = result.user;

            showChatNotice("تم تأمين حسابك بنجاح 🔐");

            secureBtn.textContent = "✅ حسابك مؤمّن";
            secureBtn.disabled = true;
          } catch (error) {
            if (error.code === "auth/credential-already-in-use") {
              alert("اسم المستخدم مستخدم في حساب آخر");
            } else {
              alert("تعذر تأمين الحساب: " + error.message);
            }
          }
        };
      }
    }

    showPage("online");

    if ($("onlineUsers")) {
      stopOnlineUsers = onValue(
        ref(db, "publicProfiles"),
        snapshot => {
          latestUsersMap = snapshot.val() || {};
          renderOnlineUsers(user.uid);
        },
        error => showChatNotice(error.message)
      );
    }

    if ($("privateChatsList")) {
      stopPrivateChats = onValue(
        ref(db, "userChats/" + user.uid),
        snapshot => {
          latestPrivateChatsMap = snapshot.val() || {};
          renderPrivateChatsList();
          syncUnreadListeners(user.uid, latestPrivateChatsMap);
        },
        error => showChatNotice(error.message)
      );
    }

    if ($("messages")) {
      $("messages").innerHTML = "";

      stopMessages = onChildAdded(
        ref(db, "messages"),
        snap => {
          const data = snap.val();
          if (!data) return;

          const rowEl = buildMessageElement(snap.key, data, "public");
          $("messages").appendChild(rowEl);
          $("messages").scrollTop = $("messages").scrollHeight;
        },
        error => showChatNotice(error.message)
      );
    }

    showChatNotice("");
  } catch (error) {
    activeChatUid = null;
    showChatNotice("تعذر تشغيل الشات: " + error.message);
  }
}

async function openPrivateChat(otherUid, otherName) {
  if (!currentUser || !otherUid || otherUid === currentUser.uid) return;

  try {
    const otherProfile = latestUsersMap[otherUid];
    showPrivateStatus(
      otherProfile
        ? formatLastSeen(otherProfile.lastSeen, isUserActuallyOnline(otherProfile))
        : "جاري فتح المحادثة..."
    );

    const myUid = currentUser.uid;
    const chatId = getChatId(myUid, otherUid);

    currentPrivateChat = chatId;
    currentPrivateOtherUid = otherUid;
    startPrivateAccessWatchers(myUid, otherUid);
    clearReply("private");

    await markPrivateChatAsRead(otherUid, chatId);

    const chatRef = ref(db, "privateChats/" + chatId);

    await update(chatRef, {
      members: {
        [myUid]: true,
        [otherUid]: true
      },
      updatedAt: Date.now()
    });

    await update(ref(db, "userChats/" + myUid + "/" + chatId), {
      otherUid: otherUid,
      otherName: otherName,
      lastReadAt: Date.now()
    });

    await update(ref(db, "userChats/" + otherUid + "/" + chatId), {
      otherUid: myUid,
      otherName: currentName
    });

    const otherChatSnap = await get(
      ref(db, "userChats/" + otherUid + "/" + chatId + "/lastReadAt")
    );
    if (otherChatSnap.exists()) {
      if (!latestPrivateChatsMap[chatId]) latestPrivateChatsMap[chatId] = {};
      latestPrivateChatsMap[chatId].otherLastReadAt = Number(otherChatSnap.val() || 0);
    }

    if (stopOtherReadWatcher) {
      stopOtherReadWatcher();
      stopOtherReadWatcher = null;
    }

    stopOtherReadWatcher = onValue(
      ref(db, "userChats/" + otherUid + "/" + chatId + "/lastReadAt"),
      snap => {
        if (!latestPrivateChatsMap[chatId]) latestPrivateChatsMap[chatId] = {};
        latestPrivateChatsMap[chatId].otherLastReadAt = Number(snap.val() || 0);
        refreshPrivateMessageTicks();
      }
    );

    if (stopPrivateMessages) {
      stopPrivateMessages();
      stopPrivateMessages = null;
    }

    if ($("privateChatTitle")) {
      $("privateChatTitle").textContent = "محادثة مع " + otherName;
    }

    if ($("privateMessages")) {
      $("privateMessages").innerHTML = "";
    }

    showPage("privateChat");

    const privateMsgsRef = ref(db, "privateChats/" + chatId + "/messages");

    const onPrivateMsgAdded = onChildAdded(
      privateMsgsRef,
      snap => {
        const data = snap.val();
        if (!hasRealMessageContent(data) || !$("privateMessages")) return;

        const existingRow = $("privateMessages").querySelector(
          `.message-row[data-msg-id="${CSS.escape(snap.key)}"]`
        );
        if (existingRow) return;

        const rowEl = buildMessageElement(snap.key, data, "private");
        $("privateMessages").appendChild(rowEl);

        if ($("privateMessagesContainer")) {
          $("privateMessagesContainer").scrollTop =
            $("privateMessagesContainer").scrollHeight;
        }
        $("privateMessages").scrollTop = $("privateMessages").scrollHeight;
      },
      error => showPrivateStatus(error.message)
    );

    const onPrivateMsgRemoved = onChildRemoved(privateMsgsRef, snap => {
      if (!$("privateMessages") || !snap.key) return;
      const rowToRemove = $("privateMessages").querySelector(
        `.message-row[data-msg-id="${CSS.escape(snap.key)}"]`
      );
      if (rowToRemove) {
        rowToRemove.remove();
      }
    });

    stopPrivateMessages = () => {
      if (typeof onPrivateMsgAdded === "function") onPrivateMsgAdded();
      if (typeof onPrivateMsgRemoved === "function") onPrivateMsgRemoved();
    };
  } catch (error) {
    showPrivateStatus("تعذر فتح المحادثة: " + error.message);
  }
}

if ($("deleteCurrentPrivateBtn")) {
  $("deleteCurrentPrivateBtn").onclick = async () => {
    if (!currentUser || !currentPrivateChat) return;

    const confirmed = confirm("هل تريد مسح رسائل هذه المحادثة الخاصة؟");
    if (!confirmed) return;

    const chatId = currentPrivateChat;
    const otherUid = currentPrivateOtherUid;
    const myUid = currentUser.uid;

    try {
      await remove(ref(db, "privateChats/" + chatId + "/messages"));
      await removeUserFromPrivateListIfEmpty(chatId, otherUid, myUid);

      if ($("privateMessages")) $("privateMessages").innerHTML = "";

      if ($("backToPrivateBtn")) {
        $("backToPrivateBtn").click();
      }
    } catch (error) {
      showPrivateStatus("تعذر مسح المحادثة: " + error.message);
    }
  };
}

if ($("clearPublicChatBtn")) {
  $("clearPublicChatBtn").onclick = async () => {
    if (!currentUser || !canModerate(currentUser.uid)) return;

    const confirmed = confirm("هل تريد مسح جميع رسائل الشات العام؟");
    if (!confirmed) return;

    try {
      await remove(ref(db, "messages"));
      if ($("messages")) $("messages").innerHTML = "";
      showChatNotice("تم مسح الشات العام");
    } catch (error) {
      showChatNotice("تعذر مسح الشات العام: " + error.message);
    }
  };
}

if ($("sendBroadcastBtn")) {
  $("sendBroadcastBtn").onclick = async () => {
    if (!currentUser || !$("broadcastInput")) return;
    const text = $("broadcastInput").value.trim();
    if (!text) return;

    if (selectedBroadcastUids.size === 0) {
      if ($("broadcastStatus")) {
        $("broadcastStatus").textContent = "اختر عضواً واحداً على الأقل أولاً";
      }
      return;
    }

    try {
      await touchActivity(currentUser.uid);

      for (const targetUid of selectedBroadcastUids) {
        if (targetUid === currentUser.uid) continue;
        const chatId = getChatId(currentUser.uid, targetUid);

        await update(ref(db, "privateChats/" + chatId), {
          members: {
            [currentUser.uid]: true,
            [targetUid]: true
          },
          updatedAt: Date.now()
        });

        await push(ref(db, "privateChats/" + chatId + "/messages"), {
          uid: currentUser.uid,
          name: currentName,
          type: "text",
          text: text,
          time: Date.now()
        });
      }

      $("broadcastInput").value = "";
      if ($("broadcastStatus")) {
        $("broadcastStatus").textContent = "تم إرسال الرسالة الجماعية بنجاح";
      }
    } catch (error) {
      if ($("broadcastStatus")) {
        $("broadcastStatus").textContent = "تعذر الإرسال الجماعي: " + error.message;
      }
    }
  };
}

if ($("sendBtn")) {
  $("sendBtn").onclick = async () => {
    if (sendingPublicMessage) return;

    const text = $("messageInput") ? $("messageInput").value.trim() : "";
    if (!text || !currentUser) return;

    sendingPublicMessage = true;
    $("sendBtn").disabled = true;

    try {
      await touchActivity(currentUser.uid);

      const payload = {
        uid: currentUser.uid,
        name: currentName,
        text: text,
        time: Date.now()
      };

      if (publicReplyTo) {
        payload.replyTo = publicReplyTo;
      }

      await push(ref(db, "messages"), payload);

      if ($("messageInput")) $("messageInput").value = "";
      clearReply("public");
      showChatNotice("");
    } catch (error) {
      showChatNotice(error.message);
    } finally {
      sendingPublicMessage = false;
      if ($("sendBtn")) $("sendBtn").disabled = false;
    }
  };
}

if ($("sendPrivateBtn")) {
  $("sendPrivateBtn").onclick = async () => {
    const text = $("privateMessageInput")
      ? $("privateMessageInput").value.trim()
      : "";

    if (!text || !currentUser || !currentPrivateChat || !currentPrivateOtherUid) return;

    const allowed = await canSendPrivateMessage(currentUser.uid, currentPrivateOtherUid);
    if (!allowed) return;

    try {
      await touchActivity(currentUser.uid);

      const payload = {
        uid: currentUser.uid,
        name: currentName,
        type: "text",
        text: text,
        time: Date.now()
      };

      if (privateReplyTo) {
        payload.replyTo = privateReplyTo;
      }

      await push(
        ref(db, "privateChats/" + currentPrivateChat + "/messages"),
        payload
      );

      if ($("privateMessageInput")) $("privateMessageInput").value = "";
      clearReply("private");
    } catch (error) {
      showPrivateStatus("تعذر إرسال الرسالة: " + error.message);
    }
  };
}

if ($("privateImageBtn") && $("privateImageInput")) {
  $("privateImageBtn").onclick = () => {
    if (
      !currentUser ||
      !currentPrivateChat ||
      !currentPrivateOtherUid ||
      sendingPrivateImage ||
      isPrivateBlockedByMe ||
      isPrivateBlockedByOther ||
      isPrivateLockedByMe ||
      isPrivateLockedByOther
    ) {
      return;
    }
    $("privateImageInput").click();
  };

  $("privateImageInput").onchange = async event => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";

    if (!file || !currentUser || !currentPrivateChat || !currentPrivateOtherUid || sendingPrivateImage) {
      return;
    }

    const allowed = await canSendPrivateMessage(currentUser.uid, currentPrivateOtherUid);
    if (!allowed) return;

    if (!file.type.startsWith("image/")) {
      showPrivateStatus("اختر ملف صورة صحيح");
      return;
    }

    if (file.size > 6 * 1024 * 1024) {
      showPrivateStatus("حجم الصورة كبير، اختر صورة أصغر");
      return;
    }

    sendingPrivateImage = true;
    $("privateImageBtn").disabled = true;
    showPrivateStatus("جاري ضغط وإرسال الصورة...");

    try {
      await touchActivity(currentUser.uid);
      const imageData = await compressImageToBase64(file, 700, 0.6);

      const payload = {
        uid: currentUser.uid,
        name: currentName,
        type: "image",
        imageData: imageData,
        time: Date.now()
      };

      if (privateReplyTo) {
        payload.replyTo = privateReplyTo;
      }

      await push(
        ref(db, "privateChats/" + currentPrivateChat + "/messages"),
        payload
      );

      clearReply("private");

      const targetProfile = currentPrivateOtherUid
        ? latestUsersMap[currentPrivateOtherUid]
        : null;
      showPrivateStatus(
        targetProfile
          ? formatLastSeen(targetProfile.lastSeen, isUserActuallyOnline(targetProfile))
          : ""
      );
    } catch (error) {
      showPrivateStatus("تعذر إرسال الصورة: " + error.message);
    } finally {
      sendingPrivateImage = false;
      updatePrivateAccessUi();
    }
  };
}

if ($("onlineSearchInput")) {
  $("onlineSearchInput").addEventListener("input", () => {
    if (currentUser) {
      renderOnlineUsers(currentUser.uid);
    }
  });
}

if ($("privateSearchInput")) {
  $("privateSearchInput").addEventListener("input", () => {
    renderPrivateChatsList();
  });
}

if ($("messageInput")) {
  $("messageInput").addEventListener("keydown", event => {
    if (event.key === "Enter" && $("sendBtn")) {
      $("sendBtn").click();
    }
  });
}

if ($("privateMessageInput")) {
  $("privateMessageInput").addEventListener("keydown", event => {
    if (event.key === "Enter" && $("sendPrivateBtn")) {
      $("sendPrivateBtn").click();
    }
  });
}

if ($("logoutBtn")) {
  $("logoutBtn").onclick = async () => {
    if (!currentUser) return;

    if (currentUser.isAnonymous) {
      showChatNotice(
        "حسابك غير مربوط بكلمة سر. أنشئ حسابًا دائمًا أولًا حتى لا تفقد إمكانية الرجوع إليه."
      );
      return;
    }

    const confirmed = confirm("هل تريد تسجيل الخروج من حساب الجوكر؟");
    if (!confirmed) return;

    try {
      await update(ref(db, "publicProfiles/" + currentUser.uid), {
        online: false,
        lastSeen: serverTimestamp()
      });

      await signOut(auth);
      setViewMode("auth");
      showChatNotice("");
    } catch (error) {
      showChatNotice("تعذر تسجيل الخروج: " + error.message);
    }
  };
}

console.log("ALJOKER SCRIPT WORKING");
