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
let moderators = {}, muteUntil = 0, otherReadAt = 0;
let lastUsers = {}, lastChats = {};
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

// ---------- أدوات ----------
function makeLoginEmail(name) {
  let hash = 2166136261;
  const value = name.trim().toLowerCase();
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return "joker" + (hash >>> 0).toString(16) + "@aljoker-login.com";
}

const showMessage = t => { $("message").textContent = t; };
const showChatNotice = t => { $("chatNotice").textContent = t; };
const isMod = uid => uid === OWNER_UID || moderators[uid] === true;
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

let audioCtx = null, lastBeep = 0;
function playSound() {
  if (!soundOn || Date.now() - lastBeep < 700) return;
  lastBeep = Date.now();
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.15);
  } catch (_) {}
}

function updateSoundBtn() {
  const b = $("toggleSoundBtn");
  if (!b) return;
  b.textContent = soundOn ? "🔊 الصوت مفعل" : "🔇 الصوت مكتوم";
  b.classList.toggle("muted", !soundOn);
}
$("toggleSoundBtn").onclick = () => {
  soundOn = !soundOn;
  store("aljoker_sound", soundOn ? "on" : "off");
  updateSoundBtn();
};
updateSoundBtn();

// ---------- التنقل ----------
function showPage(page) {
  $("onlinePage").hidden = page !== "online";
  $("privatePage").hidden = page !== "private";
  $("privateChatPage").hidden = page !== "privateChat";
  $("publicPage").hidden = page !== "public";
  $("privateMenu").hidden = true;
}
$("onlineTab").onclick = () => showPage("online");
$("privateTab").onclick = () => showPage("private");
$("publicTab").onclick = () => showPage("public");

function closePrivateChat() {
  stopPrivate.forEach(fn => fn());
  stopPrivate = [];
  currentChat = null;
  otherUid = null;
  setReply("private", null);
}
$("backToPrivateBtn").onclick = () => { closePrivateChat(); showPage("private"); };
$("privateMenuBtn").onclick = () => { $("privateMenu").hidden = !$("privateMenu").hidden; };
$("lockPrivateBtn").style.display = "none";
$("blockPrivateUserBtn").style.display = "none";

function stopAllListeners() {
  stops.forEach(fn => fn());
  stops = [];
  if (stopReports) { stopReports(); stopReports = null; }
  closePrivateChat();
}

// ---------- الرد ----------
function setReply(kind, data) {
  reply[kind] = data;
  $(kind + "ReplyPreview").hidden = !data;
  $(kind + "ReplyText").textContent = data ? data.name + ": " + data.text : "";
}
$("cancelPublicReply").onclick = () => setReply("public", null);
$("cancelPrivateReply").onclick = () => setReply("private", null);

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
  if (!d) return null;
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
    qt.textContent = d.replyTo.text || "";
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

  msg.append(document.createTextNode(d.text || ""));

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

  meta.append(smallBtn("↩", () => setReply(kind, {
    id: snap.key, name: d.name || "عضو", text: truncate(d.text)
  })));

  if (mine || isMod(currentUser.uid)) {
    meta.append(smallBtn("🗑", async () => {
      if (!confirm("حذف هذه الرسالة؟")) return;
      try { await remove(ref(db, base + "/" + snap.key)); }
      catch (e) { showChatNotice("تعذر الحذف: " + e.message); }
    }));
  }

  msg.append(meta);
  row.append(msg);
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
    if (kind === "private" && d.uid !== currentUser.uid && d.time > started) {
      playSound();
      markRead();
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

// ---------- الإرسال ----------
async function send(kind) {
  const input = $(kind === "public" ? "messageInput" : "privateMessageInput");
  const text = input.value.trim();
  if (!text || !currentUser) return;
  if (kind === "private" && !currentChat) return;

  if (kind === "public" && muteUntil > Date.now()) {
    showChatNotice("أنت مكتوم حتى " + fmtTime(muteUntil));
    return;
  }

  const data = {
    uid: currentUser.uid,
    name: currentName,
    text: text.slice(0, 1000),
    time: Date.now()
  };
  if (reply[kind]) data.replyTo = reply[kind];

  try {
    await push(
      ref(db, kind === "public" ? "messages" : "privateChats/" + currentChat + "/messages"),
      data
    );
    input.value = "";
    setReply(kind, null);
    showChatNotice("");
  } catch (e) {
    showChatNotice("تعذر الإرسال: " + e.message);
  }
}
$("sendBtn").onclick = () => send("public");
$("sendPrivateBtn").onclick = () => send("private");
$("messageInput").addEventListener("keydown", e => { if (e.key === "Enter") send("public"); });
$("privateMessageInput").addEventListener("keydown", e => { if (e.key === "Enter") send("private"); });
$("privateImageBtn").style.display = "none";
$("broadcastBox").hidden = true;

// ---------- الإشراف ----------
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

function renderReports(snap) {
  let box = $("reportsList");
  if (!box) {
    box = document.createElement("div");
    box.id = "reportsList";
    $("moderationPanel").insertBefore(box, $("moderationStatus"));
  }
  box.innerHTML = "";
  const all = snap.val() || {};
  const ids = Object.keys(all);
  if (!ids.length) { box.textContent = "لا توجد بلاغات"; return; }

  ids.forEach(id => {
    const r = all[id] || {};
    const card = document.createElement("div");
    card.style.cssText = "padding:8px;margin:6px 0;border:1px solid rgba(255,255,255,.15);border-radius:8px;font-size:12px";
    card.textContent = "🚩 " + (r.reporterName || "عضو") + " أبلغ عن " + (r.reportedName || "عضو") +
      (r.reason ? ": " + r.reason : "");

    const actions = document.createElement("div");
    actions.className = "mod-actions-row";
    if (r.reportedUid && r.reportedUid !== OWNER_UID) {
      const m = document.createElement("button");
      m.type = "button";
      m.textContent = "كتم / فك كتم";
      m.onclick = () => toggleMute(r.reportedUid, r.reportedName);
      actions.append(m);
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
  const mod = isMod(currentUser.uid);
  $("moderationPanel").hidden = !mod;
  $("adminModControls").hidden = currentUser.uid !== OWNER_UID;
  $("clearPublicChatBtn").hidden = true;

  const banBox = document.querySelector(".mod-ban-box");
  if (banBox) banBox.hidden = true;

  if (mod && !stopReports) {
    stopReports = onValue(ref(db, "reports"), renderReports, () => {});
  } else if (!mod && stopReports) {
    stopReports();
    stopReports = null;
  }
}

$("grantModBtn").onclick = async () => {
  const uid = $("modTargetUidInput").value.trim();
  if (!uid || currentUser.uid !== OWNER_UID) return;
  try {
    await set(ref(db, "moderators/" + uid), true);
    $("moderationStatus").textContent = "تم تعيين المشرف ⭐";
    $("modTargetUidInput").value = "";
  } catch (e) { $("moderationStatus").textContent = "تعذر التعيين: " + e.message; }
};

$("revokeModBtn").onclick = async () => {
  const uid = $("modTargetUidInput").value.trim();
  if (!uid || currentUser.uid !== OWNER_UID) return;
  try {
    await remove(ref(db, "moderators/" + uid));
    $("moderationStatus").textContent = "تم سحب الإشراف";
    $("modTargetUidInput").value = "";
  } catch (e) { $("moderationStatus").textContent = "تعذر السحب: " + e.message; }
};

$("reportPrivateUserBtn").onclick = async () => {
  $("privateMenu").hidden = true;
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
  } catch (e) { showChatNotice("تعذر إرسال البلاغ: " + e.message); }
};

$("deleteCurrentPrivateBtn").onclick = async () => {
  $("privateMenu").hidden = true;
  if (!currentChat || !confirm("حذف المحادثة من قائمتك؟")) return;
  const id = currentChat;
  try {
    await remove(ref(db, "userChats/" + currentUser.uid + "/" + id));
    closePrivateChat();
    showPage("private");
  } catch (e) { showChatNotice("تعذر الحذف: " + e.message); }
};

// ---------- القوائم ----------
function renderOnline() {
  const box = $("onlineUsers");
  const q = norm($("onlineSearchInput").value);
  box.innerHTML = "";
  let n = 0;

  Object.entries(lastUsers).forEach(([uid, d]) => {
    if (!d || d.online !== true) return;
    const name = uid === OWNER_UID ? "ALJOKER" : (d.name || "عضو");
    if (q && !norm(name).includes(q)) return;
    n++;

    const row = document.createElement("div");
    row.className = "online-user-card";
    const dot = document.createElement("span");
    dot.className = "online-dot";
    const nm = document.createElement("span");
    nm.className = "user-name";
    nm.textContent = name + badge(uid) + (d.age ? " (" + d.age + " سنة)" : "") +
      (uid === currentUser.uid ? " (أنت)" : "");
    row.append(dot, nm);

    if (uid !== currentUser.uid) {
      row.style.cursor = "pointer";
      row.onclick = () => openPrivateChat(uid, d.name || "عضو");
      if (isMod(currentUser.uid) && uid !== OWNER_UID) {
        const mb = document.createElement("button");
        mb.type = "button";
        mb.textContent = "🔇";
        mb.onclick = e => { e.stopPropagation(); toggleMute(uid, d.name); };
        row.append(mb);
      }
    }
    box.appendChild(row);
  });

  if (!n) box.textContent = "لا يوجد أعضاء متصلون";
}

function renderChats() {
  const list = $("privateChatsList");
  const q = norm($("privateSearchInput").value);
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
    b.onclick = () => openPrivateChat(d.otherUid, d.otherName || "عضو");
    list.appendChild(b);
  });
}
$("onlineSearchInput").addEventListener("input", renderOnline);
$("privateSearchInput").addEventListener("input", renderChats);

// ---------- المحادثة الخاصة ----------
async function openPrivateChat(uid, name) {
  if (!currentUser || uid === currentUser.uid) return;
  try {
    showChatNotice("جاري فتح المحادثة...");
    const myUid = currentUser.uid;
    const chatId = [myUid, uid].sort().join("_");

    await update(ref(db, "privateChats/" + chatId), {
      members: { [myUid]: true, [uid]: true },
      updatedAt: Date.now()
    });
    await update(ref(db, "userChats/" + myUid + "/" + chatId), { otherUid: uid, otherName: name });
    await update(ref(db, "userChats/" + uid + "/" + chatId), { otherUid: myUid, otherName: currentName });

    closePrivateChat();
    currentChat = chatId;
    otherUid = uid;
    otherName = name;
    otherReadAt = 0;

    $("privateChatTitle").textContent = "محادثة مع " + name;
    $("privateChatStatus").textContent = lastUsers[uid] && lastUsers[uid].online ? "متصل الآن" : "غير متصل";
    showPage("privateChat");

    stopPrivate.push(listenMessages("privateChats/" + chatId + "/messages", $("privateMessages"), "private"));
    stopPrivate.push(onValue(ref(db, "privateChats/" + chatId + "/reads/" + uid), s => {
      otherReadAt = Number(s.val() || 0);
      refreshTicks();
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
  activeChatUid = user.uid;

  try {
    await onDisconnect(ref(db, "publicProfiles/" + user.uid + "/online")).set(false);
    await update(ref(db, "publicProfiles/" + user.uid), { online: true });

    $("welcome").textContent = "أهلاً يا " + currentName;
    showPage("online");

    stops.push(onValue(ref(db, "moderators"), s => {
      moderators = s.val() || {};
      updatePanels();
      renderOnline();
    }, e => showChatNotice(e.message)));

    stops.push(onValue(ref(db, "moderation/mutes/" + user.uid), s => {
      muteUntil = s.exists() ? Number(s.val().until || 0) : 0;
    }, () => {}));

    stops.push(onValue(ref(db, "publicProfiles"), s => {
      lastUsers = s.val() || {};
      renderOnline();
    }, e => showChatNotice(e.message)));

    stops.push(onValue(ref(db, "userChats/" + user.uid), s => {
      lastChats = s.val() || {};
      renderChats();
    }, e => showChatNotice(e.message)));

    stops.push(listenMessages("messages", $("messages"), "public"));
    updatePanels();
    showChatNotice("");
  } catch (e) {
    activeChatUid = null;
    showChatNotice("تعذر تشغيل الشات: " + e.message);
    throw e;
  }
}

// ---------- الحساب ----------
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
      name, age, gender, online: false
    });
    await set(ref(db, "privateUsers/" + currentUser.uid), { age, createdAt: Date.now() });

    $("authSection").hidden = true;
    $("chatSection").hidden = false;
    await startChat(currentUser);
    showMessage("");
    $("password").value = "";
  } catch (error) {
    if (error.code === "auth/email-already-in-use") showMessage("هذا الاسم مستخدم بالفعل");
    else if (error.code === "auth/weak-password") showMessage("كلمة السر ضعيفة");
    else showMessage("تعذر إنشاء الحساب: " + error.message);
  } finally {
    profileSaving = false;
    $("saveProfileBtn").disabled = false;
  }
};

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

    const snapshot = await get(ref(db, "publicProfiles/" + currentUser.uid));
    if (!snapshot.exists()) {
      showMessage("الحساب موجود لكن بيانات الملف الشخصي غير موجودة");
      return;
    }
    currentName = snapshot.val().name;

    $("authSection").hidden = true;
    $("chatSection").hidden = false;
    await startChat(currentUser);
    $("password").value = "";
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

onAuthStateChanged(auth, async user => {
  currentUser = user;
  stopAllListeners();
  activeChatUid = null;

  if (!user) {
    $("authSection").hidden = false;
    $("chatSection").hidden = true;
    return;
  }

  try {
    const snapshot = await get(ref(db, "publicProfiles/" + user.uid));
    if (!snapshot.exists() || !snapshot.val().name) {
      $("authSection").hidden = false;
      $("chatSection").hidden = true;
      return;
    }
    currentName = snapshot.val().name;
    $("authSection").hidden = true;
    $("chatSection").hidden = false;
    await startChat(user);
  } catch (error) {
    showMessage("حصل خطأ: " + error.message);
  }
});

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

console.log("ALJOKER SCRIPT WORKING");
