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
    .message-read-ticks.is-read {
      color: #38bdf8;
      font-weight: bold;
    }
    .message-report-btn {
      background: rgba(239, 68, 68, 0.15);
      border: 1px solid rgba(239, 68, 68, 0.45);
      color: #fca5a5;
      border-radius: 6px;
      padding: 1px 6px;
      font-size: 11px;
      cursor: pointer;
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
    .reports-panel {
      background: #181c26;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 12px;
      margin: 10px 0;
      direction: rtl;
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
let stopModerators = null;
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

function isModerator(uid) {
  return Boolean(uid && (isOwner(uid) || moderatorsMap[uid] === true));
}

function getRoleBadge(uid) {
  if (isOwner(uid)) return " 👑 أدمن";
  if (moderatorsMap[uid] === true) return " ⭐ مشرف";
  return "";
}

function isMutedNow(uid) {
  if (!uid || isOwner(uid)) return false;
  const entry = mutesMap[uid];
  if (!entry) return false;
  const until = Number(entry.until || 0);
  return until > Date.now();
}

function getMuteRemainingMinutes(uid) {
  const entry = mutesMap[uid];
  const until = Number((entry && entry.until) || 0);
  const diffMs = Math.max(0, until - Date.now());
  return Math.max(1, Math.ceil(diffMs / 60000));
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

async function unkickUser(targetUid, targetName) {
  if (!currentUser || !isModerator(currentUser.uid) || !targetUid) return;
  if (!confirm(`السماح بدخول ${targetName || "هذا العضو"} مرة أخرى؟`)) return;

  try {
    await remove(ref(db, "moderation/kicked/" + targetUid));
    showChatNotice("تم السماح للعضو بالدخول مجددًا");
  } catch (error) {
    showChatNotice("تعذر السماح بالدخول: " + error.message);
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

// لوحة البلاغات للأدمن والمشرفين
function ensureReportsSection() {
  let panel = $("reportsPanel");
  if (panel) return panel;

  const parent = $("chatSection") || document.body;
  panel = document.createElement("div");
  panel.id = "reportsPanel";
  panel.className = "reports-panel";
  panel.hidden = true;

  const heading = document.createElement("h3");
  heading.textContent = "🚨 البلاغات الواردة";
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

  const navAnchor = $("publicTab") || $("privateTab") || $("onlineTab");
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

function updateStaffUi() {
  const canModerate = currentUser && isModerator(currentUser.uid);
  const tabBtn = ensureReportsTabButton();
  const panel = ensureReportsSection();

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
          await remove(ref(db, "reports/" + reportId));
        } catch (error) {
          showChatNotice("تعذر حذف الرسالة: " + error.message);
        }
      };
      actions.appendChild(delMsgBtn);
    }

    card.append(header, msgBox, reasonBox, actions);
    list.appendChild(card);
  });
}

async function toggleModeratorRole(targetUid, targetName) {
  if (!currentUser || !isOwner(currentUser.uid) || !targetUid || targetUid === OWNER_UID) {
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

// شريط الرد أعلى خانة الإدخال
function ensureReplyBar(barId, inputEl) {
  let bar = $(barId);
  if (bar) return bar;
  if (!inputEl || !inputEl.parentNode) return null;

  bar = document.createElement("div");
  bar.id = barId;
  bar.className = "reply-preview-bar";
  bar.hidden = true;

  inputEl.parentNode.insertBefore(bar, inputEl);
  return bar;
}

function renderReplyBar(scope) {
  const isPrivate = scope === "private";
  const replyObj = isPrivate ? activePrivateReply : activePublicReply;
  const barId = isPrivate ? "privateReplyBar" : "publicReplyBar";
  const inputEl = isPrivate ? $("privateMessageInput") : $("messageInput");
  const bar = ensureReplyBar(barId, inputEl);
  if (!bar) return;

  if (!replyObj) {
    bar.hidden = true;
    bar.innerHTML = "";
    return;
  }

  bar.hidden = false;
  bar.innerHTML = "";

  const info = document.createElement("div");
  info.className = "reply-preview-info";

  const who = document.createElement("span");
  who.className = "reply-preview-author";
  who.textContent = "↩️ " + (replyObj.senderName || "عضو");

  const snippet = document.createElement("span");
  snippet.className = "reply-preview-text";
  snippet.textContent = truncateText(replyObj.text, 55);

  info.append(who, snippet);

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "reply-cancel-btn";
  cancelBtn.textContent = "✕";
  cancelBtn.title = "إلغاء الرد";
  cancelBtn.onclick = () => {
    if (isPrivate) {
      activePrivateReply = null;
    } else {
      activePublicReply = null;
    }
    renderReplyBar(scope);
  };

  bar.append(info, cancelBtn);
}

function setReplyTarget(scope, msgId, data, myUid) {
  if (!data) return;
  const senderDisplay =
    myUid && data.uid === myUid ? "أنت" : (data.name || "عضو");

  const payload = {
    id: msgId || "",
    senderName: senderDisplay,
    text: truncateText(data.text || "", 120)
  };

  if (scope === "private") {
    activePrivateReply = payload;
  } else {
    activePublicReply = payload;
  }

  renderReplyBar(scope);

  const inputEl = scope === "private" ? $("privateMessageInput") : $("messageInput");
  if (inputEl) inputEl.focus();
}

function jumpToRepliedMessage(container, targetMsgId) {
  if (!container || !targetMsgId) return;
  const targetEl = container.querySelector(`[data-msg-id="${CSS.escape(targetMsgId)}"]`);
  if (!targetEl) return;

  targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
  targetEl.classList.add("reply-highlight");
  setTimeout(() => {
    targetEl.classList.remove("reply-highlight");
  }, 1400);
}

function refreshPrivateReadTicks() {
  const container = $("privateMessages");
  if (!container) return;

  const tickEls = container.querySelectorAll(".message-read-ticks[data-msg-time]");
  tickEls.forEach(tickEl => {
    const msgTime = Number(tickEl.dataset.msgTime || 0);
    const isRead = msgTime > 0 && otherUserLastReadAt >= msgTime;
    tickEl.textContent = isRead ? "✓✓" : "✓";
    tickEl.classList.toggle("is-read", isRead);
  });
}

function attachReplyGesture(el, scope, msgId, data, myUid) {
  let startX = 0;
  let startY = 0;
  let currentOffset = 0;
  let triggered = false;

  el.addEventListener("touchstart", e => {
    if (!e.touches || e.touches.length !== 1) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    currentOffset = 0;
    triggered = false;
  }, { passive: true });

  el.addEventListener("touchmove", e => {
    if (!e.touches || e.touches.length !== 1 || triggered) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;

    if (Math.abs(dy) > 28 && Math.abs(dx) < 20) return;

    if (Math.abs(dx) > 12) {
      currentOffset = Math.max(-42, Math.min(42, dx * 0.45));
      el.style.transform = `translateX(${currentOffset}px)`;
    }

    if (Math.abs(dx) >= 58) {
      triggered = true;
      el.style.transform = "translateX(0px)";
      setReplyTarget(scope, msgId, data, myUid);
    }
  }, { passive: true });

  const resetGesture = () => {
    el.style.transform = "translateX(0px)";
    currentOffset = 0;
  };

  el.addEventListener("touchend", resetGesture, { passive: true });
  el.addEventListener("touchcancel", resetGesture, { passive: true });

  el.addEventListener("dblclick", e => {
    if (e.target && e.target.closest(".message-reply-quote")) return;
    setReplyTarget(scope, msgId, data, myUid);
  });
}

function createMessageElement(data, myUid, msgId, container, scope) {
  const isMine = Boolean(myUid && data.uid === myUid);

  const div = document.createElement("div");
  div.className = isMine ? "message is-mine" : "message is-other";
  div.dir = "auto";
  if (msgId) {
    div.dataset.msgId = msgId;
  }

  const meta = document.createElement("div");
  meta.className = "message-meta";

  const sender = document.createElement("strong");
  sender.className = "message-sender";
  sender.textContent = isMine ? "أنت" : ((data.name || "عضو") + getRoleBadge(data.uid));

  const rightMeta = document.createElement("div");
  rightMeta.className = "message-meta-right";

  if (data.time) {
    const timeSpan = document.createElement("span");
    timeSpan.className = "message-time";
    timeSpan.textContent = formatMessageTime(data.time);
    rightMeta.append(timeSpan);
  }

  if (scope === "private" && isMine) {
    const ticks = document.createElement("span");
    ticks.className = "message-read-ticks";
    ticks.dataset.msgTime = String(Number(data.time || 0));
    const isRead = Number(data.time || 0) > 0 && otherUserLastReadAt >= Number(data.time || 0);
    ticks.textContent = isRead ? "✓✓" : "✓";
    if (isRead) ticks.classList.add("is-read");
    rightMeta.append(ticks);
  }

  if (!isMine) {
    const reportBtn = document.createElement("button");
    reportBtn.type = "button";
    reportBtn.className = "message-report-btn";
    reportBtn.textContent = "🚨 إبلاغ";
    reportBtn.onclick = e => {
      e.stopPropagation();
      submitMessageReport(scope, msgId, data);
    };
    rightMeta.append(reportBtn);
  }

  meta.append(sender, rightMeta);
  div.append(meta);

  if (data.replyTo && (data.replyTo.senderName || data.replyTo.text)) {
    const quoteBox = document.createElement("div");
    quoteBox.className = "message-reply-quote";

    const qAuthor = document.createElement("div");
    qAuthor.className = "quote-author";
    qAuthor.textContent = data.replyTo.senderName || "عضو";

    const qText = document.createElement("div");
    qText.className = "quote-text";
    qText.textContent = truncateText(data.replyTo.text || "", 80);

    quoteBox.append(qAuthor, qText);

    if (data.replyTo.id) {
      quoteBox.style.cursor = "pointer";
      quoteBox.onclick = e => {
        e.stopPropagation();
        jumpToRepliedMessage(container, data.replyTo.id);
      };
    }

    div.append(quoteBox);
  }

  const content = document.createElement("div");
  content.className = "message-text";
  content.dir = "auto";
  content.textContent = data.text || "";

  div.append(content);
  attachReplyGesture(div, scope, msgId, data, myUid);
  return div;
}

function appendMessageToContainer(container, data, myUid, jumpBtnId, msgId, scope) {
  if (!container || !data) return;

  const shouldStickBottom = isNearBottom(container);
  const div = createMessageElement(data, myUid, msgId, container, scope);
  container.appendChild(div);

  const jumpBtn = jumpBtnId ? $(jumpBtnId) : null;

  if (shouldStickBottom || data.uid === myUid) {
    scrollToBottom(container);
    if (jumpBtn) jumpBtn.hidden = true;
  } else if (jumpBtn) {
    jumpBtn.hidden = false;
  }
}

function ensureDeleteChatButton() {
  let btn = $("deletePrivateChatBtn");
  if (btn) return btn;

  btn = document.createElement("button");
  btn.id = "deletePrivateChatBtn";
  btn.type = "button";
  btn.className = "delete-chat-btn";
  btn.textContent = "🗑️ حذف المحادثة";

  if ($("privateChatTitle") && $("privateChatTitle").parentNode) {
    $("privateChatTitle").after(btn);
  } else if ($("privateChatPage")) {
    $("privateChatPage").prepend(btn);
  }

  btn.onclick = async () => {
    if (!currentUser || !currentPrivateChat || !currentPrivateOtherUid) return;

    const targetName = currentPrivateOtherName || "هذا الشخص";
    const confirmed = confirm(`هل تريد حذف المحادثة ومسح ${targetName} من قائمة محادثاتك الخاصة؟`);
    if (!confirmed) return;

    const myUid = currentUser.uid;
    const chatId = currentPrivateChat;
    const otherUid = currentPrivateOtherUid;

    try {
      btn.disabled = true;
      await remove(ref(db, "userChats/" + myUid + "/" + chatId));
      delete latestPrivateChatsMap[chatId];
      delete unreadCountBySender[otherUid];

      stopPrivateChatSession();
      updatePrivateTabNotification();
      renderPrivateChatsList();
      if (currentUser) renderOnlineUsers(currentUser.uid);

      showPage("private");
      showChatNotice("");
    } catch (error) {
      showChatNotice("تعذر حذف المحادثة: " + error.message);
    } finally {
      btn.disabled = false;
    }
  };

  return btn;
}

function ensureTypingIndicator() {
  let indicator = $("privateTypingStatus");
  if (indicator) return indicator;

  indicator = document.createElement("div");
  indicator.id = "privateTypingStatus";
  indicator.className = "typing-status";
  indicator.textContent = "";

  const delBtn = $("deletePrivateChatBtn");
  if (delBtn && delBtn.parentNode) {
    delBtn.after(indicator);
  } else if ($("privateChatTitle") && $("privateChatTitle").parentNode) {
    $("privateChatTitle").after(indicator);
  } else if ($("privateMessages") && $("privateMessages").parentNode) {
    $("privateMessages").parentNode.insertBefore(indicator, $("privateMessages"));
  }

  return indicator;
}

async function setMyTypingState(isTyping) {
  if (!currentUser || !currentPrivateChat) return;
  try {
    await set(
      ref(db, "privateChats/" + currentPrivateChat + "/typing/" + currentUser.uid),
      isTyping ? { name: currentName || "عضو", updatedAt: Date.now() } : null
    );
  } catch (_) {}
}

function notifyTypingActivity() {
  if (!currentUser || !currentPrivateChat) return;

  const now = Date.now();
  if (now - lastTypingPushAt > 1200) {
    lastTypingPushAt = now;
    setMyTypingState(true);
  }

  if (typingStopTimer) clearTimeout(typingStopTimer);
  typingStopTimer = setTimeout(() => {
    setMyTypingState(false);
  }, 2200);
}

function stopPrivateChatSession() {
  if (typingStopTimer) {
    clearTimeout(typingStopTimer);
    typingStopTimer = null;
  }

  if (currentUser && currentPrivateChat) {
    setMyTypingState(false);
  }

  if (stopPrivateMessages) {
    stopPrivateMessages();
    stopPrivateMessages = null;
  }

  if (stopTypingListener) {
    stopTypingListener();
    stopTypingListener = null;
  }

  if (stopOtherReadListener) {
    stopOtherReadListener();
    stopOtherReadListener = null;
  }

  otherUserLastReadAt = 0;
  activePrivateReply = null;
  renderReplyBar("private");

  const indicator = $("privateTypingStatus");
  if (indicator) indicator.textContent = "";

  const privJumpBtn = $("privateScrollBottomBtn");
  if (privJumpBtn) privJumpBtn.hidden = true;

  currentPrivateChat = null;
  currentPrivateOtherUid = null;
  currentPrivateOtherName = "";
}

function ensureTopBanner() {
  let banner = $("chatTopBanner");
  if (banner) return banner;

  banner = document.createElement("div");
  banner.id = "chatTopBanner";
  banner.className = "chat-top-banner";
  banner.hidden = true;

  const anchor = $("chatNotice") || $("chatSection") || document.body.firstChild;
  if (anchor && anchor.parentNode) {
    anchor.parentNode.insertBefore(banner, anchor);
  } else {
    document.body.appendChild(banner);
  }

  return banner;
}

function showIncomingPrivateBanner(senderUid, senderName, previewText) {
  const banner = ensureTopBanner();
  const cleanPreview = String(previewText || "").trim();
  const shortText = truncateText(cleanPreview, 45);

  banner.textContent = `📩 رسالة جديدة من ${senderName || "عضو"}${shortText ? ": " + shortText : ""}`;
  banner.hidden = false;

  banner.onclick = () => {
    banner.hidden = true;
    openPrivateChat(senderUid, senderName || "عضو");
  };

  if (bannerHideTimer) clearTimeout(bannerHideTimer);
  bannerHideTimer = setTimeout(() => {
    banner.hidden = true;
  }, 5000);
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
  Object.values(unreadWatchersByChatId).forEach(unsub => {
    if (typeof unsub === "function") unsub();
  });
  unreadWatchersByChatId = {};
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
  const entries = Object.entries(chatsMap || {});
  const activeChatIds = new Set(entries.map(([chatId]) => chatId));

  Object.keys(unreadWatchersByChatId).forEach(existingChatId => {
    if (!activeChatIds.has(existingChatId)) {
      if (typeof unreadWatchersByChatId[existingChatId] === "function") {
        unreadWatchersByChatId[existingChatId]();
      }
      delete unreadWatchersByChatId[existingChatId];
    }
  });

  entries.forEach(([chatId, chatMeta]) => {
    if (unreadWatchersByChatId[chatId]) return;

    const otherUid = chatMeta && chatMeta.otherUid;
    if (!otherUid || otherUid === myUid) return;

    const msgsQuery = query(
      ref(db, "privateChats/" + chatId + "/messages"),
      limitToLast(50)
    );

    const unsub = onValue(msgsQuery, snap => {
      let unread = 0;
      let newestIncomingMsg = null;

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
            if (!newestIncomingMsg || msgTime > Number(newestIncomingMsg.time || 0)) {
              newestIncomingMsg = msg;
            }
          }
        }
      });

      if (currentPrivateChat === chatId) {
        unreadCountBySender[otherUid] = 0;
      } else {
        const prevUnread = unreadCountBySender[otherUid] || 0;
        unreadCountBySender[otherUid] = unread;

        if (unread > prevUnread && newestIncomingMsg) {
          playSoftPrivateMessageSound();
          const senderDisplay =
            (chatMeta && chatMeta.otherName) ||
            (latestUsersMap[otherUid] && latestUsersMap[otherUid].name) ||
            newestIncomingMsg.name ||
            "عضو";
          showIncomingPrivateBanner(otherUid, senderDisplay, newestIncomingMsg.text);
        }
      }

      updatePrivateTabNotification();
      renderOnlineUsers(myUid);
      renderPrivateChatsList();
    });

    unreadWatchersByChatId[chatId] = unsub;
  });
}

function renderPrivateChatsList() {
  const list = $("privateChatsList");
  if (!list) return;

  list.innerHTML = "";
  const queryText = normalizeSearchText(
    $("privateSearchInput") ? $("privateSearchInput").value : ""
  );

  const entries = Object.entries(latestPrivateChatsMap || {}).filter(([, data]) => {
    if (!queryText) return true;
    return normalizeSearchText(data && data.otherName).includes(queryText);
  });

  if (entries.length === 0) {
    const p = document.createElement("p");
    p.textContent = queryText
      ? "لا توجد محادثات مطابقة للبحث"
      : "لسه مفيش محادثات خاصة";
    list.appendChild(p);
    return;
  }

  entries.sort(([, a], [, b]) => {
    const unreadA = a && a.otherUid ? (unreadCountBySender[a.otherUid] || 0) : 0;
    const unreadB = b && b.otherUid ? (unreadCountBySender[b.otherUid] || 0) : 0;
    if (unreadA > 0 && unreadB === 0) return -1;
    if (unreadB > 0 && unreadA === 0) return 1;
    return (Number(b && b.updatedAt) || 0) - (Number(a && a.updatedAt) || 0);
  });

  entries.forEach(([, data]) => {
    const otherUid = data.otherUid;
    const unreadCount = otherUid ? (unreadCountBySender[otherUid] || 0) : 0;

    const button = document.createElement("button");
    button.className = "private-chat-item";
    if (unreadCount > 0) button.classList.add("has-unread");

    const titleSpan = document.createElement("span");
    titleSpan.textContent = "♠ " + (data.otherName || "عضو") + getRoleBadge(otherUid);
    button.appendChild(titleSpan);

    if (unreadCount > 0) {
      const badge = document.createElement("span");
      badge.className = "unread-count-badge";
      badge.textContent = " • " + formatUnreadLabel(unreadCount);
      button.appendChild(badge);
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

  const onlineQuery = normalizeSearchText(
    $("onlineSearchInput") ? $("onlineSearchInput").value : ""
  );

  let count = 0;

  const sortedUsers = Object.entries(users).sort(([uidA], [uidB]) => {
    const unreadA = unreadCountBySender[uidA] || 0;
    const unreadB = unreadCountBySender[uidB] || 0;
    if (unreadA > 0 && unreadB === 0) return -1;
    if (unreadB > 0 && unreadA === 0) return 1;
    return 0;
  });

  sortedUsers.forEach(([uid, data]) => {
    if (!data || data.online !== true) return;

    const baseName = uid === OWNER_UID ? "♠ ALJOKER" : (data.name || "عضو");
    const mutedTag = isMutedNow(uid) ? " 🔇" : "";
    const displayName = baseName + getRoleBadge(uid) + mutedTag;

    if (onlineQuery && !normalizeSearchText(displayName).includes(onlineQuery)) {
      return;
    }

    count++;

    const unreadCount = unreadCountBySender[uid] || 0;

    const row = document.createElement("div");
    row.className = "online-user";
    if (unreadCount > 0) row.classList.add("has-unread");

    const dot = document.createElement("span");
    dot.className = "online-dot";

    const username = document.createElement("span");
    username.className = "online-name";
    username.textContent =
      displayName +
      (data.age ? " (" + data.age + " سنة)" : " (السن غير محدد)") +
      (uid === currentUid ? " (أنت)" : "");

    row.append(dot, username);

    if (unreadCount > 0) {
      const badge = document.createElement("span");
      badge.className = "unread-count-badge";
      badge.textContent = " • " + formatUnreadLabel(unreadCount);
      row.appendChild(badge);
    }

    if (isModerator(currentUid) && uid !== OWNER_UID && uid !== currentUid) {
      const modGroup = document.createElement("div");
      modGroup.className = "mod-actions-group";

      const muteBtn = document.createElement("button");
      muteBtn.type = "button";
      muteBtn.className = "mod-action-btn";
      muteBtn.textContent = isMutedNow(uid) ? "فك الكتم" : "🔇 كتم";
      muteBtn.onclick = e => {
        e.stopPropagation();
        toggleMuteUser(uid, data.name || "عضو");
      };
      modGroup.appendChild(muteBtn);

      const kickBtn = document.createElement("button");
      kickBtn.type = "button";
      kickBtn.className = "mod-action-btn danger";
      kickBtn.textContent = "🚪 إخراج";
      kickBtn.onclick = e => {
        e.stopPropagation();
        kickUserFromChat(uid, data.name || "عضو");
      };
      modGroup.appendChild(kickBtn);

      if (isOwner(currentUid)) {
        const roleBtn = document.createElement("button");
        roleBtn.type = "button";
        roleBtn.className = "mod-action-btn";
        roleBtn.textContent = moderatorsMap[uid] === true ? "إزالة الإشراف" : "⭐ مشرف";
        roleBtn.onclick = e => {
          e.stopPropagation();
          toggleModeratorRole(uid, data.name || "عضو");
        };
        modGroup.appendChild(roleBtn);
      }

      row.appendChild(modGroup);
    }

    if (uid !== currentUid) {
      row.style.cursor = "pointer";
      row.onclick = () => {
        openPrivateChat(uid, data.name || "عضو");
      };
    }

    container.appendChild(row);
  });

  if (count === 0) {
    container.textContent = onlineQuery
      ? "لا يوجد متصلون يطابقون البحث"
      : "لا يوجد أعضاء متصلون حالياً";
  }
}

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

function makeLoginEmail(name) {
  let hash = 2166136261;
  const value = name.trim().toLowerCase();

  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  return "joker" + (hash >>> 0).toString(16) + "@aljoker-login.com";
}


function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("اتأخر أكتر من " + (ms / 1000) + " ثانية عند: " + label)), ms)
    )
  ]);
}

function showMessage(text) {
  if ($("message")) $("message").textContent = text;
}

function showChatNotice(text) {
  if ($("chatNotice")) $("chatNotice").textContent = text;
}

function showPage(page) {
  if (page !== "privateChat" && currentPrivateChat) {
    stopPrivateChatSession();
  }

  if (page !== "public" && activePublicReply) {
    activePublicReply = null;
    renderReplyBar("public");
  }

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
    stopPrivateChatSession();
    showPage("private");
  };
}

function stopAllListeners() {
  if (stopMessages) stopMessages();
  if (stopOnlineUsers) stopOnlineUsers();
  if (stopPrivateChats) stopPrivateChats();
  if (stopModerators) stopModerators();
  if (stopMutes) stopMutes();
  if (stopKicked) stopKicked();
  if (stopReports) stopReports();
  if (stopMyMuteStatus) stopMyMuteStatus();
  if (stopMyKickStatus) stopMyKickStatus();
  stopPrivateChatSession();
  clearUnreadWatchers();

  moderatorsMap = {};
  mutesMap = {};
  kickedMap = {};
  reportsMap = {};
  myActiveMuteUntil = 0;
  activePublicReply = null;
  renderReplyBar("public");

  stopMessages = null;
  stopOnlineUsers = null;
  stopPrivateChats = null;
  stopModerators = null;
  stopMutes = null;
  stopKicked = null;
  stopReports = null;
  stopMyMuteStatus = null;
  stopMyKickStatus = null;
}

if ($("saveProfileBtn")) {
  $("saveProfileBtn").onclick = async () => {
    if (profileSaving) return;

    const name = $("name") ? $("name").value.trim() : "";
    const age = $("age") ? Number($("age").value) : 0;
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
        online: false
      });

      const privateUserRef = ref(db, "privateUsers/" + currentUser.uid);
      const oldPrivateUser = await get(privateUserRef);

      if (oldPrivateUser.exists()) {
        await update(privateUserRef, { age: age });
      } else {
        await set(privateUserRef, {
          age: age,
          createdAt: Date.now()
        });
      }

      if ($("authSection")) $("authSection").hidden = true;
      if ($("chatSection")) $("chatSection").hidden = false;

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
    showMessage("1) تم الضغط على الزرار...");
    if (loginRunning) { showMessage("الدخول شغال بالفعل، استنى..."); return; }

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
      showMessage("2) بتحقق من الاسم وكلمة السر...");
      const result = await withTimeout(signInWithEmailAndPassword(auth, email, password), 20000, "التحقق من كلمة السر");

      currentUser = result.user;
      showMessage("3) كلمة السر صح، بحمّل الحساب...");

      if (!isOwner(currentUser.uid)) {
        const kickSnap = await get(ref(db, "moderation/kicked/" + currentUser.uid));
        if (kickSnap.exists()) {
          await signOut(auth);
          showMessage("حسابك تم إخراجه من الدردشة");
          return;
        }
      }

      const snapshot = await withTimeout(get(ref(db, "publicProfiles/" + currentUser.uid)), 20000, "قراءة الملف الشخصي");

      if (!snapshot.exists()) {
        showMessage("الحساب موجود لكن بيانات الملف الشخصي غير موجودة");
        return;
      }

      currentName = snapshot.val().name;
      showMessage("4) بفتح الشات...");

      if ($("authSection")) $("authSection").hidden = true;
      if ($("chatSection")) $("chatSection").hidden = false;

      await withTimeout(startChat(currentUser), 20000, "تشغيل الشات");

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

  if (!user) {
    if ($("authSection")) $("authSection").hidden = false;
    if ($("chatSection")) $("chatSection").hidden = true;
    return;
  }

  try {
    if (!isOwner(user.uid)) {
      const kickSnap = await get(ref(db, "moderation/kicked/" + user.uid));
      if (kickSnap.exists()) {
        await signOut(auth);
        if ($("authSection")) $("authSection").hidden = false;
        if ($("chatSection")) $("chatSection").hidden = true;
        showMessage("حسابك تم إخراجه من الدردشة");
        return;
      }
    }

    const snapshot = await get(ref(db, "publicProfiles/" + user.uid));

    if (!snapshot.exists() || !snapshot.val().name) {
      if ($("authSection")) $("authSection").hidden = false;
      if ($("chatSection")) $("chatSection").hidden = true;
      return;
    }

    currentName = snapshot.val().name;

    if ($("authSection")) $("authSection").hidden = true;
    if ($("chatSection")) $("chatSection").hidden = false;

    await startChat(user);
  } catch (error) {
    showMessage("حصل خطأ: " + error.message);
  }
});

function attachStaffListeners(user) {
  stopModerators = onValue(
    ref(db, "moderators"),
    snap => {
      moderatorsMap = snap.val() || {};
      updateStaffUi();
      renderPrivateChatsList();

      const canMod = isModerator(user.uid);

      if (canMod && !stopMutes) {
        stopMutes = onValue(
          ref(db, "moderation/mutes"),
          mSnap => {
            mutesMap = mSnap.val() || {};
            renderOnlineUsers(user.uid);
          },
          () => {}
        );
      } else if (!canMod && stopMutes) {
        stopMutes();
        stopMutes = null;
        mutesMap = {};
      }

      if (canMod && !stopKicked) {
        stopKicked = onValue(
          ref(db, "moderation/kicked"),
          kSnap => {
            kickedMap = kSnap.val() || {};
          },
          () => {}
        );
      } else if (!canMod && stopKicked) {
        stopKicked();
        stopKicked = null;
        kickedMap = {};
      }

      if (canMod && !stopReports) {
        stopReports = onValue(
          ref(db, "reports"),
          rSnap => {
            reportsMap = rSnap.val() || {};
            updateStaffUi();
          },
          () => {}
        );
      } else if (!canMod && stopReports) {
        stopReports();
        stopReports = null;
        reportsMap = {};
        updateStaffUi();
      }
    },
    () => {}
  );
}

async function startChat(user) {
  if (activeChatUid === user.uid) return;

  activeChatUid = user.uid;

  try {
    const userRef = ref(db, "publicProfiles/" + user.uid);
    const onlineRef = ref(db, "publicProfiles/" + user.uid + "/online");

    await onDisconnect(onlineRef).set(false);
    await update(userRef, { online: true });

    if ($("welcome")) {
      $("welcome").textContent = "أهلاً يا " + currentName + getRoleBadge(user.uid);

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

    ensureDeleteChatButton();
    ensureReportsTabButton();
    ensureReportsSection();
    bindAutoScrollContainer($("messages"), "publicScrollBottomBtn");
    bindAutoScrollContainer($("privateMessages"), "privateScrollBottomBtn");
    ensureReplyBar("publicReplyBar", $("messageInput"));
    ensureReplyBar("privateReplyBar", $("privateMessageInput"));

    showPage("online");
    attachMyModerationGuards(user);
    attachStaffListeners(user);

    stopOnlineUsers = onValue(
      ref(db, "publicProfiles"),
      snapshot => {
        latestUsersMap = snapshot.val() || {};
        renderOnlineUsers(user.uid);
      },
      error => showChatNotice(error.message)
    );

    stopPrivateChats = onValue(
      ref(db, "userChats/" + user.uid),
      snapshot => {
        latestPrivateChatsMap = snapshot.val() || {};
        syncUnreadListeners(user.uid, latestPrivateChatsMap);
        renderPrivateChatsList();
      },
      error => showChatNotice(error.message)
    );

    if ($("messages")) $("messages").innerHTML = "";

    const publicMessagesQuery = query(ref(db, "messages"), limitToLast(100));
    stopMessages = onChildAdded(
      publicMessagesQuery,
      snap => {
        const data = snap.val();
        if (!data || !$("messages")) return;

        appendMessageToContainer(
          $("messages"),
          data,
          currentUser ? currentUser.uid : user.uid,
          "publicScrollBottomBtn",
          snap.key,
          "public"
        );
      },
      error => showChatNotice(error.message)
    );

    showChatNotice("");
  } catch (error) {
    activeChatUid = null;
    showChatNotice("تعذر تشغيل الشات: " + error.message);
    throw error;
  }
}

async function openPrivateChat(otherUid, otherName) {
  if (!currentUser || !otherUid || otherUid === currentUser.uid) return;

  try {
    showChatNotice("جاري فتح المحادثة...");

    stopPrivateChatSession();

    const myUid = currentUser.uid;
    const chatId = getChatId(myUid, otherUid);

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
      updatedAt: Date.now()
    });

    await update(ref(db, "userChats/" + otherUid + "/" + chatId), {
      otherUid: myUid,
      otherName: currentName,
      updatedAt: Date.now()
    });

    currentPrivateChat = chatId;
    currentPrivateOtherUid = otherUid;
    currentPrivateOtherName = otherName || "عضو";
    otherUserLastReadAt = 0;

    if ($("chatTopBanner")) {
      $("chatTopBanner").hidden = true;
    }

    if ($("privateChatTitle")) {
      $("privateChatTitle").textContent = "محادثة مع " + currentPrivateOtherName;
    }

    ensureDeleteChatButton();
    const indicator = ensureTypingIndicator();
    indicator.textContent = "";

    if ($("privateMessages")) $("privateMessages").innerHTML = "";

    showPage("privateChat");
    ensureReplyBar("privateReplyBar", $("privateMessageInput"));
    renderReplyBar("private");
    await markPrivateChatAsRead(otherUid, chatId);

    const otherChatMetaRef = ref(db, "userChats/" + otherUid + "/" + chatId + "/lastReadAt");
    stopOtherReadListener = onValue(otherChatMetaRef, snap => {
      otherUserLastReadAt = Number(snap.val() || 0);
      refreshPrivateReadTicks();
    });

    const otherTypingRef = ref(db, "privateChats/" + chatId + "/typing/" + otherUid);
    stopTypingListener = onValue(otherTypingRef, snap => {
      const typingData = snap.val();
      const freshTyping =
        typingData && Number(typingData.updatedAt || 0) > Date.now() - 4500;

      if (freshTyping) {
        const who = typingData.name || currentPrivateOtherName || "عضو";
        indicator.textContent = `✍️ ${who} يكتب الآن...`;
      } else {
        indicator.textContent = "";
      }
    });

    const privateMsgsQuery = query(
      ref(db, "privateChats/" + chatId + "/messages"),
      limitToLast(100)
    );

    stopPrivateMessages = onChildAdded(
      privateMsgsQuery,
      snap => {
        const data = snap.val();
        if (!data || !$("privateMessages")) return;

        appendMessageToContainer(
          $("privateMessages"),
          data,
          currentUser.uid,
          "privateScrollBottomBtn",
          snap.key,
          "private"
        );

        if (data.uid !== currentUser.uid) {
          indicator.textContent = "";
          markPrivateChatAsRead(otherUid, chatId);
        }
      },
      error => showChatNotice(error.message)
    );

    showChatNotice("");
  } catch (error) {
    showChatNotice("تعذر فتح المحادثة: " + error.message);
  }
}

if ($("sendBtn")) {
  $("sendBtn").onclick = async () => {
    const text = $("messageInput") ? $("messageInput").value.trim() : "";

    if (!text || !currentUser) return;

    if (!isOwner(currentUser.uid) && myActiveMuteUntil > Date.now()) {
      const mins = Math.max(1, Math.ceil((myActiveMuteUntil - Date.now()) / 60000));
      showChatNotice(`أنت مكتوم لمدة ${mins} دقيقة تقريبًا 🔇`);
      return;
    }

    try {
      const payload = {
        uid: currentUser.uid,
        name: currentName,
        text: text,
        time: Date.now()
      };

      if (activePublicReply) {
        payload.replyTo = activePublicReply;
      }

      await push(ref(db, "messages"), payload);

      activePublicReply = null;
      renderReplyBar("public");

      if ($("messageInput")) $("messageInput").value = "";
      showChatNotice("");
    } catch (error) {
      showChatNotice(error.message);
    }
  };
}

if ($("sendPrivateBtn")) {
  $("sendPrivateBtn").onclick = async () => {
    const text = $("privateMessageInput") ? $("privateMessageInput").value.trim() : "";

    if (!text || !currentUser || !currentPrivateChat || !currentPrivateOtherUid) return;

    if (!isOwner(currentUser.uid) && myActiveMuteUntil > Date.now()) {
      const mins = Math.max(1, Math.ceil((myActiveMuteUntil - Date.now()) / 60000));
      showChatNotice(`أنت مكتوم لمدة ${mins} دقيقة تقريبًا 🔇`);
      return;
    }

    try {
      const now = Date.now();

      if (typingStopTimer) {
        clearTimeout(typingStopTimer);
        typingStopTimer = null;
      }
      await setMyTypingState(false);

      const payload = {
        uid: currentUser.uid,
        name: currentName,
        text: text,
        time: now
      };

      if (activePrivateReply) {
        payload.replyTo = activePrivateReply;
      }

      await push(ref(db, "privateChats/" + currentPrivateChat + "/messages"), payload);

      activePrivateReply = null;
      renderReplyBar("private");

      await update(ref(db, "userChats/" + currentUser.uid + "/" + currentPrivateChat), {
        otherUid: currentPrivateOtherUid,
        otherName: currentPrivateOtherName,
        updatedAt: now,
        lastReadAt: now
      });

      await update(ref(db, "userChats/" + currentPrivateOtherUid + "/" + currentPrivateChat), {
        otherUid: currentUser.uid,
        otherName: currentName,
        updatedAt: now
      });

      if ($("privateMessageInput")) $("privateMessageInput").value = "";
      showChatNotice("");
    } catch (error) {
      showChatNotice("تعذر إرسال الرسالة: " + error.message);
    }
  };
}

if ($("messageInput")) {
  $("messageInput").addEventListener("keydown", event => {
    if (event.key === "Enter" && $("sendBtn")) {
      $("sendBtn").click();
    }
  });
}

if ($("privateMessageInput")) {
  $("privateMessageInput").addEventListener("input", () => {
    if ($("privateMessageInput").value.trim()) {
      notifyTypingActivity();
    } else {
      setMyTypingState(false);
    }
  });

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
      stopPrivateChatSession();
      await set(ref(db, "publicProfiles/" + currentUser.uid + "/online"), false);
      await signOut(auth);
      showChatNotice("");
    } catch (error) {
      showChatNotice("تعذر تسجيل الخروج: " + error.message);
    }
  };
}

console.log("ALJOKER SCRIPT WORKING v7");
