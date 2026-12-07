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
  onDisconnect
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
const OWNER_UID = "AG5UvSwpqhZC9x9ncbRKOfp0qFu2";

let stopMessages = null;
let stopOnlineUsers = null;
let stopPrivateChats = null;
let stopPrivateMessages = null;
let stopUnreadWatchers = [];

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

let latestUsersMap = {};
let latestPrivateChatsMap = {};
let unreadCountBySender = {};
let privateTabBaseText = $("privateTab") ? $("privateTab").textContent.trim() : "الخاص";

let publicReplyTo = null;
let privateReplyTo = null;

let profileSaving = false;
let loginRunning = false;
let sendingPrivateImage = false;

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

function getChatId(uidA, uidB) {
  return [uidA, uidB].sort().join("_");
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

function formatUnreadLabel(count) {
  const n = Number(count) || 0;
  if (n <= 0) return "";
  if (n === 1) return "1 رسالة";
  if (n === 2) return "2 رسالة";
  return `${n} رسائل`;
}

// الصوت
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
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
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

// عداد غير المقروء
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

function clearUnreadWatchers() {
  stopUnreadWatchers.forEach(unsub => {
    if (typeof unsub === "function") unsub();
  });
  stopUnreadWatchers = [];
  unreadCountBySender = {};
  updatePrivateTabNotification();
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
  const entries = Object.entries(chatsMap || {});

  entries.forEach(([chatId, chatMeta]) => {
    const otherUid = chatMeta && chatMeta.otherUid;
    if (!otherUid || otherUid === myUid) return;

    const msgsRef = ref(db, "privateChats/" + chatId + "/messages");

    const unsub = onValue(msgsRef, snap => {
      let unread = 0;
      let hasNewIncomingMsg = false;

      const lastReadAt = Number(
        (latestPrivateChatsMap[chatId] && latestPrivateChatsMap[chatId].lastReadAt) || 0
      );

      snap.forEach(childSnap => {
        const msg = childSnap.val();
        if (!msg) return;
        const msgTime = Number(msg.time || 0);

        if (currentPrivateChat !== chatId && msg.uid !== myUid && msgTime > lastReadAt) {
          unread++;
          if (msgTime > Date.now() - 8000) {
            hasNewIncomingMsg = true;
          }
        }
      });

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

// تكبير الصور (Lightbox)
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

// ضغط الصور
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

// الرد على الرسائل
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

function scrollToQuotedMessage(targetMsgId, scope) {
  if (!targetMsgId) return;

  const container = scope === "private" ? $("privateMessages") : $("messages");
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

function attachReplyInteractions(bubbleEl, iconEl, scope, messageId, data) {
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

  if (data.replyTo && (data.replyTo.
