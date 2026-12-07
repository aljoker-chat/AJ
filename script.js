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
  query,
  limitToLast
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

function injectJokerStyles() {
  if ($("jokerEnhancementsStyle")) return;
  const style = document.createElement("style");
  style.id = "jokerEnhancementsStyle";
  style.textContent = `
    #messages, #privateMessages {
      display: flex;
      flex-direction: column;
      direction: ltr;
      gap: 6px;
      padding: 8px;
    }
    .message {
      position: relative;
      display: flex;
      flex-direction: column;
      max-width: 82%;
      min-width: 120px;
      padding: 8px 12px;
      border-radius: 14px;
      word-break: break-word;
      transition: transform 0.16s ease, outline 0.2s ease;
      user-select: none;
    }
    .message.is-mine {
      align-self: flex-end;
      margin-left: auto;
      background-color: #164e3b;
      border: 1px solid #2b8a68;
      border-bottom-right-radius: 4px;
      color: #ffffff;
    }
    .message.is-other {
      align-self: flex-start;
      margin-right: auto;
      background-color: #202534;
      border: 1px solid #39425c;
      border-bottom-left-radius: 4px;
      color: #ffffff;
    }
    .message-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      font-size: 12px;
      margin-bottom: 4px;
      direction: rtl;
    }
    .message-meta-right {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .message-time {
      font-size: 11px;
      opacity: 0.82;
    }
    .message-read-ticks {
      font-size: 11px;
      letter-spacing: -1px;
      color: #9ca3af;
    }
    .message-read-ticks.is-delivered-open {
      color: #d1d5db;
    }
    .message-read-ticks.is-read {
      color: #38bdf8;
      font-weight: bold;
    }
    .msg-menu-wrapper {
      position: relative;
      display: inline-flex;
      align-items: center;
    }
    .msg-dots-btn {
      background: transparent;
      border: none;
      color: #e5e7eb;
      font-size: 15px;
      line-height: 1;
      padding: 2px 5px;
      border-radius: 6px;
      cursor: pointer;
    }
    .msg-dots-btn:hover {
      background: rgba(255, 255, 255, 0.12);
    }
    .msg-dropdown-menu {
      position: absolute;
      top: 100%;
      left: 0;
      z-index: 50;
      min-width: 125px;
      background: #181c28;
      border: 1px solid #475569;
      border-radius: 8px;
      padding: 4px;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
      direction: rtl;
    }
    .msg-dropdown-item {
      display: block;
      width: 100%;
      text-align: right;
      background: transparent;
      border: none;
      color: #fca5a5;
      font-size: 12px;
      padding: 6px 8px;
      border-radius: 6px;
      cursor: pointer;
    }
    .msg-dropdown-item:hover {
      background: rgba(239, 68, 68, 0.18);
    }
    .message-reply-quote {
      background: rgba(0, 0, 0, 0.28);
      border-right: 3px solid #a78bfa;
      border-radius: 6px;
      padding: 5px 8px;
      margin-bottom: 6px;
      font-size: 12px;
      direction: rtl;
    }
    .quote-author {
      font-weight: bold;
      font-size: 11px;
      color: #c4b5fd;
      margin-bottom: 2px;
    }
    .quote-text {
      opacity: 0.9;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .message-text {
      font-size: 14px;
      line-height: 1.45;
      user-select: text;
    }
    .reply-preview-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      background: #231e33;
      border-right: 3px solid #8b5cf6;
      color: #ffffff;
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 6px;
      font-size: 12px;
      direction: rtl;
    }
    .reply-preview-info {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .reply-preview-author {
      font-weight: bold;
      color: #c4b5fd;
    }
    .reply-preview-text {
      opacity: 0.88;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .reply-cancel-btn {
      background: transparent;
      border: none;
      color: #ffffff;
      font-size: 14px;
      cursor: pointer;
      padding: 2px 6px;
    }
    .typing-status {
      min-height: 18px;
      font-size: 12px;
      color: #c4b5fd;
      margin: 4px 2px 8px;
      direction: rtl;
    }
    .scroll-bottom-btn {
      display: inline-block;
      margin: 6px auto;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid #6d5dfc;
      background: #231d36;
      color: #ffffff;
      font-size: 12px;
      cursor: pointer;
    }
    .chat-top-banner {
      background: #2b2240;
      border: 1px solid #8b5cf6;
      color: #ffffff;
      padding: 10px 12px;
      border-radius: 10px;
      margin: 8px 0;
      font-size: 13px;
      cursor: pointer;
      direction: rtl;
    }
    .delete-chat-btn {
      margin: 6px 0 10px;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid #ef4444;
      background: rgba(239, 68, 68, 0.14);
      color: #fca5a5;
      font-size: 12px;
      cursor: pointer;
    }
    .reply-highlight {
      outline: 2px solid #c4b5fd;
    }
    .mod-actions-group {
      display: flex;
      gap: 5px;
      margin-right: auto;
      flex-wrap: wrap;
    }
    .mod-action-btn {
      padding: 3px 7px;
      border-radius: 6px;
      border: 1px solid #f59e0b;
      background: rgba(245, 158, 11, 0.15);
      color: #fcd34d;
      font-size: 11px;
      cursor: pointer;
    }
    .mod-action-btn.danger {
      border-color: #ef4444;
      background: rgba(239, 68, 68, 0.18);
      color: #fca5a5;
    }
    .admin-supervision-panel, .reports-panel {
      background: #181c26;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 12px;
      margin: 10px 0;
      direction: rtl;
    }
    .admin-mod-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 8px;
      margin: 6px 0;
      background: #222836;
      border-radius: 8px;
      font-size: 12px;
      flex-wrap: wrap;
    }
    .report-card {
      background: #222836;
      border: 1px solid #3b465c;
      border-radius: 10px;
      padding: 10px;
      margin: 8px 0;
      font-size: 12px;
    }
    .report-actions {
      display: flex;
      gap: 8px;
      margin-top: 8px;
      flex-wrap: wrap;
    }
  `;
  document.head.appendChild(style);
}

injectJokerStyles();

document.addEventListener("click", e => {
  if (!e.target || !e.target.closest(".msg-menu-wrapper")) {
    document.querySelectorAll(".msg-dropdown-menu").forEach(menu => {
      menu.hidden = true;
    });
  }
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
const OWNER_UID = "AG5UvSwpqhZC9x9ncbRKOfp0qFu2";

let moderatorsMap = {};
let bannedModeratorsMap = {};
let mutesMap = {};
let kickedMap = {};
let reportsMap = {};

let activePublicReply = null;
let activePrivateReply = null;

let stopMessages = null;
let stopOnlineUsers = null;
let stopPrivateChats = null;
let stopPrivateMessages = null;
let stopTypingListener = null;
let stopOtherReadListener = null;
let stopOtherActiveChatListener = null;
let stopModerators = null;
let stopBannedModerators = null;
let stopMutes = null;
let stopKicked = null;
let stopReports = null;
let stopMyMuteStatus = null;
let stopMyKickStatus = null;
let unreadWatchersByChatId = {};

let latestUsersMap = {};
let latestPrivateChatsMap = {};
let unreadCountBySender = {};
let otherUserLastReadAt = 0;
let otherUserActiveChatId = "";
let myActiveMuteUntil = 0;
let privateTabBaseText = $("privateTab") ? $("privateTab").textContent.trim() : "الخاص";

const SOUND_PREF_KEY = "aljoker_private_sound_muted";
let isPrivateSoundMuted = safeGetStorage(SOUND_PREF_KEY) === "true";
let jokerAudioCtx = null;
let lastNotificationSoundAt = 0;
let bannerHideTimer = null;
let typingStopTimer = null;
let lastTypingPushAt = 0;

let profileSaving = false;
let loginRunning = false;

function isOwner(uid) {
  return Boolean(uid && uid === OWNER_UID);
}

function isModBanned(uid) {
  return Boolean(uid && bannedModeratorsMap[uid] === true);
}

function isModerator(uid) {
  if (!uid) return false;
  if (isOwner(uid)) return true;
  if (isModBanned(uid)) return false;
  return moderatorsMap[uid] === true;
}

function getRoleBadge(uid) {
  if (isOwner(uid)) return " 👑 أدمن";
  if (isModerator(uid)) return " ⭐ مشرف";
  return "";
}

function formatSelfDisplayName(uid) {
  return "أنت" + getRoleBadge(uid);
}

function isMutedNow(uid) {
  if (!uid || isOwner(uid)) return false;
  const entry = mutesMap[uid];
  if (!entry) return false;
  const until = Number(entry.until || 0);
  return until > Date.now();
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

function formatMessageTime(timestamp) {
  const ts = Number(timestamp);
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleTimeString("ar-EG", {
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch (_) {
    return "";
  }
}

function truncateText(text, maxLen = 65) {
  const clean = String(text || "").trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen) + "...";
}

function isNearBottom(container) {
  if (!container) return true;
  return container.scrollHeight - container.scrollTop - container.clientHeight < 90;
}

function scrollToBottom(container) {
  if (!container) return;
  container.scrollTop = container.scrollHeight;
}

function ensureScrollButton(container, btnId, labelText) {
  if (!container || !container.parentNode) return null;
  let btn = $(btnId);
  if (btn) return btn;

  btn = document.createElement("button");
  btn.id = btnId;
  btn.type = "button";
  btn.className = "scroll-bottom-btn";
  btn.textContent = labelText;
  btn.hidden = true;

  btn.onclick = () => {
    scrollToBottom(container);
    btn.hidden = true;
  };

  container.parentNode.insertBefore(btn, container.nextSibling);
  return btn;
}

function bindAutoScrollContainer(container, btnId) {
  if (!container) return;
  const btn = ensureScrollButton(container, btnId, "⬇️ أحدث الرسائل");

  container.addEventListener("scroll", () => {
    if (!btn) return;
    btn.hidden = isNearBottom(container);
  });
}

// تتبع المحادثة الخاصة المفتوحة حاليًا لتحديث علامات الصح بدقة
async function setMyActivePrivateChatState(chatId) {
  if (!currentUser) return;
  try {
    await set(
      ref(db, "privateChats/" + (chatId || currentPrivateChat || "none") + "/activeViewers/" + currentUser.uid),
      chatId ? true : null
    );
  } catch (_) {}
}

// حساب حالة الصح لرسائلك في الخاص:
// ✓ رمادي: مرسلة والطرف الآخر غير فاتح المحادثة
// ✓✓ رمادي: الطرف الآخر فاتح المحادثة حاليًا ولم يقرأ بعد
// ✓✓ أزرق: الطرف الآخر قرأ الرسالة
function getPrivateTickState(msgTime) {
  const t = Number(msgTime || 0);
  if (t > 0 && otherUserLastReadAt >= t) {
    return { text: "✓✓", className: "message-read-ticks is-read" };
  }
  if (currentPrivateChat && otherUserActiveChatId === currentPrivateChat) {
    return { text: "✓✓", className: "message-read-ticks is-delivered-open" };
  }
  return { text: "✓", className: "message-read-ticks" };
}

function refreshPrivateReadTicks() {
  const container = $("privateMessages");
  if (!container) return;

  const tickEls = container.querySelectorAll(".message-read-ticks[data-msg-time]");
  tickEls.forEach(tickEl => {
    const msgTime = Number(tickEl.dataset.msgTime || 0);
    const state = getPrivateTickState(msgTime);
    tickEl.textContent = state.text;
    tickEl.className = state.className;
  });
}

// لوحة الإشراف للأدمن في صفحة المتصلين
function ensureAdminSupervisionPanel() {
  const page = $("onlinePage") \vert{}\vert{} $("chatSection") || document.body;
  let panel = $("adminSupervisionPanel");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "adminSupervisionPanel";
    panel.className = "admin-supervision-panel";
    panel.hidden = true;
    page.prepend(panel);
  }
  return panel;
}

function renderAdminSupervisionPanel() {
  const panel = ensureAdminSupervisionPanel();
  if (!currentUser || !isOwner(currentUser.uid)) {
    panel.hidden = true;
    return;
  }

  panel.hidden = false;
  panel.innerHTML = "";

  const title = document.createElement("h3");
  title.textContent = "👑 لوحة الإشراف (إدارة المشرفين)";
  panel.appendChild(title);

  const candidateUids = new Set([
    ...Object.keys(moderatorsMap || {}),
    ...Object.keys(bannedModeratorsMap || {}),
    ...Object.keys(latestUsersMap || {})
  ]);

  const listItems = Array.from(candidateUids).filter(uid => uid && uid !== OWNER_UID);

  if (listItems.length === 0) {
    const p = document.createElement("p");
    p.textContent = "لا يوجد أعضاء لإدارة الإشراف لهم حاليًا";
    panel.appendChild(p);
    return;
  }

  listItems.forEach(uid => {
    const profileName = (latestUsersMap[uid] && latestUsersMap[uid].name) || "عضو";
    const isMod = moderatorsMap[uid] === true;
    const isBannedMod = bannedModeratorsMap[uid] === true;

    const row = document.createElement("div");
    row.className = "admin-mod-row";

    const info = document.createElement("span");
    let statusText = "عضو عادي";
    if (isBannedMod) statusText = "🚫 محظور من الإشراف";
    else if (isMod) statusText = "⭐ مشرف";
    info.textContent = `${profileName} (${statusText})`;

    const actions = document.createElement("div");
    actions.className = "mod-actions-group";

    if (!isBannedMod) {
      const modBtn = document.createElement("button");
      modBtn.type = "button";
      modBtn.className = "mod-action-btn";
      modBtn.textContent = isMod ? "إزالة الإشراف" : "إضافة مشرف";
      modBtn.onclick = () => toggleModeratorRole(uid, profileName);
      actions.appendChild(modBtn);
    }

    const banModBtn = document.createElement("button");
    banModBtn.type = "button";
    banModBtn.className = "mod-action-btn danger";
    banModBtn.textContent = isBannedMod ? "فك حظر المشرف" : "حظر مشرف";
    banModBtn.onclick = () => toggleBanModerator(uid, profileName);
    actions.appendChild(banModBtn);

    row.append(info, actions);
    panel.appendChild(row);
  });
}

async function toggleBanModerator(targetUid, targetName) {
  if (!currentUser || !isOwner(currentUser.uid) || !targetUid || targetUid === OWNER_UID) {
    return;
  }

  const currentlyBanned = bannedModeratorsMap[targetUid] === true;
  const confirmMsg = currentlyBanned
    ? `فك حظر الإشراف عن ${targetName || "هذا الشخص"}؟`
    : `حظر ${targetName || "هذا الشخص"} من الإشراف وسحب صلاحياته؟`;

  if (!confirm(confirmMsg)) return;

  try {
    if (currentlyBanned) {
      await remove(ref(db, "bannedModerators/" + targetUid));
      showChatNotice("تم فك حظر المشرف");
    } else {
      await set(ref(db, "bannedModerators/" + targetUid), true);
      await remove(ref(db, "moderators/" + targetUid));
      showChatNotice("تم حظر المشرف وسحب الإشراف 🚫");
    }
  } catch (error) {
    showChatNotice("تعذر تنفيذ العملية: " + error.message);
  }
}

async function toggleModeratorRole(targetUid, targetName) {
  if (!currentUser || !isOwner(currentUser.uid) || !targetUid || targetUid === OWNER_UID) {
    return;
  }

  if (isModBanned(targetUid)) {
    showChatNotice("هذا الشخص محظور من الإشراف؛ فك حظره أولًا");
    return;
  }

  const currentlyMod = moderatorsMap[targetUid] === true;
  const promptMsg = currentlyMod
    ? `إزالة الإشراف عن ${targetName || "هذا العضو"}؟`
    : `ترقية ${targetName || "هذا العضو"} إلى مشرف؟`;

  if (!confirm(promptMsg)) return;

  try {
    if (currentlyMod) {
      await remove(ref(db, "moderators/" + targetUid));
      showChatNotice("تمت إزالة الإشراف");
    } else {
      await set(ref(db, "moderators/" + targetUid), true);
      showChatNotice("تمت الترقية إلى مشرف ⭐");
    }
  } catch (error) {
    showChatNotice("تعذر تحديث رتبة المشرف: " + error.message);
  }
}

// إجراءات الكتم والإخراج للأدمن والمشرفين
async function toggleMuteUser(targetUid, targetName) {
  if (!currentUser || !isModerator(currentUser.uid) || !targetUid || targetUid === OWNER_UID) {
    return;
  }

  if (isMutedNow(targetUid)) {
    if (!confirm(`فك الكتم عن ${targetName || "هذا العضو"}؟`)) return;
    try {
      await remove(ref(db, "moderation/mutes/" + targetUid));
      showChatNotice("تم فك الكتم عن العضو");
    } catch (error) {
      showChatNotice("تعذر فك الكتم: " + error.message);
    }
    return;
  }

  const minutesInput = prompt(`مدة الكتم بالدقائق لـ ${targetName || "هذا العضو"}:`, "10");
  if (minutesInput === null) return;
  const minutes = Math.max(1, Math.min(1440, Number(minutesInput) || 10));

  try {
    await set(ref(db, "moderation/mutes/" + targetUid), {
      mutedBy: currentUser.uid,
      mutedByName: currentName || "مشرف",
      until: Date.now() + minutes * 60000
    });
    showChatNotice(`تم كتم ${targetName || "العضو"} لمدة ${minutes} دقيقة 🔇`);
  } catch (error) {
    showChatNotice("تعذر كتم العضو: " + error.message);
  }
}

async function kickUserFromChat(targetUid, targetName) {
  if (!currentUser || !isModerator(currentUser.uid) || !targetUid || targetUid === OWNER_UID) {
    return;
  }

  if (!confirm(`هل تريد إخراج ${targetName || "هذا العضو"} من الدردشة؟`)) return;

  try {
    await set(ref(db, "moderation/kicked/" + targetUid), {
      kickedBy: currentUser.uid,
      kickedByName: currentName || "مشرف",
      kickedAt: Date.now()
    });
    await set(ref(db, "publicProfiles/" + targetUid + "/online"), false);
    showChatNotice(`تم إخراج ${targetName || "العضو"} من الدردشة 🚪`);
  } catch (error) {
    showChatNotice("تعذر إخراج العضو: " + error.message);
  }
}

function attachMyModerationGuards(user) {
  if (stopMyKickStatus) {
    stopMyKickStatus();
    stopMyKickStatus = null;
  }
  if (stopMyMuteStatus) {
    stopMyMuteStatus();
    stopMyMuteStatus = null;
  }

  if (isOwner(user.uid)) return;

  stopMyKickStatus = onValue(
    ref(db, "moderation/kicked/" + user.uid),
    async snap => {
      if (!snap.exists()) return;
      const kickInfo = snap.val() || {};
      stopAllListeners();
      activeChatUid = null;
      try {
        await set(ref(db, "publicProfiles/" + user.uid + "/online"), false);
        await signOut(auth);
      } catch (_) {}
      showMessage(
        "تم إخراجك من الدردشة" + (kickInfo.kickedByName ? ` بواسطة ${kickInfo.kickedByName}` : "")
      );
    },
    () => {}
  );

  stopMyMuteStatus = onValue(
    ref(db, "moderation/mutes/" + user.uid),
    snap => {
      if (!snap.exists()) {
        myActiveMuteUntil = 0;
        return;
      }
      const muteInfo = snap.val() || {};
      myActiveMuteUntil = Number(muteInfo.until || 0);
    },
    () => {}
  );
}

// لوحة البلاغات
function ensureReportsSection() {
  let panel = $("reportsPanel");
  if (panel) return panel;

  const parent = $("chatSection") || document.body;
  panel = document.createElement("div");
  panel.id = "reportsPanel";
  panel.className = "reports-panel";
  panel.hidden = true;

  const heading = document.createElement("h3");
  heading.textContent = "🚨 لوحة البلاغات";
  panel.appendChild(heading);

  const list = document.createElement("div");
  list.id = "reportsList";
  panel.appendChild(list);

  parent.appendChild(panel);
  return panel;
}

function ensureReportsTabButton() {
  let btn = $("reportsTabBtn");
  if (btn) return btn;

  const navAnchor = $("publicTab") || $("privateTab") \vert{}\vert{} $("onlineTab");
  if (!navAnchor || !navAnchor.parentNode) return null;

  btn = document.createElement("button");
  btn.id = "reportsTabBtn";
  btn.type = "button";
  btn.textContent = "🚨 البلاغات";
  btn.hidden = true;

  btn.onclick = () => {
    const panel = ensureReportsSection();
    panel.hidden = !panel.hidden;
    if (!panel.hidden) renderReportsList();
  };

  navAnchor.after(btn);
  return btn;
}

function refreshSenderLabelsInContainers() {
  const myUid = currentUser ? currentUser.uid : "";
  [$("messages"), $("privateMessages")].forEach(container => {
    if (!container) return;
    const msgEls = container.querySelectorAll(".message");
    msgEls.forEach(msgEl => {
      const senderEl = msgEl.querySelector(".message-sender");
      if (!senderEl) return;
      const senderUid = msgEl.dataset.senderUid || "";
      const rawName = msgEl.dataset.senderName || "عضو";
      if (myUid && senderUid === myUid) {
        senderEl.textContent = formatSelfDisplayName(myUid);
      } else {
        senderEl.textContent = rawName + getRoleBadge(senderUid);
      }
    });
  });
}

function updateStaffUi() {
  const canModerate = currentUser && isModerator(currentUser.uid);
  const tabBtn = ensureReportsTabButton();
  const panel = ensureReportsSection();

  if ($("welcome") && currentUser && currentName) {
    $("welcome").textContent = "أهلاً يا " + currentName + getRoleBadge(currentUser.uid);
  }

  refreshSenderLabelsInContainers();
  renderAdminSupervisionPanel();

  if (tabBtn) {
    tabBtn.hidden = !canModerate;
    const count = Object.keys(reportsMap || {}).length;
    tabBtn.textContent = count > 0 ? `🚨 البلاغات (${count})` : "🚨 البلاغات";
  }

  if (!canModerate && panel) {
    panel.hidden = true;
  } else if (canModerate && panel && !panel.hidden) {
    renderReportsList();
  }

  if (currentUser) {
    renderOnlineUsers(currentUser.uid);
  }
}

async function submitMessageReport(scope, msgId, data) {
  if (!currentUser || !data) return;
  if (data.uid === currentUser.uid) {
    showChatNotice("لا يمكنك الإبلاغ عن رسالتك الخاصة");
    return;
  }

  const reason = prompt("اكتب سبب البلاغ (اختياري):") || "مخالفة في الدردشة";

  try {
    await push(ref(db, "reports"), {
      scope: scope,
      msgId: msgId || "",
      reportedUid: data.uid || "",
      reportedName: data.name || "عضو",
      messageText: truncateText(data.text || "", 300),
      reason: truncateText(reason.trim(), 200),
      reporterUid: currentUser.uid,
      reporterName: currentName || "عضو",
      chatId: scope === "private" ? (currentPrivateChat || "") : "public",
      time: Date.now()
    });

    showChatNotice("تم إرسال البلاغ بنجاح 🚨");
  } catch (error) {
    showChatNotice("تعذر إرسال البلاغ: " + error.message);
  }
}

function renderReportsList() {
  const panel = ensureReportsSection();
  const list = $("reportsList");
  if (!panel || !list) return;

  list.innerHTML = "";
  const entries = Object.entries(reportsMap || {}).sort(
    ([, a], [, b]) => (Number(b && b.time) || 0) - (Number(a && a.time) || 0)
  );

  if (entries.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "لا توجد بلاغات حالياً";
    list.appendChild(empty);
    return;
  }

  entries.forEach(([reportId, rep]) => {
    const card = document.createElement("div");
    card.className = "report-card";

    const header = document.createElement("div");
    header.textContent = `المبلَّغ عنه: ${rep.reportedName || "عضو"} | بواسطة: ${rep.reporterName || "عضو"} (${rep.scope === "private" ? "خاص" : "عام"})`;

    const msgBox = document.createElement("div");
    msgBox.textContent = `النص: ${rep.messageText || ""}`;

    const reasonBox = document.createElement("div");
    reasonBox.textContent = `السبب: ${rep.reason || ""}`;

    const actions = document.createElement("div");
    actions.className = "report-actions";

    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.textContent = "✓ إغلاق البلاغ";
    dismissBtn.onclick = async () => {
      try {
        await remove(ref(db, "reports/" + reportId));
      } catch (error) {
        showChatNotice("تعذر إغلاق البلاغ: " + error.message);
      }
    };
    actions.appendChild(dismissBtn);

    if (rep.scope === "public" && rep.msgId) {
      const delMsgBtn = document.createElement("button");
      delMsgBtn.type = "button";
      delMsgBtn.textContent = "🗑️ حذف الرسالة";
      delMsgBtn.onclick = async () => {
        try {
          await remove(ref(db, "messages/" + rep.msgId));
