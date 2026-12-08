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
const OWNER_UID = "AG5UvSwpqhZC9x9ncbRKOfp0qFu2";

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

const showMessage = t => { if ($("message")) $("message").textContent = t; };
const showChatNotice = t => { if ($("chatNotice")) $("chatNotice").textContent = t; };
const isMod = uid => Boolean(uid && (uid === OWNER_UID || moderators[uid] === true));
const isBanned = uid => Boolean(uid && uid !== OWNER_UID && bannedUsers[uid] && bannedUsers[uid].banned);
const badge = uid => uid === OWNER_UID ? " 👑" : (moderators[uid] === true ? " ⭐" : "");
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

    bar.append(title, mediaPrefBtn, testSoundBtn);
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
      ? data.name + ": " + (data.text || (data.image ? "📷 صورة" : ""))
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
  who.textContent = (mine ? "أنت" : (d.name || "عضو")) + badge(d.uid);
  msg.append(who);

  if (d.replyTo) {
    const q = document.createElement("div");
    q.className = "quoted-reply-box";
    const qs = document.createElement("span");
    qs.className = "quoted-reply-sender";
    qs.textContent = d.replyTo.name || "عضو";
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
    name: d.name || "عضو",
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

  const data = {
    uid: currentUser.uid,
    name: currentName,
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
  if (!currentUser || !isMod(currentUser.uid) || !uid || uid === OWNER_UID) return;
  try {
    const snap = await get(ref(db, "moderation/bans/" + uid));
    if (snap.exists() && snap.val().banned) {
      if (!confirm("فك الحظر عن " + (name || "العضو") + "؟")) return;
      await remove(ref(db, "moderation/bans/" + uid));
      showChatNotice("تم فك الحظر عن " + (name || "العضو"));
      return;
    }

    const finalReason = reason || prompt("سبب الحظر لـ " + (name || "العضو") + ":", "مخالفة قواعد الشات");
    if (finalReason === null) return;

    await set(ref(db, "moderation/bans/" + uid), {
      banned: true,
      reason: String(finalReason).slice(0, 200),
      by: currentUser.uid,
      name: name || "",
      time: Date.now()
    });
    await update(ref(db, "publicProfiles/" + uid), { online: false });
    showChatNotice("تم حظر " + (name || "العضو") + " 🚫");
  } catch (e) {
    showChatNotice("تعذر تنفيذ الحظر: " + e.message);
  }
}

async function toggleMute(uid, name) {
  if (!currentUser || !isMod(currentUser.uid) || !uid || uid === OWNER_UID) return;
  try {
    const snap = await get(ref(db, "moderation/mutes/" + uid));
    const active = snap.exists() && Number(snap.val().until || 0) > Date.now();

    if (active) {
      if (!confirm("فك الكتم عن " + (name || "العضو") + "؟")) return;
      await remove(ref(db, "moderation/mutes/" + uid));
      showChatNotice("تم فك الكتم");
      return;
    }

    const input = prompt("مدة الكتم بالدقائق لـ " + (name || "العضو") + ":", "10");
    if (input === null) return;
    const minutes = Math.max(1, Math.min(1440, Number(input) || 10));
    await set(ref(db, "moderation/mutes/" + uid), {
      until: Date.now() + minutes * 60000,
      by: currentUser.uid,
      name: name || ""
    });
    showChatNotice("تم كتم " + (name || "العضو") + " لمدة " + minutes + " دقيقة");
  } catch (e) {
    showChatNotice("تعذر تنفيذ الكتم: " + e.message);
  }
}

function ensureBanUiInModeration() {
  const adminBox = $("adminModControls");
  if (!adminBox || $("banTargetUidInput")) return;

  const wrap = document.createElement("div");
  wrap.className = "mod-ban-box";
  wrap.style.cssText = "margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.12);display:flex;flex-wrap:wrap;gap:6px;";

  const input = document.createElement("input");
  input.type = "text";
  input.id = "banTargetUidInput";
  input.placeholder = "معرف العضو للحظر أو فك الحظر";
  input.style.cssText = "flex:1;min-width:160px;padding:6px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:#0f172a;color:#fff;";

  const banBtn = document.createElement("button");
  banBtn.type = "button";
  banBtn.id = "banUserBtn";
  banBtn.textContent = "🚫 حظر / فك حظر";
  banBtn.onclick = async () => {
    const uid = input.value.trim();
    if (!uid) return;
    const targetName = (lastUsers[uid] && lastUsers[uid].name) || "عضو";
    await toggleBan(uid, targetName);
    input.value = "";
  };

  wrap.append(input, banBtn);
  adminBox.append(wrap);
}

function ensureModerationDom() {
  const chatSec = $("chatSection");
  if (!chatSec) return;

  let panel = $("moderationPanel");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "moderationPanel";
    panel.style.cssText =
      "margin:12px 0;padding:12px;border-radius:12px;background:rgba(15,23,42,0.85);border:1px solid rgba(250,204,21,0.35);color:#fff;";
    chatSec.appendChild(panel);
  }

  let adminBox = $("adminModControls");
  if (!adminBox) {
    adminBox = document.createElement("div");
    adminBox.id = "adminModControls";
    adminBox.style.cssText = "margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.14);";

    const title = document.createElement("div");
    title.textContent = "👑 لوحة إدارة الأونر (المشرفين والحظر)";
    title.style.cssText = "font-weight:bold;margin-bottom:8px;color:#facc15;font-size:13px;";

    const modRow = document.createElement("div");
    modRow.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;";

    const modInput = document.createElement("input");
    modInput.type = "text";
    modInput.id = "modTargetUidInput";
    modInput.placeholder = "معرف العضو للإشراف";
    modInput.style.cssText = "flex:1;min-width:160px;padding:6px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:#0f172a;color:#fff;";

    const grantBtn = document.createElement("button");
    grantBtn.type = "button";
    grantBtn.id = "grantModBtn";
    grantBtn.textContent = "⭐ إضافة مشرف";

    const revokeBtn = document.createElement("button");
    revokeBtn.type = "button";
    revokeBtn.id = "revokeModBtn";
    revokeBtn.textContent = "❌ سحب إشراف";

    modRow.append(modInput, grantBtn, revokeBtn);
    adminBox.append(title, modRow);
    panel.prepend(adminBox);
  }

  let reportsHeader = $("reportsSectionTitle");
  if (!reportsHeader) {
    reportsHeader = document.createElement("div");
    reportsHeader.id = "reportsSectionTitle";
    reportsHeader.textContent = "🚩 لوحة البلاغات";
    reportsHeader.style.cssText = "font-weight:bold;margin:8px 0 6px;color:#f87171;font-size:13px;";
    panel.insertBefore(reportsHeader, $("reportsList") || $("moderationStatus") || null);
  }

  let reportsBox = $("reportsList");
  if (!reportsBox) {
    reportsBox = document.createElement("div");
    reportsBox.id = "reportsList";
    panel.appendChild(reportsBox);
  }

  let statusEl = $("moderationStatus");
  if (!statusEl) {
    statusEl = document.createElement("div");
    statusEl.id = "moderationStatus";
    statusEl.style.cssText = "margin-top:8px;font-size:12px;color:#38bdf8;";
    panel.appendChild(statusEl);
  }

  ensureBanUiInModeration();
  bindModerationButtons();
}

function bindModerationButtons() {
  const grantBtn = $("grantModBtn");
  if (grantBtn && !grantBtn.dataset.bound) {
    grantBtn.dataset.bound = "1";
    grantBtn.onclick = async () => {
      const uid = ($("modTargetUidInput") ? $("modTargetUidInput").value : "").trim();
      if (!uid || !currentUser || currentUser.uid !== OWNER_UID) return;
      try {
        await set(ref(db, "moderators/" + uid), true);
        if ($("moderationStatus")) $("moderationStatus").textContent = "تم تعيين المشرف ⭐";
        if ($("modTargetUidInput")) $("modTargetUidInput").value = "";
      } catch (e) {
        if ($("moderationStatus")) $("moderationStatus").textContent = "تعذر التعيين: " + e.message;
      }
    };
  }

  const revokeBtn = $("revokeModBtn");
  if (revokeBtn && !revokeBtn.dataset.bound) {
    revokeBtn.dataset.bound = "1";
    revokeBtn.onclick = async () => {
      const uid = ($("modTargetUidInput") ? $("modTargetUidInput").value : "").trim();
      if (!uid || !currentUser || currentUser.uid !== OWNER_UID) return;
      try {
        await remove(ref(db, "moderators/" + uid));
        if ($("moderationStatus")) $("moderationStatus").textContent = "تم سحب الإشراف";
        if ($("modTargetUidInput")) $("modTargetUidInput").value = "";
      } catch (e) {
        if ($("moderationStatus")) $("moderationStatus").textContent = "تعذر السحب: " + e.message;
      }
    };
  }
}

function renderReports(snap) {
  if (!$("moderationPanel")) return;
  let box = $("reportsList");
  if (!box) {
    box = document.createElement("div");
    box.id = "reportsList";
    $("moderationPanel").insertBefore(box, $("moderationStatus") || null);
  }
  box.innerHTML = "";
  const all = snap.val() || {};
  const ids = Object.keys(all);
  if (!ids.length) {
    box.textContent = "لا توجد بلاغات";
    return;
  }

  const issueOptions = [
    "إساءة أو ألفاظ غير لائقة",
    "إزعاج أو سبام",
    "محتوى غير مناسب",
    "انتحال أو مخالفة أخرى"
  ];

  ids.forEach(id => {
    const r = all[id] || {};
    const card = document.createElement("div");
    card.style.cssText = "padding:8px;margin:6px 0;border:1px solid rgba(255,255,255,.15);border-radius:8px;font-size:12px";

    const info = document.createElement("div");
    info.textContent =
      "🚩 " + (r.reporterName || "عضو") +
      " أبلغ عن " + (r.reportedName || "عضو") +
      (r.reason ? " — السبب: " + r.reason : "") +
      (r.issueType ? " [المشكلة: " + r.issueType + "]" : "");
    card.append(info);

    const issueRow = document.createElement("div");
    issueRow.style.cssText = "margin-top:6px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;";

    const select = document.createElement("select");
    select.style.cssText = "padding:4px;border-radius:6px;font-size:12px;background:#0f172a;color:#fff;";
    issueOptions.forEach(opt => {
      const o = document.createElement("option");
      o.value = opt;
      o.textContent = opt;
      if (r.issueType === opt) o.selected = true;
      select.append(o);
    });

    const saveIssueBtn = document.createElement("button");
    saveIssueBtn.type = "button";
    saveIssueBtn.textContent = "تحديد المشكلة";
    saveIssueBtn.onclick = async () => {
      try {
        await update(ref(db, "reports/" + id), { issueType: select.value });
        showChatNotice("تم تحديد المشكلة: " + select.value);
      } catch (e) {
        showChatNotice("تعذر حفظ المشكلة: " + e.message);
      }
    };

    issueRow.append(select, saveIssueBtn);
    card.append(issueRow);

    const actions = document.createElement("div");
    actions.className = "mod-actions-row";
    actions.style.cssText = "margin-top:6px;display:flex;flex-wrap:wrap;gap:6px;";

    if (r.reportedUid && r.reportedUid !== OWNER_UID) {
      const m = document.createElement("button");
      m.type = "button";
      m.textContent = "كتم / فك كتم";
      m.onclick = () => toggleMute(r.reportedUid, r.reportedName);
      actions.append(m);

      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "🚫 حظر العضو";
      b.onclick = async () => {
        if (!confirm("تأكيد حظر " + (r.reportedName || "العضو") + " بسبب: " + select.value + "؟")) return;
        await update(ref(db, "reports/" + id), { issueType: select.value, actionTaken: "banned" });
        await toggleBan(r.reportedUid, r.reportedName, select.value);
      };
      actions.append(b);
    }

    const d = document.createElement("button");
    d.type = "button";
    d.textContent = "حذف البلاغ";
    d.onclick = () => remove(ref(db, "reports/" + id)).catch(e => showChatNotice(e.message));
    actions.append(d);

    card.append(actions);
    box.append(card);
  });
}

function updatePanels() {
  if (!currentUser) return;
  ensureModerationDom();

  const mod = isMod(currentUser.uid);
  const owner = currentUser.uid === OWNER_UID;

  const panel = $("moderationPanel");
  if (panel) {
    panel.hidden = !mod;
    panel.style.display = mod ? "block" : "none";
  }

  const adminBox = $("adminModControls");
  if (adminBox) {
    adminBox.hidden = !owner;
    adminBox.style.display = owner ? "block" : "none";
  }

  if ($("clearPublicChatBtn")) $("clearPublicChatBtn").hidden = true;

  if (mod && !stopReports) {
    stopReports = onValue(ref(db, "reports"), renderReports, e => {
      if ($("moderationStatus")) $("moderationStatus").textContent = "تعذر تحميل البلاغات: " + e.message;
    });
  } else if (!mod && stopReports) {
    stopReports();
    stopReports = null;
  }
}

if ($("reportPrivateUserBtn")) {
  $("reportPrivateUserBtn").onclick = async () => {
    if ($("privateMenu")) $("privateMenu").hidden = true;
    if (!currentChat || !otherUid) return;
    const reason = prompt("سبب البلاغ:");
    if (reason === null) return;
    try {
      await push(ref(db, "reports"), {
        reporterUid: currentUser.uid,
        reporterName: currentName,
        reportedUid: otherUid,
        reportedName: otherName,
        chatId: currentChat,
        reason: reason.slice(0, 300),
        time: Date.now()
      });
      showChatNotice("تم إرسال البلاغ للإدارة 🚩");
    } catch (e) {
      showChatNotice("تعذر إرسال البلاغ: " + e.message);
    }
  };
}

if ($("deleteCurrentPrivateBtn")) {
  $("deleteCurrentPrivateBtn").onclick = async () => {
    if ($("privateMenu")) $("privateMenu").hidden = true;
    if (!currentChat || !confirm("حذف المحادثة من قائمتك؟")) return;
    const id = currentChat;
    try {
      await remove(ref(db, "userChats/" + currentUser.uid + "/" + id));
      closePrivateChat();
      showPage("private");
    } catch (e) {
      showChatNotice("تعذر الحذف: " + e.message);
    }
  };
}

// ---------- تنبيهات الرسائل الخاصة في الأونلاين ----------
function clearPrivateAlertFor(uid) {
  if (!uid) return;
  if (unreadPrivateByUid[uid]) delete unreadPrivateByUid[uid];
  if (lastPrivateAlert && lastPrivateAlert.senderUid === uid) lastPrivateAlert = null;
  renderOnline();
}

function handleIncomingPrivateAlert(chatId, senderUid, senderName, msgData) {
  if (!currentUser || !msgData || msgData.uid === currentUser.uid) return;
  if (Number(msgData.time || 0) <= Number(store("aljoker_boot_ts") || 0)) return;

  if (currentChat === chatId && $("privateChatPage") && !$("privateChatPage").hidden) {
    markRead();
    playSound();
    return;
  }

  const realSenderUid = msgData.uid || senderUid;
  const realSenderName = msgData.name || senderName || "عضو";
  const previewText = msgData.image && !msgData.text
    ? "📷 أرسل صورة"
    : truncate(msgData.text || "رسالة خاصة جديدة", 45);

  unreadPrivateByUid[realSenderUid] = (unreadPrivateByUid[realSenderUid] || 0) + 1;
  lastPrivateAlert = {
    senderUid: realSenderUid,
    senderName: realSenderName,
    preview: previewText,
    time: msgData.time || Date.now()
  };

  playSound();
  renderOnline();
}

function syncPrivateChatWatchers(chatsObj) {
  const activeIds = new Set(Object.keys(chatsObj || {}));

  Object.keys(chatWatchers).forEach(chatId => {
    if (!activeIds.has(chatId)) {
      chatWatchers[chatId]();
      delete chatWatchers[chatId];
    }
  });

  activeIds.forEach(chatId => {
    if (chatWatchers[chatId]) return;
    const chatMeta = chatsObj[chatId] || {};
    const qRef = ref(db, "privateChats/" + chatId + "/messages");

    const unsub = onChildAdded(qRef, snap => {
      const val = snap.val();
      if (!val) return;
      if (Number(val.time || 0) > Number(store("aljoker_boot_ts") || 0)) {
        handleIncomingPrivateAlert(chatId, chatMeta.otherUid, chatMeta.otherName, val);
      }
    }, () => {});

    chatWatchers[chatId] = unsub;
  });
}

// ---------- القوائم ----------
function renderOnline() {
  const box = $("onlineUsers");
  if (!box) return;
  const q = norm($("onlineSearchInput") ? $("onlineSearchInput").value : "");
  box.innerHTML = "";
  let n = 0;

  if (lastPrivateAlert) {
    const alertBar = document.createElement("div");
    alertBar.className = "private-alert-banner";
    alertBar.style.cssText =
      "display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;margin-bottom:10px;border-radius:10px;background:rgba(56,189,248,0.16);border:1px solid rgba(56,189,248,0.45);cursor:pointer;font-size:13px;";

    const info = document.createElement("div");
    info.innerHTML =
      "📩 <strong>رسالة خاصة جديدة من: " +
      (lastPrivateAlert.senderName || "عضو") +
      "</strong><div style='font-size:12px;opacity:.88;margin-top:2px;'>" +
      (lastPrivateAlert.preview || "") +
      "</div>";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.textContent = "فتح المحادثة";
    const openTarget = e => {
      if (e) e.stopPropagation();
      const targetUid = lastPrivateAlert.senderUid;
      const targetName = lastPrivateAlert.senderName || "عضو";
      clearPrivateAlertFor(targetUid);
      openPrivateChat(targetUid, targetName);
    };
    openBtn.onclick = openTarget;
    alertBar.onclick = openTarget;

    alertBar.append(info, openBtn);
    box.appendChild(alertBar);
  }

  Object.entries(lastUsers).forEach(([uid, d]) => {
    if (!d || d.online !== true || isBanned(uid)) return;
    const name = uid === OWNER_UID ? "ALJOKER" : (d.name || "عضو");
    if (q && !norm(name).includes(q)) return;
    n++;

    const unreadCount = unreadPrivateByUid[uid] || 0;
    const row = document.createElement("div");
    row.className = "online-user-card" + (unreadCount > 0 ? " has-unread-dm" : "");
    if (unreadCount > 0) {
      row.style.border = "1px solid rgba(56,189,248,0.6)";
      row.style.background = "rgba(56,189,248,0.08)";
    }

    const dot = document.createElement("span");
    dot.className = "online-dot";
    const nm = document.createElement("span");
    nm.className = "user-name";
    nm.textContent =
      name + badge(uid) +
      (d.age ? " (" + d.age + " سنة)" : "") +
      (currentUser && uid === currentUser.uid ? " (أنت)" : "");
    row.append(dot, nm);

    if (unreadCount > 0) {
      const badgeEl = document.createElement("span");
      badgeEl.className = "unread-dm-badge";
      badgeEl.textContent = "✉️ " + name + " (" + unreadCount + ")";
      badgeEl.style.cssText =
        "margin-inline-start:auto;padding:2px 8px;border-radius:999px;background:#0284c7;color:#fff;font-size:11px;font-weight:bold;";
      row.append(badgeEl);
    }

    if (currentUser && uid !== currentUser.uid) {
      row.style.cursor = "pointer";
      row.onclick = () => {
        clearPrivateAlertFor(uid);
        openPrivateChat(uid, d.name || "عضو");
      };
      if (isMod(currentUser.uid) && uid !== OWNER_UID) {
        const mb = document.createElement("button");
        mb.type = "button";
        mb.textContent = "🔇";
        mb.onclick = e => { e.stopPropagation(); toggleMute(uid, d.name); };
        row.append(mb);

        const bb = document.createElement("button");
        bb.type = "button";
        bb.textContent = "🚫";
        bb.onclick = e => { e.stopPropagation(); toggleBan(uid, d.name); };
        row.append(bb);
      }
    }
    box.appendChild(row);
  });

  if (!n) {
    const empty = document.createElement("div");
    empty.textContent = "لا يوجد أعضاء متصلون";
    box.appendChild(empty);
  }
}

function renderChats() {
  const list = $("privateChatsList");
  if (!list) return;
  const q = norm($("privateSearchInput") ? $("privateSearchInput").value : "");
  list.innerHTML = "";
  const entries = Object.entries(lastChats).filter(([, d]) => d && norm(d.otherName).includes(q));

  if (!entries.length) {
    list.textContent = Object.keys(lastChats).length ? "لا نتائج" : "لسه مفيش محادثات خاصة";
    return;
  }
  entries.forEach(([, d]) => {
    const b = document.createElement("button");
    b.className = "private-chat-item";
    b.textContent = "♠ " + (d.otherName || "عضو");
    b.onclick = () => {
      clearPrivateAlertFor(d.otherUid);
      openPrivateChat(d.otherUid, d.otherName || "عضو");
    };
    list.appendChild(b);
  });
}

if ($("onlineSearchInput")) $("onlineSearchInput").addEventListener("input", renderOnline);
if ($("privateSearchInput")) $("privateSearchInput").addEventListener("input", renderChats);

// ---------- المحادثة الخاصة ----------
async function openPrivateChat(uid, name) {
  if (!currentUser || uid === currentUser.uid) return;
  clearPrivateAlertFor(uid);
  try {
    showChatNotice("جاري فتح المحادثة...");
    const myUid = currentUser.uid;
    const chatId = [myUid, uid].sort().join("_");

    await update(ref(db, "privateChats/" + chatId), {
      members: { [myUid]: true, [uid]: true },
      updatedAt: Date.now()
    });
    await set(ref(db, "privateChats/" + chatId + "/mediaPermissions/" + myUid), defaultAllowMedia);
    await update(ref(db, "userChats/" + myUid + "/" + chatId), { otherUid: uid, otherName: name });
    await update(ref(db, "userChats/" + uid + "/" + chatId), { otherUid: myUid, otherName: currentName });

    closePrivateChat();
    currentChat = chatId;
    otherUid = uid;
    otherName = name;
    otherReadAt = 0;
    mediaPermissions = { [myUid]: defaultAllowMedia };

    if ($("privateChatTitle")) $("privateChatTitle").textContent = "محادثة مع " + name;
    if ($("privateChatStatus")) {
      $("privateChatStatus").textContent = lastUsers[uid] && lastUsers[uid].online ? "متصل الآن" : "غير متصل";
    }
    showPage("privateChat");
    updateMediaUi();

    stopPrivate.push(listenMessages("privateChats/" + chatId + "/messages", $("privateMessages"), "private"));
    stopPrivate.push(onValue(ref(db, "privateChats/" + chatId + "/reads/" + uid), s => {
      otherReadAt = Number(s.val() || 0);
      refreshTicks();
    }));
    stopPrivate.push(onValue(ref(db, "privateChats/" + chatId + "/mediaPermissions"), s => {
      mediaPermissions = s.val() || {};
      updateMediaUi();
    }));

    markRead();
    showChatNotice("");
  } catch (e) {
    showChatNotice("تعذر فتح المحادثة: " + e.message);
  }
}

// ---------- تشغيل الشات ----------
async function startChat(user) {
  if (activeChatUid === user.uid) return;

  try {
    const banSnap = await get(ref(db, "moderation/bans/" + user.uid));
    if (banSnap.exists() && banSnap.val().banned && user.uid !== OWNER_UID) {
      await signOut(auth);
      showMessage("تم حظر حسابك من الدخول إلى الشات" + (banSnap.val().reason ? ": " + banSnap.val().reason : ""));
      return;
    }

    activeChatUid = user.uid;
    store("aljoker_boot_ts", String(Date.now()));
    ensureSettingsAndMediaControls();
    ensureModerationDom();

    await onDisconnect(ref(db, "publicProfiles/" + user.uid + "/online")).set(false);
    await update(ref(db, "publicProfiles/" + user.uid), {
      online: true,
      allowMedia: defaultAllowMedia
    });

    if ($("welcome")) $("welcome").textContent = "أهلاً يا " + currentName;
    showPage("online");

    stops.push(onValue(ref(db, "moderators"), s => {
      moderators = s.val() || {};
      updatePanels();
      renderOnline();
    }, e => showChatNotice(e.message)));

    stops.push(onValue(ref(db, "moderation/bans"), s => {
      bannedUsers = s.val() || {};
      if (user.uid !== OWNER_UID && bannedUsers[user.uid] && bannedUsers[user.uid].banned) {
        signOut(auth).catch(() => {});
        return;
      }
      renderOnline();
    }, () => {}));

    stops.push(onValue(ref(db, "moderation/mutes/" + user.uid), s => {
      muteUntil = s.exists() ? Number(s.val().until || 0) : 0;
    }, () => {}));

    stops.push(onValue(ref(db, "publicProfiles"), s => {
      lastUsers = s.val() || {};
      renderOnline();
    }, e => showChatNotice(e.message)));

    stops.push(onValue(ref(db, "userChats/" + user.uid), s => {
      lastChats = s.val() || {};
      syncPrivateChatWatchers(lastChats);
      renderChats();
    }, e => showChatNotice(e.message)));

    stops.push(listenMessages("messages", $("messages"), "public"));
    updatePanels();
    updateMediaUi();
    showChatNotice("");
  } catch (e) {
    activeChatUid = null;
    showChatNotice("تعذر تشغيل الشات: " + e.message);
    throw e;
  }
}

// ---------- الحساب ----------
if ($("saveProfileBtn")) {
  $("saveProfileBtn").onclick = async () => {
    if (profileSaving) return;
    const name = $("name").value.trim();
    const age = Number($("age").value);
    const gender = $("gender").value;
    const password = $("password").value;

    if (!name) return showMessage("اكتب اسمك الأول");
    if (name.length > 40) return showMessage("الاسم طويل (الحد 40 حرف)");
    if (!Number.isInteger(age) || age < 10 || age > 120) return showMessage("اكتب عمرك بشكل صحيح");
    if (password.length < 6) return showMessage("كلمة السر لازم تكون 6 أحرف على الأقل");

    profileSaving = true;
    $("saveProfileBtn").disabled = true;

    try {
      const result = await createUserWithEmailAndPassword(auth, makeLoginEmail(name), password);
      currentUser = result.user;
      currentName = name;

      await set(ref(db, "publicProfiles/" + currentUser.uid), {
        name, age, gender, online: false, allowMedia: defaultAllowMedia
      });
      await set(ref(db, "privateUsers/" + currentUser.uid), { age, createdAt: Date.now() });

      if ($("authSection")) $("authSection").hidden = true;
      if ($("chatSection")) $("chatSection").hidden = false;
      await startChat(currentUser);
      showMessage("");
      if ($("password")) $("password").value = "";
    } catch (error) {
      if (error.code === "auth/email-already-in-use") showMessage("هذا الاسم مستخدم بالفعل");
      else if (error.code === "auth/weak-password") showMessage("كلمة السر ضعيفة");
      else showMessage("تعذر إنشاء الحساب: " + error.message);
    } finally {
      profileSaving = false;
      $("saveProfileBtn").disabled = false;
    }
  };
}

if ($("loginBtn")) {
  $("loginBtn").onclick = async () => {
    if (loginRunning) return;
    const name = $("name").value.trim();
    const password = $("password").value;

    if (!name) return showMessage("اكتب اسم المستخدم");
    if (!password) return showMessage("اكتب كلمة السر");

    loginRunning = true;
    $("loginBtn").disabled = true;

    try {
      const result = await signInWithEmailAndPassword(auth, makeLoginEmail(name), password);
      currentUser = result.user;

      const banSnap = await get(ref(db, "moderation/bans/" + currentUser.uid));
      if (banSnap.exists() && banSnap.val().banned && currentUser.uid !== OWNER_UID) {
        await signOut(auth);
        showMessage("هذا الحساب محظور من الدخول");
        return;
      }

      const snapshot = await get(ref(db, "publicProfiles/" + currentUser.uid));
      if (!snapshot.exists()) {
        showMessage("الحساب موجود لكن بيانات الملف الشخصي غير موجودة");
        return;
      }
      currentName = snapshot.val().name;

      if ($("authSection")) $("authSection").hidden = true;
      if ($("chatSection")) $("chatSection").hidden = false;
      await startChat(currentUser);
      if ($("password")) $("password").value = "";
      showMessage("");
    } catch (error) {
      if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found"].includes(error.code)) {
        showMessage("اسم المستخدم أو كلمة السر غير صحيحة");
      } else {
        showMessage("تعذر تسجيل الدخول: " + error.message);
      }
    } finally {
      loginRunning = false;
      $("loginBtn").disabled = false;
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
    const banSnap = await get(ref(db, "moderation/bans/" + user.uid));
    if (banSnap.exists() && banSnap.val().banned && user.uid !== OWNER_UID) {
      await signOut(auth);
      showMessage("تم حظر حسابك من الدخول إلى الشات");
      return;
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

if ($("logoutBtn")) {
  $("logoutBtn").onclick = async () => {
    if (!currentUser || !confirm("هل تريد تسجيل الخروج من حساب الجوكر؟")) return;
    try {
      await set(ref(db, "publicProfiles/" + currentUser.uid + "/online"), false);
      await signOut(auth);
      showChatNotice("");
    } catch (error) {
      showChatNotice("تعذر تسجيل الخروج: " + error.message);
    }
  };
}

console.log("ALJOKER SCRIPT WORKING");
