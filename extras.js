import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  getDatabase, ref, push, set, get, update, remove, onValue,
  query, limitToLast, orderByKey, endBefore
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

/* ---------- أدوات مساعدة ---------- */
const $ = id => document.getElementById(id);
const ctx = () => (window.__jokerCtx ? window.__jokerCtx() : {});
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const isOwner = u => Boolean(u && (ctx().ownerUids || []).includes(u));
const isMod = u => Boolean(u && (ctx().moderatorsMap || {})[u] === true);
const isStaff = u => isOwner(u) || isMod(u);
const profiles = () => ctx().latestUsersMap || {};
const myName = () => ctx().currentName || "عضو";
const val = id => ($(id) && $(id).value) || "";
function sh(id) {
  const e = $(id);
  return Boolean(e && !e.hidden && e.style.display !== "none");
}
function norm(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, " ")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[\u064B-\u065F]/g, "");
}
function resolveUid(input) {
  const raw = (input || "").trim();
  if (!raw) return { error: "اكتب اسم العضو أو الـ UID." };
  const p = profiles();
  if (p[raw]) return { uid: raw };
  const m = Object.entries(p).filter(([, d]) => d && norm(d.name) === norm(raw));
  if (m.length === 1) return { uid: m[0][0] };
  if (m.length > 1) return { error: "فيه أكتر من عضو بنفس الاسم، استخدم الـ UID." };
  return { error: "مفيش عضو بالاسم ده." };
}
async function logAction(action, target, detail) {
  if (!uid) return;
  try {
    await push(ref(db, "modLog"), {
      by: uid, byName: myName(), action, target: target || "", detail: detail || "", at: Date.now()
    });
  } catch (_) {}
}
let toastT = 0;
function toast(msg) {
  let t = $("xToast");
  if (!t) { t = el("div"); t.id = "xToast"; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("show"), 3200);
}

/* ---------- الحالة ---------- */
let uid = null;
let subs = [];
let S = {};                 // settings
let settingsLoaded = false;
let myMute = null;
let logAll = {};
let chatOpen = {};
let chatOpenFor = null;
let stopChatOpen = null;

onAuthStateChanged(auth, u => {
  subs.forEach(f => f());
  subs = [];
  uid = u ? u.uid : null;
  S = {}; settingsLoaded = false; myMute = null; logAll = {};
  resetOlder(true);
  if (!u) { applyAll(); return; }
  subs.push(onValue(ref(db, "settings"), s => { S = s.val() || {}; settingsLoaded = true; applyAll(); }, () => {}));
  subs.push(onValue(ref(db, "mutes/" + u.uid), s => { myMute = s.val(); }, () => {}));
  subs.push(onValue(query(ref(db, "modLog"), limitToLast(100)), s => { logAll = s.val() || {}; renderMyLog(); }, () => {}));
});

/* ---------- الكتم ---------- */
function muteMsg() {
  const m = myMute;
  if (m && Number(m.until) > Date.now()) {
    const t = new Date(Number(m.until)).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
    return "🔇 أنت مكتوم لحد " + t + (m.reason ? " — " + m.reason : "");
  }
  return null;
}

/* ---------- القفل (الخاص + الوسائط) ---------- */
// القفل شغال افتراضيًا لحد ما الأدمن يطفيه من الإعدادات
function lockInfo() {
  const c = ctx();
  const me = c.currentUser && c.currentUser.uid;
  const staff = isStaff(me);
  const o = chatOpen || {};
  return {
    msg: settingsLoaded && S.lockPrivate !== false && !staff && o.messages !== true,
    media: settingsLoaded && S.lockMedia !== false && !staff && o.media !== true
  };
}
async function setOpen(obj) {
  const id = ctx().currentPrivateChat;
  if (!id) return;
  try { await update(ref(db, "chatOpen/" + id), obj); }
  catch (err) { toast("تعذر التغيير: " + err.message); }
}
function buildLockBanner() {
  const page = $("privateChatPage");
  const comp = page && page.querySelector(".composer-wrapper");
  if (!comp || $("xLock")) return;
  const b = el("div", "x-lock");
  b.id = "xLock";
  b.hidden = true;
  const t = el("div");
  t.id = "xLockTxt";
  const row = el("div", "x-lock-row");
  const bm = el("button", "x-lock-btn", "🔓 فتح المحادثة");
  bm.id = "xOpenMsg"; bm.type = "button";
  bm.onclick = () => setOpen({ messages: true });
  const bi = el("button", "x-lock-btn", "🖼️ فتح الوسائط");
  bi.id = "xOpenMedia"; bi.type = "button";
  bi.onclick = () => setOpen({ media: true });
  row.append(bm, bi);
  b.append(t, row);
  page.insertBefore(b, comp);

  const menu = $("privateMenu");
  if (menu) {
    const r = el("button", "", "🔒 إعادة قفل المحادثة");
    r.id = "xRelock"; r.type = "button"; r.hidden = true;
    r.onclick = () => { setOpen({ messages: false, media: false }); menu.hidden = true; };
    menu.appendChild(r);
  }
}
function applyLock() {
  const page = $("privateChatPage");
  if (!page || !$("xLock")) return;
  const inChat = Boolean(ctx().currentPrivateChat);
  const L = lockInfo();
  const showMsg = inChat && L.msg;
  const showMedia = inChat && !L.msg && L.media;
  $("xLock").hidden = !(showMsg || showMedia);
  $("xLockTxt").textContent = showMsg
    ? "🔒 الخاص مقفول. افتح المحادثة دي عشان تقدروا تتراسلوا."
    : showMedia ? "🖼️ الوسائط مقفولة في المحادثة دي." : "";
  $("xOpenMsg").hidden = !showMsg;
  $("xOpenMedia").hidden = !showMedia;
  page.classList.toggle("x-msg-locked", inChat && L.msg);
  page.classList.toggle("x-media-locked", inChat && L.media);
  const rl = $("xRelock");
  if (rl) {
    const o = chatOpen || {};
    rl.hidden = !(settingsLoaded && (S.lockPrivate !== false || S.lockMedia !== false) && (o.messages || o.media));
  }
}
function watchChatOpen() {
  const id = ctx().currentPrivateChat || null;
  if (id === chatOpenFor) return;
  chatOpenFor = id;
  if (stopChatOpen) { stopChatOpen(); stopChatOpen = null; }
  chatOpen = {};
  resetOlder(false);
  if (id && uid) {
    stopChatOpen = onValue(ref(db, "chatOpen/" + id), s => { chatOpen = s.val() || {}; applyLock(); }, () => {});
  }
  applyLock();
}

/* ---------- منع السبام / الكتم / القفل عند الإرسال ---------- */
const rate = { t: [], rep: [], cool: 0 };
function spamGuard(text) {
  if (isStaff(uid)) return null;
  const now = Date.now();
  if (rate.cool > now) return "استنى " + Math.ceil((rate.cool - now) / 1000) + " ثانية قبل الإرسال.";
  rate.t = rate.t.filter(x => now - x < 10000);
  if (rate.t.length >= 5) { rate.cool = now + 30000; return "بتبعت بسرعة جدًا، استنى 30 ثانية."; }
  const k = norm(text);
  rate.rep = rate.rep.filter(x => now - x.at < 60000);
  if (k && rate.rep.filter(x => x.k === k).length >= 2) return "الرسالة دي اتكررت كتير، غيّر الكلام.";
  rate.t.push(now);
  if (k) rate.rep.push({ k, at: now });
  return null;
}
function stop(e) { e.stopImmediatePropagation(); e.preventDefault(); }
function guardSend(e, scope, getText) {
  const text = getText().trim();
  if (!text) return;
  const m = muteMsg();
  if (m) { stop(e); toast(m); return; }
  if (scope === "private" && lockInfo().msg) {
    stop(e);
    toast("🔒 الخاص مقفول. افتح المحادثة من الشريط فوق الكتابة.");
    return;
  }
  const s = spamGuard(text);
  if (s) { stop(e); toast(s); }
}
function guardMedia(e, scope) {
  const m = muteMsg();
  if (m) { stop(e); toast(m); return; }
  if (scope === "private") {
    const L = lockInfo();
    if (L.msg) { stop(e); toast("🔒 الخاص مقفول. افتح المحادثة الأول."); return; }
    if (L.media) { stop(e); toast("🖼️ الوسائط مقفولة في المحادثة دي. افتحها من الشريط."); }
  }
}
document.addEventListener("click", e => {
  const t = e.target;
  if (!t || !t.closest) return;
  if (t.closest("#sendBtn")) guardSend(e, "public", () => val("messageInput"));
  else if (t.closest("#sendPrivateBtn")) guardSend(e, "private", () => val("privateMessageInput"));
  else if (t.closest("#sendBroadcastBtn")) {
    // الرسالة الجماعية تتفحص من الشتايم برضه
    if (window.__jokerCheckText && !window.__jokerCheckText(val("broadcastInput"), "private")) stop(e);
  }
  // أزرار الوسائط في الخاص (صور / ريكورد / GIF) والعام
  else if (t.closest("#privateImageBtn") || t.closest("#privateChatPage .send .icon-btn")) guardMedia(e, "private");
  else if (t.closest("#publicPage .send .icon-btn")) guardMedia(e, "public");
}, true);
document.addEventListener("keydown", e => {
  if (e.key !== "Enter" || e.shiftKey) return;
  const id = e.target && e.target.id;
  if (id === "messageInput") guardSend(e, "public", () => val("messageInput"));
  else if (id === "privateMessageInput") guardSend(e, "private", () => val("privateMessageInput"));
}, true);

/* ---------- فلتر الشتايم ---------- */
/*FILTER_START*/
const INVIS = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
const collapse = s => s.replace(/(.)\1+/g, "$1");
function normAr(s) {
  return collapse(
    String(s || "").toLowerCase().replace(INVIS, "")
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ئ/g, "ي").replace(/ؤ/g, "و").replace(/ة/g, "ه")
      .replace(/ک/g, "ك").replace(/گ/g, "ك").replace(/ی/g, "ي").replace(/پ/g, "ب").replace(/چ/g, "ج").replace(/ڤ/g, "ف")
  );
}
const mkSet = arr => new Set(arr.map(normAr));

// ألفاظ بتتمنع في أي سياق
const STRONG = mkSet([
  "كس", "كسمك", "كسم", "كسامك", "كسختك", "كساختك", "كسك", "زب", "طيز",
  "ينيك", "انيك", "هنيك", "تنيك", "نيكها", "نيكه", "منيوك", "منيك", "منايك",
  "متناك", "متناكه", "اتناك", "ناك",
  "شرموط", "شرموطه", "شراميط", "شرمطه", "شرمطي",
  "قحبه", "قحب", "قحاب", "عاهره", "عاهر", "عرص", "معرص", "متعرص",
  "ديوث", "ديوس", "قواد", "لوطي", "خرا", "خولات"
]);
// شتايم بتتمنع لما تتوجه لشخص (يا ... / انت ... / ابن ال...)
const VOC = mkSet([
  "كلب", "كلاب", "حمار", "حمير", "حيوان", "حيوانه", "خنزير", "خنازير", "تيس", "بهيم", "بهايم",
  "غبي", "اهبل", "عبيط", "معفن", "وسخ", "وسخه", "واطي", "واطيه", "حقير", "ندل", "نذل",
  "جزمه", "زباله", "حثاله", "قذر", "قرد", "قرود", "جحش", "سافل", "سافله", "منحط", "معتوه",
  "متخلف", "بقره", "خول", "عرص", "ابله"
]);
const CALL = new Set(["يا", "انت", "انتي", "انتو", "انتوا", "انتم", "ياض"].map(normAr));
const KIN = new Set(["ابن", "بنت", "ولاد", "اولاد", "ولد", "اخو", "اخت", "ابو", "ام"].map(normAr));
const PHRASES = [
  /(^| )ي?لعن (ابو|ام|دين|ربك|خلقتك|شكلك)/,
  /(^| )نيك (امك|اختك|ام|اخت)/,
  /(^| )ستين كلب/
];
const PRE = ["وال", "بال", "فال", "كال", "لل", "ال", "و", "ف", "ب", "ل", "ك", "ي", "ت", "ه"];
const SUF = ["ك", "ه", "ي", "ها", "هم", "كم", "نا", "وا", "ات", "ين", "ني"];

function forms(t) {
  const set = new Set([t]);
  // "ال" وأخواتها: الباقي لازم 3 حروف على الأقل (عشان "الكس" = اسم أليكس مثلًا)
  for (const p of PRE) if (t.startsWith(p) && t.length - p.length >= (p.length >= 2 ? 3 : 2)) set.add(t.slice(p.length));
  for (const f of Array.from(set)) {
    for (const s of SUF) if (f.endsWith(s) && f.length - s.length >= 2) set.add(f.slice(0, -s.length));
  }
  return set;
}
// تقسيم + دمج الحروف المفردة المتتالية (ك ل ب → كلب)
function tokenize(s) {
  const raw = normAr(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const out = [];
  let run = "";
  for (const t of raw) {
    if (t.length === 1 && /\p{L}/u.test(t)) run += t;
    else { if (run) { out.push(run); run = ""; } out.push(t); }
  }
  if (run) out.push(run);
  return out;
}

// إنجليزي + فرانكو
const LATIN_BAD = new Set([
  "fuck", "fucks", "fucked", "fucker", "fuckers", "fucking", "motherfucker", "fuk", "fck", "fack", "phuck",
  "shit", "shits", "shitty", "bullshit", "bitch", "bitches", "asshole", "assholes",
  "dick", "dicks", "dickhead", "pussy", "cunt", "whore", "whores", "slut", "sluts",
  "bastard", "bastards", "nigga", "niggas", "faggot"
].map(collapse));
const FRANCO_BAD = new Set([
  "kosomak", "ksomak", "kosomk", "kosomek", "kosmak", "sharmoot", "sharmouta", "sharmota",
  "sharmoota", "metnak", "metnaka", "mtnak", "mtnaka", "manyak", "manyok", "khawal"
].map(collapse));
const FRANCO_PHRASES = [
  /(^| )(ya|y) (kalb|hmar|hayawan|haywan|khanzeer|khnzeer)( |$)/,
  /(^| )(ibn|ebn) ?(el|al|l)? ?(kalb|haram|metnaka)/,
  /(^| )kos ?(om|omak|omk)/
];
function latinTokens(s, franco) {
  let x = String(s || "").toLowerCase().replace(INVIS, "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const raw = x.split(/[^a-z0-9@$!+]+/).filter(Boolean);
  const out = [];
  let run = "";
  for (let t of raw) {
    t = t.replace(/[!$@+]+$/, "");
    if (!t) continue;
    if (franco) t = t.replace(/7/g, "h").replace(/5/g, "kh").replace(/[23]/g, "a").replace(/8/g, "gh");
    t = t.replace(/@/g, "a").replace(/\$/g, "s").replace(/0/g, "o").replace(/1/g, "i").replace(/!/g, "i").replace(/\+/g, "t");
    t = collapse(t);
    if (!/[a-z]/.test(t)) continue;
    if (t.length === 1) run += t;
    else { if (run) { out.push(run); run = ""; } out.push(t); }
  }
  if (run) out.push(run);
  return out;
}

// بيرجّع الكلمة اللي اتمسكت، أو null لو الرسالة نضيفة
function profanityHit(text) {
  const tokens = tokenize(text);
  const joined = " " + tokens.join(" ") + " ";
  for (const rx of PHRASES) if (rx.test(joined)) return "عبارة";
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const fm = forms(t);
    for (const f of fm) if (STRONG.has(f)) return t;
    if (t.length > 3 && t.startsWith("يا")) {
      for (const f of forms(t.slice(2))) if (VOC.has(f)) return t;
    }
    const prev = tokens[i - 1];
    if (prev) {
      const isVoc = Array.from(fm).some(f => VOC.has(f));
      if (CALL.has(prev) && isVoc) return t;
      if (KIN.has(prev) && (isVoc || fm.has("حرام"))) return t;
    }
  }
  const lt = latinTokens(text, false);
  for (const t of lt) if (LATIN_BAD.has(t)) return t;
  const ft = latinTokens(text, true);
  for (const t of ft) if (FRANCO_BAD.has(t)) return t;
  const fj = " " + ft.join(" ") + " ";
  for (const rx of FRANCO_PHRASES) if (rx.test(fj)) return "عبارة";
  return null;
}
/*FILTER_END*/

// بلاغ آلي للإدارة (واحد كل 5 دقايق للجهاز)
async function reportProfanity(scope, text) {
  if (!uid || isStaff(uid)) return;
  let last = 0;
  try { last = Number(localStorage.getItem("aljoker_prof_rep") || 0); } catch (_) {}
  if (Date.now() - last < 5 * 60 * 1000) return;
  try { localStorage.setItem("aljoker_prof_rep", String(Date.now())); } catch (_) {}
  const payload = {
    reporterUid: uid, reporterName: "🤖 فحص آلي",
    reportedUid: uid, reportedName: myName(),
    reason: "حاول يبعت ألفاظ غير لائقة (اتمنعت بالفحص الآلي)",
    status: "pending", createdAt: Date.now(), scope: scope === "public" ? "public" : "private"
  };
  if (scope === "public") payload.messageText = String(text || "").slice(0, 300);
  try { await push(ref(db, "reports"), payload); } catch (_) {}
}

// بيتنادى عليها من script.js و features.js قبل أي إرسال نص (true = مسموح)
window.__jokerCheckText = (text, scope) => {
  const t = String(text || "").trim();
  if (!t) return true;
  if (isOwner(uid)) return true;
  if (!profanityHit(t)) return true;
  toast("🚫 رسالتك فيها ألفاظ غير لائقة ومش هتتبعت.");
  reportProfanity(scope, t);
  return false;
};

/* ---------- تحميل الرسائل الأقدم ---------- */
const cursor = { private: null, public: null };
const exhausted = { private: false, public: false };
function hasContent(m) {
  return Boolean(m && (
    (typeof m.text === "string" && m.text.trim()) ||
    (m.type === "image" && m.imageData) ||
    (m.type === "audio" && m.audioData)
  ));
}
function resetOlder(both) {
  cursor.private = null; exhausted.private = false;
  if (both) { cursor.public = null; exhausted.public = false; }
  [["xOlderPriv", "private"], ["xOlderPub", "public"]].forEach(([id, sc]) => {
    const b = $(id);
    if (b && (both || sc === "private")) { b.disabled = false; b.textContent = "⬆ تحميل رسايل أقدم"; }
  });
}
function buildOlder() {
  if ($("xOlderPriv")) return;
  const pm = $("privateMessages");
  const pub = $("messages");
  if (!pm || !pub) return;
  const mk = (id, scope) => {
    const b = el("button", "x-older", "⬆ تحميل رسايل أقدم");
    b.id = id; b.type = "button";
    b.onclick = () => loadOlder(scope, b);
    return b;
  };
  pm.parentElement.insertBefore(mk("xOlderPriv", "private"), pm);
  pub.parentElement.insertBefore(mk("xOlderPub", "public"), pub);
  // الرسالة المثبتة فوق زر الرسائل الأقدم في العامة
  const pin = el("div");
  pin.id = "pinnedBar";
  pin.hidden = true;
  pub.parentElement.insertBefore(pin, $("xOlderPub"));
}
async function loadOlder(scope, btn) {
  const c = ctx();
  const container = scope === "private" ? $("privateMessages") : $("messages");
  if (!container || exhausted[scope]) return;
  if (typeof c.buildMessageElement !== "function") {
    toast("ناقص التعديل رقم 3 في script.js (راجع ملف التعديلات).");
    return;
  }
  const path = scope === "private"
    ? (c.currentPrivateChat ? "privateChats/" + c.currentPrivateChat + "/messages" : null)
    : "messages";
  if (!path) return;
  if (!cursor[scope]) {
    const first = container.querySelector(".message-row[data-msg-id]");
    if (!first) return;
    cursor[scope] = first.getAttribute("data-msg-id");
  }
  btn.disabled = true;
  try {
    const snap = await get(query(ref(db, path), orderByKey(), endBefore(cursor[scope]), limitToLast(50)));
    const arr = [];
    snap.forEach(ch => { arr.push([ch.key, ch.val()]); });
    if (!arr.length) {
      exhausted[scope] = true;
      btn.textContent = "مفيش رسايل أقدم";
      return;
    }
    cursor[scope] = arr[0][0];
    const prevH = container.scrollHeight;
    const prevTop = container.scrollTop;
    const frag = document.createDocumentFragment();
    arr.forEach(([k, v]) => {
      if (!hasContent(v)) return;
      if (container.querySelector('.message-row[data-msg-id="' + CSS.escape(k) + '"]')) return;
      frag.appendChild(c.buildMessageElement(k, v, scope));
    });
    container.insertBefore(frag, container.firstChild);
    container.scrollTop = prevTop + (container.scrollHeight - prevH);
    if (arr.length < 50) { exhausted[scope] = true; btn.textContent = "مفيش رسايل أقدم"; }
    else btn.disabled = false;
  } catch (err) {
    toast("تعذر تحميل الرسايل الأقدم: " + err.message);
    btn.disabled = false;
  }
}

/* ---------- شارات الرتب ---------- */
const BADGE_RE = /\s[👑🛡]\uFE0F?\s\((أدمن|مشرف)\)/u;
function wrapBadges(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: n => (n.parentElement && n.parentElement.closest(".role-badge"))
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  const nodes = [];
  while (w.nextNode()) nodes.push(w.currentNode);
  nodes.forEach(n => {
    const m = BADGE_RE.exec(n.nodeValue);
    if (!m) return;
    n.splitText(m.index + m[0].length);
    const mid = n.splitText(m.index);
    const sp = el("span", "role-badge " + (m[1] === "أدمن" ? "admin" : "mod"));
    sp.textContent = mid.nodeValue;
    mid.replaceWith(sp);
  });
}
let badgeT = 0;
function scheduleBadges() {
  if (badgeT) return;
  badgeT = setTimeout(() => {
    badgeT = 0;
    ["messages", "privateMessages", "onlineUsers", "welcome"].forEach(id => { const r = $(id); if (r) wrapBadges(r); });
  }, 120);
}
["messages", "privateMessages", "onlineUsers", "welcome"].forEach(id => {
  const r = $(id);
  if (r) new MutationObserver(scheduleBadges).observe(r, { childList: true, subtree: true, characterData: true });
});

/* ---------- الرسالة المثبتة + الصيانة ---------- */
function applyPinned() {
  const p = $("pinnedBar");
  if (!p) return;
  const pin = S.pinned;
  const on = Boolean(pin && pin.text);
  p.hidden = !on;
  p.textContent = on ? "📌 " + pin.text : "";
}
function applyMaint() {
  let o = $("xMaint");
  const on = S.maintenance === true && uid && !isStaff(uid);
  if (!on) { if (o) o.hidden = true; return; }
  if (!o) {
    o = el("div");
    o.id = "xMaint";
    const t = el("div", "x-maint-txt");
    t.id = "xMaintTxt";
    const b = el("button", "x-lock-btn", "تسجيل الخروج");
    b.type = "button";
    b.onclick = () => { const l = $("logoutBtn"); if (l) l.click(); };
    o.append(el("div", "x-maint-ico", "🛠️"), t, b);
    document.body.appendChild(o);
  }
  o.hidden = false;
  $("xMaintTxt").textContent = S.maintenanceMsg || "الشات تحت الصيانة دلوقتي، هنرجع قريب.";
}
function applyAdminCtl() {
  if (!$("xAdminCtl")) return;
  const set = (id, v) => { const e = $(id); if (e && e.checked !== v) e.checked = v; };
  set("swLockPrivate", S.lockPrivate !== false);
  set("swLockMedia", S.lockMedia !== false);
  set("swMaint", S.maintenance === true);
  const mm = $("xMaintMsg");
  if (mm && document.activeElement !== mm && mm.value !== (S.maintenanceMsg || "")) mm.value = S.maintenanceMsg || "";
}
function applyAll() {
  applyPinned();
  applyMaint();
  applyAdminCtl();
  applyLock();
}

/* ---------- لوحة الإشراف (الإعدادات) ---------- */
const GUIDE = [
  ["✅ احظر لما:", ["سب أو إساءة واضحة ومتكررة", "تحرش أو ألفاظ جنسية", "سبام أو إعلانات أو روابط مشبوهة", "صور مسيئة أو ممنوعة", "تهديد أو انتحال شخصية"]],
  ["⚠️ حذّر الأول لما:", ["أول مخالفة بسيطة", "خناقة بين اتنين من غير إساءة جسيمة"]],
  ["🚫 ما تحظرش لما:", ["البلاغ من غير دليل واضح", "خلاف شخصي أو رأي مختلف", "مفيش رسالة مخالفة فعلًا"]],
  ["📝 دايمًا:", ["افتح المحادثة المبلّغ عنها وراجعها قبل القرار", "اكتب سبب الحظر", "حظر المشرفين من الأدمن بس"]]
];
function openGuide() {
  const ov = el("div", "cv-overlay");
  const box = el("div", "cv-box");
  const head = el("div", "cv-head");
  const x = el("button", "set-btn", "✕");
  x.type = "button";
  x.onclick = () => ov.remove();
  head.append(el("strong", "", "دليل المشرف: متى تحظر ومتى لا تحظر"), x);
  const body = el("div", "cv-body");
  GUIDE.forEach(([title, items]) => {
    const sec = el("div", "x-guide-sec");
    sec.appendChild(el("h5", "", title));
    const ul = el("ul");
    items.forEach(i => ul.appendChild(el("li", "", i)));
    sec.appendChild(ul);
    body.appendChild(sec);
  });
  box.append(head, body);
  ov.appendChild(box);
  ov.addEventListener("click", e => { if (e.target === ov) ov.remove(); });
  document.body.appendChild(ov);
}
function renderMyLog() {
  const l = $("myLogList");
  if (!l) return;
  l.innerHTML = "";
  const arr = Object.values(logAll).filter(x => x && x.by === uid).sort((a, b) => (b.at || 0) - (a.at || 0));
  if (!arr.length) { l.appendChild(el("p", "empty-search-notice", "لسه معملتش أي إجراء.")); return; }
  arr.forEach(x => {
    l.appendChild(el("div", "set-item",
      new Date(x.at || 0).toLocaleString("ar-EG", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" }) +
      " • " + (x.action || "") + " " + (x.target || "") + (x.detail ? " (" + x.detail + ")" : "")));
  });
}
async function setS(key, value) {
  try { await set(ref(db, "settings/" + key), value); }
  catch (err) { toast("تعذر الحفظ: " + err.message); }
}
function cardHtml(id, html) {
  const c = el("div", "set-card");
  c.id = id;
  c.hidden = true;
  c.innerHTML = html;
  return c;
}
function buildSettings() {
  const page = $("settingsPage");
  if (!page) return false;
  if ($("xRole")) return true;

  const gen = $("setGeneralBtns");
  if (gen && gen.parentElement) gen.parentElement.id = "setGeneral";

  const role = el("div", "x-role");
  role.id = "xRole";
  role.hidden = true;
  role.append(el("div", "x-role-ico", "🛡️"), Object.assign(el("div", "x-role-txt", "مشرف"), { id: "xRoleTxt" }));

  const seg = el("div", "x-seg");
  seg.id = "xSeg";
  seg.hidden = true;
  const bRep = el("button", "on", "البلاغات");
  const bMine = el("button", "", "سجلّي");
  bRep.type = bMine.type = "button";
  const view = v => {
    page.classList.toggle("view-reports", v === "reports");
    page.classList.toggle("view-mylog", v === "mylog");
    bRep.classList.toggle("on", v === "reports");
    bMine.classList.toggle("on", v === "mylog");
    if (v === "mylog") renderMyLog();
  };
  bRep.onclick = () => view("reports");
  bMine.onclick = () => view("mylog");
  seg.append(bRep, bMine);

  const guide = el("div", "x-guide");
  guide.id = "xGuide";
  guide.hidden = true;
  guide.innerHTML = "<span>📕</span><div><strong>لا تحظر بدون دليل واضح</strong><small>دليل المشرف: متى تحظر ومتى لا تحظر</small></div>";
  guide.onclick = openGuide;

  const h3 = page.querySelector("h3");
  if (h3) h3.after(role, seg, guide); else page.prepend(role, seg, guide);
  page.classList.add("view-reports");

  const myLog = cardHtml("myLogCard", '<h4>📜 سجلّي</h4><div id="myLogList"></div>');
  const mute = cardHtml("xMuteCard",
    '<h4>🔇 كتم مؤقت</h4>' +
    '<input id="xMuteName" type="text" placeholder="اسم العضو أو الـ UID">' +
    '<select id="xMuteDur"><option value="10">10 دقايق</option><option value="60">ساعة</option><option value="1440">يوم</option></select>' +
    '<input id="xMuteReason" type="text" placeholder="السبب (اختياري)">' +
    '<div class="mod-actions-row"><button id="xMuteBtn" type="button" class="set-btn danger">كتم</button>' +
    '<button id="xUnmuteBtn" type="button" class="set-btn">فك الكتم</button></div>' +
    '<p id="xMuteStatus" class="moderation-status"></p>');
  const pin = cardHtml("xPinCard",
    '<h4>📌 رسالة مثبتة (العامة)</h4>' +
    '<input id="xPinText" type="text" placeholder="اكتب الرسالة أو قواعد الشات...">' +
    '<div class="mod-actions-row"><button id="xPinSave" type="button" class="set-btn">تثبيت</button>' +
    '<button id="xPinClear" type="button" class="set-btn danger">إزالة</button></div>');
  const admin = cardHtml("xAdminCtl",
    '<h4>🎛️ تحكم عام (الأدمن)</h4>' +
    '<label class="x-sw"><input id="swLockPrivate" type="checkbox"> قفل الخاص على الكل (يتفتح من المحادثة)</label>' +
    '<label class="x-sw"><input id="swLockMedia" type="checkbox"> قفل الوسائط على الكل (تتفتح من المحادثة)</label>' +
    '<label class="x-sw"><input id="swMaint" type="checkbox"> وضع الصيانة</label>' +
    '<input id="xMaintMsg" type="text" placeholder="رسالة الصيانة (اختياري)">' +
    '<button id="xMaintSave" type="button" class="set-btn">حفظ الرسالة</button>');

  const before = $("setBans");
  [myLog, mute, pin, admin].forEach(c => page.insertBefore(c, before));

  // كتم
  $("xMuteBtn").onclick = async () => {
    const st = $("xMuteStatus");
    const r = resolveUid(val("xMuteName"));
    if (r.error) { st.textContent = r.error; return; }
    if (isOwner(r.uid)) { st.textContent = "لا يمكن كتم الأدمن."; return; }
    if (!isOwner(uid) && isMod(r.uid)) { st.textContent = "المشرف لا يمكنه كتم مشرف آخر."; return; }
    const mins = Number(val("xMuteDur")) || 10;
    const name = (profiles()[r.uid] || {}).name || "";
    try {
      await set(ref(db, "mutes/" + r.uid), {
        until: Date.now() + mins * 60000, reason: val("xMuteReason").trim(),
        by: uid, byName: myName(), name, at: Date.now()
      });
      await logAction("كتم", name, mins + " دقيقة");
      st.textContent = "تم كتم " + (name || "العضو") + " ✅";
    } catch (err) { st.textContent = "تعذر الكتم: " + err.message; }
  };
  $("xUnmuteBtn").onclick = async () => {
    const st = $("xMuteStatus");
    const r = resolveUid(val("xMuteName"));
    if (r.error) { st.textContent = r.error; return; }
    const name = (profiles()[r.uid] || {}).name || "";
    try {
      await remove(ref(db, "mutes/" + r.uid));
      await logAction("فك كتم", name, "");
      st.textContent = "تم فك الكتم عن " + (name || "العضو") + " ✅";
    } catch (err) { st.textContent = "تعذر فك الكتم: " + err.message; }
  };

  // تثبيت
  $("xPinSave").onclick = async () => {
    const text = val("xPinText").trim();
    if (!text) { toast("اكتب نص الرسالة المثبتة."); return; }
    try {
      await set(ref(db, "settings/pinned"), { text: text.slice(0, 300), by: uid, byName: myName(), at: Date.now() });
      await logAction("تثبيت رسالة", "", text.slice(0, 60));
      $("xPinText").value = "";
      toast("تم التثبيت 📌");
    } catch (err) { toast("تعذر التثبيت: " + err.message); }
  };
  $("xPinClear").onclick = async () => {
    try { await remove(ref(db, "settings/pinned")); await logAction("إزالة الرسالة المثبتة", "", ""); }
    catch (err) { toast("تعذر الإزالة: " + err.message); }
  };

  // تحكم الأدمن
  $("swLockPrivate").onchange = e => setS("lockPrivate", e.target.checked);
  $("swLockMedia").onchange = e => setS("lockMedia", e.target.checked);
  $("swMaint").onchange = e => setS("maintenance", e.target.checked);
  $("xMaintSave").onclick = () => setS("maintenanceMsg", val("xMaintMsg").trim().slice(0, 200)).then(() => toast("تم الحفظ ✅"));

  applyAdminCtl();
  return true;
}
function syncStaffUi() {
  const page = $("settingsPage");
  if (!page || !$("xRole")) return;
  const staff = isStaff(uid);
  const owner = isOwner(uid);
  page.classList.toggle("x-staff", staff);
  [["xRole", staff], ["xSeg", staff], ["xGuide", staff], ["myLogCard", staff],
   ["xMuteCard", staff], ["xPinCard", staff], ["xAdminCtl", owner]].forEach(([id, on]) => {
    const e = $(id);
    if (e && e.hidden === on) e.hidden = !on;
  });
  const rt = $("xRoleTxt");
  const v = owner ? "أدمن" : "مشرف";
  if (rt && rt.textContent !== v) rt.textContent = v;
}

/* ---------- الشريط العلوي والسفلي ---------- */
const ICONS = {
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>'
};
const NAV = [
  ["online", "onlineTab", "أونلاين", "globe"],
  ["private", "privateTab", "الرسائل", "chat"],
  ["public", "publicTab", "العامة", "users"],
  ["settings", "settingsTab", "الإعدادات", "sliders"]
];
let navEl = null;
let origTitle = "";
function buildChrome() {
  const header = document.querySelector("header");
  if (header && !$("xRefresh")) {
    const h1 = header.querySelector("h1");
    origTitle = h1 ? h1.textContent : "";
    const b = el("button", "x-refresh", "⟳");
    b.id = "xRefresh"; b.type = "button"; b.title = "تحديث";
    b.onclick = () => location.reload();
    header.appendChild(b);
  }
  if (!navEl) {
    navEl = el("nav");
    navEl.id = "xNav";
    navEl.hidden = true;
    NAV.forEach(([key, tabId, label, icon]) => {
      const b = el("button");
      b.type = "button";
      b.setAttribute("data-k", key);
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[icon] + '</svg><span>' + label + '</span><i class="x-n" hidden></i>';
      b.onclick = () => { const t = $(tabId); if (t) t.click(); };
      navEl.appendChild(b);
    });
    document.body.appendChild(navEl);
  }
}
function activeKey() {
  if (sh("privateChatPage")) return "private";
  if (sh("settingsPage")) return "settings";
  if (sh("privatePage")) return "private";
  if (sh("publicPage")) return "public";
  if (sh("onlinePage")) return "online";
  return "";
}
function setBadge(btn, n) {
  const i = btn.querySelector(".x-n");
  if (!i) return;
  const t = n ? String(n) : "";
  if (i.textContent !== t) i.textContent = t;
  i.hidden = !n;
}
function tick() {
  buildChrome();
  if (!$("xRole")) buildSettings();
  buildLockBanner();
  buildOlder();
  watchChatOpen();

  const chat = sh("chatSection");
  const conv = sh("privateChatPage");
  const showNav = chat && !conv;
  if (navEl.hidden === showNav) navEl.hidden = !showNav;
  document.body.classList.toggle("x-has-nav", showNav);

  const key = activeKey();
  navEl.querySelectorAll("button").forEach(b => {
    b.classList.toggle("on", b.getAttribute("data-k") === key);
    const k = b.getAttribute("data-k");
    if (k === "private") {
      const pt = $("privateTab");
      const m = pt ? (pt.textContent || "").match(/\((\d+)\)/) : null;
      setBadge(b, m ? Number(m[1]) : 0);
    } else if (k === "settings") {
      const sb = $("settingsBadge");
      setBadge(b, sb && !sb.hidden ? Number(sb.textContent) || 0 : 0);
    }
  });

  const h1 = document.querySelector("header h1");
  if (h1) {
    let title = origTitle;
    if (chat) {
      title = { online: "أونلاين", private: "الرسائل", public: "الدردشة العامة" }[key] || origTitle;
      if (conv) title = "المحادثة الخاصة";
      if (key === "settings") title = isStaff(uid) ? "الإشراف" : "الإعدادات";
    }
    if (h1.textContent !== title) h1.textContent = title;
  }

  syncStaffUi();
  applyLock();
  scheduleBadges();
}
tick();
setInterval(tick, 400);
