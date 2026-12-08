window.addEventListener("error", function (e) {
  if (e.target && e.target.tagName === "SCRIPT") {
    return;
  }
}, true);

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signOut,
  createUserWithEmailAndPassword, signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  getDatabase, ref, push, set, get, update, remove,
  onValue, onChildAdded, onChildRemoved, onDisconnect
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

const OWNER_UIDS = new Set([
  "6wTRSXCRNRZ5JgX9n9MpxF7v2fP2",
  "AG5UvSwpqhZC9x9ncbRKOfp0qFu2"
]);
const OWNER_UID = "6wTRSXCRNRZ5JgX9n9MpxF7v2fP2";

let currentUser = null, currentName = "", activeChatUid = null;
let currentChat = null, otherUid = null, otherName = "";
let stops = [], stopPrivate = [], stopReports = null;
let moderators = {}, bannedUsers = {}, muteUntil = 0, otherReadAt = 0;
let lastUsers = {}, lastChats = {};
let mediaPermissions = {};
let unreadPrivateByUid = {};
let lastPrivateAlert = null;
let chatWatchers = {};
const reply = { public: null, private: null };
let profileSaving = false, loginRunning = false;

function store(key, value) {
  try {
    if (value === undefined) return window.localStorage.getItem(key);
    window.localStorage.setItem(key, value);
  } catch (_) {}
  return null;
}

let soundOn = store("aljoker_sound") !== "off";
let defaultAllowMedia = store("aljoker_allow_media") !== "off";

function makeLoginEmail(name) {
  let hash = 2166136261;
  const value = name.trim().toLowerCase();
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return "joker" + (hash >>> 0).toString(16) + "@aljoker-login.com";
}

const cleanDisplayName = name =>
  String(name || "")
    .replace(/\bOWNER\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

const showMessage = t => { if ($("message")) $("message").textContent = t; };
const showChatNotice = t => { if ($("chatNotice")) $("chatNotice").textContent = t; };
const isOwner = uid => Boolean(uid && OWNER_UIDS.has(uid));
const isMod = uid => Boolean(uid && (isOwner(uid) || moderators[uid] === true));
const isBanned = uid => Boolean(uid && !isOwner(uid) && bannedUsers[uid] && bannedUsers[uid].banned);
const badge = uid => isOwner(uid) ? " 👑" : (moderators[uid] === true ? " ⭐" : "");
const truncate = (t, n = 60) => { t = String(t || ""); return t.length > n ? t.slice(0, n) + "..." : t; };
const norm = t => String(t || "").trim().toLowerCase()
  .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[\u064B-\u065F]/g, "");

function fmtTime(ts) {
  const n = Number(ts);
  if (!n) return "";
  try {
    return new Date(n).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
  } catch (_) { return ""; }
}

// ---------- الصوت ----------
let audioCtx = null, lastBeep = 0;

function unlockAudio() {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  } catch (_) {}
}

document.addEventListener("pointerdown", unlockAudio, { passive: true });
document.addEventListener("keydown", unlockAudio, { passive: true });

function playSound() {
  if (!soundOn || Date.now() - lastBeep < 600) return;
  lastBeep = Date.now();
  unlockAudio();
  try {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.19);
  } catch (_) {}
}

function updateSoundBtn() {
  const b = $("toggleSoundBtn");
  if (!b) return;
  b.textContent = soundOn ? "🔊 الصوت مفعل" : "🔇 الصوت مكتوم";
  b.classList.toggle("muted", !soundOn);
}

if ($("toggleSoundBtn")) {
  $("toggleSoundBtn").onclick = () => {
    soundOn = !soundOn;
    store("aljoker_sound", soundOn ? "on" : "off");
    updateSoundBtn();
    if (soundOn) {
      unlockAudio();
      playSound();
    }
  };
}
updateSoundBtn();

// ---------- الإعدادات والسماح بالوسائط ----------
let mediaToggleBtn = null;

function canOtherReceiveMedia() {
  if (!currentChat || !otherUid) return false;
  return mediaPermissions[otherUid] === true;
}

function canMeReceiveMedia() {
  if (!currentChat || !currentUser) return defaultAllowMedia;
  if (typeof mediaPermissions[currentUser.uid] === "boolean") {
    return mediaPermissions[currentUser.uid];
  }
  return defaultAllowMedia;
}

async function setMyMediaPermission(allow) {
  defaultAllowMedia = Boolean(allow);
  store("aljoker_allow_media", defaultAllowMedia ? "on" : "off");
  if (currentUser) {
    try {
      await update(ref(db, "publicProfiles/" + currentUser.uid), { allowMedia: defaultAllowMedia });
      if (currentChat) {
        await set(ref(db, "privateChats/" + currentChat + "/mediaPermissions/" + currentUser.uid), defaultAllowMedia);
      }
    } catch (_) {}
  }
  updateMediaUi();
}

function updateMediaUi() {
  const imgBtn = $("privateImageBtn");
  if (imgBtn) {
    imgBtn.style.display = "";
    const allowedByOther = canOtherReceiveMedia();
    imgBtn.disabled = !allowedByOther;
    imgBtn.title = allowedByOther ? "إرسال صورة" : "الطرف الآخر لم يفعّل السماح بالوسائط";
    imgBtn.style.opacity = allowedByOther ? "1" : "0.55";
  }

  if (mediaToggleBtn) {
    const mine = canMeReceiveMedia();
    mediaToggleBtn.textContent = mine ? "🖼️ الوسائط: مسموح (إيقاف)" : "🚫 الوسائط: غير مسموح (سماح)";
  }
}

function ensureSettingsAndMediaControls() {
  const menu = $("privateMenu");
  if (menu && !$("toggleMediaPermBtn")) {
    mediaToggleBtn = document.createElement("button");
    mediaToggleBtn.type = "button";
    mediaToggleBtn.id = "toggleMediaPermBtn";
    mediaToggleBtn.textContent = "🖼️ السماح بالوسائط";
    mediaToggleBtn.onclick = async () => {
      if ($("privateMenu")) $("privateMenu").hidden = true;
      await setMyMediaPermission(!canMeReceiveMedia());
      showChatNotice(
        canMeReceiveMedia()
          ? "تم تفعيل السماح بالوسائط"
          : "تم إيقاف السماح بالوسائط"
      );
    };
    menu.prepend(mediaToggleBtn);
  }

  const chatSec = $("chatSection");
  if (chatSec && !$("jokerSettingsBar")) {
    const bar = document.createElement("div");
    bar.id = "jokerSettingsBar";
    bar.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px;margin:8px 0;border-radius:10px;background:rgba(255,255,255,0.05);font-size:12px;";

    const title = document.createElement("strong");
    title.textContent = "⚙️ الإعدادات:";

    const mediaPrefBtn = document.createElement("button");
    mediaPrefBtn.type = "button";
    mediaPrefBtn.id = "globalMediaPrefBtn";
    const refreshPrefLabel = () => {
      mediaPrefBtn.textContent = defaultAllowMedia
        ? "🖼️ السماح بالوسائط: مفعل"
        : "🚫 السماح بالوسائط: متوقف";
    };
    refreshPrefLabel();
    mediaPrefBtn.onclick = async () => {
      await setMyMediaPermission(!defaultAllowMedia);
      refreshPrefLabel();
      showChatNotice(defaultAllowMedia ? "تم تفعيل السماح بالوسائط" : "تم إيقاف السماح بالوسائط");
    };

    const testSoundBtn = document.createElement("button");
    testSoundBtn.type = "button";
    testSoundBtn.textContent = "🔔 تجربة الصوت";
    testSoundBtn.onclick = () => {
      unlockAudio();
      playSound();
    };

    const uidInfo = document.createElement("div");
    uidInfo.style.cssText = "width:100%;font-size:11px;opacity:0.8;user-select:all;";
    uidInfo.textContent = "معرف الحساب: " + (currentUser ? currentUser.uid : "");

    bar.append(title, mediaPrefBtn, testSoundBtn, uidInfo);
    const header = chatSec.querySelector("header") || chatSec.firstElementChild;
    if (header && header.nextSibling) {
      chatSec.insertBefore(bar, header.nextSibling);
    } else {
      chatSec.prepend(bar);
    }
  }
}

// ---------- التنقل ----------
function showPage(page) {
  if ($("onlinePage")) $("onlinePage").hidden = page !== "online";
  if ($("privatePage")) $("privatePage").hidden = page !== "private";
  if ($("privateChatPage")) $("privateChatPage").hidden = page !== "privateChat";
  if ($("publicPage")) $("publicPage").hidden = page !== "public";
  if ($("privateMenu")) $("privateMenu").hidden = true;
}

if ($("onlineTab")) $("onlineTab").onclick = () => showPage("online");
if ($("privateTab")) $("privateTab").onclick = () => showPage("private");
if ($("publicTab")) $("publicTab").onclick = () => showPage("public");

function closePrivateChat() {
  stopPrivate.forEach(fn => fn());
  stopPrivate = [];
  currentChat = null;
  otherUid = null;
  otherName = "";
  mediaPermissions = {};
  setReply("private", null);
  updateMediaUi();
}

if ($("backToPrivateBtn")) $("backToPrivateBtn").onclick = () => { closePrivateChat(); showPage("private"); };
if ($("privateMenuBtn")) {
  $("privateMenuBtn").onclick = () => {
    if ($("privateMenu")) $("privateMenu").hidden = !$("privateMenu").hidden;
  };
}
if ($("lockPrivateBtn")) $("lockPrivateBtn").style.display = "none";
if ($("blockPrivateUserBtn")) $("blockPrivateUserBtn").style.display = "none";

function stopAllListeners() {
  stops.forEach(fn => fn());
  stops = [];
  if (stopReports) { stopReports(); stopReports = null; }
  Object.values(chatWatchers).forEach(fn => fn());
  chatWatchers = {};
  unreadPrivateByUid = {};
  lastPrivateAlert = null;
  closePrivateChat();
}

// ---------- الرد ----------
function setReply(kind, data) {
  reply[kind] = data;
  if ($(kind + "ReplyPreview")) $(kind + "ReplyPreview").hidden = !data;
  if ($(kind + "ReplyText")) {
    $(kind + "ReplyText").textContent = data
      ? cleanDisplayName(data.name) + ": " + (data.text || (data.image ? "📷 صورة" : ""))
      : "";
  }
}
if ($("cancelPublicReply")) $("cancelPublicReply").onclick = () => setReply("public", null);
if ($("cancelPrivateReply")) $("cancelPrivateReply").onclick = () => setReply("private", null);

// ---------- السحب للرد (يمين وشمال) ----------
function attachSwipeToReply(row, msgEl, onTriggerReply) {
  let startX = 0, startY = 0, currentX = 0, swiping = false;
  const threshold = 55;

  const badgeIcon = document.createElement("span");
  badgeIcon.textContent = "↩";
  badgeIcon.style.cssText =
    "position:absolute;top:50%;transform:translateY(-50%) scale(0.7);opacity:0;transition:opacity .12s,transform .12s;font-size:16px;pointer-events:none;color:#38bdf8;";
  row.style.position = "relative";
  row.appendChild(badgeIcon);

  row.addEventListener("touchstart", e => {
    if (!e.touches || e.touches.length !== 1) return;
    if (e.target.closest("button, img")) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    currentX = 0;
    swiping = false;
    msgEl.style.transition = "none";
  }, { passive: true });

  row.addEventListener("touchmove", e => {
    if (!e.touches || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;

    if (!swiping && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      swiping = true;
    }
    if (!swiping) return;

    const clamped = Math.max(-80, Math.min(80, dx));
    currentX = clamped;
    msgEl.style.transform = "translateX(" + clamped + "px)";

    const progress = Math.min(1, Math.abs(clamped) / threshold);
    badgeIcon.style.opacity = String(progress);
    badgeIcon.style.transform = "translateY(-50%) scale(" + (0.7 + progress * 0.35) + ")";
    if (clamped >= 0) {
      badgeIcon.style.left = "6px";
      badgeIcon.style.right = "auto";
    } else {
      badgeIcon.style.right = "6px";
      badgeIcon.style.left = "auto";
    }
  }, { passive: true });

  const finishSwipe = () => {
    if (!swiping) return;
    const triggered = Math.abs(currentX) >= threshold;
    msgEl.style.transition = "transform .18s ease";
    msgEl.style.transform = "translateX(0px)";
    badgeIcon.style.opacity = "0";
    badgeIcon.style.transform = "translateY(-50%) scale(0.7)";
    if (triggered) onTriggerReply();
    swiping = false;
    currentX = 0;
  };

  row.addEventListener("touchend", finishSwipe);
  row.addEventListener("touchcancel", finishSwipe);
}

// ---------- بناء الرسائل ----------
function setTick(tk) {
  const read = otherReadAt >= Number(tk.dataset.time || 0);
  tk.textContent = read ? "✓✓" : "✓";
  tk.classList.toggle("read", read);
}
function refreshTicks() {
  document.querySelectorAll("#privateMessages .message-ticks").forEach(setTick);
}

function smallBtn(text, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "delete-msg-btn";
  b.textContent = text;
  b.onclick = onClick;
  return b;
}

function buildMessage(snap, kind, base) {
  const d = snap.val();
  if (!d || !currentUser) return null;
  const mine = d.uid === currentUser.uid;

  const row = document.createElement("div");
  row.className = "message-row " + (mine ? "sent" : "received");
  row.dataset.id = snap.key;

  const msg = document.createElement("div");
  msg.className = "message";

  const who = document.createElement("strong");
  const senderLabel = mine ? cleanDisplayName(currentName) : cleanDisplayName(d.name || "عضو");
  who.textContent = (senderLabel || (mine ? "أنت" : "عضو")) + badge(d.uid);
  msg.append(who);

  if (d.replyTo) {
    const q = document.createElement("div");
    q.className = "quoted-reply-box";
    const qs = document.createElement("span");
    qs.className = "quoted-reply-sender";
    qs.textContent = cleanDisplayName(d.replyTo.name) || "عضو";
    const qt = document.createElement("span");
    qt.className = "quoted-reply-text";
    qt.textContent = d.replyTo.text || (d.replyTo.hasImage ? "📷 صورة" : "");
    q.append(qs, qt);
    q.onclick = () => {
      const target = row.parentNode && row.parentNode.querySelector('[data-id="' + d.replyTo.id + '"]');
      if (!target) return;
      target.scrollIntoView({ block: "center" });
      target.classList.add("highlight-target");
      setTimeout(() => target.classList.remove("highlight-target"), 1500);
    };
    msg.append(q);
  }

  if (d.image && typeof d.image === "string" && d.image.startsWith("data:image/")) {
    const img = document.createElement("img");
    img.src = d.image;
    img.alt = "صورة";
    img.style.cssText =
      "display:block;max-width:220px;max-height:240px;border-radius:10px;margin:6px 0;object-fit:cover;cursor:pointer;";
    img.onclick = () => window.open(d.image, "_blank");
    msg.append(img);
  }

  if (d.text) msg.append(document.createTextNode(d.text));

  const meta = document.createElement("span");
  meta.className = "message-meta";
  const tm = document.createElement("span");
  tm.className = "message-time";
  tm.textContent = fmtTime(d.time);
  meta.append(tm);

  if (kind === "private" && mine) {
    const tk = document.createElement("span");
    tk.className = "message-ticks";
    tk.dataset.time = d.time;
    setTick(tk);
    meta.append(tk);
  }

  const triggerReply = () => setReply(kind, {
    id: snap.key,
    name: cleanDisplayName(d.name) || "عضو",
    text: d.text ? truncate(d.text) : "📷 صورة",
    hasImage: Boolean(d.image)
  });

  meta.append(smallBtn("↩", triggerReply));

  if (mine || isMod(currentUser.uid)) {
    meta.append(smallBtn("🗑", async () => {
      if (!confirm("حذف هذه الرسالة؟")) return;
      try { await remove(ref(db, base + "/" + snap.key)); }
      catch (e) { showChatNotice("تعذر الحذف: " + e.message); }
    }));
  }

  msg.append(meta);
  row.append(msg);
  attachSwipeToReply(row, msg, triggerReply);
  return row;
}

function listenMessages(path, box, kind) {
  box.innerHTML = "";
  const started = Date.now();
  const stopAdd = onChildAdded(ref(db, path), snap => {
    const row = buildMessage(snap, kind, path);
    if (!row) return;
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
    const d = snap.val();
    if (d && d.uid !== currentUser.uid && Number(d.time || 0) > started) {
      playSound();
      if (kind === "private") markRead();
    }
  }, e => showChatNotice(e.message));

  const stopDel = onChildRemoved(ref(db, path), snap => {
    const el = box.querySelector('[data-id="' + snap.key + '"]');
    if (el) el.remove();
  });

  return () => { stopAdd(); stopDel(); };
}

function markRead() {
  if (!currentChat || !currentUser) return;
  set(ref(db, "privateChats/" + currentChat + "/reads/" + currentUser.uid), Date.now()).catch(() => {});
}

// ---------- الإرسال والصور ----------
async function send(kind, imageDataUrl = "") {
  const input = $(kind === "public" ? "messageInput" : "privateMessageInput");
  const text = input ? input.value.trim() : "";
  if ((!text && !imageDataUrl) || !currentUser) return;
  if (kind === "private" && !currentChat) return;

  if (kind === "public" && muteUntil > Date.now()) {
    showChatNotice("أنت مكتوم حتى " + fmtTime(muteUntil));
    return;
  }

  if (kind === "private" && imageDataUrl && !canOtherReceiveMedia()) {
    showChatNotice("الطرف الآخر لازم يفعّل السماح بالوسائط أولاً");
    return;
  }

  const safeName = cleanDisplayName(currentName) || "♠ ALJOKER";
  const data = {
    uid: currentUser.uid,
    name: safeName,
    text: text.slice(0, 1000),
    time: Date.now()
  };
  if (imageDataUrl) data.image = imageDataUrl;
  if (reply[kind]) data.replyTo = reply[kind];

  try {
    await push(
      ref(db, kind === "public" ? "messages" : "privateChats/" + currentChat + "/messages"),
      data
    );
    if (input) input.value = "";
    setReply(kind, null);
    showChatNotice("");
  } catch (e) {
    showChatNotice("تعذر الإرسال: " + e.message);
  }
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 800;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = () => reject(new Error("تعذر قراءة الصورة"));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("تعذر تحميل الملف"));
    reader.readAsDataURL(file);
  });
}

function setupPrivateImagePicker() {
  const btn = $("privateImageBtn");
  if (!btn) return;

  let fileInput = $("privateImageFileInput");
  if (!fileInput) {
    fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.id = "privateImageFileInput";
    fileInput.style.display = "none";
    document.body.appendChild(fileInput);
  }

  btn.onclick = () => {
    if (!currentChat || !otherUid) return;
    if (!canOtherReceiveMedia()) {
      showChatNotice("لازم " + (otherName || "الطرف الآخر") + " يفعّل السماح بالوسائط الأول");
      return;
    }
    fileInput.value = "";
    fileInput.click();
  };

  fileInput.onchange = async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (!canOtherReceiveMedia()) {
      showChatNotice("الطرف الآخر لا يسمح بالوسائط");
      return;
    }
    try {
      showChatNotice("جاري تجهيز الصورة...");
      const dataUrl = await compressImageFile(file);
      await send("private", dataUrl);
    } catch (e) {
      showChatNotice("تعذر إرسال الصورة: " + e.message);
    }
  };
}
setupPrivateImagePicker();

if ($("sendBtn")) $("sendBtn").onclick = () => send("public");
if ($("sendPrivateBtn")) $("sendPrivateBtn").onclick = () => send("private");
if ($("messageInput")) $("messageInput").addEventListener("keydown", e => { if (e.key === "Enter") send("public"); });
if ($("privateMessageInput")) $("privateMessageInput").addEventListener("keydown", e => { if (e.key === "Enter") send("private"); });
if ($("broadcastBox")) $("broadcastBox").hidden = true;

// ---------- الإشراف والبلاغات والحظر ----------
async function toggleBan(uid, name, reason = "") {
  if (!currentUser || !isMod(currentUser.uid) || !uid || isOwner(uid)) return;
  try {
    const snap = await get(ref(db, "moderation/bans/" + uid));
    if (snap.exists() && snap.val().banned) {
      if (!confirm("فك الحظر عن " + (cleanDisplayName(name) || "العضو") + "؟")) return;
      await remove(ref(db, "moderation/bans/" + uid));
      showChatNotice("تم فك الحظر عن " + (cleanDisplayName(name) || "العضو"));
      return;
    }

    const finalReason = reason || prompt("سبب الحظر لـ " + (cleanDisplayName(name) || "العضو") + ":", "مخالفة قواعد الشات") || "";
    await set(ref(db, "moderation/bans/" + uid), {
      banned: true,
      by: currentUser.uid,
      reason: finalReason.trim(),
      time: Date.now()
    });
    showChatNotice("تم حظر " + (cleanDisplayName(name) || "العضو"));
  } catch (e) {
    showChatNotice("تعذر تنفيذ الحظر: " + e.message);
  }
}
