import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  getDatabase, ref, push, set, get, update, remove, onValue, runTransaction,
  query, limitToLast, orderByKey, orderByChild, endBefore, startAt, serverTimestamp, increment, onChildAdded, onChildRemoved
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyCyJlqb6J32DSQZyX9cdXDHO-GVUVieOG4",
  authDomain: "aljoker-e05e9.firebaseapp.com",
  databaseURL: "https://aljoker-e05e9-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "aljoker-e05e9",
  storageBucket: "aljoker-e05e9.firebasestorage.app",
  messagingSenderId: "1029352341023",
  appId: "1:1029352341023:web:1230a01d0ae32c7c2e1f2a",
  measurementId: "G-BQLMRGW4M0"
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
const isMod = u => Boolean(u && window.__modLocked !== u && (ctx().moderatorsMap || {})[u] === true);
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
let wallet = {};
let walletReady = false;
let subs = [];
let S = {};                 // settings
let settingsLoaded = false;
let myMute = null;
const prefs = { hideBad: false, filterReq: false };   // تفضيلات العضو (محفوظة في privateUsers)
window.__jokerPrefs = prefs;
let myApp = null;        // طلب الإشراف بتاعي
let iBanned = false;
let allApps = {};        // كل الطلبات (للأدمن)
let appsSub = null;

onAuthStateChanged(auth, u => {
  subs.forEach(f => f());
  subs = [];
  if (appsSub) { appsSub(); appsSub = null; }
  uid = u ? u.uid : null;
  S = {}; settingsLoaded = false; myMute = null;
  prefs.hideBad = false; prefs.filterReq = false;
  myApp = null; iBanned = false; allApps = {};
  resetOlder(true);
  if (!u) { applyAll(); return; }
  subs.push(onValue(ref(db, "privateUsers/" + u.uid + "/prefs"), s => {
    const v = s.val() || {};
    prefs.hideBad = v.hideBad === true;
    prefs.filterReq = v.filterReq === true;
    paintPrefs();
    blurAll();
    if (window.__jokerRefreshChats) window.__jokerRefreshChats();
  }, () => {}));
  subs.push(onValue(ref(db, "modApplications/" + u.uid), s => { myApp = s.val(); paintModApply(true); }, () => {}));
  subs.push(onValue(ref(db, "siteBans/" + u.uid), s => { iBanned = s.exists(); paintModApply(true); }, () => {}));
  walletReady = false;
  subs.push(onValue(ref(db, "wallet/" + u.uid), s => {
    wallet = s.val() || {};
    walletReady = true;
    if (wallet.day !== dayKey()) {
      // مكافأة الدخول: نقطة واحدة كل يوم
      update(ref(db, "wallet/" + u.uid), { day: dayKey(), points: Number(wallet.points || 0) + 1 }).catch(() => {});
    }
    paintWallet();
  }, () => {}));
  let joinFirst = true;
  setTimeout(() => { joinFirst = false; }, 2000);
  subs.push(onChildAdded(ref(db, "publicPresence"), s => {
    if (joinFirst || s.key === u.uid) return;
    const d = s.val() || {};
    sysNotice("انضم " + (d.name || "عضو") + " إلى الغرفة");
  }, () => {}));
  presPrev = null;
  presReadyAt = Date.now() + 5000;
  subs.push(onValue(ref(db, "rooms"), s => { roomsDb = s.val() || {}; renderRoomsList(); renderRoomsAdmin(); }, () => {}));
  subs.push(onValue(ref(db, "publicSenders"), s => { publicSendersMap = s.val() || {}; renderSenders(); }, () => {}));
  subs.push(onValue(ref(db, "publicPresence"), s => { publicPresenceMap = s.val() || {}; renderSenders(); }, () => {}));
  subs.push(onValue(query(ref(db, "stories"), orderByChild("createdAt"), startAt(Date.now() - STORY_MS)), s => { storiesMap = s.val() || {}; renderStories(); }, () => {}));
  if (isOwner(u.uid)) {
    subs.push(onValue(ref(db, "storyReview"), s => { storyReviewMap = s.val() || {}; renderStoryReview(); }, () => {}));
  } else {
    storyReviewMap = {};
  }
  detectCountry().then(cc => {
    if (cc && uid === u.uid && (profiles()[u.uid] || {}).country !== cc) {
      update(ref(db, "publicProfiles/" + u.uid), { country: cc }).catch(() => {});
    }
  });
  // رسالة جديدة في العام: صوت (أول رسالة اللي بتتحمّل مش بتعمل صوت)
  let pubFirst = true;
  subs.push(onChildAdded(query(ref(db, "messages"), limitToLast(1)), s => {
    if (pubFirst) { pubFirst = false; return; }
    const m = s.val() || {};
    if (!m || m.uid === u.uid) return;
    if (window.__jokerSndOther && !window.__jokerSndOther()) return;
    playPing(660, 990);
  }, () => {}));
  subs.push(onValue(ref(db, "friends/" + u.uid), s => {
    window.__jokerFriends = s.val() || {};
    if (window.__jokerRefreshChats) window.__jokerRefreshChats();
  }, () => {}));
  subs.push(onValue(ref(db, "settings"), s => { S = s.val() || {}; settingsLoaded = true; applyAll(); }, () => {}));
  subs.push(onValue(ref(db, "mutes/" + u.uid), s => { myMute = s.val(); }, () => {}));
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

/* ---------- تغيير المحادثة الخاصة ---------- */
// قفل الخاص والوسائط بقى للعضو نفسه بس (من الإعدادات أو من قايمة ⋮ جوه المحادثة) في script.js
let lastChatId = null;
function watchChat() {
  const id = ctx().currentPrivateChat || null;
  if (id === lastChatId) return;
  lastChatId = id;
  resetOlder(false);
}

/* ---------- منع السبام / الكتم عند الإرسال ---------- */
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
  const s = spamGuard(text);
  if (s) { stop(e); toast(s); }
}
function guardMedia(e) {
  const m = muteMsg();
  if (m) { stop(e); toast(m); }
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
  else if (t.closest("#privateImageBtn") || t.closest("#privateChatPage .send .icon-btn")) guardMedia(e);
  else if (t.closest("#publicPage .send .icon-btn")) guardMedia(e);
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
  "كسمك", "كسم", "كسامك", "كسختك", "كساختك", "كسك", "طيز",
  "ينيك", "انيك", "تنيك", "هينيك", "بينيك", "هتنيك", "بتنيك", "يتناك", "هتناك", "بتناك", "تتناك", "نيكها", "نيكه", "منيوك", "منيك", "منايك",
  "متناك", "متناكه", "اتناك",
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
const PRE = ["وال", "بال", "فال", "كال", "لل", "ال", "و", "ف"];
const SUF = ["ك", "ه", "ي", "ها", "هم", "كم", "نا", "وا", "ات", "ين", "ني"];

// كلمات قصيرة: بتتمسك لوحدها أو بضمير بس، من غير حروف في الأول (عشان "هناك" و"تكسي" و"بكس" كلام عادي)
const SHORT = mkSet(["كس", "زب", "ناك"]);
function shortHit(t) {
  return SHORT.has(t) || SUF.some(x => t.endsWith(x) && SHORT.has(t.slice(0, -x.length)));
}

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
  if (/هنيكك|هنيك (امك|أمك|اختك|أختك)/.test(String(text))) return "عبارة";
  const tokens = tokenize(text);
  const joined = " " + tokens.join(" ") + " ";
  for (const rx of PHRASES) if (rx.test(joined)) return "عبارة";
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const fm = forms(t);
    if (shortHit(t)) return t;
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

window.__jokerHasBad = t => { try { return Boolean(profanityHit(String(t || ""))); } catch (_) { return false; } };

/* ---------- إخفاء الكلمات المسيئة (تغبيش) ---------- */
function mkBlur(t) {
  const s = el("span", "x-blur", t);
  s.title = "اضغط للإظهار";
  s.addEventListener("click", e => { e.stopPropagation(); s.classList.toggle("shown"); });
  return s;
}
function blurRow(row) {
  const host = row.querySelector(".message > span:not([class]), .message > .message-with-text");
  if (!host) return;
  if (prefs.hideBad && row.classList.contains("received")) {
    if (host.dataset.bl === "1" || host.dataset.ck === "1") return;
    const orig = host.textContent || "";
    if (!profanityHit(orig)) { host.dataset.ck = "1"; return; }
    host.dataset.orig = orig;
    host.dataset.bl = "1";
    host.textContent = "";
    let any = false;
    orig.split(/(\s+)/).forEach(w => {
      if (w.trim() && profanityHit(w)) { any = true; host.appendChild(mkBlur(w)); }
      else host.appendChild(document.createTextNode(w));
    });
    if (!any) { host.textContent = ""; host.appendChild(mkBlur(orig)); }
  } else if (host.dataset.bl === "1") {
    host.textContent = host.dataset.orig || "";
    host.dataset.bl = "0";
  }
}
function blurAll() {
  document.querySelectorAll("#messages .message-row.received, #privateMessages .message-row.received").forEach(blurRow);
}

// بلاغ آلي للإدارة (واحد كل 5 دقايق للجهاز) — فيه الكلمة اللي اتمسكت والنص اللي حاول يبعته
async function reportProfanity(scope, text, hit) {
  if (!uid || isStaff(uid)) return;
  let last = 0;
  try { last = Number(localStorage.getItem("aljoker_prof_rep") || 0); } catch (_) {}
  if (Date.now() - last < 5 * 60 * 1000) return;
  try { localStorage.setItem("aljoker_prof_rep", String(Date.now())); } catch (_) {}
  const payload = {
    reporterUid: uid, reporterName: "🤖 فحص آلي",
    reportedUid: uid, reportedName: myName(),
    reason: "حاول يبعت ألفاظ غير لائقة (اتمنعت بالفحص الآلي)" + (hit ? " — الكلمة اللي اتمسكت: " + hit : ""),
    status: "pending", createdAt: Date.now(), scope: scope === "public" ? "public" : "private"
  };
  const said = String(text || "").trim().slice(0, 300);
  if (said) payload.messageText = said;
  try { await push(ref(db, "reports"), payload); } catch (_) {}
}

// بيتنادى عليها من script.js و features.js قبل أي إرسال نص (true = مسموح)
window.__jokerCheckText = (text, scope) => {
  const t = String(text || "").trim();
  if (!t) return true;
  if (isOwner(uid)) return true;
  const hit = profanityHit(t);
  if (!hit) return true;
  toast("🚫 رسالتك فيها ألفاظ غير لائقة ومش هتتبعت.");
  reportProfanity(scope, t, hit);
  return false;
};

/* ---------- تحميل الرسائل الأقدم ---------- */
const cursor = { private: null, public: null };
const exhausted = { private: false, public: false };
window.__resetPrivCursor = () => { cursor.private = null; exhausted.private = false; };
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
// كان بيمسح كل الرسايل كل ما يوصل رسالة جديدة (وده بيهنّج لما الرسايل تكتر).
// دلوقتي بيفحص بس العناصر الجديدة اللي اتضافت.
let badgeT = 0;
const badgePending = new Set();
function wrapBadgesIn(node) {
  if (!node || node.nodeType !== 1) return;
  if (node.closest && node.closest(".role-badge")) return;
  wrapBadges(node);
}
function scheduleBadges() {
  if (badgeT) return;
  badgeT = setTimeout(() => {
    badgeT = 0;
    const list = [...badgePending];
    badgePending.clear();
    list.forEach(n => { if (n.isConnected) wrapBadgesIn(n); });
  }, 250);
}
["messages", "privateMessages", "onlineUsers", "welcome"].forEach(id => {
  const r = $(id);
  if (!r) return;
  new MutationObserver(muts => {
    muts.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) badgePending.add(n); }));
    if (badgePending.size) scheduleBadges();
  }).observe(r, { childList: true, subtree: true });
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
  $("xMaintTxt").textContent = S.maintenanceMsg || "شوية صيانة بسيطة عشان الشات يبقى أحسن وأسرع 💜\nهنرجع قريب، استنونا!";
}
function applyAdminCtl() {
  if (!$("xAdminCtl")) return;
  const set = (id, v) => { const e = $(id); if (e && e.checked !== v) e.checked = v; };
  set("swMaint", S.maintenance === true);
  set("swModApply", S.modApplyOpen === true);
  const mm = $("xMaintMsg");
  if (mm && document.activeElement !== mm && mm.value !== (S.maintenanceMsg || "")) mm.value = S.maintenanceMsg || "";
}
function applyAll() {
  applyPinned();
  applyMaint();
  applyAdminCtl();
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

// ترتيب الكروت في صفحة الإعدادات: أدوات الإدارة فوق، وبعدين الحاجات الشخصية
const CARD_ORDER = [
  "setAccount", 
  "setReports", "setModeration", "xMuteCard", "xPinCard", "setBans", "setLog",
  "setModApps", "setSuggestions", "setWords", "setBroadcast", "xAdminCtl",
  "xPointsCard", "xPtsAdmin", "xPrivCard", "xSoundCard", "setSuggest", "setPrivacy", "setSafety", "setModApply", "setGeneral"
];
function orderCards() {
  const page = $("settingsPage");
  if (!page) return;
  let anchor = $("xSetTabs") || page.querySelector("h3");
  if (!anchor) return;
  CARD_ORDER.forEach(id => {
    const e = $(id);
    if (!e) return;
    if (anchor.nextElementSibling !== e) anchor.after(e);
    anchor = e;
  });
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

  const guide = el("div", "x-guide");
  guide.id = "xGuide";
  guide.hidden = true;
  guide.innerHTML = "<span>📕</span><div><strong>لا تحظر بدون دليل واضح</strong><small>دليل المشرف: متى تحظر ومتى لا تحظر</small></div>";
  guide.onclick = openGuide;

  const h3 = page.querySelector("h3");
  if (h3) h3.after(role, guide); else page.prepend(role, guide);
  page.classList.add("view-reports");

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
    '<h4>🛠️ تحكم الأدمن</h4>' +
    '<label class="x-sw"><input id="swModApply" type="checkbox"> فتح باب التقديم على الإشراف</label>' +
    '<label class="x-sw"><input id="swMaint" type="checkbox"> وضع الصيانة</label>' +
    '<input id="xMaintMsg" type="text" placeholder="رسالة الصيانة (سيبها فاضية للرسالة الجاهزة)">' +
    '<button id="xMaintSave" type="button" class="set-btn">حفظ الرسالة</button>');

  const safety = cardHtml("setSafety",
    '<h4>🧼 الأمان وتصفية المحتوى</h4>' +
    '<p style="margin:0 0 6px;font-size:12px;opacity:.8">الكشف عن الكلمات المسيئة بيتم على جهازك وقت عرض الرسايل. والإدارة بتراجع المحادثة الخاصة لو حد بلّغ عنها.</p>' +
    '<label class="x-sw"><input id="swHideBad" type="checkbox"> إخفاء الكلمات المسيئة (بتظهر مغبّشة لحد ما تضغط عليها)</label>' +
    '<label class="x-sw"><input id="swFilterReq" type="checkbox"> تصفية المحادثات الجديدة اللي بتبدأ بكلام مسيء (بتروح "رسائل مصفّاة" من غير صوت أو إشعار)</label>');
  const modApply = cardHtml("setModApply",
    '<h4>🛡️ كن مشرفاً</h4>' +
    '<p style="margin:0 0 6px;font-size:12px;opacity:.8">المشرفين بيراجعوا البلاغات ويحظروا المسيئين. العمل تطوعي، وكل إجراء بيتسجّل وبتراجعه الإدارة.</p>' +
    '<div id="xModReqs" style="font-size:13px;line-height:1.9"></div>' +
    '<div id="xModForm" hidden>' +
    '<textarea id="xModText" rows="3" maxlength="300" style="width:100%" placeholder="ليه عايز تبقى مشرف؟ (20 حرف على الأقل)"></textarea>' +
    '<div class="set-row"><button id="xModSend" type="button" class="set-btn">📨 إرسال الطلب</button></div></div>' +
    '<p id="xModStatus" style="margin:6px 0 0;font-size:12px"></p>');
  const modApps = cardHtml("setModApps",
    '<h4>🛡️ طلبات الإشراف <span id="xAppCount" class="red-badge" hidden>0</span></h4><div id="xAppsList"></div>');

  const before = $("setBans");
  [mute, pin, admin, safety, modApply, modApps].forEach(c => page.insertBefore(c, before));

  // تفضيلات الأمان
  const setPref = async (k, v) => {
    if (!uid) return;
    try { await set(ref(db, "privateUsers/" + uid + "/prefs/" + k), v); }
    catch (err) { toast("تعذر الحفظ: " + err.message); }
  };
  $("swHideBad").onchange = e => setPref("hideBad", e.target.checked);
  $("swFilterReq").onchange = e => setPref("filterReq", e.target.checked);

  // طلب الإشراف
  $("xModSend").onclick = async () => {
    const st = $("xModStatus");
    if (!uid) return;
    const text = val("xModText").trim();
    if (text.length < 20) { st.textContent = "اكتب 20 حرف على الأقل."; return; }
    if (window.__jokerHasBad(text)) { st.textContent = "الطلب فيه ألفاظ غير لائقة."; return; }
    if (!eligibility().ok) { st.textContent = "لسه مستوفيتش الشروط."; return; }
    try {
      await set(ref(db, "modApplications/" + uid), {
        uid, name: myName(), text: text.slice(0, 300), createdAt: Date.now(), status: "pending"
      });
      $("xModText").value = "";
      st.textContent = "";
      toast("اتبعت طلبك ✅");
    } catch (err) { st.textContent = "تعذر الإرسال: " + err.message; }
  };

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

  // الصيانة (الأدمن فقط)
  $("swMaint").onchange = e => setS("maintenance", e.target.checked);
  $("swModApply").onchange = e => setS("modApplyOpen", e.target.checked);
  $("xMaintSave").onclick = () => setS("maintenanceMsg", val("xMaintMsg").trim().slice(0, 200)).then(() => toast("تم الحفظ ✅"));

  applyAdminCtl();
  orderCards();
  return true;
}
/* ---------- تفضيلات + طلبات الإشراف ---------- */
function paintPrefs() {
  const a = $("swHideBad"), b = $("swFilterReq");
  if (a && a.checked !== prefs.hideBad) a.checked = prefs.hideBad;
  if (b && b.checked !== prefs.filterReq) b.checked = prefs.filterReq;
}
function eligibility() {
  const u = auth.currentUser;
  const linked = Boolean(u && (u.providerData || []).some(p => p.providerId === "google.com"));
  const created = u && u.metadata && u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : 0;
  const days = created ? Math.floor((Date.now() - created) / 86400000) : 0;
  return { linked, days, aged: days >= 7, clean: !iBanned, ok: linked && days >= 7 && !iBanned };
}
function paintModApply(force) {
  const card = $("setModApply");
  if (!card) return;
  const e = eligibility();
  const open = S.modApplyOpen === true;
  const sig = [e.linked, e.days, e.clean, open, myApp ? myApp.status : "-"].join("|");
  if (!force && card.dataset.sig === sig) return;
  card.dataset.sig = sig;
  const reqs = $("xModReqs");
  if (reqs) {
    reqs.textContent = "";
    [["حسابك مربوط بجوجل", e.linked],
     ["مضى 7 أيام على حسابك (عندك " + e.days + " يوم)", e.aged],
     ["حسابك مش محظور", e.clean]].forEach(([t, ok]) => reqs.appendChild(el("div", "", (ok ? "✅ " : "❌ ") + t)));
  }
  let msg = "", showForm = false;
  if (myApp) {
    msg = myApp.status === "pending" ? "طلبك قيد المراجعة ⏳"
      : myApp.status === "rejected" ? "طلبك اتراجع ومتقبلش 🙏" : "";
  } else if (!open) msg = "التقديم متوقف حالياً. ارجع لاحقاً.";
  else if (!e.ok) msg = "استوفي الشروط الأول عشان تقدر تقدّم.";
  else showForm = true;
  const form = $("xModForm");
  if (form) form.hidden = !showForm;
  const st = $("xModStatus");
  if (st) st.textContent = msg;
}
function xBtn(text, cls, fn) {
  const b = el("button", "set-btn " + (cls || ""), text);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function renderApps() {
  const l = $("xAppsList");
  if (!l) return;
  const arr = Object.entries(allApps).filter(([, a]) => a && a.text)
    .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
  const pend = arr.filter(([, a]) => a.status === "pending").length;
  const bd = $("xAppCount");
  if (bd) { bd.textContent = String(pend); bd.hidden = !pend; }
  l.innerHTML = "";
  if (!arr.length) { l.appendChild(el("p", "empty-search-notice", "مفيش طلبات إشراف.")); return; }
  arr.forEach(([id, a]) => {
    const card = el("div", "rep-card");
    const head = el("div", "rep-head");
    const label = a.status === "pending" ? "⏳ جديد" : a.status === "accepted" ? "✅ اتقبل" : "❌ اترفض";
    head.append(
      el("strong", "", a.name || "عضو"),
      el("span", "rep-time", label + " • " + new Date(a.createdAt || 0).toLocaleString("ar-EG",
        { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" }))
    );
    const body = el("div", "rep-reason", a.text);
    body.style.whiteSpace = "pre-wrap";
    body.style.wordBreak = "break-word";
    const acts = el("div", "rep-acts");
    if (a.status === "pending") {
      acts.append(
        xBtn("✅ قبول", "", async () => {
          if (!confirm("تقبل " + (a.name || "العضو") + " كمشرف؟")) return;
          try {
            await set(ref(db, "moderators/" + id), true);
            await update(ref(db, "modApplications/" + id), { status: "accepted", reviewedBy: uid, reviewedAt: Date.now() });
            await logAction("قبول مشرف", a.name || "", "");
            toast("اتعيّن مشرف ✅");
          } catch (err) { toast("تعذر: " + err.message); }
        }),
        xBtn("❌ رفض", "", async () => {
          try {
            await update(ref(db, "modApplications/" + id), { status: "rejected", reviewedBy: uid, reviewedAt: Date.now() });
            await logAction("رفض طلب إشراف", a.name || "", "");
          } catch (err) { toast("تعذر: " + err.message); }
        })
      );
    }
    acts.append(xBtn("🗑️", "danger", async () => {
      if (!confirm("حذف الطلب؟ (العضو يقدر يقدّم تاني)")) return;
      try { await remove(ref(db, "modApplications/" + id)); } catch (err) { toast("تعذر: " + err.message); }
    }));
    card.append(head, body, acts);
    l.appendChild(card);
  });
}
function ensureAppsSub() {
  const want = Boolean(uid && isOwner(uid));
  if (want && !appsSub) {
    appsSub = onValue(ref(db, "modApplications"), s => { allApps = s.val() || {}; renderApps(); }, () => {});
  } else if (!want && appsSub) {
    appsSub(); appsSub = null; allApps = {};
  }
}

function syncStaffUi() {
  const page = $("settingsPage");
  if (!page || !$("xRole")) return;
  const staff = isStaff(uid);
  const owner = isOwner(uid);
  page.classList.toggle("x-staff", staff);
  [["xRole", staff], ["xGuide", staff],
   ["xMuteCard", staff], ["xPinCard", staff], ["xAdminCtl", owner],
   ["setSafety", Boolean(uid)], ["setModApply", Boolean(uid) && !staff], ["setModApps", owner]].forEach(([id, on]) => {
    const e = $(id);
    if (e && e.hidden === on) e.hidden = !on;
  });
  const rt = $("xRoleTxt");
  const v = owner ? "أدمن" : "مشرف";
  if (rt && rt.textContent !== v) rt.textContent = v;
}

/* ---------- الصور الشخصية (بتتعرض جنب الأسماء) ---------- */
(function avatarCss() {
  const st = document.createElement("style");
  st.textContent =
    ".x-av{width:22px;height:22px;border-radius:50%;object-fit:cover;vertical-align:middle;" +
    "margin-inline-end:6px;border:1px solid rgba(255,255,255,.25);flex-shrink:0}" +
    ".x-av.big{width:30px;height:30px}" +
    ".x-bio{display:block;opacity:.75;font-size:11px;font-weight:400;margin-top:2px}" +
    ".x-blur{filter:blur(5px);cursor:pointer;border-radius:4px;background:rgba(255,255,255,.12);padding:0 2px}" +
    ".x-blur.shown{filter:none}";
  document.head.appendChild(st);
})();
function photoOf(u) {
  const p = profiles()[u];
  return p && typeof p.photo === "string" && p.photo.startsWith("data:image/") ? p.photo : "joker.jpg";
}
function putAvatar(host, photo, big) {
  const cur = host.querySelector(":scope > .x-fw, :scope > .x-av, :scope > strong > .x-av");
  if (cur) cur.remove();
  if (!photo) return;
  const i = el("img", "x-av" + (big ? " big" : ""));
  i.src = photo;
  i.alt = "";
  host.insertBefore(i, host.firstChild);
}
function decorateAvatars() {
  const sync = (row, host, userId, big) => {
    const photo = photoOf(userId);
    const sig = photo ? String(photo.length) : "";
    const has = Boolean(host.querySelector(".x-av"));
    if (row.dataset.avs === sig && (!photo || has)) return;
    row.dataset.avs = sig;
    putAvatar(host, photo, big);
  };
  document.querySelectorAll("#messages .message-row[data-uid], #privateMessages .message-row[data-uid]").forEach(row => {
    const host = row.querySelector(".message strong");
    if (host) sync(row, host, row.getAttribute("data-uid"), false);
  });
  document.querySelectorAll("#onlineUsers [data-user-id], #privateChatsList [data-user-id]").forEach(row => {
    sync(row, row, row.getAttribute("data-user-id"), true);
  });
  document.querySelectorAll("#onlineUsers [data-user-id]").forEach(row => {
    const host = row.querySelector(".online-name");
    if (!host) return;
    const p = profiles()[row.getAttribute("data-user-id")] || {};
    const b = typeof p.bio === "string" ? p.bio.trim().slice(0, 120) : "";
    const cur = host.querySelector(".x-bio");
    if ((cur ? cur.textContent : "") === b) return;
    if (cur) cur.remove();
    if (b) host.appendChild(el("small", "x-bio", b));
  });
}

/* ---------- الخصوصية والوسائط + الصوت + الأصدقاء فقط ---------- */
window.__jokerFriends = {};
function setMyFlag(key, value) {
  if (!uid) return;
  update(ref(db, "publicProfiles/" + uid), { [key]: value })
    .catch(err => toast("تعذر الحفظ: " + err.message));
}
function readLocal(key, def) {
  try { const v = localStorage.getItem(key); return v == null ? def : v === "1"; } catch (_) { return def; }
}
function writeLocal(key, on) {
  try { localStorage.setItem(key, on ? "1" : "0"); } catch (_) {}
}
// آخر ظهور: لو مخفي، الآخرين مش هيشوفوه (انت نفسك مش بتتأثر)
window.__jokerMaskSeen = users => {
  if (!users) return;
  Object.keys(users).forEach(id => {
    const p = users[id];
    if (!p || typeof p !== "object") return;
    if (!("__rls" in p)) p.__rls = p.lastSeen === undefined ? null : p.lastSeen;
    p.lastSeen = (id !== uid && p.hideLastSeen === true && !isStaff(id)) ? null : p.__rls;
  });
};
// إيصالات القراءة: لو أي طرف أوقفها، مفيش علامات زرقا في الطرفين
window.__jokerReceiptsOff = otherUid => {
  const m = profiles()[uid] || {};
  const t = profiles()[otherUid] || {};
  return false; // إيصالات القراءة شغالة للكل
};
// الوسائط: لو الشخص قافل استقبال الوسائط، مفيش تسجيل ولا صور ولا GIF ليه
window.__jokerMediaBlock = otherUid => {
  const t = profiles()[otherUid] || {};
  if (t.noMedia === true) { toast("الشخص ده مش بيستقبل وسائط."); return true; }
  return false;
};
// الأصدقاء فقط: الشخص اللي شغّال الخيار مش هيستقبل إلا من أصدقائه
window.__jokerFriendsBlock = async (myUid, otherUid) => {
  const t = profiles()[otherUid] || {};
  if (t.friendsOnly !== true) return false;
  try {
    const s = await get(ref(db, "friends/" + otherUid + "/" + myUid));
    if (s.exists()) return false;
  } catch (_) {}
  toast("الشخص ده بيستقبل رسايل من الأصدقاء بس.");
  return true;
};
// الأصدقاء فقط: انت كمان بتشوف المحادثات مع أصدقائك بس
window.__jokerHideNonFriend = otherUid => {
  const me = profiles()[uid] || {};
  if (me.friendsOnly !== true || !otherUid) return false;
  return !(window.__jokerFriends || {})[otherUid];
};
window.__jokerSndOther = () => readLocal("aljoker_snd_other", true);

let audioCtxX = null;
function blip() {
  try {
    audioCtxX = audioCtxX || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtxX.createOscillator(), g = audioCtxX.createGain();
    o.frequency.value = 880; g.gain.value = 0.05;
    o.connect(g); g.connect(audioCtxX.destination);
    o.start(); o.stop(audioCtxX.currentTime + 0.08);
  } catch (_) {}
}
document.addEventListener("click", e => {
  const t = e.target;
  if (!t || !t.closest) return;
  const isPriv = Boolean(t.closest("#sendPrivateBtn"));
  if (!isPriv && !t.closest("#sendBtn")) return;
  const inp = $(isPriv ? "privateMessageInput" : "messageInput");
  if (inp && inp.value.trim()) {
    if (readLocal("aljoker_snd_mine", false)) blip();
    bumpMsgs();
    if (!isPriv) markPublicSender();
  }
}, false);

function buildPrivacyCards() {
  if ($("xPrivCard")) return true;
  const page = $("settingsPage");
  if (!page) return false;
  const sw = (id, label) => '<label class="x-sw"><input id="' + id + '" type="checkbox"> ' + label + '</label>';
  const priv = cardHtml("xPrivCard",
    '<h4>🔐 الخصوصية والوسائط</h4>' +
    sw("swMediaIn", "السماح باستقبال الوسائط (الصور والتسجيلات)") +
    sw("swReceipts", "إيصالات القراءة (لو أوقفتها، مش هتبعت ولا هتستقبل إشعارات قراءة)") +
    sw("swSeen", "إظهار آخر ظهور (لو أوقفته، الآخرين مش هيشوفوا آخر ظهور ليك)") +
    sw("swNotifOff", "🔕 إيقاف كل الأصوات والإشعارات (من غير ما تقفل الشات)") +
    sw("swHideOnline", "إخفاء نفسي من قايمة المتصلين (إنت بتفضل تشوف الكل وتشتغل عادي)") +
    sw("swFriendsOnly", "الأصدقاء فقط (الرسايل الخاصة مع الأصدقاء بس، وتقدر تضيف صديق من ⋮ جوه أي محادثة)"));
  const snd = cardHtml("xSoundCard",
    '<h4>🔊 الصوت والإشعارات</h4>' +
    sw("swSndMine", "تفعيل صوت رسالتك داخل المحادثة") +
    sw("swSndOther", "تفعيل صوت رسالة الآخر داخل محادثتك"));
  const before = $("setBans");
  [priv, snd].forEach(c => page.insertBefore(c, before));

  const on = (id, fn) => { const e = $(id); if (e) e.onchange = ev => fn(ev.target.checked); };
  on("swMediaIn", v => setMyFlag("noMedia", !v));
  on("swReceipts", v => setMyFlag("noReceipts", !v));
  on("swSeen", v => setMyFlag("hideLastSeen", !v));
  on("swNotifOff", v => { try { if (v) localStorage.setItem("aljoker_notif_off", "1"); else localStorage.removeItem("aljoker_notif_off"); } catch (_) {} });
  // الإخفاء للأدمن بس: الأعضاء العاديين مش بيقدروا يغيّروه
  on("swHideOnline", v => {
    if (isOwner(uid)) return;                      // الأدمن الأساسي مخفي دايمًا
    if (isMod(uid)) { setMyFlag("hiddenOnline", v); setMyFlag("adminHidden", v); }
  });
  on("swFriendsOnly", v => setMyFlag("friendsOnly", v));
  on("swSndMine", v => writeLocal("aljoker_snd_mine", v));
  on("swSndOther", v => writeLocal("aljoker_snd_other", v));

  const menu = $("privateMenu");
  if (menu && !$("xFriendBtn")) {
    const b = el("button", "", "⭐ إضافة صديق");
    b.id = "xFriendBtn"; b.type = "button"; b.hidden = true;
    b.onclick = async () => {
      const other = ctx().currentPrivateOtherUid;
      if (!uid || !other) return;
      const isF = Boolean((window.__jokerFriends || {})[other]);
      try {
        const r = ref(db, "friends/" + uid + "/" + other);
        if (isF) await remove(r); else await set(r, true);
      } catch (err) { toast("تعذر: " + err.message); }
      menu.hidden = true;
    };
    menu.appendChild(b);
  }
  return true;
}

function paintPrivacyCards() {
  if (!$("xPrivCard")) return;
  ["xPrivCard", "xSoundCard"].forEach(id => { const c = $(id); if (c) c.hidden = !uid; });
  const me = profiles()[uid] || {};
  const setc = (id, v) => { const e = $(id); if (e && e.checked !== v) e.checked = v; };
  setc("swMediaIn", me.noMedia !== true);
  setc("swReceipts", me.noReceipts !== true);
  { const r = $("swReceipts"); const row = r && (r.closest("label") || r.parentElement); if (row) row.style.display = "none"; }
  setc("swSeen", me.hideLastSeen !== true);
  setc("swNotifOff", localStorage.getItem("aljoker_notif_off") === "1");
  setc("swHideOnline", isOwner(uid) || (isMod(uid) && (me.adminHidden === true)));
  { const hr = $("swHideOnline"); const row = hr && (hr.closest("label") || hr.parentElement); if (row) row.style.display = isStaff(uid) ? "" : "none"; }
  setc("swFriendsOnly", me.friendsOnly === true);
  setc("swSndMine", readLocal("aljoker_snd_mine", false));
  setc("swSndOther", readLocal("aljoker_snd_other", true));

  const fb = $("xFriendBtn");
  if (fb) {
    const other = ctx().currentPrivateOtherUid;
    const show = Boolean(other && uid && other !== uid && sh("privateChatPage"));
    if (fb.hidden === show) fb.hidden = !show;
    const t = (window.__jokerFriends || {})[other] ? "➖ إزالة من الأصدقاء" : "⭐ إضافة صديق";
    if (show && fb.textContent !== t) fb.textContent = t;
  }
}

/* ---------- النقاط والمتجر (كل مميز بيفضل شهر) ---------- */
const PERK_DAYS = 30;
const CAT = {
  name: { title: "🏷️ الأسماء (ألوان وزخارف)", cost: 100 },
  frame: { title: "🖼️ الإطارات حول الصورة", cost: 50 },
  emoji: { title: "😀 باقات الإيموجي", cost: 50 }
};
const OPTS = [
  { id: "nm_sunrise", cat: "name", label: "ذهب ملكي", c: "#ffc933", g: "linear-gradient(90deg,#b8860b,#ffd700,#fff4b0,#ffd700,#b8860b)" },
  { id: "nm_mint", cat: "name", label: "زمرد", c: "#00e6a0", g: "linear-gradient(90deg,#00a86b,#3dffb5,#d6fff0,#3dffb5,#00a86b)" },
  { id: "nm_ocean", cat: "name", label: "أزرق ياقوتي", c: "#3d8bff", g: "linear-gradient(90deg,#1e5bff,#38c6ff,#c4f0ff,#38c6ff,#1e5bff)" },
  { id: "nm_lava", cat: "name", label: "أحمر ياقوتي", c: "#ff2e4d", g: "linear-gradient(90deg,#c4002f,#ff2e4d,#ffb3bd,#ff2e4d,#c4002f)" },
  { id: "nm_lilac", cat: "name", label: "مجرة", c: "#b86bff", g: "linear-gradient(90deg,#7b2ff7,#c86bff,#ff6ad5,#4dd2ff,#7b2ff7)" },
  { id: "nm_steel", cat: "name", label: "بلاتيني", c: "#e8f1ff", g: "linear-gradient(90deg,#8e9eb5,#ffffff,#c9d8ee,#ffffff,#8e9eb5)" },
  { id: "nm_candy", cat: "name", label: "وردي فاخر", c: "#ff4fa3", g: "linear-gradient(90deg,#e0006c,#ff5fae,#ffd1e8,#ff5fae,#e0006c)" },
  { id: "nm_forest", cat: "name", label: "غروب", c: "#ff7a45", g: "linear-gradient(90deg,#ff3d77,#ff7a45,#ffd166,#ff7a45,#ff3d77)" },
  { id: "nm_sand", cat: "name", label: "شفق قطبي", c: "#43f0d0", g: "linear-gradient(90deg,#00ffa3,#00d4ff,#9d7bff,#00d4ff,#00ffa3)" },
  { id: "orn_sparkle", cat: "name", orn: true, ls: "script", ar: 1, ff: "Lemonada", label: "نجوم متلألئة", c: "#ffd76a", g: "linear-gradient(90deg,#7ee8fa,#ffd76a,#c471f5,#7ee8fa)", pre: "✦", post: "✦", sym: "#ffd76a", glow: "#c471f5" },
  { id: "orn_crown", cat: "name", orn: true, ls: "fraktur", ar: 2, ff: "Aref Ruqaa", label: "تاج ملكي", c: "#ffd76a", g: "linear-gradient(90deg,#8a6d1a,#ffe27a,#fff6c2,#ffe27a,#8a6d1a)", pre: "♛", post: "♛", sym: "#ffd76a", glow: "#ffb700" },
  { id: "orn_flower", cat: "name", orn: true, ls: "circled", ar: 3, ff: "Marhey", label: "زهرة الكرز", c: "#ff9ad5", g: "linear-gradient(90deg,#ff9ad5,#fff0f7,#ff6fb5,#ff9ad5)", pre: "❀", post: "❀", sym: "#ff9ad5", glow: "#ff6fb5" },
  { id: "orn_wing", cat: "name", orn: true, ls: "serif", ar: 1, ff: "El Messiri", label: "أجنحة فضية", c: "#dfe6ee", g: "linear-gradient(90deg,#e0e6ee,#ffffff,#9aa7b8,#e0e6ee)", pre: "꧁", post: "꧂", sym: "#dfe6ee", glow: "#9aa7b8" },
  { id: "orn_neon", cat: "name", orn: true, ls: "wide", ar: 2, ff: "Changa", label: "نيون سماوي", c: "#00f5ff", g: "linear-gradient(90deg,#00f5ff,#7df9ff,#00b3ff,#00f5ff)", pre: "⟡", post: "⟡", sym: "#00f5ff", glow: "#00f5ff" },
  { id: "orn_fire", cat: "name", orn: true, ls: "bolditalic", ar: 3, ff: "Lalezar", label: "لهيب", c: "#ff7a18", g: "linear-gradient(90deg,#ff7a18,#ffb347,#ff3d00,#ff7a18)", pre: "🔥", post: "🔥", sym: "#ff7a18", glow: "#ff3d00" },
  { id: "orn_diamond", cat: "name", orn: true, ls: "mono", ar: 1, ff: "Reem Kufi", label: "ماس", c: "#7fc8ff", g: "linear-gradient(90deg,#c9ecff,#ffffff,#7fc8ff,#c9ecff)", pre: "◆", post: "◆", sym: "#7fc8ff", glow: "#7fc8ff" },
  { id: "orn_emerald", cat: "name", orn: true, ls: "smallcaps", ar: 2, ff: "Rakkas", label: "زمرد ملكي", c: "#2ecc71", g: "linear-gradient(90deg,#2ecc71,#a8ffcf,#14a05a,#2ecc71)", pre: "❖", post: "❖", sym: "#2ecc71", glow: "#2ecc71" },
  { id: "orn_violet", cat: "name", orn: true, ls: "sans", ar: 3, ff: "Mirza", label: "بنفسجي سحري", c: "#b388ff", g: "linear-gradient(90deg,#7b2ff7,#f107a3,#b388ff,#7b2ff7)", pre: "✧", post: "✧", sym: "#c9a8ff", glow: "#b388ff" },
  { id: "orn_stars", cat: "name", orn: true, ls: "spaced", ar: 1, ff: "Baloo Bhaijaan 2", label: "نجوم ذهبية", c: "#ffe27a", g: "linear-gradient(90deg,#ffe27a,#ffffff,#ffb347,#ffe27a)", pre: "★", post: "★", sym: "#ffe27a", glow: "#ffd76a" },
  { id: "fr_aurora", cat: "frame", label: "شفق قطبي", c: "#00ffa3" },
  { id: "fr_sakura", cat: "frame", label: "ساكورا", c: "#ffb7c5" },
  { id: "fr_volcano", cat: "frame", label: "بركان", c: "#ff3b3b" },
  { id: "fr_arctic", cat: "frame", label: "قطب", c: "#a8e6ff" },
  { id: "fr_neon", cat: "frame", label: "نبض النيون", c: "#39ff14" },
  { id: "fr_rope", cat: "frame", label: "حبل ذهبي", c: "#e6b800" },
  { id: "fr_indigo", cat: "frame", label: "نيلي", c: "#5c6bc0" },
  { id: "fr_pearl", cat: "frame", label: "لؤلؤ", c: "#f5f5f5" },
  { id: "fr_comet", cat: "frame", label: "مذنب", c: "#9be7ff" },
  { id: "fr_lotus", cat: "frame", label: "لوتس", c: "#ff9ad5" },
  { id: "fr_ember", cat: "frame", label: "جمرة", c: "#ff8c42" },
  { id: "fr_jade", cat: "frame", label: "نفريت", c: "#3ddc97" },
  { id: "fr_royalblue", cat: "frame", label: "ملكي أزرق", c: "#4d7cfe" },
  { id: "fr_storm", cat: "frame", label: "عاصفة", c: "#b0bec5" },
  { id: "fr_royal", cat: "frame", label: "إطار ملكي", c: "#d4af37", cost: 150, big: true },
  { id: "fr_legend", cat: "frame", label: "إطار أسطوري", c: "#ff00e5", cost: 150, big: true },
  { id: "fr_goldbig", cat: "frame", label: "إطار ذهبي ضخم", c: "#ffd700", cost: 150, big: true },
  { id: "em_sun", cat: "emoji", label: "باقة شمس", list: ["☀️", "🌻", "🌞", "🌈", "🔆"] },
  { id: "em_space", cat: "emoji", label: "باقة فضاء", list: ["🚀", "🛸", "🌙", "⭐", "🪐"] },
  { id: "em_food", cat: "emoji", label: "باقة طعام", list: ["🍕", "🍩", "🍉", "🧁", "🌮"] },
  { id: "em_music", cat: "emoji", label: "باقة موسيقى", list: ["🎵", "🎸", "🎧", "🎤", "🥁"] }
];
const BASE_REACT = ["👍", "❤️", "😂", "😮", "😢", "🔥"];

(function perkCss() {
  let css = "";
  OPTS.forEach(o => {
    if (o.cat === "name") {
      if (o.orn) {
        const d = ".x-orn-" + o.id;
        css += d + "{display:inline-block!important;font-size:1.4em!important;font-weight:900!important;line-height:1.7;padding:0 8px;margin:2px 0;font-family:'" + o.ff + "',system-ui,sans-serif!important;border:2px solid " + o.sym + ";border-radius:12px;box-shadow:0 0 10px " + o.glow + ",inset 0 0 8px " + o.glow + "}";
        css += d + "::before{content:'" + o.pre + " ';color:" + o.sym + ";-webkit-text-fill-color:" + o.sym + "}";
        css += d + "::after{content:' " + o.post + "';color:" + o.sym + ";-webkit-text-fill-color:" + o.sym + "}";
      } else {
        const n = ".x-nm-" + o.id;
        css += n + "{background-image:" + o.g + "!important;background-size:300% 100%!important;-webkit-background-clip:text!important;background-clip:text!important;color:transparent!important;-webkit-text-fill-color:transparent;animation:xshine 4s linear infinite;font-weight:900;filter:drop-shadow(0 0 4px " + o.c + ")}";
        css += n + " .x-emo," + n + " .x-flag{-webkit-text-fill-color:#fff}";
        css += ".x-ncol-" + o.id + "{color:" + o.c + "!important}";
      }
    }
    if (o.cat === "frame") {
      css += ".x-fr-" + o.id + "{box-shadow:0 0 0 3px " + o.c + ",0 0 0 5px rgba(255,255,255,.12),0 0 16px " + o.c + "!important}";
    }
  });
  css += ".x-prev{display:inline-block;width:26px;height:26px;border-radius:50%;background:#2b3552}";
  const st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);
})();

function dayKey() {
  const d = new Date();
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}
function perkEnd(u, id) {
  const p = (profiles()[u] || {}).perks || {};
  return Number(p[id] || 0);
}
function perkActive(u, id) {
  return perkEnd(u, id) > Date.now();
}
// اللون والزخرفة منفصلين ومتخزنين مع بعض في equip/name بالشكل nm_x+orn_y
const isOrn = id => String(id).indexOf("orn_") === 0;
function namePart(u, orn) {
  const parts = String(((profiles()[u] || {}).equip || {}).name || "").split("+");
  const id = parts.find(p => p && isOrn(p) === orn);
  return id && perkActive(u, id) ? id : "";
}
function joinName(id, orn) {
  const color = orn ? namePart(uid, false) : id;
  const deco = orn ? id : namePart(uid, true);
  return [color, deco].filter(Boolean).join("+");
}
// شكل الحروف نفسها حسب الزخرفة (حروف يونيكود للإنجليزي، وتطويل وتشكيل للعربي)
const LS = {
  script: [0x1D4D0, 0x1D4EA], fraktur: [0x1D56C, 0x1D586], serif: [0x1D400, 0x1D41A], bolditalic: [0x1D468, 0x1D482],
  mono: [0x1D670, 0x1D68A], wide: [0xFF21, 0xFF41], circled: [0x24B6, 0x24D0], sans: [0x1D5D4, 0x1D5EE]
};
const SMALLCAPS = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ";
const NOJOIN = "ادذرزوؤأإآءة";
function arabicStyle(t, mode) {
  const ch = Array.from(t);
  let out = "";
  ch.forEach((c, i) => {
    out += c;
    if (!/[\u0621-\u064A]/.test(c)) return;
    if (mode >= 2) out += "\u064E";
    const next = ch[i + 1];
    if (next && /[\u0621-\u064A]/.test(next) && !NOJOIN.includes(c)) out += "ـ".repeat(mode === 3 ? 3 : mode === 2 ? 2 : 1);
  });
  return out;
}
function styleName(name, ornId) {
  const o = ornId && OPTS.find(x => x.id === ornId);
  if (!o || !o.ls || !name) return name;
  const base = LS[o.ls];
  const latin = Array.from(name).map(c => {
    if (o.ls === "smallcaps") return /[a-z]/i.test(c) ? SMALLCAPS[c.toLowerCase().charCodeAt(0) - 97] : c;
    if (o.ls === "spaced") return c;
    if (!base) return c;
    if (/[A-Z]/.test(c)) return String.fromCodePoint(base[0] + c.charCodeAt(0) - 65);
    if (/[a-z]/.test(c)) return String.fromCodePoint(base[1] + c.charCodeAt(0) - 97);
    return c;
  }).join("");
  let out = arabicStyle(latin, o.ar || 1);
  if (o.ls === "spaced") out = out.replace(/[A-Za-z](?=[A-Za-z])/g, "$& ");
  return out;
}
function styleText(node, ornId) {
  if (!node) return;
  const tn = Array.from(node.childNodes).find(n => n.nodeType === 3 && n.nodeValue.trim());
  if (!tn) return;
  if (tn.__orig === undefined || tn.nodeValue !== tn.__out) tn.__orig = tn.nodeValue;
  const out = styleName(tn.__orig, ornId);
  if (tn.nodeValue !== out) tn.nodeValue = out;
  tn.__out = out;
}
function setNameStyle(node, u) {
  setPrefixClass(node, "x-nm-", namePart(u, false));
  setPrefixClass(node, "x-orn-", namePart(u, true));
  styleText(node, namePart(u, true));
}
// المميز اللي متلبس حالياً (name أو frame) لو لسه فعّال
function equipped(u, cat) {
  const id = ((profiles()[u] || {}).equip || {})[cat];
  return id && perkActive(u, id) ? id : "";
}
function setPrefixClass(node, prefix, id) {
  Array.from(node.classList).filter(c => c.indexOf(prefix) === 0).forEach(c => node.classList.remove(c));
  if (id) node.classList.add(prefix + id);
}

window.__jokerReactList = () => BASE_REACT;
window.__jokerReactOk = e => BASE_REACT.indexOf(e) >= 0;

// عداد الرسائل: كل 10 رسائل = نقطة
async function bumpMsgs() {
  if (!uid || !walletReady) return;
  let msgs = Number(wallet.msgs || 0) + 1;
  let pts = Number(wallet.points || 0);
  if (msgs >= 10) { msgs = 0; pts += 1; }
  try { await update(ref(db, "wallet/" + uid), { msgs, points: pts }); } catch (_) {}
}

async function buyOpt(o) {
  if (!uid) return;
  if (!walletReady) { toast("استنى ثانية وحاول تاني."); return; }
  const cost = o.cost || CAT[o.cat].cost;
  const pts = Number(wallet.points || 0);
  if (pts < cost) { toast("نقاطك مش كفاية (محتاج " + cost + " نقطة)."); return; }
  try {
    // الخصم والميزة في عملية واحدة عشان القواعد تتأكد من الدفع
    await update(ref(db), {
      ["wallet/" + uid + "/points"]: pts - cost,
      ["wallet/" + uid + "/buy"]: o.id,
      ["publicProfiles/" + uid + "/perks/" + o.id]: Date.now() + PERK_DAYS * 86400000
    });
    if (o.cat !== "emoji") await set(ref(db, "publicProfiles/" + uid + "/equip/" + o.cat), o.cat === "name" ? joinName(o.id, !!o.orn) : o.id);
    toast("اتفعّل " + o.label + " لمدة شهر ✅");
  } catch (err) { toast("تعذر الشراء: " + err.message); }
}

async function equipOpt(cat, id) {
  if (!uid) return;
  try {
    const r = ref(db, "publicProfiles/" + uid + "/equip/" + cat);
    if (id) await set(r, id); else await remove(r);
  } catch (err) { toast("تعذر: " + err.message); }
}

async function adjustPoints(sign) {
  const st = $("xPtsStatus");
  const say = t => { if (st) st.textContent = t; };
  if (!isOwner(uid)) return;
  const r = resolveUid(val("xPtsName"));
  if (r.error) { say(r.error); return; }
  const n = Math.floor(Number(val("xPtsAmt")));
  if (!(n > 0)) { say("اكتب عدد نقاط صحيح."); return; }
  try {
    const s = await get(ref(db, "wallet/" + r.uid));
    const cur = Number((s.val() || {}).points || 0);
    await update(ref(db, "wallet/" + r.uid), { points: Math.max(0, cur + sign * n) });
    const name = (profiles()[r.uid] || {}).name || "";
    await logAction("نقاط", name, (sign > 0 ? "+" : "-") + n);
    say((sign > 0 ? "تمت إضافة " : "تم خصم ") + n + " نقطة ✅");
  } catch (err) { say("تعذر: " + err.message); }
}

function optRow(o, pts, me) {
  const row = el("div", "set-item");
  row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap";
  const prev = el("span", "", "");
  if (o.cat === "name") {
    const color = o.orn ? namePart(uid, false) : o.id;
    const deco = o.orn ? o.id : namePart(uid, true);
    prev.textContent = styleName(me.name || "اسمك", deco);
    prev.className = [color && "x-nm-" + color, deco && "x-orn-" + deco].filter(Boolean).join(" ");
    prev.style.fontWeight = "900";
  }
  else if (o.cat === "frame") { prev.className = "x-prev x-fr-" + o.id; }
  else { prev.textContent = o.list.join(" "); }
  row.append(prev, el("span", "", o.label));

  const end = Number((me.perks || {})[o.id] || 0);
  const active = end > Date.now();
  if (active) {
    const d = new Date(end).toLocaleDateString("ar-EG", { day: "numeric", month: "numeric" });
    if (o.cat === "emoji") {
      row.appendChild(el("span", "", "✅ لحد " + d));
      const pick = el("div", "");
      pick.style.cssText = "display:flex;gap:4px;flex-wrap:wrap;width:100%";
      o.list.forEach(ch => {
        const b = el("button", "set-btn", ch);
        b.type = "button";
        if ((me.equip || {}).emoji === ch) b.classList.add("on");
        b.onclick = () => equipOpt("emoji", (me.equip || {}).emoji === ch ? "" : ch);
        pick.appendChild(b);
      });
      row.appendChild(pick);
    } else {
      const on = o.cat === "name" ? namePart(uid, !!o.orn) === o.id : (me.equip || {})[o.cat] === o.id;
      const b = el("button", "set-btn", on ? "✓ مستخدم (شيل)" : "استخدم");
      b.type = "button";
      b.onclick = () => equipOpt(o.cat, o.cat === "name" ? joinName(on ? "" : o.id, !!o.orn) : (on ? "" : o.id));
      row.append(b, el("span", "", "لحد " + d));
    }
  } else {
    const b = el("button", "set-btn", "شراء (" + (o.cost || CAT[o.cat].cost) + ")");
    b.type = "button";
    b.onclick = () => buyOpt(o);
    row.appendChild(b);
  }
  return row;
}

let shopSig = "";
// المتجر مقسم لخانات بدل قايمة طويلة واحدة
let shopTab = "nc";
const SHOP_TABS = [["nc", "🎨 ألوان الأسماء"], ["no", "✨ زخارف الأسماء"], ["fr", "🖼️ الإطارات"], ["em", "😀 الإيموجي"]];
function shopItems(t) {
  if (t === "nc") return OPTS.filter(o => o.cat === "name" && !o.orn);
  if (t === "no") return OPTS.filter(o => o.cat === "name" && o.orn);
  if (t === "fr") return OPTS.filter(o => o.cat === "frame");
  return OPTS.filter(o => o.cat === "emoji");
}
function paintWallet() {
  const bal = $("xPtsBal");
  if (!bal) return;
  const mc = $("xPointsCard");
  if (mc) mc.hidden = !uid;
  const adm = $("xPtsAdmin");
  if (adm && adm.hidden === isOwner(uid)) adm.hidden = !isOwner(uid);

  const pts = Number((wallet && wallet.points) || 0);
  const balTxt = "🪙 رصيدك: " + pts + " نقطة";
  if (bal.textContent !== balTxt) bal.textContent = balTxt;

  const me = profiles()[uid] || {};
  // معاينة اسمك تحت الرصيد بتتغير أول ما تختار
  let mine = $("xMyName");
  if (!mine) {
    const box = el("div", "");
    box.style.cssText = "position:sticky;top:0;z-index:5;text-align:center;margin:10px 0;padding:14px 8px;font-size:22px;background:#141b2e;border:1px solid rgba(255,255,255,.15);border-radius:14px";
    mine = el("span", "", "");
    mine.id = "xMyName";
    mine.style.cssText = "display:inline-block;font-weight:900";
    box.appendChild(mine);
    bal.insertAdjacentElement("afterend", box);
  }
  const shown = styleName(me.name || "", namePart(uid, true));
  if (mine.textContent !== shown) mine.textContent = shown;
  const color = namePart(uid, false), deco = namePart(uid, true);
  const cls = [color && "x-nm-" + color, deco && "x-orn-" + deco].filter(Boolean).join(" ") || (isOwner(uid) ? "x-owner-royal" : "");
  if (mine.className !== cls) mine.className = cls;

  const sig = shopTab + "|" + (me.name || "") + "|" + pts + JSON.stringify(me.perks || {}) + JSON.stringify(me.equip || {});
  if (sig === shopSig) return;
  shopSig = sig;
  const shop = $("xShop");
  if (!shop) return;
  shop.innerHTML = "";
  const bar = el("div", "");
  bar.style.cssText = "display:flex;gap:6px;overflow-x:auto;margin:6px 0 10px;padding-bottom:4px";
  SHOP_TABS.forEach(([k, t]) => {
    const b = el("button", "", t);
    b.type = "button";
    b.style.cssText = "flex:0 0 auto;padding:6px 11px;border-radius:999px;border:1px solid " + (k === shopTab ? "#7c6cff" : "rgba(255,255,255,.15)") + ";font-size:12px;cursor:pointer;color:#fff;background:" + (k === shopTab ? "#2b3656" : "transparent");
    b.onclick = () => { shopTab = k; shopSig = ""; paintWallet(); };
    bar.appendChild(b);
  });
  shop.appendChild(bar);
  shopItems(shopTab).forEach(o => shop.appendChild(optRow(o, pts, me)));
}

// الاسم المميز والإطار على الرسايل والمتصلين
function decoratePerks() {
  document.querySelectorAll("#messages .message-row[data-uid], #privateMessages .message-row[data-uid]").forEach(row => {
    const u = row.getAttribute("data-uid");
    const nm = row.querySelector(".message strong");
    if (nm) setNameStyle(nm, u);
    const av = row.querySelector(".x-av");
    if (av) syncAvFrame(av, equipped(u, "frame"));
  });
  document.querySelectorAll("#onlineUsers [data-user-id], #privateChatsList [data-user-id]").forEach(row => {
    const u = row.getAttribute("data-user-id");
    setPrefixClass(row, "x-ncol-", namePart(u, false));
    const on = row.querySelector(".online-name");
    if (on) { setPrefixClass(on, "x-orn-", namePart(u, true)); styleText(on, namePart(u, true)); }
    const av = row.querySelector(".x-av");
    if (av) syncAvFrame(av, equipped(u, "frame"));
  });
}

function buildPointsCards() {
  if ($("xPointsCard")) return true;
  const page = $("settingsPage");
  if (!page) return false;
  const mine = cardHtml("xPointsCard",
    '<h4>🪙 نقاطي والمتجر</h4>' +
    '<p id="xPtsBal" style="margin:0 0 6px;font-weight:700"></p>' +
    '<p style="margin:0 0 8px;font-size:12px;opacity:.8">بتكسب نقطة كل يوم بتدخل الشات، ونقطة كل 10 رسائل. كل مميز بيفضل شهر من وقت الشراء، وتقدر تختار أي لون أو إطار تستخدمه.</p>' +
    '<div id="xShop"></div>');
  const admin = cardHtml("xPtsAdmin",
    '<h4>💰 تحكم النقاط (الأدمن)</h4>' +
    '<input id="xPtsName" type="text" placeholder="اسم العضو أو الـ UID">' +
    '<input id="xPtsAmt" type="number" min="1" placeholder="عدد النقاط">' +
    '<div class="mod-actions-row"><button id="xPtsAdd" type="button" class="set-btn">➕ إضافة</button>' +
    '<button id="xPtsSub" type="button" class="set-btn danger">➖ خصم</button></div>' +
    '<p id="xPtsStatus" class="moderation-status"></p>');
  const before = $("setBans");
  [mine, admin].forEach(c => page.insertBefore(c, before));
  $("xPtsAdd").onclick = () => adjustPoints(1);
  $("xPtsSub").onclick = () => adjustPoints(-1);
  shopSig = "";
  return true;
}

/* ---------- إشعارات الدخول وصوت التنبيه ---------- */
let presPrev = null;
let presReadyAt = 0;
let pingCtx = null;

// صوت واضح (مش واطي)
function playPing(f1, f2) {
  if (localStorage.getItem("aljoker_notif_off") === "1") return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    pingCtx = pingCtx || new AC();
    if (pingCtx.state === "suspended") pingCtx.resume().catch(() => {});
    const t = pingCtx.currentTime;
    [[f1, 0], [f2, 0.14]].forEach(([f, dt]) => {
      const o = pingCtx.createOscillator(), g = pingCtx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t + dt);
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.linearRampToValueAtTime(0.4, t + dt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.25);
      o.connect(g); g.connect(pingCtx.destination);
      o.start(t + dt); o.stop(t + dt + 0.27);
    });
  } catch (_) {}
}

function notifyUser(text) {
  toast(text);
  if (window.__jokerSndOther && !window.__jokerSndOther()) return;
  playPing(523, 784);
  try {
    if (localStorage.getItem("aljoker_notif_off") !== "1" && document.hidden && typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification("شات الجوكر", { body: text, icon: "joker.jpg" });
    }
  } catch (_) {}
}

// إشعار لما حد يدخل الشات (من الأونلاين)
function checkPresence() {
  if (!uid) { presPrev = null; return; }
  const now = Date.now();
  const p = profiles();
  const cur = new Set();
  const names = {};
  Object.keys(p).forEach(u => {
    if (u === uid) return;
    const pr = p[u] || {};
    if (pr.online !== true) return;
    const ls = Number("__rls" in pr ? pr.__rls : pr.lastSeen) || 0;
    if (ls && now - ls > 600000) return;
    cur.add(u);
    names[u] = pr.name || "عضو";
  });
  if (presPrev && now > presReadyAt) {
    cur.forEach(u => { if (!presPrev.has(u)) notifyUser("🟢 " + names[u] + " دخل الشات"); });
  }
  presPrev = cur;
}

// طلب إذن الإشعارات أول ما المستخدم يضغط مرة
document.addEventListener("click", () => {
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  } catch (_) {}
}, { once: true });

/* ---------- تغيير اسم عضو (الأدمن بس) ---------- */
function buildRenameCard() {
  if ($("xRenameCard")) return true;
  const page = $("settingsPage");
  if (!page) return false;
  const card = cardHtml("xRenameCard",
    '<h4>✏️ تغيير اسم عضو (الأدمن)</h4>' +
    '<input id="xRenWho" type="text" placeholder="اسم العضو الحالي أو الـ UID">' +
    '<input id="xRenNew" type="text" placeholder="الاسم الجديد (من 2 لـ 20 حرف)">' +
    '<div class="mod-actions-row"><button id="xRenBtn" type="button" class="set-btn">✏️ تغيير الاسم</button></div>' +
    '<p id="xRenStatus" class="moderation-status"></p>');
  page.insertBefore(card, $("setBans"));
  $("xRenBtn").onclick = renameMember;
  return true;
}

async function renameMember() {
  const st = $("xRenStatus");
  const say = t => { if (st) st.textContent = t; };
  if (!isOwner(uid)) return;
  const r = resolveUid(val("xRenWho"));
  if (r.error) { say(r.error); return; }
  const nn = val("xRenNew").trim().replace(/\s+/g, " ");
  if (nn.length < 2 || nn.length > 20) { say("الاسم لازم يكون من 2 لـ 20 حرف."); return; }
  const taken = Object.entries(profiles()).some(([id, d]) => id !== r.uid && d && norm(d.name) === norm(nn));
  if (taken) { say("الاسم ده مستخدم عند عضو تاني."); return; }
  const oldName = (profiles()[r.uid] || {}).name || "";
  try {
    await update(ref(db, "publicProfiles/" + r.uid), { name: nn });
    await logAction("تغيير اسم", oldName, "إلى " + nn);
    say("تم تغيير الاسم من " + (oldName || "؟") + " إلى " + nn + " ✅");
    $("xRenWho").value = "";
    $("xRenNew").value = "";
  } catch (err) { say("تعذر: " + err.message); }
}

/* ---------- علم الدولة + إيموجي جنب الاسم ---------- */
async function detectCountry() {
  try {
    const c = JSON.parse(localStorage.getItem("aljoker_country") || "null");
    if (c && c.cc && Date.now() - c.at < 7 * 86400000) return c.cc;
  } catch (_) {}
  const sources = ["https://ipapi.co/json/", "https://ipwho.is/"];
  for (const src of sources) {
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(src, { signal: ctl.signal });
      clearTimeout(to);
      const j = await r.json();
      const cc = String(j.country_code || j.countryCode || "").toUpperCase();
      if (/^[A-Z]{2}$/.test(cc)) {
        try { localStorage.setItem("aljoker_country", JSON.stringify({ cc, at: Date.now() })); } catch (_) {}
        return cc;
      }
    } catch (_) {}
  }
  return "";
}
function flagOf(cc) {
  if (!cc || !/^[A-Z]{2}$/.test(cc)) return "";
  return String.fromCodePoint(...cc.split("").map(c => 127397 + c.charCodeAt(0)));
}
function emojiOf(u) {
  const e = ((profiles()[u] || {}).equip || {}).emoji;
  if (!e) return "";
  return OPTS.some(o => o.cat === "emoji" && o.list.indexOf(e) >= 0 && perkActive(u, o.id)) ? e : "";
}
function setTag(host, cls, text, afterCls) {
  let s = host.querySelector(":scope > ." + cls);
  if (!text) { if (s) s.remove(); return; }
  if (!s) {
    s = el("span", cls);
    s.style.marginInlineEnd = "4px";
    if (cls === "x-emo") s.classList.add("x-bob");
    const after = afterCls ? host.querySelector(":scope > ." + afterCls) : null;
    let ref = null;
    if (after) ref = after.nextSibling;
    else { const av = host.querySelector(":scope > .x-av"); ref = av ? av.nextSibling : host.firstChild; }
    host.insertBefore(s, ref);
  }
  if (s.textContent !== text) s.textContent = text;
}
function tagUser(host, u) {
  if (!host || !u) return;
  setTag(host, "x-flag", flagOf((profiles()[u] || {}).country), null);
  setTag(host, "x-emo", emojiOf(u), "x-flag");
}
function decorateTags() {
  document.querySelectorAll("#messages .message-row[data-uid], #privateMessages .message-row[data-uid]").forEach(row => {
    tagUser(row.querySelector(".message strong"), row.getAttribute("data-uid"));
  });
  document.querySelectorAll("#onlineUsers [data-user-id], #privateChatsList [data-user-id]").forEach(row => {
    tagUser(row.querySelector(".online-name") || row, row.getAttribute("data-user-id"));
  });
  tagUser($("accName"), uid);
  if ($("accName")) setNameStyle($("accName"), uid);
  const aav = $("accAvatar");
  if (aav) setPrefixClass(aav, "x-fr-", equipped(uid, "frame"));
}

(function tagsCss() {
  const st = document.createElement("style");
  st.textContent =
    "@keyframes xbob{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-3px) scale(1.18)}}" +
    ".x-bob{display:inline-block;animation:xbob 1.4s ease-in-out infinite}" +
    "#xStories{display:flex;gap:8px;overflow-x:auto;padding:6px 0 10px}" +
    "#xStories button{flex:0 0 auto;padding:8px 12px;border-radius:14px;border:1px solid rgba(255,255,255,.18);background:#1b2236;color:#fff;font-size:13px;cursor:pointer}" +
    "#xStories .x-story-add{background:#7c6cff;border-color:#7c6cff}" +
    "#messages .message{font-size:15px!important;padding:9px 12px!important}" +
    "#messages .message strong{font-size:14px}";
  document.head.appendChild(st);
})();

// تكبير الصورة الشخصية لما تدوس عليها
document.addEventListener("click", e => {
  const img = e.target && e.target.closest && e.target.closest(".x-av, #accAvatar img");
  if (!img || !img.src) return;
  e.stopPropagation();
  e.preventDefault();
  const lb = $("imageLightbox"), li = $("lightboxImg");
  if (!lb || !li) return;
  li.src = img.src;
  lb.hidden = false;
}, true);

// ضغطة طويلة على محادثة في القايمة = مسح من عندك بس (الرسايل بتفضل عند الطرف التاني)
async function deleteChatFrom(btn) {
  const chatId = btn.getAttribute("data-chat-id") || "";
  const other = chatId.split("_").filter(p => p && p !== uid)[0];
  if (!uid || !chatId || !other) return;
  if (!confirm("تمسح المحادثة دي من عندك إنت بس؟")) return;
  try {
    const last = await get(query(ref(db, "privateChats/" + chatId + "/messages"), orderByKey(), limitToLast(1)));
    let lastKey = "";
    last.forEach(c => { lastKey = c.key; });
    if (lastKey) {
      // نفس مكان حفظ "مسح من عندي" اللي في script.js
      let h;
      try { h = JSON.parse(localStorage.getItem("hidden_" + uid)); } catch (_) {}
      h = h || { ids: {}, cleared: {} };
      h.cleared[chatId] = lastKey;
      localStorage.setItem("hidden_" + uid, JSON.stringify(h));
    }
    await remove(ref(db, "userChats/" + uid + "/" + chatId));
    toast("اتمسحت المحادثة ✅");
  } catch (err) { toast("تعذر: " + err.message); }
}

// ضغطة طويلة على محادثة في قايمة الرسائل = مسح المحادثة (من غير ما تفتحها)
(function chatLongPress() {
  const st = document.createElement("style");
  st.textContent = "#privateChatsList .private-chat-item{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}";
  document.head.appendChild(st);

  let timer = null, fired = false, held = null, sx = 0, sy = 0;
  const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
  const start = (target, x, y) => {
    const btn = target && target.closest && target.closest("#privateChatsList .private-chat-item[data-chat-id]");
    if (!btn) return;
    fired = false; held = btn; sx = x; sy = y;
    cancel();
    timer = setTimeout(() => {
      timer = null;
      fired = true;
      deleteChatFrom(held);
    }, 600);
  };

  // لمس الشاشة (موبايل)
  document.addEventListener("touchstart", e => {
    const t = e.touches && e.touches[0];
    if (t) start(e.target, t.clientX, t.clientY);
  }, { passive: true, capture: true });
  document.addEventListener("touchmove", e => {
    const t = e.touches && e.touches[0];
    if (timer && t && (Math.abs(t.clientX - sx) > 12 || Math.abs(t.clientY - sy) > 12)) cancel();
  }, { passive: true, capture: true });
  ["touchend", "touchcancel"].forEach(ev => document.addEventListener(ev, () => cancel(), true));

  // الماوس (كمبيوتر)
  document.addEventListener("mousedown", e => { if (e.button === 0) start(e.target, e.clientX, e.clientY); }, true);
  document.addEventListener("mousemove", e => {
    if (timer && (Math.abs(e.clientX - sx) > 12 || Math.abs(e.clientY - sy) > 12)) cancel();
  }, true);
  document.addEventListener("mouseup", () => cancel(), true);

  // بعد الضغطة الطويلة متتفتحش المحادثة، ومتظهرش قايمة المتصفح
  document.addEventListener("click", e => {
    if (fired) { e.stopPropagation(); e.preventDefault(); fired = false; }
  }, true);
  document.addEventListener("contextmenu", e => {
    if (e.target && e.target.closest && e.target.closest("#privateChatsList .private-chat-item")) e.preventDefault();
  }, true);
})();

/* ---------- القصص (24 ساعة) ---------- */
const STORY_MS = 86400000;
let storiesMap = {};
let storyReviewMap = {};

function fileToDataURL(f) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(new Error("فشل قراءة الملف"));
    r.readAsDataURL(f);
  });
}
function shrinkImage(f, maxW, quality) {
  return fileToDataURL(f).then(src => new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      let w = img.width, h = img.height;
      const max = maxW || 800;
      if (w > max) { h = Math.round(h * max / w); w = max; }
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      cv.getContext("2d").drawImage(img, 0, 0, w, h);
      res(cv.toDataURL("image/jpeg", quality || 0.7));
    };
    img.onerror = () => rej(new Error("تعذر قراءة الصورة"));
    img.src = src;
  }));
}

function buildStoryBar() {
  if ($("xStories")) return;
  const op = $("onlinePage");
  if (!op) return;
  const bar = el("div");
  bar.id = "xStories";
  op.insertBefore(bar, op.firstChild);
  renderStories();
}
function renderStories() {
  const bar = $("xStories");
  if (!bar) return;
  bar.innerHTML = "";
  const add = el("button", "x-story-add", "➕ قصة");
  add.type = "button";
  add.onclick = openStoryComposer;
  bar.appendChild(add);
  // دايرة واحدة لكل شخص
  storyGroups().forEach(items => {
    const last = items[items.length - 1][1];
    const b = el("button", "x-story");
    b.type = "button";
    const ring = el("span", "x-ring");
    ring.appendChild(storyAvatar(last, 58));
    b.append(ring, el("span", "x-story-name", last.name || "عضو"));
    b.onclick = () => openStoryPlayer(items[0][0]);
    bar.appendChild(b);
  });
}
// الأشخاص بترتيب الأحدث، وقصص كل شخص من الأقدم للأحدث
function storyGroups() {
  const groups = new Map();
  activeStoryList().forEach(([sid, s]) => {
    const key = storyKey(s) || sid;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([sid, s]);
  });
  return Array.from(groups.values())
    .sort((a, b) => (b[b.length - 1][1].createdAt || 0) - (a[a.length - 1][1].createdAt || 0));
}
function storyAvatar(s, size) {
  const av = el("span", "");
  av.style.cssText = "width:" + size + "px;height:" + size + "px;border-radius:50%;overflow:hidden;background:#2b3552;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0";
  const pf = (profiles()[s.uid] || {}).photo;
  if (typeof pf === "string" && /^(data:image\/|https:\/\/)/.test(pf)) {
    const im = document.createElement("img");
    im.src = pf; im.alt = ""; im.style.cssText = "width:100%;height:100%;object-fit:cover";
    av.appendChild(im);
  } else av.textContent = String(s.name || "ع").charAt(0);
  return av;
}
(function storyBarStyle() {
  const st = document.createElement("style");
  st.textContent = "#xStories{gap:12px;align-items:flex-start}" +
    "#xStories button.x-story{display:flex;flex-direction:column;align-items:center;gap:5px;width:72px;padding:0;border:none;background:none}" +
    "#xStories .x-ring{display:block;padding:3px;border-radius:50%;background:linear-gradient(45deg,#f97316,#ec4899,#6366f1)}" +
    "#xStories .x-story-name{width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px}" +
    "#xStories button.x-story-add{width:64px;height:64px;border-radius:50%;padding:0}";
  document.head.appendChild(st);
})();

const REACT_SET = ["👏", "🔥", "😢", "😮", "😂", "❤️"];
let playerOv = null;
let playerTick = null;
function closePlayer() {
  if (playerTick) { clearInterval(playerTick); playerTick = null; }
  if (playerOv) { playerOv.remove(); playerOv = null; }
}
// مفتاح التجميع: اسم صاحب القصة (ولو مفيش اسم يبقى الحساب)
function storyKey(s) {
  return String(s.name || "").normalize("NFKC").trim() || s.uid || "";
}
function activeStoryList() {
  const now = Date.now();
  return Object.entries(storiesMap)
    .filter(([, s]) => s && Number(s.createdAt) + STORY_MS > now)
    .sort((p, q) => (p[1].createdAt || 0) - (q[1].createdAt || 0));
}
function agoText(t) {
  const m = Math.max(1, Math.round((Date.now() - Number(t || 0)) / 60000));
  return m < 60 ? "منذ " + m + " د" : "منذ " + Math.round(m / 60) + " س";
}
function openStory(s, id) { openStoryPlayer(id); }

function openStoryPlayer(startId) {
  closePlayer();
  const list = storyGroups().flat();   // كل الأشخاص ورا بعض
  if (!list.length) return;
  let idx = Math.max(0, list.findIndex(p => p[0] === startId));
  let loading = false, held = false, paused = false, elapsed = 0, dur = 6000, curVideo = null;
  const btnCss = "background:none;border:none;color:#fff;font-size:18px;cursor:pointer;padding:4px 6px";

  const ov = el("div", "");
  ov.id = "xPlayer";
  ov.style.cssText = "position:fixed;inset:0;z-index:100001;background:linear-gradient(160deg,#111a33,#2e2a78);display:flex;flex-direction:column;color:#fff";
  const prog = el("div", "");
  prog.style.cssText = "display:flex;gap:4px;padding:10px 12px 0";
  const head = el("div", "");
  head.style.cssText = "display:flex;align-items:center;gap:8px;padding:10px 12px";
  const stage = el("div", "");
  stage.style.cssText = "flex:1;position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden;min-height:0";
  const foot = el("div", "");
  foot.style.cssText = "padding:8px 12px 16px;display:flex;flex-direction:column;align-items:center;gap:8px";
  ov.append(prog, head, stage, foot);

  // الإعلان جوه القصص (شريط تحت، بيتبدّل كل 8 ثواني، والمشاهدة بتتحسب كل مرة تفتح فيها القصص)
  const adBar = document.createElement("a");
  adBar.id = "xStoryAd";
  adBar.target = "_blank";
  adBar.rel = "noopener noreferrer sponsored";
  adBar.style.cssText = "display:none;position:relative;flex:0 0 auto;margin:0 12px 12px;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,.2)";
  adBar.innerHTML = '<span style="position:absolute;top:4px;left:4px;padding:1px 7px;font-size:10px;border-radius:8px;background:rgba(0,0,0,.55);color:#fff">إعلان</span><img alt="إعلان" style="display:block;width:100%;max-height:90px;object-fit:cover">';
  ov.appendChild(adBar);
  const storyAdSeen = {};
  let adN = 0;
  const paintStoryAd = () => {
    const list = activeAds();
    if (!list.length) { adBar.style.display = "none"; return; }
    const ad = list[Math.floor(Date.now() / 8000) % list.length];
    const sig = ad.cid + "|" + ad.img.length + "|" + ad.url;
    if (adBar.dataset.sig !== sig) {
      adBar.dataset.sig = sig;
      adBar.dataset.cid = ad.cid;
      adBar.querySelector("img").src = ad.img;
      if (ad.url) adBar.href = ad.url; else adBar.removeAttribute("href");
    }
    adBar.style.display = "block";
    if (!storyAdSeen[ad.cid]) { storyAdSeen[ad.cid] = 1; countAd(ad.cid, "views"); }
  };
  adBar.addEventListener("click", e => { e.stopPropagation(); if (adBar.dataset.cid) countAd(adBar.dataset.cid, "clicks"); });
  paintStoryAd();
  document.body.appendChild(ov);
  playerOv = ov;

  let fills = [], mineIdx = 0;
  const paintBars = () => fills.forEach((f, i) => {
    f.style.width = (i < mineIdx ? 100 : i === mineIdx ? Math.min(100, elapsed / dur * 100) : 0) + "%";
  });
  const buildBars = () => {
    const key = storyKey(list[idx][1]);
    const own = list.filter(p => storyKey(p[1]) === key);
    mineIdx = own.indexOf(list[idx]);
    prog.innerHTML = "";
    fills = own.map(() => {
      const seg = el("div", "");
      seg.style.cssText = "flex:1;height:3px;background:rgba(255,255,255,.3);border-radius:2px;overflow:hidden";
      const f = el("div", "");
      f.style.cssText = "height:100%;width:0%;background:#fff";
      seg.appendChild(f);
      prog.appendChild(seg);
      return f;
    });
  };
  const next = () => { if (idx + 1 >= list.length) closePlayer(); else show(idx + 1); };
  const prev = () => show(Math.max(0, idx - 1));

  function show(i) {
    idx = i;
    const sid = list[idx][0], s = list[idx][1];
    elapsed = 0; dur = 6000; curVideo = null; paused = false; loading = false;
    stage.innerHTML = ""; foot.innerHTML = ""; head.innerHTML = "";
    buildBars();

    // الرأس: صورة + اسم + وقت + أزرار
    const av = storyAvatar(s, 42);
    const info = el("div", "");
    info.style.cssText = "flex:1;min-width:0;text-align:right";
    const nm = el("div", "", s.name || "عضو");
    nm.style.cssText = "font-weight:700";
    const tm = el("div", "", agoText(s.createdAt));
    tm.style.cssText = "font-size:12px;opacity:.8";
    info.append(nm, tm);
    const pauseB = el("button", "", "⏸");
    pauseB.type = "button"; pauseB.style.cssText = btnCss;
    pauseB.onclick = () => {
      paused = !paused;
      pauseB.textContent = paused ? "▶" : "⏸";
      if (curVideo) { if (paused) curVideo.pause(); else curVideo.play().catch(() => {}); }
    };
    const repB = el("button", "", "🚩 إبلاغ");
    repB.type = "button"; repB.style.cssText = btnCss + ";font-size:14px";
    repB.onclick = async () => {
      const u = auth.currentUser;
      if (!u) return;
      const reasons = ["محتوى غير لائق", "إساءة أو تنمر", "سب أو شتيمة", "سبب آخر"];
      const reason = prompt("اختار رقم سبب البلاغ\n" + reasons.map((r,i) => (i+1)+" - "+r).join("\n"));
      if (!reason) return;
      const selected = reasons[Number(reason)-1];
      if (!selected) { toast("اختار رقم صحيح"); return; }
      const details = prompt("تفاصيل إضافية (اختياري)") || "";
      try {
        await push(ref(db, "reports"), {
          reporterUid: u.uid, reporterName: myName(), reportedUid: s.uid, reportedName: s.name || "",
          reason: selected, details: details.slice(0,500), status: "pending", createdAt: Date.now(), scope: "public",
          messageText: (s.text || "").slice(0, 300) || ("قصة (" + s.type + ")")
        });
        toast("اتبعت البلاغ للإدارة ✅");
      } catch (err) { toast("تعذر: " + err.message); }
    };
    const closeB = el("button", "", "✕");
    closeB.type = "button"; closeB.style.cssText = btnCss;
    closeB.onclick = closePlayer;
    head.append(av, info, pauseB, repB, closeB);
    // الميديا بتتحمّل وقت فتح القصة بس (مش مع قايمة القصص)
    if (s.type !== "text" && !s.media) {
      loading = true;
      const ld = el("div", "", s.hasMedia && !s.mediaTried ? "جاري تحميل القصة..." : "تعذر تحميل القصة.");
      ld.style.cssText = "opacity:.8;font-size:15px";
      stage.appendChild(ld);
      if (s.hasMedia && !s.mediaTried) {
        s.mediaTried = true;
        const myOv = ov, myIdx = i;
        get(ref(db, "storyMedia/" + sid)).then(sn => {
          const m = sn.val();
          if (typeof m === "string" && m) s.media = m;
        }).catch(() => {}).then(() => { if (playerOv === myOv && idx === myIdx) show(myIdx); });
      }
      return;
    }
    // الوسط: الميديا أو الكلام
    if (s.type === "text") {
      const t = el("div", "", s.text || "");
      t.style.cssText = "max-width:88%;text-align:center;font-size:28px;font-weight:800;line-height:1.5;white-space:pre-wrap;padding:28px 22px;border-radius:18px;background:linear-gradient(135deg,#7b2ff7,#f107a3)";
      stage.appendChild(t);
    } else if (s.type === "video") {
      const v = document.createElement("video");
      v.src = s.media; v.autoplay = true; v.playsInline = true;
      v.style.cssText = "max-width:100%;max-height:100%;object-fit:contain";
      v.onloadedmetadata = () => { if (isFinite(v.duration) && v.duration > 0) dur = v.duration * 1000; };
      v.onended = () => next();
      curVideo = v;
      stage.appendChild(v);
      v.play().catch(() => {});
    } else {
      const im = document.createElement("img");
      im.src = s.media;
      im.style.cssText = "max-width:100%;max-height:100%;object-fit:contain";
      stage.appendChild(im);
    }
    if (s.text && s.type !== "text") {
      const cap = el("div", "", s.text);
      cap.style.cssText = "position:absolute;bottom:12px;left:12px;right:12px;text-align:center;background:rgba(0,0,0,.45);padding:8px;border-radius:10px";
      stage.appendChild(cap);
    }
    // لمسة شمال = اللي بعدها، يمين = اللي قبلها، ضغطة مطوّلة = وقّف
    let downAt = 0;
    stage.style.touchAction = "none";
    stage.style.userSelect = "none";
    stage.oncontextmenu = e => e.preventDefault();
    stage.onpointerdown = () => { downAt = Date.now(); held = true; if (curVideo) curVideo.pause(); };
    stage.onpointerup = stage.onpointercancel = e => {
      held = false;
      if (curVideo && !paused) curVideo.play().catch(() => {});
      if (e.type === "pointerup" && Date.now() - downAt < 300) { if (e.clientX < window.innerWidth / 2) next(); else prev(); }
    };

    // الأسفل
    const mine = Boolean(uid && s.uid === uid);
    if (!mine) {
      set(ref(db, "storyViews/" + sid + "/" + uid), { name: myName(), at: Date.now() }).catch(() => {});
      let myR = "";
      const row = el("div", "");
      row.style.cssText = "display:flex;justify-content:center;gap:8px;flex-wrap:wrap";
      const reacts = REACT_SET.map(em => {
        const b = el("button", "", em);
        b.type = "button";
        b.style.cssText = "font-size:22px;width:46px;height:46px;border-radius:50%;border:none;background:rgba(255,255,255,.14);cursor:pointer";
        b.onclick = () => setReact(em);
        row.appendChild(b);
        return b;
      });
      const paintR = () => reacts.forEach((b, i) => { b.style.outline = REACT_SET[i] === myR ? "2px solid #fff" : "none"; });
      async function setReact(em) {
        const r = ref(db, "storyLikes/" + sid + "/" + uid);
        try {
          if (myR === em) { await remove(r); myR = ""; }
          else { await set(r, em); myR = em; }
          paintR();
        } catch (err) { toast("تعذر: " + err.message); }
      }
      get(ref(db, "storyLikes/" + sid + "/" + uid)).then(sn => { myR = sn.val() || ""; paintR(); }).catch(() => {});

      const rr = el("div", "");
      rr.style.cssText = "display:flex;gap:8px;align-items:center;width:100%";
      const inp = document.createElement("input");
      inp.type = "text";
      inp.placeholder = "رد على " + (s.name || "") + "...";
      inp.style.cssText = "flex:1;padding:10px 14px;border-radius:22px;border:1px solid rgba(255,255,255,.35);background:transparent;color:#fff";
      const sendReply = async () => {
        const text = inp.value.trim().slice(0, 200);
        if (!text) return;
        try {
          const chatId = [uid, s.uid].sort().join("_");
          await push(ref(db, "privateChats/" + chatId + "/messages"), {
            uid, name: myName(), text, time: Date.now(),
            replyTo: { name: s.name || "عضو", text: "📖 " + (s.text ? s.text.slice(0, 60) : "قصة (" + s.type + ")") }
          });
          await Promise.all([
            update(ref(db, "userChats/" + uid + "/" + chatId), { otherUid: s.uid, otherName: s.name || "عضو", updatedAt: Date.now() }),
            update(ref(db, "userChats/" + s.uid + "/" + chatId), { otherUid: uid, otherName: myName(), updatedAt: Date.now() })
          ]);
          push(ref(db, "storyReplies/" + sid), { uid, name: myName(), text, at: Date.now() }).catch(() => {});
          inp.value = "";
          toast("اتبعت الرد للمحادثة ✅");
        } catch (err) { toast("تعذر: " + err.message); }
      };
      inp.addEventListener("keydown", e => { if (e.key === "Enter") sendReply(); });
      inp.addEventListener("click", e => e.stopPropagation());
      inp.addEventListener("focus", () => { paused = true; if (curVideo) curVideo.pause(); });
      inp.addEventListener("blur", () => { paused = false; if (curVideo) curVideo.play().catch(() => {}); });
      const sb = el("button", "", "➤");
      sb.type = "button"; sb.style.cssText = btnCss + ";font-size:20px";
      sb.onclick = e => { e.stopPropagation(); sendReply(); };
      rr.append(inp, sb);
      foot.append(row, rr);
    } else {
      const bt = el("button", "", "👁️ مين شافها ومين تفاعل");
      bt.type = "button";
      bt.style.cssText = "background:rgba(255,255,255,.15);border:none;color:#fff;padding:10px 16px;border-radius:14px;font-size:14px;cursor:pointer";
      const out = el("div", "");
      out.style.cssText = "font-size:13px;line-height:1.8;white-space:pre-line;max-height:30dvh;overflow-y:auto;width:100%";
      bt.onclick = async e => {
        e.stopPropagation();
        out.textContent = "جاري التحميل...";
        try {
          const [v, l, r] = await Promise.all([
            get(ref(db, "storyViews/" + sid)), get(ref(db, "storyLikes/" + sid)), get(ref(db, "storyReplies/" + sid))
          ]);
          const views = [];
          v.forEach(c => { views.push((c.val() || {}).name || "عضو"); });
          const lv = l.val() || {};
          const reacts = Object.keys(lv).map(k => ((profiles()[k] || {}).name || "عضو") + " " + lv[k]);
          const reps = [];
          r.forEach(c => { const d = c.val() || {}; reps.push((d.name || "عضو") + ": " + (d.text || "")); });
          out.textContent =
            "👁️ شافها (" + views.length + "): " + (views.join("، ") || "محدش لسه") + "\n\n" +
            "❤️ تفاعلوا (" + reacts.length + "):\n" + (reacts.join("\n") || "محدش لسه") + "\n\n" +
            "💬 الردود (" + reps.length + "):\n" + (reps.join("\n") || "مفيش ردود");
        } catch (err) { out.textContent = "تعذر التحميل: " + err.message; }
      };
      const del = el("button", "", "🗑 حذف القصة");
      del.type = "button";
      del.style.cssText = "margin-top:14px;background:none;border:1px solid #f87171;color:#f87171;padding:8px 18px;border-radius:14px;font-size:13px";
      del.onclick = async () => {
        paused = true;
        if (!confirm("تحذف الاستوري بتاعتك؟")) { paused = false; return; }
        try { await remove(ref(db, "stories/" + sid)); closePlayer(); toast("اتحذفت الاستوري"); }
        catch (err) { toast("تعذر الحذف: " + err.message); }
      };
      bt.addEventListener("click", () => { paused = true; if (curVideo) curVideo.pause(); });
      foot.append(bt, out, del);
    }
    paintBars();
  }

  show(idx);
  playerTick = setInterval(() => {
    if (paused || held || loading || !playerOv) return;
    if (curVideo) elapsed = curVideo.currentTime * 1000;
    else elapsed += 100;
    paintBars();
    if (!(adN++ % 20)) paintStoryAd();
    if (!curVideo && elapsed >= dur) next();
  }, 100);
}

async function reserveStory(uid) {
  const day = dayKey();
  const r = ref(db, "wallet/" + uid);
  const result = await runTransaction(r, w => {
    if (!w) return; // wait for an existing wallet
    const count = w.storyDay === day ? Number(w.storyCount || 0) : 0;
    const cost = count < 2 ? 0 : 5;
    const points = Number(w.points || 0);
    if (points < cost) return;
    return { ...w, points: points - cost, storyDay: day, storyCount: count + 1 };
  });
  if (!result.committed) throw new Error("نقاطك مش كفاية أو المحفظة لسه مش جاهزة");
}

function openStoryComposer() {
  if (!uid) return;
  const ov = el("div", "cv-overlay");
  const box = el("div", "cv-box");
  const head = el("div", "cv-head");
  const x = el("button", "set-btn", "✕");
  x.type = "button";
  x.onclick = () => ov.remove();
  head.append(el("strong", "", "➕ قصة جديدة"), x);
  const body = el("div", "cv-body");
  const ta = document.createElement("textarea");
  ta.rows = 3; ta.maxLength = 300; ta.placeholder = "اكتب قصتك (أو ارفع صورة / فيديو)";
  ta.style.width = "100%";
  const file = document.createElement("input");
  file.type = "file"; file.accept = "image/*,video/*";
  const note = el("p", "", "أول استوريين كل يوم مجانًا، وبعدهم كل استوري بـ5 نقاط. الصور والفيديوهات بتتراجع من الأدمن الأول.");
  note.style.cssText = "font-size:12px;opacity:.8";
  const st = el("p", "");
  st.style.cssText = "font-size:12px";
  const pub = el("button", "set-btn", "📤 نشر");
  pub.type = "button";
  const say = t => { st.textContent = t; };
  pub.onclick = async () => {
    const u = auth.currentUser;
    if (!u) return;
    const text = ta.value.trim().slice(0, 300);
    const f = file.files && file.files[0];
    pub.disabled = true;
    try {
      if (!f) {
        if (!text) { say("اكتب حاجة الأول."); return; }
        if (window.__jokerCheckText && !window.__jokerCheckText(text, "public")) { say("الكلام ده فيه ألفاظ ممنوعة."); return; }
        await reserveStory(u.uid);
        await push(ref(db, "stories"), { uid: u.uid, name: myName(), type: "text", text, createdAt: Date.now() });
        ov.remove();
        toast("اتنشرت القصة ✅");
        return;
      }
      const isVideo = f.type.indexOf("video/") === 0;
      if (!isVideo && !(window.__jokerCheckImage && await window.__jokerCheckImage(f, "public"))) {
        say("الصورة دي اتمنعت لأنها غير لائقة.");
        return;
      }
      let media;
      if (isVideo) {
        if (f.size > 15 * 1024 * 1024) { say("الفيديو كبير (الحد 15 ميجا)."); return; }
        say("جاري رفع الفيديو...");
        media = await window.__toCloud(f);
      } else {
        say("جاري رفع الصورة...");
        media = await window.__toCloud(await shrinkImage(f));
      }
      await reserveStory(u.uid);
      await push(ref(db, "storyReview"), {
        uid: u.uid, name: myName(), type: isVideo ? "video" : "image", media, text, createdAt: Date.now()
      });
      ov.remove();
      toast("القصة اتبعتت للمراجعة ⏳");
    } catch (err) {
      say("تعذر النشر: " + err.message);
    } finally {
      pub.disabled = false;
    }
  };
  body.append(ta, file, note, pub, st);
  box.append(head, body);
  ov.appendChild(box);
  document.body.appendChild(ov);
}

function buildStoryAdminCard() {
  if ($("xStoryAdmin")) return true;
  const page = $("settingsPage");
  if (!page) return false;
  const card = cardHtml("xStoryAdmin", '<h4>🖼️ مراجعة القصص (الأدمن)</h4><div id="xStoryList"></div>');
  page.insertBefore(card, $("setBans"));
  renderStoryReview();
  return true;
}
function renderStoryReview() {
  const list = $("xStoryList");
  if (!list) return;
  list.innerHTML = "";
  const arr = Object.entries(storyReviewMap).filter(([, s]) => s).sort((a, b) => (a[1].createdAt || 0) - (b[1].createdAt || 0));
  if (!arr.length) { list.appendChild(el("p", "empty-search-notice", "مفيش قصص بانتظار المراجعة.")); return; }
  arr.forEach(([id, s]) => {
    const card = el("div", "rep-card");
    card.appendChild(el("strong", "", (s.name || "عضو") + " • " + (s.type === "video" ? "🎬 فيديو" : "🖼️ صورة")));
    if (s.text) card.appendChild(el("div", "rep-reason", s.text));
    const m = s.type === "video" ? document.createElement("video") : document.createElement("img");
    m.src = s.media;
    if (s.type === "video") m.controls = true;
    m.style.cssText = "max-width:100%;max-height:260px;border-radius:8px;margin:6px 0";
    card.appendChild(m);
    const acts = el("div", "rep-acts");
    const ok = el("button", "set-btn", "✅ اعتماد");
    ok.type = "button";
    ok.onclick = async () => {
      try {
        const legacy = s.type !== "text" && s.media && String(s.media).indexOf("data:") === 0;
        if (legacy) await set(ref(db, "storyMedia/" + id), s.media);
        const doc = { uid: s.uid, name: s.name || "", type: s.type, text: s.text || "", createdAt: s.createdAt || Date.now() };
        if (legacy) doc.hasMedia = true; else if (s.type !== "text") doc.media = s.media;
        await set(ref(db, "stories/" + id), doc);
        await remove(ref(db, "storyReview/" + id));
        await logAction("اعتماد قصة", s.name || "", s.type);
      } catch (err) { toast("تعذر: " + err.message); }
    };
    const no = el("button", "set-btn danger", "❌ رفض");
    no.type = "button";
    no.onclick = async () => {
      try {
        await remove(ref(db, "storyReview/" + id));
        await logAction("رفض قصة", s.name || "", s.type);
      } catch (err) { toast("تعذر: " + err.message); }
    };
    acts.append(ok, no);
    card.appendChild(acts);
    list.appendChild(card);
  });
}

/* ---------- الغرف: العامة + غرفة الإدارة (بكلمة سر وبالدعوة) ---------- */
const ADMIN_ROOM = "adminRoom";
let roomsDb = {};
let curRoom = null;
let curCanMod = false;
let roomOff = [];
let accessOff = null;

function buildRoomsTab() {
  if ($("roomsTab")) return;
  const nav = document.querySelector(".main-tabs");
  if (!nav) return;
  const b = el("button", "", "🌍 الغرف");
  b.id = "roomsTab";
  b.type = "button";
  nav.insertBefore(b, $("settingsTab") || null);
}

function showRoomsPage(show) {
  const p = $("roomsPage");
  if (!p) return;
  if (!show) closeRoom();
  p.hidden = !show;
  p.style.display = show ? "block" : "none";
  if (show) {
    ["onlinePage", "privatePage", "privateChatPage", "publicPage", "settingsPage"].forEach(id => {
      const e = $(id);
      if (e) { e.hidden = true; e.style.display = "none"; }
    });
    renderRoomsList();
  }
}

function buildRoomsPage() {
  if ($("roomsPage")) return;
  const chat = $("chatSection");
  if (!chat) return;
  const page = el("div");
  page.id = "roomsPage";
  page.hidden = true;
  page.style.display = "none";
  page.innerHTML =
    '<h3>🌍 الغرف</h3>' +
    '<div id="roomsList"></div>' +
    '<div id="roomView" hidden>' +
    '<div class="private-top-bar"><button id="roomBack" type="button">← رجوع</button><strong id="roomTitle" style="flex:1;text-align:center"></strong></div>' +
    '<div id="roomMsgs" style="max-height:60dvh;overflow-y:auto;padding:8px 0;display:flex;flex-direction:column;gap:6px"></div>' +
    '<div class="send"><input id="roomInput" type="text" placeholder="اكتب رسالة..."><button id="roomSend" type="button">إرسال</button></div>' +
    '<p id="roomStatus" style="font-size:12px"></p>' +
    '</div>';
  chat.insertBefore(page, $("chatNotice"));
  $("roomBack").onclick = () => closeRoom();
  $("roomSend").onclick = sendRoomMsg;
  $("roomInput").addEventListener("keydown", e => { if (e.key === "Enter") sendRoomMsg(); });
  document.addEventListener("click", e => {
    const t = e.target && e.target.closest && e.target.closest(".main-tabs button");
    if (t && t.id !== "roomsTab") showRoomsPage(false);
  }, true);
  const rt = $("roomsTab");
  if (rt) rt.onclick = () => showRoomsPage(true);
  renderRoomsList();
}

function renderRoomsList() {
  const list = $("roomsList");
  if (!list) return;
  list.innerHTML = "";
  const mk = (title, desc, btnText, fn) => {
    const card = el("div", "rep-card");
    card.appendChild(el("strong", "", title));
    card.appendChild(el("div", "rep-line", desc));
    const acts = el("div", "rep-acts");
    const b = el("button", "set-btn", btnText);
    b.type = "button";
    b.onclick = fn;
    acts.appendChild(b);
    card.appendChild(acts);
    list.appendChild(card);
  };
  mk("🌐 الغرفة العامة", "كل الأعضاء بيتكلموا هنا.", "💬 دخول", () => {
    showRoomsPage(false);
    const pt = $("publicTab");
    if (pt) pt.click();
  });
}

function closeRoom() {
  roomOff.forEach(f => { try { f(); } catch (_) {} });
  roomOff = [];
  curRoom = null;
  if ($("roomView")) $("roomView").hidden = true;
  if ($("roomsList")) $("roomsList").hidden = false;
  if ($("roomMsgs")) $("roomMsgs").innerHTML = "";
}

function openRoomPath(path, title, canMod) {
  closeRoom();
  curRoom = path;
  curCanMod = canMod;
  if ($("roomsList")) $("roomsList").hidden = true;
  if ($("roomView")) $("roomView").hidden = false;
  if ($("roomTitle")) $("roomTitle").textContent = title;
  const box = $("roomMsgs");
  const q = query(ref(db, path), limitToLast(40));
  roomOff.push(onChildAdded(q, s => {
    if (curRoom !== path || !box) return;
    addRoomMsg(box, path, canMod, s.key, s.val());
  }, () => {}));
  roomOff.push(onChildRemoved(q, s => {
    const row = box && box.querySelector('[data-mid="' + CSS.escape(s.key) + '"]');
    if (row) row.remove();
  }));
}

function addRoomMsg(box, path, canMod, mid, m) {
  if (!m || !m.text) return;
  const row = el("div", "");
  row.setAttribute("data-mid", mid);
  row.style.cssText = "background:rgba(255,255,255,.05);border-radius:10px;padding:6px 10px";
  const meta = el("div", "", (m.name || "عضو") + " • " + new Date(m.time || 0).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }));
  meta.style.cssText = "font-size:11px;opacity:.75";
  const txt = el("div", "", m.text);
  txt.style.cssText = "white-space:pre-wrap;word-break:break-word";
  row.append(meta, txt);
  if (canMod) {
    const del = el("button", "set-btn danger", "🗑️ امسح");
    del.type = "button";
    del.style.marginTop = "4px";
    del.onclick = async () => {
      try { await remove(ref(db, path + "/" + mid)); }
      catch (err) { toast("تعذر المسح: " + err.message); }
    };
    row.appendChild(del);
  }
  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
}

async function sendRoomMsg() {
  const inp = $("roomInput");
  const st = $("roomStatus");
  const say = t => { if (st) st.textContent = t; };
  if (!uid || !curRoom || !inp) return;
  const text = inp.value.trim().slice(0, 500);
  if (!text) return;
  const mute = muteMsg();
  if (mute) { say(mute); return; }
  const sg = spamGuard(text);
  if (sg) { say(sg); return; }
  if (window.__jokerCheckText && !window.__jokerCheckText(text, "public")) { say("الرسالة فيها ألفاظ ممنوعة."); return; }
  try {
    await push(ref(db, curRoom), { uid, name: myName(), type: "text", text, time: Date.now() });
    inp.value = "";
    say("");
  } catch (err) { say("تعذر الإرسال: " + err.message); }
}

let pubHere = false;
let pubUid = null;
let pubBeat = 0;
function syncPublicPresence() {
  const here = Boolean(uid && sh("publicPage"));
  if (here && pubHere && pubUid === uid && Date.now() - pubBeat > 120000) {
    pubBeat = Date.now();
    set(ref(db, "publicPresence/" + uid), { name: myName(), at: pubBeat }).catch(() => {});
  }
  if (here === pubHere && (!here || pubUid === uid)) return;
  if (pubHere && pubUid) remove(ref(db, "publicPresence/" + pubUid)).catch(() => {});
  pubHere = here;
  pubUid = here ? uid : null;
  if (here) {
    pubBeat = Date.now();
    set(ref(db, "publicPresence/" + uid), { name: myName(), at: pubBeat }).catch(() => {});
  }
}

function sysNotice(text) {
  const box = $("messages");
  if (!box) return;
  const d = el("div", "x-sys", text);
  d.style.cssText = "align-self:center;font-size:12px;opacity:.8;padding:3px 10px;border-radius:12px;background:rgba(255,255,255,.06)";
  box.appendChild(d);
  box.scrollTop = box.scrollHeight;
}

async function sha256Hex(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// الدخول لغرفة الإدارة: لازم تكون مدعو، ولو فيه كلمة سر لازم تكتبها
async function enterAdminRoom() {
  if (!uid) return;
  try {
    const owner = isOwner(uid);
    if (!owner) {
      const acc = await get(ref(db, ADMIN_ROOM + "/access/" + uid));
      if (!acc.exists()) { toast("الغرفة دي للناس اللي الأدمن دعاهم بس."); return; }
      const ph = await get(ref(db, ADMIN_ROOM + "/passHash"));
      if (ph.exists()) {
        const pw = prompt("اكتب كلمة سر غرفة الإدارة:");
        if (pw == null) return;
        if ((await sha256Hex(pw)) !== ph.val()) { toast("كلمة السر غلط."); return; }
      }
    }
    openRoomPath(ADMIN_ROOM + "/messages", "🔒 غرفة الإدارة", owner);
  } catch (err) { toast("تعذر الدخول: " + err.message); }
}

function renderRoomsAdmin() {}

function buildRoomsAdminCard() {
  const page = $("settingsPage");
  if (!page) return false;
  if (false) {
    const card = cardHtml("xRoomsAdmin",
      '<h4>🔒 غرفة الإدارة (الأدمن)</h4>' +
      '<input id="xArPw" type="text" placeholder="كلمة سر الغرفة">' +
      '<div class="mod-actions-row"><button id="xArPwSave" type="button" class="set-btn">💾 حفظ كلمة السر</button>' +
      '<button id="xArPwClear" type="button" class="set-btn danger">إلغاء كلمة السر</button></div>' +
      '<input id="xArWho" type="text" placeholder="اسم العضو أو الـ UID اللي تدعوه">' +
      '<div class="mod-actions-row"><button id="xArInv" type="button" class="set-btn">➕ دعوة</button>' +
      '<button id="xArRem" type="button" class="set-btn danger">➖ إلغاء الدعوة</button></div>' +
      '<div style="font-size:12px;margin:4px 0">المدعوين:</div>' +
      '<div id="xArList" style="font-size:12px;line-height:1.7"></div>' +
      '<p id="xArStatus" class="moderation-status"></p>');
    page.insertBefore(card, $("setBans"));
    const openBtn = el("button", "set-btn", "🚪 افتح غرفة الإدارة");
    openBtn.type = "button";
    openBtn.onclick = () => enterAdminRoom();
    card.appendChild(openBtn);
    const say = t => { const s = $("xArStatus"); if (s) s.textContent = t; };
    $("xArPwSave").onclick = async () => {
      if (!isOwner(uid)) return;
      const pw = val("xArPw").trim();
      if (pw.length < 3) { say("كلمة السر لازم تكون 3 حروف على الأقل."); return; }
      try {
        await set(ref(db, ADMIN_ROOM + "/passHash"), await sha256Hex(pw));
        $("xArPw").value = "";
        say("اتحفظت كلمة السر ✅");
      } catch (err) { say("تعذر: " + err.message); }
    };
    $("xArPwClear").onclick = async () => {
      if (!isOwner(uid)) return;
      try { await set(ref(db, ADMIN_ROOM + "/passHash"), null); say("اتلغت كلمة السر ✅"); }
      catch (err) { say("تعذر: " + err.message); }
    };
    $("xArInv").onclick = async () => {
      if (!isOwner(uid)) return;
      const r = resolveUid(val("xArWho"));
      if (r.error) { say(r.error); return; }
      try {
        await set(ref(db, ADMIN_ROOM + "/access/" + r.uid), true);
        await logAction("دعوة لغرفة الإدارة", (profiles()[r.uid] || {}).name || "", "");
        $("xArWho").value = "";
        say("تمت الدعوة ✅");
      } catch (err) { say("تعذر: " + err.message); }
    };
    $("xArRem").onclick = async () => {
      if (!isOwner(uid)) return;
      const r = resolveUid(val("xArWho"));
      if (r.error) { say(r.error); return; }
      try {
        await remove(ref(db, ADMIN_ROOM + "/access/" + r.uid));
        await logAction("إلغاء دعوة لغرفة الإدارة", (profiles()[r.uid] || {}).name || "", "");
        say("اتلغت الدعوة ✅");
      } catch (err) { say("تعذر: " + err.message); }
    };
  }
  if (isOwner(uid) && !accessOff) {
    accessOff = onValue(ref(db, ADMIN_ROOM + "/access"), s => {
      const list = $("xArList");
      if (!list) return;
      const ids = Object.keys(s.val() || {});
      list.textContent = ids.length
        ? ids.map(u => (profiles()[u] || {}).name || u).join("، ")
        : "محدش لسه.";
    }, () => {});
  }
  return true;
}

/* ---------- زخرفة المالك (ملكية) ---------- */
(function ownerCss() {
  const st = document.createElement("style");
  st.textContent =
    ".x-owner-royal{background-image:linear-gradient(90deg,#8a6d1a,#ffe27a,#fff6c2,#ffe27a,#8a6d1a)!important;" +
    "background-size:300% 100%!important;-webkit-background-clip:text!important;background-clip:text!important;" +
    "color:transparent!important;animation:xshine 4s linear infinite;font-weight:900!important;text-shadow:none!important;" +
    "filter:drop-shadow(0 0 7px #ffcc33);font-size:1.12em}" +
    ".x-owner-royal::before{content:'꧁♛ ';-webkit-text-fill-color:#ffd54a}" +
    ".x-owner-royal::after{content:' ♛꧂';-webkit-text-fill-color:#ffd54a}" +
    "";
  document.head.appendChild(st);
})();
function decorateOwner() {
  const on = (node, flag) => {
    if (!node) return;
    // لو المالك اختار زخرفة من الإعدادات تظهر هي، وإلا الزخرفة الملكية
    const royal = Boolean(flag) && !namePart(node.__ownerUid, false) && !namePart(node.__ownerUid, true);
    node.classList.toggle("x-owner-royal", royal);
    if (royal) { setPrefixClass(node, "x-nm-", ""); setPrefixClass(node, "x-ncol-", ""); }
  };
  const own = (node, u) => { if (!node) return; node.__ownerUid = u; on(node, isOwner(u)); };
  document.querySelectorAll("#messages .message-row[data-uid], #privateMessages .message-row[data-uid]").forEach(row => {
    own(row.querySelector(".message strong"), row.getAttribute("data-uid"));
  });
  document.querySelectorAll("#onlineUsers [data-user-id]").forEach(row => {
    own(row.querySelector(".online-name"), row.getAttribute("data-user-id"));
  });
  own($("accName"), uid);
}

/* ---------- الإطارات الضخمة (ملكي / أسطوري / ذهبي) ---------- */
const BIG_FRAMES = ["fr_royal", "fr_legend", "fr_goldbig"];
function syncAvFrame(av, frame) {
  if (!av) return;
  const wrap = av.parentElement && av.parentElement.classList.contains("x-fw") ? av.parentElement : null;
  if (BIG_FRAMES.indexOf(frame) >= 0) {
    let w = wrap;
    if (!w) {
      w = el("span", "x-fw");
      av.parentNode.insertBefore(w, av);
      w.appendChild(av);
    }
    Array.from(w.classList).filter(c => c.indexOf("x-fr-") === 0).forEach(c => w.classList.remove(c));
    w.classList.add("x-fr-" + frame);
    setPrefixClass(av, "x-fr-", "");
    return;
  }
  if (wrap) wrap.parentNode.replaceChild(av, wrap);
  setPrefixClass(av, "x-fr-", frame || "");
}

(function bigFramesCss() {
  const st = document.createElement("style");
  st.textContent =
    "@keyframes xspin{to{transform:rotate(360deg)}}" +
    "@keyframes xshine{0%{background-position:0% 50%}100%{background-position:300% 50%}}" +
    ".x-fw{position:relative;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;margin-inline-end:8px;vertical-align:middle;flex-shrink:0}" +
    ".x-fw>.x-av{position:relative;z-index:1;width:22px!important;height:22px!important;margin:0!important;border-radius:50%}" +
    ".x-fw.x-fr-fr_royal{width:50px;height:50px;margin-top:8px}" +
    ".x-fw.x-fr-fr_royal::before{content:'';position:absolute;inset:0;border-radius:50%;background:conic-gradient(#6a0dad,#d4af37,#fff3b0,#d4af37,#6a0dad);box-shadow:0 0 16px rgba(212,175,55,.9)}" +
    ".x-fw.x-fr-fr_royal::after{content:'👑';position:absolute;top:-17px;left:50%;transform:translateX(-50%);font-size:18px;z-index:2}" +
    ".x-fw.x-fr-fr_royal>.x-av{width:40px!important;height:40px!important;border:3px solid #241a00}" +
    ".x-fw.x-fr-fr_legend{width:54px;height:54px}" +
    ".x-fw.x-fr-fr_legend::before{content:'';position:absolute;inset:-3px;border-radius:50%;background:conic-gradient(#00f5ff,#ff00e5,#ffd700,#00f5ff);animation:xspin 2.5s linear infinite;box-shadow:0 0 18px #ff00e5}" +
    ".x-fw.x-fr-fr_legend::after{content:'✦';position:absolute;top:-4px;right:-4px;color:#fff;font-size:12px;z-index:2;text-shadow:0 0 6px #00f5ff}" +
    ".x-fw.x-fr-fr_legend>.x-av{width:42px!important;height:42px!important;border:3px solid #0b0b14}" +
    ".x-fw.x-fr-fr_goldbig{width:50px;height:50px}" +
    ".x-fw.x-fr-fr_goldbig::before{content:'';position:absolute;inset:-3px;border-radius:50%;background:linear-gradient(135deg,#7a5a12,#ffe27a,#b8860b,#fff6c2,#7a5a12);background-size:300% 300%;animation:xshine 3s linear infinite;box-shadow:0 0 16px rgba(255,215,0,.8)}" +
    ".x-fw.x-fr-fr_goldbig>.x-av{width:40px!important;height:40px!important;border:3px solid #7a5a12}" +
    "#accAvatar.x-fr-fr_royal{box-shadow:0 0 0 4px #d4af37,0 0 0 8px #6a0dad,0 0 28px #d4af37!important}" +
    "#accAvatar.x-fr-fr_legend{box-shadow:0 0 0 4px #ff00e5,0 0 0 8px #00f5ff,0 0 30px #ff00e5!important}" +
    "#accAvatar.x-fr-fr_goldbig{box-shadow:0 0 0 4px #ffd700,0 0 0 8px #7a5a12,0 0 28px #ffd700!important}";
  document.head.appendChild(st);
})();

/* ---------- إشعار الإدارة: كل حاجة مستنية مراجعتك ---------- */
let lastAdminCount = null;
function adminPending() {
  if (!uid) return 0;
  let n = 0;
  const sb = $("settingsBadge");
  if (sb && !sb.hidden) n += Number(sb.textContent) || 0;
  if (isOwner(uid)) {
    const sug = $("sugCount");
    if (sug && !sug.hidden) n += Number(sug.textContent) || 0;
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem("seenStories") || "[]"); } catch (_) {}
    const ids = Object.keys(storyReviewMap || {}), sp = $("settingsPage");
    if (sp && sp.offsetParent) { try { localStorage.setItem("seenStories", JSON.stringify(ids)); } catch (_) {} seen = ids; }
    n += ids.filter(k => !seen.includes(k)).length;
  }
  return n;
}
function checkAdminNotify() {
  if (!uid) { lastAdminCount = null; return; }
  const n = adminPending();
  if (lastAdminCount !== null && n > lastAdminCount) {
    notifyUser("🔔 في حاجة جديدة مستنية مراجعتك في الإدارة");
  }
  lastAdminCount = n;
}

/* ---------- المتكلمين في العامة ---------- */
let publicSendersMap = {};
let sendersSig = "";
function markPublicSender() {
  if (!uid) return;
  set(ref(db, "publicSenders/" + uid), { name: myName(), at: Date.now() }).catch(() => {});
}
function buildSendersPanel() {
  if ($("xSenders")) return;
  const msgs = $("messages");
  if (!msgs) return;
  const p = el("div", "");
  p.id = "xSenders";
  p.style.cssText = "margin:6px 0;padding:8px;border-radius:12px;background:rgba(255,255,255,.05);max-height:22dvh;overflow-y:auto;font-size:12px";
  const anchor = $("xOlderPub") || msgs;
  anchor.parentElement.insertBefore(p, anchor);
}
let publicPresenceMap = {};
function renderSenders() {
  const p = $("xSenders");
  if (!p) return;
  const prof = profiles();
  const now = Date.now();
  const ids = Object.keys(publicPresenceMap).filter(u => {
    const v = publicPresenceMap[u];
    return v && now - Number(v.at || 0) < 180000;
  });
  const nameOf = u => (prof[u] && prof[u].name) || (publicPresenceMap[u] && publicPresenceMap[u].name) || "عضو";
  ids.sort((p1, p2) => nameOf(p1).localeCompare(nameOf(p2)));
  const sig = ids.map(u => u + nameOf(u)).join(",");
  if (sig === sendersSig) return;
  sendersSig = sig;
  p.innerHTML = "";
  const h = el("div", "", "🟢 في العامة دلوقتي (" + ids.length + ")");
  h.style.cssText = "font-weight:700;margin-bottom:4px";
  p.appendChild(h);
  if (!ids.length) {
    p.appendChild(el("div", "", "محدش هنا دلوقتي."));
    return;
  }
  ids.forEach(u => {
    const s = el("span", "", nameOf(u));
    s.style.cssText = "display:inline-block;margin:2px;padding:2px 8px;border-radius:10px;background:rgba(46,204,113,.2);color:#7dffb0";
    p.appendChild(s);
  });
}

/* ---------- صور كبيرة بتتحمّل مرة واحدة وتتخزن على الجهاز (بتقلل استهلاك النت) ---------- */
const imgMem = {};
const imgBusy = {};
function lazyImg(kind, id, ver) {
  if (!ver) return "";
  const k = "aljoker_img_" + kind + "_" + id + "_" + ver;
  if (imgMem[k]) return imgMem[k];
  try { const v = localStorage.getItem(k); if (v) { imgMem[k] = v; return v; } } catch (_) {}
  if (!imgBusy[k] && uid) {
    imgBusy[k] = 1;
    get(ref(db, "imgs/" + kind + "/" + id)).then(sn => {
      const v = sn.val();
      if (typeof v === "string" && v.indexOf("data:image/") === 0) {
        imgMem[k] = v;
        try {
          Object.keys(localStorage).forEach(x => { if (x.indexOf("aljoker_img_" + kind + "_" + id + "_") === 0 && x !== k) localStorage.removeItem(x); });
          localStorage.setItem(k, v);
        } catch (_) {}
      }
    }).catch(() => { setTimeout(() => { delete imgBusy[k]; }, 60000); });
  }
  return "";
}

/* ---------- الخلفيات ---------- */
// خلفيات الأقسام (الأدمن بس): بتتحفظ في settings/bgs/<القسم>
const BG_SECTIONS = [
  ["sys", "🌐 الخلفية الافتراضية (كل الشات)"],
  ["online", "🟢 صفحة المتصلين"],
  ["private", "💬 صفحة الرسائل (قايمة الخاص)"],
  ["rooms", "🏠 صفحة الغرف"],
  ["settings", "⚙️ صفحة الإعدادات"]
];
const BG_SHADE = "linear-gradient(rgba(5,8,22,.5),rgba(5,8,22,.5))";

function bgVal(key, v) {
  if (typeof v === "string") return v.indexOf("data:image/") === 0 ? v : "";   // شكل قديم
  if (v && typeof v === "object" && v.v) return lazyImg("bg", key, v.v);
  return "";
}
function bgFor(key) {
  const b = (S && S.bgs) || {};
  return bgVal(key, b[key]) || bgVal("sys", b.sys) || (S && S.chatBg) || "";
}
function bgSig(src) {
  return src ? src.length + ":" + src.slice(30, 70) + src.slice(-40) : "";
}
function bgWhy(err) {
  const m = (err && err.message) || String(err);
  return /PERMISSION_DENIED/i.test(m)
    ? "قواعد Firebase مانعة الحفظ: ضيف مسار settings/bgs في الـ rules (موجود في ملف rules-additions.txt)."
    : m;
}

(function bgCss() {
  const st = document.createElement("style");
  st.textContent =
    "#messages{min-height:60dvh!important;max-height:calc(100dvh - 330px)!important}" +
    "#privateMessagesContainer{min-height:60dvh!important}" +
    /* طبقة الخلفية: ورا كل حاجة، والجسم والأقسام بتبقى شفافة لما فيه صورة */
    "#xSysBg{position:fixed;inset:0;z-index:-1;display:none;background-size:cover;background-position:center;background-repeat:no-repeat;pointer-events:none}" +
    "body.x-has-bg #xSysBg{display:block}" +
    "body.x-has-bg,body.x-has-bg .app,body.x-has-bg #chatSection,body.x-has-bg #authSection,body.x-has-bg #onlinePage,body.x-has-bg #privatePage,body.x-has-bg #publicPage,body.x-has-bg #roomsPage,body.x-has-bg #settingsPage{background:transparent!important}" +
    "body.x-has-bg header{background:rgba(5,8,22,.6)!important}" +
    /* شاشة المحادثة الخاصة: ثابتة على ارتفاع الشاشة الظاهرة، فالاسم وزر الرجوع مايختفوش لما الكيبورد يفتح */
    "body.x-in-conv{overflow:hidden!important}" +
    "body.x-in-conv #privateChatPage:not([hidden]){position:fixed!important;left:0;right:0;top:0;height:100dvh;z-index:60;margin:0!important;padding:6px 6px 4px!important;background:var(--wa-bg,#050816);display:flex!important;flex-direction:column;gap:6px;overflow:hidden;box-sizing:border-box}" +
    "body.x-in-conv #privateChatPage .private-top-bar{flex:0 0 auto}" +
    "body.x-in-conv #privateMessagesContainer{flex:1 1 auto;min-height:0!important;max-height:none!important;overflow-y:auto}" +
    "body.x-in-conv #privateChatPage .composer-wrapper,body.x-in-conv #privateChatPage .private-status-notice,body.x-in-conv #privateChatPage #pinnedBar{flex:0 0 auto}" +
    "#privateChatPage.x-hasbg #privateMessagesContainer{background:transparent!important}" +
    /* يكتب الآن */
    ".x-typing{padding:2px 12px 4px;font-size:12px;color:#9a8dff;animation:xtyp 1.2s ease-in-out infinite}" +
    "@keyframes xtyp{50%{opacity:.4}}" +
    /* البحث في المحادثة */
    "#xSearch{position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;gap:8px;padding:10px;background:rgba(5,8,22,.97);color:#e8ecf8}" +
    "#xSearch .x-s-top{display:flex;gap:6px;align-items:center}" +
    "#xSearch .x-s-top input{flex:1;padding:10px 12px;border-radius:12px;border:1px solid rgba(160,175,230,.25);background:#1a2442;color:#e8ecf8;font-size:14px}" +
    "#xSearch .x-s-top button,#xSMore{padding:9px 14px;border-radius:12px;border:none;background:#7c6cff;color:#fff;font-size:13px;cursor:pointer}" +
    "#xSearch .x-s-list{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:6px}" +
    ".x-s-item{padding:8px 10px;border-radius:12px;background:#161f3a;border:1px solid rgba(160,175,230,.12);cursor:pointer}" +
    ".x-s-item small{display:block;opacity:.7;font-size:11px;margin-bottom:2px}" +
    ".x-s-item span{white-space:pre-wrap;word-break:break-word;font-size:13px}" +
    ".x-s-info{margin:0;font-size:12px;opacity:.8;text-align:center}";
  document.head.appendChild(st);
})();

/* ---------- كروت شفافة والكلام واضح (عشان الخلفية تبان من تحتها) ---------- */
(function glassCss() {
  const G = ":is(body.x-has-bg,body.x-conv-bg) ";
  const pre = list => list.map(s => G + s).join(",");
  const cards = [".members-box", ".set-card", ".moderation-panel", ".broadcast-box", ".mod-ban-box", ".x-guide", ".x-seg",
    ".top-utility-row", ".private-top-bar", ".composer-wrapper", "#pinnedBar", ".private-status-notice",
    "#privateMessagesContainer", "#messages", ".messages-container", ".main-tabs", ".sound-toggle-btn",
    "#privatePage", "#publicPage", "#settingsPage", "#roomsPage", "#onlinePage"];
  const rows = [".online-user-card", ".private-chat-item", ".set-item"];
  const pills = ["#xSetTabs button:not(.on)", "#xSubTabs button:not(.on)", ".set-btn:not(.danger):not(.warn)", ".chip:not(.on)", ".x-seg button:not(.on)"];
  const css =
    pre(cards) + "{background:rgba(8,12,30,.34)!important;border-color:rgba(255,255,255,.14)!important}" +
    pre(["#privatePage", "#publicPage", "#settingsPage", "#roomsPage", "#onlinePage"]) + "{background:rgba(8,12,30,.2)!important}" +
    pre(rows) + "{background:rgba(10,16,40,.32)!important}" +
    pre([".online-user-card.has-unread", ".private-chat-item.has-unread"]) + "{background:rgba(70,80,200,.38)!important}" +
    pre([".rep-card"]) + "{background:rgba(70,20,35,.45)!important}" +
    pre([".rep-card.st-reviewed"]) + "{background:rgba(10,70,60,.45)!important}" +
    pre(pills) + "{background:rgba(24,34,66,.5)!important}" +
    pre([".message-row:not(.sent) .message"]) + "{background:rgba(14,22,52,.52)!important}" +
    pre([".message-row.sent .message"]) + "{background:rgba(59,63,168,.6)!important}" +
    pre([".message-time", ".message-ticks:not(.read)"]) + "{color:rgba(255,255,255,.88)!important}" +
    pre(["#xNav"]) + "{background:rgba(10,15,36,.55)!important}" +
    pre(["input:not([type=checkbox]):not([type=file]):not([type=range])", "textarea", "select"]) + "{background:rgba(24,34,66,.55)!important}" +
    ":is(body.x-has-bg,body.x-conv-bg){--wa-muted:#c8d0ea;--wa-text:#ffffff}" +
    pre([".app", "#xNav"]) + "{text-shadow:0 1px 2px rgba(0,0,0,.95),0 0 7px rgba(0,0,0,.7)}";
  const st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);
})();

function buildSysBgLayer() {
  if ($("xSysBg")) return;
  const l = el("div", "");
  l.id = "xSysBg";
  document.body.insertBefore(l, document.body.firstChild);
}

// القسم اللي ظاهر دلوقتي (عشان نختار صورته)
function bgKey() {
  if (!sh("chatSection")) return "sys";
  return activeKey() || "sys";
}

/* خلفية المحادثة الخاصة: كل محادثة ليها خلفيتها (على جهاز العضو نفسه) */
function readConvBg(chat) {
  try {
    const v = chat ? localStorage.getItem("aljoker_cbg_" + chat) : "";
    if (v === "-") return "";
    return v || localStorage.getItem("aljoker_bg_me") || "";
  } catch (_) { return ""; }
}
function applyConvBg() {
  const p = $("privateChatPage");
  if (!p) return;
  const chat = ctx().currentPrivateChat || "";
  const mine = readConvBg(chat);
  const src = mine || bgFor("private");
  const sig = bgSig(src) + "|" + (mine ? "m" : "s");
  if (p.dataset.bg === sig) return;
  p.dataset.bg = sig;
  p.style.backgroundImage = src ? BG_SHADE + ",url(" + src + ")" : "";
  p.style.backgroundSize = "cover";
  p.style.backgroundPosition = "center";
  p.classList.toggle("x-hasbg", Boolean(src));
}
function applyBgs() {
  const layer = $("xSysBg");
  if (layer) {
    const src = bgFor(bgKey());
    document.body.classList.toggle("x-has-bg", Boolean(src));
    const sig = bgSig(src);
    if (layer.dataset.sig !== sig) {
      layer.dataset.sig = sig;
      layer.style.backgroundImage = src ? BG_SHADE + ",url(" + src + ")" : "";
    }
  }
  applyConvBg();
  const cp = $("privateChatPage");
  document.body.classList.toggle("x-conv-bg", document.body.classList.contains("x-in-conv") && Boolean(cp && cp.classList.contains("x-hasbg")));
}

function buildBgAdminCard() {
  if ($("xBgAdmin")) return;
  const page = $("settingsPage");
  if (!page) return;
  const rows = BG_SECTIONS.map(([k, t]) =>
    '<div style="margin:8px 0"><b style="font-size:13px">' + t + '</b>' +
    '<input id="xBgIn_' + k + '" type="file" accept="image/*">' +
    '<div class="mod-actions-row"><button id="xBgRm_' + k + '" type="button" class="set-btn danger">إزالة صورة القسم</button></div>' +
    '<p id="xBgSt_' + k + '" class="moderation-status"></p></div>'
  ).join("");
  const card = cardHtml("xBgAdmin",
    '<h4>🖼️ خلفيات الشات (الأدمن)</h4>' + rows +
    '<p class="moderation-status">أي قسم من غير صورة بياخد الخلفية الافتراضية. خلفية المحادثة الخاصة كل عضو بيحطها لنفسه من قايمة ⋮ جوه المحادثة.</p>');
  page.insertBefore(card, $("setBans"));
  BG_SECTIONS.forEach(([k]) => {
    const say = t => { const s = $("xBgSt_" + k); if (s) s.textContent = t; };
    $("xBgIn_" + k).onchange = async e => {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f || !isOwner(uid)) return;
      say("جاري الحفظ...");
      try {
        const data = await shrinkImage(f, 640, 0.5);
        await set(ref(db, "imgs/bg/" + k), data);
        await set(ref(db, "settings/bgs/" + k), { v: Date.now() });
        say("اتحفظت الصورة ✅");
      } catch (err) { say("تعذر الحفظ: " + bgWhy(err)); }
    };
    $("xBgRm_" + k).onclick = async () => {
      if (!isOwner(uid)) return;
      try {
        await set(ref(db, "settings/bgs/" + k), null);
        await set(ref(db, "imgs/bg/" + k), null);
        if (k === "sys") await set(ref(db, "settings/chatBg"), null);
        say("اتشالت الصورة.");
      } catch (err) { say("تعذر: " + bgWhy(err)); }
    };
  });
}

/* ---------- أدوات المحادثة الخاصة (قايمة ⋮): خلفية + بحث ---------- */
function buildConvTools() {
  const menu = $("privateMenu");
  if (!menu || $("xConvBgBtn")) return;
  const mk = (id, text, fn) => {
    const b = el("button", "", text);
    b.id = id; b.type = "button";
    b.onclick = () => { menu.hidden = true; fn(); };
    menu.appendChild(b);
  };
  mk("xConvSearchBtn", "🔍 بحث في الرسائل", openConvSearch);
  mk("xConvPinBtn", "📌 تثبيت المحادثة", async () => {
    const c = ctx();
    if (!uid || !c.currentPrivateChat) return;
    const r = ref(db, "userChats/" + uid + "/" + c.currentPrivateChat);
    try {
      const sn = await get(r);
      const was = sn.val() && sn.val().pinned === true;
      await update(r, { pinned: !was });
      toast(was ? "اتفكّ التثبيت." : "المحادثة اتثبتت فوق 📌");
    } catch (err) { toast("تعذر التثبيت: " + ((err && err.message) || "")); }
  });
  mk("xConvBgBtn", "🖼️ خلفية المحادثة", () => { const i = $("xConvBgIn"); if (i) i.click(); });
  mk("xConvBgRm", "🧹 إزالة خلفية المحادثة", () => {
    const chat = ctx().currentPrivateChat;
    if (!chat) return;
    try { localStorage.setItem("aljoker_cbg_" + chat, "-"); } catch (_) {}
    applyConvBg();
    toast("اتشالت خلفية المحادثة.");
  });
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = "image/*"; inp.id = "xConvBgIn";
  inp.style.display = "none";
  inp.onchange = async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    const chat = ctx().currentPrivateChat;
    if (!f || !chat) return;
    try {
      if (!(window.__jokerCheckImage && await window.__jokerCheckImage(f, "public"))) { toast("الصورة دي متنفعش أو تعذر فحصها"); return; }
      const data = await shrinkImage(f);
      localStorage.setItem("aljoker_cbg_" + chat, data);
      applyConvBg();
      toast("اتحفظت خلفية المحادثة ✅");
    } catch (err) { toast("تعذر الحفظ: " + err.message); }
  };
  document.body.appendChild(inp);
}

/* ---------- ثبات الاسم وزر الرجوع لما الكيبورد يفتح ---------- */
let convH = "";
function fitConv() {
  const p = $("privateChatPage");
  const on = document.body.classList.contains("x-in-conv");
  if (!p) return;
  const vv = window.visualViewport;
  if (!on || !vv) {
    if (p.style.height) { p.style.height = ""; p.style.top = ""; }
    convH = "";
    return;
  }
  const h = Math.round(vv.height) + "px";
  const t = Math.round(vv.offsetTop) + "px";
  if (p.style.height !== h) p.style.height = h;
  if (p.style.top !== t) p.style.top = t;
  if (convH && convH !== h) {
    const inp = $("privateMessageInput");
    const box = $("privateMessagesContainer");
    if (box && inp && document.activeElement === inp) box.scrollTop = box.scrollHeight;
  }
  convH = h;
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", fitConv);
  window.visualViewport.addEventListener("scroll", fitConv);
}
document.addEventListener("focusin", e => {
  if (e.target && e.target.id === "privateMessageInput") {
    setTimeout(() => { window.scrollTo(0, 0); fitConv(); }, 60);
    setTimeout(() => { window.scrollTo(0, 0); fitConv(); }, 350);
  }
});

/* ---------- البحث في رسائل المحادثة (القديمة كمان) ---------- */
let srch = null;
function closeConvSearch() {
  const o = $("xSearch");
  if (o) o.remove();
  srch = null;
}
function openConvSearch() {
  const chat = ctx().currentPrivateChat;
  if (!chat) return;
  closeConvSearch();
  const ov = el("div", "");
  ov.id = "xSearch";
  ov.innerHTML =
    '<div class="x-s-top"><button type="button" id="xSClose">✕</button>' +
    '<input id="xSInput" type="search" placeholder="اكتب كلمة للبحث في المحادثة...">' +
    '<button type="button" id="xSGo">بحث</button></div>' +
    '<p id="xSInfo" class="x-s-info">البحث بيدوّر في كل رسايل المحادثة المحفوظة.</p>' +
    '<div id="xSList" class="x-s-list"></div>' +
    '<button type="button" id="xSMore" hidden>🔎 كمّل البحث في الرسايل الأقدم</button>';
  document.body.appendChild(ov);
  $("xSClose").onclick = closeConvSearch;
  $("xSGo").onclick = () => searchStep(true);
  $("xSMore").onclick = () => searchStep(false);
  $("xSInput").addEventListener("keydown", e => { if (e.key === "Enter") searchStep(true); });
  setTimeout(() => { const i = $("xSInput"); if (i) i.focus(); }, 50);
}
function addSearchResult(key, m) {
  const list = $("xSList");
  if (!list) return;
  const row = el("div", "x-s-item");
  const when = new Date(m.time || 0).toLocaleString("ar-EG", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  row.appendChild(el("small", "", (m.name || "عضو") + " • " + when));
  row.appendChild(el("span", "", m.text));
  row.onclick = () => jumpToMessage(key);
  list.appendChild(row);
}
async function searchStep(reset) {
  const inp = $("xSInput");
  const info = $("xSInfo");
  const more = $("xSMore");
  const chat = ctx().currentPrivateChat;
  if (!inp || !info || !chat) return;
  if (reset) {
    const q = norm(inp.value);
    if (!q) { info.textContent = "اكتب كلمة الأول."; return; }
    srch = { chat, q, last: null, done: false, found: 0, scanned: 0, busy: false };
    $("xSList").innerHTML = "";
  }
  if (!srch || srch.done || srch.busy) return;
  srch.busy = true;
  if (more) more.hidden = true;
  info.textContent = "جاري البحث...";
  try {
    let pages = 0;
    const found0 = srch.found;
    while (!srch.done && pages < 5 && (srch.found === found0)) {
      const parts = [orderByKey()];
      if (srch.last) parts.push(endBefore(srch.last));
      parts.push(limitToLast(200));
      const snap = await get(query(ref(db, "privateChats/" + srch.chat + "/messages"), ...parts));
      const arr = [];
      snap.forEach(c => { arr.push([c.key, c.val()]); });
      if (arr.length < 200) srch.done = true;
      if (arr.length) srch.last = arr[0][0];
      srch.scanned += arr.length;
      for (let i = arr.length - 1; i >= 0; i--) {
        const [k, m] = arr[i];
        if (m && typeof m.text === "string" && norm(m.text).includes(srch.q)) {
          addSearchResult(k, m);
          srch.found++;
        }
      }
      pages++;
    }
    info.textContent = srch.found
      ? "لقيت " + srch.found + " نتيجة (فحصت " + srch.scanned + " رسالة)" + (srch.done ? "." : " — فيه رسايل أقدم لسه.")
      : (srch.done ? "مفيش نتيجة في كل المحادثة." : "مفيش نتيجة لسه (فحصت " + srch.scanned + " رسالة).");
    if (more) more.hidden = srch.done;
  } catch (err) {
    info.textContent = "تعذر البحث: " + err.message;
  }
  srch.busy = false;
}
async function jumpToMessage(key) {
  const c = ctx();
  const box = $("privateMessages");
  const chat = c.currentPrivateChat;
  closeConvSearch();
  if (!box || !chat) return;
  const find = () => box.querySelector('.message-row[data-msg-id="' + CSS.escape(key) + '"]');
  let row = find();
  if (!row) {
    if (!cursor.private) {
      const first = box.querySelector(".message-row[data-msg-id]");
      if (first) cursor.private = first.getAttribute("data-msg-id");
    }
    if (!cursor.private || typeof c.buildMessageElement !== "function") { toast("الرسالة قديمة، اضغط تحميل رسايل أقدم."); return; }
    try {
      const snap = await get(query(ref(db, "privateChats/" + chat + "/messages"), orderByKey(), startAt(key), endBefore(cursor.private)));
      const frag = document.createDocumentFragment();
      snap.forEach(ch => {
        const v = ch.val();
        if (!hasContent(v) || box.querySelector('.message-row[data-msg-id="' + CSS.escape(ch.key) + '"]')) return;
        frag.appendChild(c.buildMessageElement(ch.key, v, "private"));
      });
      box.insertBefore(frag, box.firstChild);
      cursor.private = key;
      row = find();
    } catch (err) { toast("تعذر فتح الرسالة: " + err.message); return; }
  }
  if (!row) return;
  row.scrollIntoView({ behavior: "smooth", block: "center" });
  row.classList.remove("highlight-target");
  void row.offsetWidth;
  row.classList.add("highlight-target");
  setTimeout(() => row.classList.remove("highlight-target"), 2500);
}

/* ---------- يكتب الآن (خاص + عامة + الغرف) ---------- */
let srvOff = 0;
onValue(ref(db, ".info/serverTimeOffset"), s => { srvOff = Number(s.val()) || 0; }, () => {});
const T = { path: null, off: null, map: {}, mine: null, last: 0, sent: 0, input: null, uid: null };

function typingPath() {
  if (!uid) return null;
  if (sh("privateChatPage")) {
    const c = ctx().currentPrivateChat;
    return c ? "typing/" + c : null;
  }
  if (sh("publicPage")) return "typing/public";
  if (curRoom && sh("roomsPage")) return "typing/room_" + String(curRoom).replace(/[^A-Za-z0-9_-]/g, "_");
  return null;
}
function typingSpec(path) {
  if (path === "typing/public") return ["xTypePub", () => { const p = $("publicPage"); return p && p.querySelector(".composer-wrapper"); }];
  if (path && path.indexOf("typing/room_") === 0) return ["xTypeRoom", () => { const i = $("roomInput"); return i && i.parentElement; }];
  return ["xTypePriv", () => { const p = $("privateChatPage"); return p && p.querySelector(".composer-wrapper"); }];
}
function typingEl(spec) {
  const [id, anchorFn] = spec;
  let e = $(id);
  if (!e) { e = el("div", "x-typing"); e.id = id; e.hidden = true; }
  const a = anchorFn();
  if (a && a.parentElement && e.nextElementSibling !== a) a.parentElement.insertBefore(e, a);
  return e;
}
function stopTyping() {
  if (T.mine && T.uid) remove(ref(db, T.mine + "/" + T.uid)).catch(() => {});
  T.mine = null;
}
function onType(e) {
  if (!T.path || !uid) return;
  T.input = e.target;
  if (!e.target.value.trim()) { stopTyping(); return; }
  T.last = Date.now();
  if (T.mine !== T.path || Date.now() - T.sent > 2500) {
    T.sent = Date.now();
    T.mine = T.path;
    set(ref(db, T.path + "/" + uid), { name: myName(), at: serverTimestamp() }).catch(() => {});
  }
}
function paintTyping() {
  ["xTypePriv", "xTypePub", "xTypeRoom"].forEach(id => { const e = $(id); if (e && !e.hidden && (!T.path || typingSpec(T.path)[0] !== id)) e.hidden = true; });
  if (!T.path) return;
  const spec = typingSpec(T.path);
  const e = typingEl(spec);
  const now = Date.now() + srvOff;
  const names = Object.keys(T.map).filter(k => k !== uid && T.map[k] && now - Number(T.map[k].at || 0) < 5000)
    .map(k => T.map[k].name || "عضو");
  if (!names.length) { if (!e.hidden) e.hidden = true; return; }
  const txt = spec[0] === "xTypePriv"
    ? "يكتب الآن..."
    : names.slice(0, 2).join(" و ") + (names.length > 2 ? " وغيرهم" : "") + " يكتب الآن...";
  if (e.textContent !== txt) e.textContent = txt;
  if (e.hidden) e.hidden = false;
}
function tickTyping() {
  if (T.uid !== uid) {
    if (T.off) { T.off(); T.off = null; }
    T.path = null; T.map = {}; T.mine = null; T.uid = uid;
  }
  const want = typingPath();
  if (want !== T.path) {
    stopTyping();
    if (T.off) { T.off(); T.off = null; }
    T.path = want;
    T.map = {};
    if (want) T.off = onValue(ref(db, want), s => { T.map = s.val() || {}; paintTyping(); }, () => {});
  }
  ["privateMessageInput", "messageInput", "roomInput"].forEach(id => {
    const i = $(id);
    if (i && !i.dataset.xTyp) { i.dataset.xTyp = "1"; i.addEventListener("input", onType); }
  });
  if (T.mine && ((T.input && !T.input.value.trim()) || Date.now() - T.last > 3500)) stopTyping();
  paintTyping();
}

/* ---------- نقطة حمرا على زر الرجوع لما رسالة تيجي من محادثة تانية ---------- */
(function backDotCss() {
  const st = document.createElement("style");
  st.textContent =
    "#backToPrivateBtn{position:relative}" +
    "#xBackDot{position:absolute;top:-4px;right:-4px;width:11px;height:11px;border-radius:50%;background:#ef4444;border:2px solid #0a1128;box-shadow:0 0 6px rgba(239,68,68,.8)}";
  document.head.appendChild(st);
})();
function paintBackDot() {
  const b = $("backToPrivateBtn");
  if (!b) return;
  let d = $("xBackDot");
  if (!d) { d = el("i"); d.id = "xBackDot"; d.hidden = true; b.appendChild(d); }
  const c = ctx();
  const n = typeof c.getOtherUnread === "function" ? c.getOtherUnread() : 0;
  const show = Boolean(sh("privateChatPage") && n > 0);
  if (d.hidden === show) d.hidden = !show;
}

/* ---------- الأدمن مختفي دايمًا + زرار "كلم الإدارة" ---------- */
let ownerHideDone = false;
function ensureOwnerHidden() {
  if (ownerHideDone || !uid || !isOwner(uid)) return;
  const me = profiles()[uid];
  if (!me || typeof me !== "object") return;
  ownerHideDone = true;
  if (me.hiddenOnline !== true || me.adminHidden !== true) { setMyFlag("hiddenOnline", true); setMyFlag("adminHidden", true); }
}
(function contactAdminCss() {
  const st = document.createElement("style");
  st.textContent =
    "#xContactAdmin{position:fixed;left:12px;bottom:calc(74px + env(safe-area-inset-bottom,0px));z-index:60;padding:9px 14px;border-radius:999px;border:1px solid rgba(160,150,255,.5);background:rgba(20,26,60,.85);color:#fff;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.4)}";
  document.head.appendChild(st);
})();
function ensureContactAdmin() {
  const need = Boolean(uid && !isOwner(uid) && document.body.classList.contains("x-has-nav") !== undefined);
  let b = $("xContactAdmin");
  if (!need) { if (b) b.hidden = true; return; }
  if (!b) {
    b = el("button", "", "💬 كلم الإدارة");
    b.id = "xContactAdmin";
    b.type = "button";
    b.onclick = () => {
      const c = ctx();
      const owners = (c.ownerUids || []).filter(o => o && o !== uid);
      if (!owners.length) { toast("مفيش أدمن متاح دلوقتي."); return; }
      const target = owners[0];
      const name = (profiles()[target] && profiles()[target].name) || "الإدارة";
      if (typeof window.__jokerOpenPrivate === "function") window.__jokerOpenPrivate(target, name);
    };
    document.body.appendChild(b);
  }
  b.hidden = false;
}

/* ---------- صور وتسجيلات العضو (الجديد بس): بتفتح لما تدوس على صورة العضو ---------- */
(function mediaCss() {
  const st = document.createElement("style");
  st.textContent =
    "#xMediaSheet{position:fixed;inset:0;z-index:3500;background:rgba(5,8,22,.96);display:flex;flex-direction:column;color:#fff}" +
    "#xMediaSheet .xm-top{display:flex;align-items:center;gap:8px;padding:12px}" +
    "#xMediaSheet .xm-top b{flex:1;font-size:15px}" +
    "#xMediaSheet .xm-top button{padding:7px 12px;border-radius:10px;border:none;background:#7c6cff;color:#fff;cursor:pointer}" +
    "#xMediaSheet .xm-body{flex:1;overflow-y:auto;padding:4px 12px 20px}" +
    "#xMediaSheet .xm-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}" +
    "#xMediaSheet .xm-grid img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;cursor:pointer;background:#161f3a}" +
    "#xMediaSheet .xm-aud{display:flex;flex-direction:column;gap:4px;padding:8px;margin-bottom:8px;border-radius:12px;background:#161f3a}" +
    "#xMediaSheet .xm-aud small{opacity:.7;font-size:11px}" +
    "#xMediaSheet .xm-aud audio{width:100%}" +
    "#xMediaSheet .xm-msg{text-align:center;opacity:.7;margin-top:30px}";
  document.head.appendChild(st);
})();
let mediaSheetUid = null;
function openMemberMedia(targetUid, name) {
  if (!targetUid) return;
  const old = $("xMediaSheet");
  if (old) old.remove();
  const sh = el("div", "");
  sh.id = "xMediaSheet";
  sh.innerHTML =
    '<div class="xm-top"><button type="button" id="xmClose">✕</button><b></b></div>' +
    '<div class="xm-body"><div class="xm-msg">جاري التحميل...</div></div>';
  sh.querySelector("b").textContent = "🖼️ صور وتسجيلات " + (name || "العضو");
  document.body.appendChild(sh);
  sh.querySelector("#xmClose").onclick = () => sh.remove();
  const mine = auth.currentUser.uid;
  get(query(ref(db, "privateChats/" + [mine, targetUid].sort().join("_") + "/messages"), limitToLast(300))).then(snap => {
    const body = sh.querySelector(".xm-body");
    if (!body) return;
    const imgs = [], auds = [];
    snap.forEach(c => {
      const v = c.val() || {};
      if (v.type === "image" && v.imageData) imgs.push({ url: v.imageData, time: v.time });
      if (v.type === "audio" && v.audioData) auds.push({ url: v.audioData, time: v.time, dur: v.duration });
    });
    imgs.sort((a, b) => (b.time || 0) - (a.time || 0));
    auds.sort((a, b) => (b.time || 0) - (a.time || 0));
    body.innerHTML = "";
    if (!imgs.length && !auds.length) {
      body.appendChild(el("div", "xm-msg", "مفيش صور ولا تسجيلات بينكم في الخاص."));
      return;
    }
    if (imgs.length) {
      const g = el("div", "xm-grid");
      imgs.forEach(v => {
        const im = document.createElement("img");
        im.src = v.url; im.loading = "lazy"; im.alt = "صورة";
        im.onclick = () => { const b = $("imageLightbox"), p = $("lightboxImg"); if (b && p) { p.src = v.url; b.style.zIndex = "100000"; b.hidden = false; } };
        g.appendChild(im);
      });
      body.appendChild(g);
    }
    auds.forEach(v => {
      const box = el("div", "xm-aud");
      const when = new Date(v.time || 0).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      box.appendChild(el("small", "", "🎤 تسجيل صوتي • " + when + (v.dur ? " • " + v.dur + " ث" : "")));
      const au = document.createElement("audio");
      au.controls = true; au.preload = "none"; au.src = v.url;
      box.appendChild(au);
      body.appendChild(box);
    });
  }).catch(err => {
    const body = sh.querySelector(".xm-body");
    if (body) body.innerHTML = '<div class="xm-msg">تعذر التحميل: ' + ((err && err.message) || "خطأ") + "</div>";
  });
}
/* ---------- بروفايل العضو (يطلع لما تدوس على صورته أو اسمه) ---------- */
(function profileCss() {
  const st = document.createElement("style");
  st.textContent =
    "#xProfSheet{position:fixed;inset:0;z-index:3400;background:rgba(5,8,22,.6);display:flex;align-items:flex-end;justify-content:center}" +
    "#xProfSheet .xp-box{width:100%;max-width:520px;max-height:92dvh;overflow-y:auto;border-radius:22px 22px 0 0;background:#fff;color:#1d2433;padding:0 0 18px;animation:xpUp .25s ease-out}" +
    "@keyframes xpUp{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}" +
    "#xProfSheet .xp-head{position:relative;padding:18px 16px 16px;text-align:center;background:linear-gradient(160deg,#1f2a5a,#3b2a7a);color:#fff}" +
    "#xProfSheet .xp-x{position:absolute;top:12px;left:12px;width:34px;height:34px;border-radius:50%;border:none;background:rgba(255,255,255,.15);color:#fff;font-size:16px;cursor:pointer}" +
    "#xProfSheet .xp-av{width:110px;height:110px;border-radius:50%;object-fit:cover;border:3px solid #ffd166;background:#2a3560;display:block;margin:6px auto 8px}" +
    "#xProfSheet .xp-name{font-size:20px;font-weight:800;margin:4px 0}" +
    "#xProfSheet .xp-st{font-size:13px;opacity:.9}" +
    "#xProfSheet .xp-bio{margin:12px 16px 0;padding:12px;border-radius:14px;background:#f2f4fb;font-size:14px;line-height:1.7;white-space:pre-wrap;word-break:break-word}" +
    "#xProfSheet .xp-row{display:flex;justify-content:space-between;gap:10px;padding:12px 16px;border-bottom:1px solid #e6e9f2;font-size:14px}" +
    "#xProfSheet .xp-row span:first-child{color:#6b7385}" +
    "#xProfSheet .xp-btns{display:flex;gap:8px;padding:14px 16px 0}" +
    "#xProfSheet .xp-btns button{flex:1;padding:12px;border:none;border-radius:14px;font-weight:800;font-size:14px;cursor:pointer;background:#7c6cff;color:#fff}" +
    "#xProfSheet .xp-btns button.alt{background:#eef0ff;color:#3b2a7a}";
  document.head.appendChild(st);
})();
function fmtAgo(ts) {
  const d = Math.max(0, Date.now() - Number(ts || 0));
  const m = Math.floor(d / 60000);
  if (m < 1) return "الآن";
  if (m < 60) return "من " + m + " دقيقة";
  const h = Math.floor(m / 60);
  if (h < 24) return "من " + h + " ساعة";
  return "من " + Math.floor(h / 24) + " يوم";
}
function genderLabel(g) {
  const s = String(g || "").toLowerCase();
  if (!s) return "—";
  if (s.indexOf("fem") > -1 || s.indexOf("أنث") > -1 || s === "f") return "أنثى";
  if (s.indexOf("male") > -1 || s.indexOf("ذكر") > -1 || s === "m") return "ذكر";
  return String(g);
}
function openMemberChooser(targetUid) {
  if (!targetUid || targetUid === uid) { if (targetUid === uid) openMemberProfile(targetUid); return; }
  const old = $("xChooser");
  if (old) old.remove();
  const p = profiles()[targetUid] || {};
  const sh = el("div", "");
  sh.id = "xChooser";
  sh.style.cssText = "position:fixed;inset:0;z-index:3450;background:rgba(5,8,22,.55);display:flex;align-items:flex-end;justify-content:center";
  sh.innerHTML =
    '<div style="width:100%;max-width:420px;background:#fff;color:#1d2433;border-radius:20px 20px 0 0;padding:14px 14px 22px">' +
      '<div class="xch-title" style="text-align:center;font-weight:800;margin-bottom:10px"></div>' +
      '<button type="button" id="xchMsg" style="width:100%;padding:13px;margin-bottom:8px;border:none;border-radius:14px;background:#7c6cff;color:#fff;font-weight:800;font-size:15px">💬 رسالة خاصة</button>' +
      '<button type="button" id="xchProf" style="width:100%;padding:13px;margin-bottom:8px;border:none;border-radius:14px;background:#eef0ff;color:#3b2a7a;font-weight:800;font-size:15px">👤 الملف الشخصي</button>' +
      '<button type="button" id="xchCancel" style="width:100%;padding:10px;border:none;border-radius:14px;background:transparent;color:#6b7385;font-size:14px">إلغاء</button>' +
    '</div>';
  sh.querySelector(".xch-title").textContent = p.name || "عضو";
  document.body.appendChild(sh);
  sh.onclick = ev => { if (ev.target === sh) sh.remove(); };
  sh.querySelector("#xchCancel").onclick = () => sh.remove();
  sh.querySelector("#xchMsg").onclick = () => {
    sh.remove();
    if (typeof window.__jokerOpenPrivate === "function") window.__jokerOpenPrivate(targetUid, p.name || "عضو");
  };
  sh.querySelector("#xchProf").onclick = () => { sh.remove(); openMemberProfile(targetUid); };
}
function openMemberProfile(targetUid) {
  if (!targetUid) return;
  const old = $("xProfSheet");
  if (old) old.remove();
  const p = profiles()[targetUid] || {};
  const online = p.online === true && (Date.now() - Number(p.lastSeen || 0) < 600000);
  const sh = el("div", "");
  sh.id = "xProfSheet";
  const photo = p.photo && String(p.photo).indexOf("data:image/") === 0 ? p.photo : "joker.jpg";
  const seen = p.hideLastSeen === true && !isOwner(uid) && !isStaff(targetUid) ? "مخفي" : (p.lastSeen ? fmtAgo(p.lastSeen) : "—");
  const country = p.country ? (typeof flagOf === "function" ? flagOf(p.country) + " " : "") + p.country : "—";
  sh.innerHTML =
    '<div class="xp-box">' +
      '<div class="xp-head">' +
        '<button type="button" class="xp-x" id="xpClose">✕</button>' +
        (photo ? '<img class="xp-av" alt="">' : '<div class="xp-av"></div>') +
        '<div class="xp-name"></div>' +
        '<div class="xp-st">' + (online ? "🟢 متصل الآن" : "⚪ غير متصل") + '</div>' +
      '</div>' +
      (p.bio ? '<div class="xp-bio"></div>' : '') +
      '<div class="xp-row"><span>العمر</span><span>' + (p.age ? p.age + " سنة" : "—") + '</span></div>' +
      '<div class="xp-row"><span>النوع</span><span>' + genderLabel(p.gender) + '</span></div>' +
      '<div class="xp-row"><span>البلد</span><span>' + country + '</span></div>' +
      '<div class="xp-row"><span>آخر ظهور</span><span>' + seen + '</span></div>' +
      '<div class="xp-btns">' +
        '<button type="button" id="xpMsg">💬 مراسلة</button>' +
        '<button type="button" class="alt" id="xpMedia">🖼️ الصور والتسجيلات</button>' +
      '</div>' +
    '</div>';
  sh.querySelector(".xp-name").textContent = p.name || "عضو";
  if (photo) sh.querySelector(".xp-av").src = photo;
  if (p.bio) sh.querySelector(".xp-bio").textContent = p.bio;
  document.body.appendChild(sh);
  sh.onclick = ev => { if (ev.target === sh) sh.remove(); };
  sh.querySelector("#xpClose").onclick = () => sh.remove();
  sh.querySelector("#xpMsg").onclick = () => {
    sh.remove();
    if (typeof window.__jokerOpenPrivate === "function") window.__jokerOpenPrivate(targetUid, p.name || "عضو");
  };
  sh.querySelector("#xpMedia").onclick = () => { sh.remove(); openMemberMedia(targetUid, p.name || ""); };
}
// الضغط على اسم أو صورة اللي بعت الرسالة (في الشات العام والخاص) يفتح بروفايله
// اسم الشخص في قايمة الرسايل الخاصة يفتح بروفايله (من غير ما يفتح المحادثة)
document.addEventListener("click", e => {
  const n = e.target && e.target.closest && e.target.closest(".private-chat-item .private-chat-top span:first-child");
  if (!n) return;
  const item = n.closest("[data-chat-id]");
  const chatId = item && item.getAttribute("data-chat-id");
  if (!chatId || !uid) return;
  const other = chatId.split("_").find(x => x && x !== uid);
  if (!other) return;
  e.preventDefault();
  e.stopPropagation();
  openMemberProfile(other);
}, true);
// اسم الشخص فوق في المحادثة الخاصة يفتح بروفايله
document.addEventListener("click", e => {
  const h = e.target && e.target.closest && e.target.closest("#privateChatTitle");
  if (!h) return;
  const other = ctx().currentPrivateOtherUid;
  if (!other) return;
  e.preventDefault();
  e.stopPropagation();
  openMemberProfile(other);
}, true);
document.addEventListener("click", e => {
  const t = e.target && e.target.closest && e.target.closest(".message-row[data-uid] strong, .message-row[data-uid] img");
  if (!t) return;
  // الصور المبعوتة والملصقات مش بتفتح البروفايل، دي بتتكبر
  if (t.tagName === "IMG" && (t.matches(".chat-image, .sticker, [class*=sticker]") || t.clientWidth > 90)) return;
  const row = t.closest(".message-row[data-uid]");
  const u = row && row.getAttribute("data-uid");
  if (!u) return;
  e.preventDefault();
  e.stopPropagation();
  openMemberProfile(u);
}, true);
// الضغط على صورة أو اسم العضو في قايمة المتصلين يفتح صوره وتسجيلاته (الضغط على باقي الكارت بيفتح المحادثة)
document.addEventListener("click", e => {
  const img = e.target && e.target.closest && e.target.closest(".online-user-card img, .online-user-card .online-name, .online-user-card .user-name");
  if (!img) return;
  const card = img.closest(".online-user-card");
  const u = card && card.getAttribute("data-user-id");
  if (!u) return;
  e.preventDefault();
  e.stopPropagation();
  openMemberChooser(u);
}, true);

/* ---------- مراجعة محادثة (للأدمن بس، قراءة فقط) ---------- */
function buildChatViewer() {
  if ($("xChatViewer")) return;
  const page = $("settingsPage");
  if (!page || !uid || !isOwner(uid)) return;
  const card = cardHtml("xChatViewer",
    '<h4>🔎 مراجعة محادثة (الأدمن)</h4>' +
    '<input id="xCvA" type="text" placeholder="UID العضو الأول">' +
    '<input id="xCvB" type="text" placeholder="UID العضو التاني">' +
    '<div class="mod-actions-row"><button id="xCvGo" type="button" class="set-btn">عرض آخر 50 رسالة</button></div>' +
    '<p id="xCvSt" class="moderation-status">للمراجعة بس عند بلاغ أو مشكلة. الأدمن بيشوف المحادثة بس، والعضو مش بيعرف.</p>' +
    '<div id="xCvOut" style="max-height:420px;overflow-y:auto;font-size:12.5px"></div>');
  const bans = $("setBans");
  page.insertBefore(card, bans || null);
  $("xCvGo").onclick = async () => {
    const a = $("xCvA").value.trim(), b = $("xCvB").value.trim();
    const st = $("xCvSt"), out = $("xCvOut");
    if (!a || !b || a === b) { st.textContent = "اكتب UID اتنين مختلفين."; return; }
    const chatId = [a, b].sort().join("_");
    st.textContent = "جاري التحميل...";
    out.innerHTML = "";
    try {
      const snap = await get(query(ref(db, "privateChats/" + chatId + "/messages"), orderByKey(), limitToLast(50)));
      const rows = [];
      snap.forEach(c => { rows.push([c.key, c.val() || {}]); });
      if (!rows.length) { st.textContent = "مفيش رسايل في المحادثة دي."; return; }
      st.textContent = "آخر " + rows.length + " رسالة (للقراءة بس):";
      rows.forEach(([, m]) => {
        const row = el("div", "");
        row.style.cssText = "padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08)";
        const when = new Date(m.time || 0).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
        row.appendChild(el("small", "", (m.name || "عضو") + " • " + (m.uid || "") + " • " + when));
        if (m.type === "image" && m.imageData) { const im = document.createElement("img"); im.src = m.imageData; im.style.cssText = "max-width:160px;border-radius:8px;display:block;margin-top:3px"; row.appendChild(im); }
        else if (m.type === "audio" && m.audioData) { const au = document.createElement("audio"); au.controls = true; au.preload = "none"; au.src = m.audioData; au.style.cssText = "width:100%;margin-top:3px"; row.appendChild(au); }
        else row.appendChild(el("div", "", m.text || ""));
        out.appendChild(row);
      });
    } catch (err) { st.textContent = "تعذر التحميل: " + ((err && err.message) || "خطأ"); }
  };
}

/* ---------- سجل إجراءات المشرفين (الأدمن بس يشوفه) ---------- */
const MOD_ACTION_RE = /(حظر|طرد|فك|كتم|حذف|مسح|تثبيت|إزالة|تغيير|يغير|شيل|رفع|ترقية|تنزيل|تحذير|رفض|مشرف)/;
document.addEventListener("click", e => {
  if (!uid || !(isStaff(uid) || window.__pubMod === uid)) return;
  const b = e.target && e.target.closest && e.target.closest("button");
  if (!b) return;
  const label = (b.textContent || "").trim();
  if (!label || !MOD_ACTION_RE.test(label)) return;
  if (b.id === "xModLogRefresh") return;
  if (b.closest("#xSetTabs, #xSubTabs, #xMeCard, #xModLog")) return;
  const card = b.closest(".set-card");
  const where = card ? ((card.querySelector("h4") || {}).textContent || "").trim() : (b.closest("#messages, #privateMessages, #roomsPage") ? "الشات" : "");
  const inputs = card ? [...card.querySelectorAll("input")].map(i => (i.value || "").trim()).filter(Boolean) : [];
  try {
    push(ref(db, "modLog"), { by: uid, name: myName(), action: label.slice(0, 60), where: where.slice(0, 60), target: (b.closest("#msgMenu") && window.__lastMsg ? window.__lastMsg : inputs.join(" | ")).slice(0, 160), time: Date.now(), v: 2 }).catch(() => {});
  } catch (_) {}
}, true);
function buildModLogCard() {
  if ($("xModLog")) return;
  const page = $("settingsPage");
  if (!page || !uid || uid !== (ctx().ownerUids || [])[0]) return;
  const card = cardHtml("xModLog",
    '<h4>📒 سجلات المشرفين (مراجعة)</h4>' +
    '<div class="mod-actions-row"><button id="xModLogRefresh" type="button" class="set-btn">تحديث السجل</button></div>' +
    '<select id="xModLogWho" class="set-input"><option value="">كل المشرفين</option></select>' +
    '<div id="xModLogOut" style="max-height:420px;overflow-y:auto;font-size:12px"></div>');
  page.insertBefore(card, $("setBans") || null);
  $("xModLogRefresh").onclick = async () => {
    const out = $("xModLogOut");
    out.textContent = "جاري التحميل...";
    try {
      const snap = await get(query(ref(db, "modLog"), orderByKey(), limitToLast(100)));
      const rows = [];
      snap.forEach(c => { if ((c.val() || {}).v === 2) rows.push(c.val()); });
      rows.sort((a, b) => (b.time || 0) - (a.time || 0));
      out.innerHTML = "";
      if (!rows.length) { out.textContent = "مفيش إجراءات مسجلة لسه."; return; }
      const who = $("xModLogWho"), picked = who.value;
      who.length = 1;
      new Map(rows.filter(r => r.by).map(r => [r.by, r.name || r.byName || "مشرف"])).forEach((n, id) => who.add(new Option(n, id)));
      who.value = picked;
      who.onchange = () => $("xModLogRefresh").click();
      rows.filter(r => !who.value || r.by === who.value).forEach(r => {
        const row = el("div", "");
        row.style.cssText = "padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08)";
        const when = new Date(r.time || r.at || 0).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
        row.appendChild(el("b", "", (r.name || r.byName || "مشرف") + " — " + (r.action || "")));
        row.appendChild(el("div", "", (r.where ? "في: " + r.where + " • " : "") + (r.target ? "المستهدف: " + r.target + " • " : "") + when));
        out.appendChild(row);
      });
    } catch (err) { out.textContent = "تعذر التحميل: " + ((err && err.message) || "خطأ"); }
  };
}

/* ---------- كارت تغيير كلمة السر (لكل عضو، في الحساب) ---------- */
function buildPwdCard() {
  if ($("xPwdCard")) return;
  const page = $("settingsPage");
  if (!page || !uid) return;
  const card = cardHtml("xPwdCard",
    '<h4>🔑 تغيير كلمة السر</h4>' +
    '<input id="xPwdOld" type="password" placeholder="كلمة السر الحالية" autocomplete="current-password">' +
    '<input id="xPwdNew" type="password" placeholder="كلمة السر الجديدة (6 حروف على الأقل)" autocomplete="new-password">' +
    '<input id="xPwdNew2" type="password" placeholder="أكّد كلمة السر الجديدة" autocomplete="new-password">' +
    '<div class="mod-actions-row"><button id="xPwdBtn" type="button" class="set-btn">تغيير</button></div>' +
    '<p id="xPwdSt" class="moderation-status"></p>');
  const acc = $("setAccount");
  if (acc && acc.parentElement) acc.parentElement.insertBefore(card, acc.nextSibling);
  else page.appendChild(card);
  $("xPwdBtn").onclick = async () => {
    const say = t => { const s = $("xPwdSt"); if (s) s.textContent = t; };
    const a = $("xPwdOld").value, b = $("xPwdNew").value, c = $("xPwdNew2").value;
    if (!a) return say("اكتب كلمة السر الحالية.");
    if (b !== c) return say("الكلمتين الجداد مش متطابقين.");
    say("جاري التغيير...");
    try {
      await window.__jokerChangePwd(a, b);
      $("xPwdOld").value = ""; $("xPwdNew").value = ""; $("xPwdNew2").value = "";
      say("اتغيّرت كلمة السر ✅");
    } catch (err) {
      const code = err && err.code;
      say(code === "auth/invalid-credential" || code === "auth/wrong-password" ? "كلمة السر الحالية غلط." : "تعذر التغيير: " + ((err && err.message) || code));
    }
  };
}

/* ---------- كارت استهلاك البيانات ---------- */
let dataTick = 0;
function fmtBytes(n) {
  n = Number(n) || 0;
  if (n < 1024) return n + " B";
  if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
  return (n / 1048576).toFixed(2) + " MB";
}
function buildDataCard() {
  if ($("xDataCard")) return;
  const page = $("settingsPage");
  if (!page) return;
  const card = cardHtml("xDataCard",
    '<h4>📶 استهلاك البيانات (الجلسة دي)</h4>' +
    '<p id="xDataTot" class="moderation-status">...</p>' +
    '<div id="xDataRows" style="font-size:12.5px;line-height:1.9"></div>' +
    '<p class="moderation-status">الأرقام بتبدأ من وقت فتح التطبيق، وبتشمل قاعدة البيانات بس (رسايل وصور وملفات الأعضاء...). سيب التطبيق شوية واقرا الأرقام عشان تعرف مين الأكبر.</p>' +
    '<div class="mod-actions-row"><button id="xDataReset" type="button" class="set-btn">تصفير العدّاد</button></div>');
  page.insertBefore(card, page.firstChild.nextSibling);
  $("xDataReset").onclick = () => {
    const s = window.__dataStats;
    if (s) { s.down = 0; s.up = 0; s.byPath = {}; s.since = Date.now(); }
    paintDataCard();
  };
}
function paintDataCard() {
  const s = window.__dataStats;
  const tot = $("xDataTot");
  const rows = $("xDataRows");
  if (!s || !tot || !rows) return;
  const mins = Math.max(1, Math.round((Date.now() - s.since) / 60000));
  tot.textContent = "⬇️ نزل: " + fmtBytes(s.down) + "  |  ⬆️ اترفع: " + fmtBytes(s.up) + "  |  من " + mins + " دقيقة";
  const list = Object.keys(s.byPath).map(k => [k, s.byPath[k]]).sort((a, b) => b[1] - a[1]).slice(0, 10);
  rows.innerHTML = "";
  list.forEach(([k, v]) => {
    const pct = s.down ? Math.round(v * 100 / s.down) : 0;
    rows.appendChild(el("div", "", k + " ← " + fmtBytes(v) + " (" + pct + "%)"));
  });
}

/* ---------- الإعلانات: 3 أماكن بالتناوب + مدة + إحصائيات (الأدمن بيتحكم من الإعدادات) ---------- */
const AD_SLOTS = [1, 2, 3];
const adPending = {};
const adSeen = {};
let adStatsMap = {}, adStatsUid = null;

function safeAdUrl(u) {
  if (!String(u || "").trim()) return "";
  try {
    const x = new URL(String(u || "").trim(), location.href);
    return /^https?:$/.test(x.protocol) ? x.href : "";
  } catch (_) { return ""; }
}
function nowMs() { return Date.now() + (srvOff || 0); }

(function adCss() {
  const st = document.createElement("style");
  st.textContent =
    "#xAd{display:block;position:relative;margin:0 0 8px;border-radius:12px;overflow:hidden;border:1px solid rgba(160,175,230,.15);background:#0a1128}" +
    "#xAd img{display:block;width:100%;max-height:110px;object-fit:cover}" +
    "#xAd .x-ad-tag{position:absolute;top:4px;left:4px;padding:1px 7px;font-size:10px;border-radius:8px;background:rgba(0,0,0,.55);color:#fff}";
  document.head.appendChild(st);
})();

// كل الإعلانات المحفوظة (الإعلان القديم settings/ad بيتعامل كإعلان رقم 1)
function adsList() {
  const src = (S && S.ads) || {};
  const out = [];
  AD_SLOTS.forEach(n => {
    let a = src["s" + n];
    if (!a && n === 1 && S && S.ad) a = S.ad;
    if (!a) return;
    const legacy = typeof a.img === "string" && a.img.indexOf("data:image/") === 0;
    if (!legacy && !a.v) return;
    out.push({
      n, on: Boolean(a.on), img: legacy ? a.img : lazyImg("ad", "s" + n, a.v), v: Number(a.v) || 0, legacy,
      url: safeAdUrl(a.url), name: a.name || "",
      end: Number(a.end) || 0, cid: String(a.cid || a.at || ("s" + n))
    });
  });
  return out;
}
function activeAds() {
  const t = nowMs();
  return adsList().filter(a => a.on && a.img && (!a.end || t < a.end));
}
function countAd(cid, field) {
  if (!uid || isOwner(uid)) return;   // مشاهدات وضغطات الأدمن مش بتتحسب
  set(ref(db, "adStats/" + cid + "/" + field), increment(1)).catch(() => {});
}

function paintAd() {
  const list = activeAds();
  const visible = sh("chatSection") && !sh("privateChatPage") && activeKey() !== "settings";
  let a = $("xAd");
  if (!list.length || !visible) { if (a && !a.hidden) a.hidden = true; return; }
  if (!a) {
    a = document.createElement("a");
    a.id = "xAd";
    a.target = "_blank";
    a.rel = "noopener noreferrer sponsored";
    a.innerHTML = '<span class="x-ad-tag">إعلان</span><img alt="إعلان">';
    a.addEventListener("click", () => { if (a.dataset.cid) countAd(a.dataset.cid, "clicks"); });
    const w = $("welcome");
    const host = w ? w.parentElement : $("chatSection");
    if (!host) return;
    host.insertBefore(a, w ? w.nextSibling : host.firstChild);
  }
  const ad = list[Math.floor(Date.now() / 8000) % list.length];
  const sig = ad.cid + "|" + ad.img.length + "|" + ad.url;
  if (a.dataset.sig !== sig) {
    a.dataset.sig = sig;
    a.dataset.cid = ad.cid;
    a.querySelector("img").src = ad.img;
    if (ad.url) a.href = ad.url; else a.removeAttribute("href");
  }
  if (a.hidden) a.hidden = false;
  if (!adSeen[ad.cid]) { adSeen[ad.cid] = 1; countAd(ad.cid, "views"); }
}

function buildAdAdminCard() {
  if ($("xAdAdmin")) return;
  const page = $("settingsPage");
  if (!page) return;
  const rows = AD_SLOTS.map(n =>
    '<div style="margin:10px 0;padding:10px;border-radius:12px;border:1px solid rgba(160,175,230,.15)">' +
    '<b>إعلان ' + n + '</b>' +
    '<label class="x-sw"><input id="xAd' + n + 'On" type="checkbox"><span>شغّال</span></label>' +
    '<input id="xAd' + n + 'Name" type="text" maxlength="40" placeholder="اسم المُعلن (ليك إنت بس)">' +
    '<input id="xAd' + n + 'Img" type="file" accept="image/*">' +
    '<input id="xAd' + n + 'Url" type="url" placeholder="رابط الإعلان (https://...)">' +
    '<input id="xAd' + n + 'Days" type="number" min="0" max="365" placeholder="ينتهي بعد كام يوم؟ (0 = من غير انتهاء، فاضي = من غير تغيير)">' +
    '<div class="mod-actions-row">' +
    '<button id="xAd' + n + 'Save" type="button" class="set-btn">حفظ</button>' +
    '<button id="xAd' + n + 'Rst" type="button" class="set-btn">تصفير الأرقام</button>' +
    '<button id="xAd' + n + 'Del" type="button" class="set-btn danger">مسح</button></div>' +
    '<p id="xAd' + n + 'St" class="moderation-status"></p>' +
    '<p id="xAd' + n + 'Msg" class="moderation-status"></p></div>'
  ).join("");
  const card = cardHtml("xAdAdmin",
    '<h4>📢 الإعلانات (الأدمن)</h4>' + rows +
    '<p class="moderation-status">الإعلانات الشغّالة بتتبدّل كل 8 ثواني فوق صفحات المتصلين والرسايل والغرف. الصورة بتتصغّر لحوالي 25KB. أرقام المشاهدات والضغطات تقريبية ومش بتحسب مشاهداتك إنت.</p>');
  page.insertBefore(card, $("setBans"));
  AD_SLOTS.forEach(n => {
    const say = t => { const s = $("xAd" + n + "Msg"); if (s) s.textContent = t; };
    const cur = () => adsList().find(a => a.n === n) || null;
    $("xAd" + n + "Img").onchange = async e => {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      say("جاري تجهيز الصورة...");
      try {
        let data = await shrinkImage(f, 600, 0.5);
        if (data.length > 35000) data = await shrinkImage(f, 480, 0.4);
        adPending[n] = data;
        say("الصورة جاهزة (" + Math.round(data.length / 1024) + "KB). دوس حفظ.");
      } catch (err) { say("تعذر تجهيز الصورة: " + err.message); }
    };
    $("xAd" + n + "Save").onclick = async () => {
      if (!isOwner(uid)) return;
      const c = cur();
      const newImg = adPending[n] || "";
      const raw = $("xAd" + n + "Url").value.trim();
      const url = raw ? safeAdUrl(raw) : "";
      const name = $("xAd" + n + "Name").value.trim().slice(0, 40);
      if (!newImg && !c) { say("اختار صورة الأول."); return; }
      if (raw && !url) { say("الرابط غلط، لازم يبدأ بـ https://"); return; }
      const daysRaw = $("xAd" + n + "Days").value.trim();
      let end = c ? c.end : 0;
      if (daysRaw !== "") {
        const d = Math.max(0, Math.min(365, Math.floor(Number(daysRaw) || 0)));
        end = d ? nowMs() + d * 86400000 : 0;
      }
      const same = c && !newImg && c.url === url && (c.name || "") === name;
      const cid = same ? c.cid : String(Date.now());
      try {
        let ver = c ? c.v : 0;
        if (newImg) { ver = Date.now(); await set(ref(db, "imgs/ad/s" + n), newImg); }
        else if (c && c.legacy) { ver = Date.now(); await set(ref(db, "imgs/ad/s" + n), c.img); }
        await set(ref(db, "settings/ads/s" + n), { on: $("xAd" + n + "On").checked, v: ver, url, name, end, cid });
        if (n === 1 && S && S.ad) await set(ref(db, "settings/ad"), null);
        adPending[n] = null;
        $("xAd" + n + "Days").value = "";
        say("اتحفظ ✅");
      } catch (err) { say("تعذر الحفظ: " + bgWhy(err)); }
    };
    $("xAd" + n + "Rst").onclick = async () => {
      const c = cur();
      if (!isOwner(uid) || !c) return;
      try { await set(ref(db, "adStats/" + c.cid), null); say("اتصفّرت الأرقام."); }
      catch (err) { say("تعذر: " + bgWhy(err)); }
    };
    $("xAd" + n + "Del").onclick = async () => {
      if (!isOwner(uid)) return;
      try {
        await set(ref(db, "settings/ads/s" + n), null);
        await set(ref(db, "imgs/ad/s" + n), null);
        if (n === 1 && S && S.ad) await set(ref(db, "settings/ad"), null);
        adPending[n] = null;
        $("xAd" + n + "Url").value = ""; $("xAd" + n + "Name").value = ""; $("xAd" + n + "On").checked = false;
        say("اتمسح الإعلان.");
      } catch (err) { say("تعذر: " + bgWhy(err)); }
    };
  });
}
function fillAdAdmin() {
  const card = $("xAdAdmin");
  if (!card || card.dataset.init || !S || !Object.keys(S).length) return;
  card.dataset.init = "1";
  adsList().forEach(a => {
    $("xAd" + a.n + "On").checked = a.on;
    $("xAd" + a.n + "Url").value = a.url;
    $("xAd" + a.n + "Name").value = a.name;
  });
}
function paintAdStats() {
  const t = nowMs();
  AD_SLOTS.forEach(n => {
    const st = $("xAd" + n + "St");
    if (!st) return;
    const a = adsList().find(x => x.n === n);
    let txt = "فاضي.";
    if (a) {
      const s = adStatsMap[a.cid] || {};
      const v = Number(s.views) || 0, c = Number(s.clicks) || 0;
      const state = !a.on ? "⏸️ متوقف" : (a.end && t >= a.end ? "⌛ منتهي" : "▶️ شغّال");
      const left = a.end ? (t < a.end ? " — باقي " + Math.ceil((a.end - t) / 86400000) + " يوم" : "") : " — من غير انتهاء";
      txt = (a.name ? a.name + " | " : "") + state + left + " | 👁 " + v + " مشاهدة | 👆 " + c + " ضغطة" + (v ? " (" + (c * 100 / v).toFixed(1) + "%)" : "");
    }
    if (st.textContent !== txt) st.textContent = txt;
  });
}
function tickAdStats() {
  if (uid && isOwner(uid) && adStatsUid !== uid) {
    adStatsUid = uid;
    onValue(ref(db, "adStats"), s => { adStatsMap = s.val() || {}; }, () => {});
  }
  const sp = $("settingsPage");
  if (sp && !sp.hidden && $("xAdAdmin")) paintAdStats();
}

/* ---------- تحويل الصور القديمة (خلفيات/إعلان) للشكل الخفيف، تلقائي للأدمن مرة واحدة ---------- */
let legacyDone = false;
async function migrateLegacy() {
  if (legacyDone || !uid || !isOwner(uid) || !S || !Object.keys(S).length) return;
  legacyDone = true;
  try {
    const b = S.bgs || {};
    for (const k of Object.keys(b)) {
      if (typeof b[k] === "string" && b[k].indexOf("data:image/") === 0) {
        await set(ref(db, "imgs/bg/" + k), b[k]);
        await set(ref(db, "settings/bgs/" + k), { v: Date.now() });
      }
    }
    if (typeof S.chatBg === "string" && S.chatBg.indexOf("data:image/") === 0) {
      if (!b.sys) {
        await set(ref(db, "imgs/bg/sys"), S.chatBg);
        await set(ref(db, "settings/bgs/sys"), { v: Date.now() });
      }
      await set(ref(db, "settings/chatBg"), null);
    }
    if (S.ad && typeof S.ad.img === "string" && S.ad.img.indexOf("data:image/") === 0 && !(S.ads && S.ads.s1)) {
      const a = S.ad, ver = Date.now();
      await set(ref(db, "imgs/ad/s1"), a.img);
      await set(ref(db, "settings/ads/s1"), { on: Boolean(a.on), v: ver, url: a.url || "", name: "", end: 0, cid: String(a.at || ver) });
      await set(ref(db, "settings/ad"), null);
    }
  } catch (_) {
    setTimeout(() => { legacyDone = false; }, 120000);
  }
}

/* ---------- رسالة ترحيب مبهرة لأول مرة (مرة واحدة لكل جهاز) ---------- */
(function welcomeCss() {
  const st = document.createElement("style");
  st.textContent =
    "#xWelcome{position:fixed;inset:0;z-index:4000;display:flex;align-items:center;justify-content:center;padding:18px;background:radial-gradient(circle at 50% 30%,rgba(124,108,255,.45),rgba(5,8,22,.94) 70%);animation:xwIn .5s ease both}" +
    "@keyframes xwIn{from{opacity:0}to{opacity:1}}" +
    "#xWelcome .xw-box{max-width:360px;width:100%;text-align:center;padding:26px 20px;border-radius:22px;background:rgba(12,18,44,.82);border:1px solid rgba(160,150,255,.35);box-shadow:0 0 40px rgba(124,108,255,.35);color:#fff;transform:scale(.9);animation:xwPop .6s .1s cubic-bezier(.2,1.4,.4,1) forwards}" +
    "@keyframes xwPop{to{transform:scale(1)}}" +
    "#xWelcome .xw-ico{font-size:52px;display:inline-block;animation:xwFloat 2.4s ease-in-out infinite}" +
    "@keyframes xwFloat{50%{transform:translateY(-8px) rotate(-6deg)}}" +
    "#xWelcome h2{margin:10px 0 6px;font-size:1.35rem;background:linear-gradient(90deg,#ffd166,#ff7ab8,#7c6cff);-webkit-background-clip:text;background-clip:text;color:transparent}" +
    "#xWelcome p{margin:6px 0;line-height:1.7;font-size:.95rem;color:#e6eaff}" +
    "#xWelcome .xw-count{display:inline-block;margin:10px 0 4px;padding:6px 14px;border-radius:999px;background:rgba(255,209,102,.16);border:1px solid rgba(255,209,102,.5);color:#ffd166;font-weight:700}" +
    "#xWelcome .xw-go{margin-top:16px;width:100%;padding:12px;border:0;border-radius:14px;background:linear-gradient(90deg,#7c6cff,#ff7ab8);color:#fff;font-size:1rem;font-weight:800;cursor:pointer}";
  document.head.appendChild(st);
})();
// نغمة ترحيب قصيرة. المتصفح ممكن يمنع الصوت من غير ضغطة، فبنشغّلها كمان مع زرار "يلا نبدأ"
function welcomeChime() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = new AC();
    c.resume();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.value = f;
      const t = c.currentTime + i * 0.12;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(c.destination);
      o.start(t); o.stop(t + 0.55);
    });
  } catch (_) {}
}
function showWelcomeOnce() {
  if (!uid || $("xWelcome")) return;
  const key = "aljoker_welcome_v1_" + uid;
  try { if (localStorage.getItem(key)) return; } catch (_) { return; }
  const users = profiles() || {};
  const n = Object.keys(users).length;
  if (!n) return;   // لسه الأعضاء ما اتحمّلوش
  try { localStorage.setItem(key, "1"); } catch (_) {}
  const me = users[uid] || {};
  const name = /\p{L}/u.test(me.name || "") ? me.name : (me.gender === "female" ? "عبيطه" : "عبيط");
  const ov = el("div");
  ov.id = "xWelcome";
  ov.innerHTML =
    '<div class="xw-box">' +
      '<div class="xw-ico">🃏</div>' +
      '<h2>أهلًا بيك في عالم الجوكر</h2>' +
      '<p>يا <b>' + name.replace(/</g, "") + '</b>، إنت دلوقتي جزء من الحكاية.</p>' +
      '<p>الشات ده بيتبني بكلام الناس الحقيقي، ومحدش هنا غريب لفترة طويلة.</p>' +
      '<div class="xw-count">🎉 إنت من ' + n + ' عضو في عالم الجوكر</div>' +
      '<p>ابدأ بكلمة في الشات العام، والباقي هييجي لوحده.</p>' +
      '<button class="xw-go" type="button">يلا نبدأ 🚀</button>' +
    '</div>';
  ov.onclick = e => { if (e.target === ov) ov.remove(); };
  ov.querySelector(".xw-go").onclick = () => { welcomeChime(); ov.remove(); const t = $("publicTab"); if (t) t.click(); };
  document.body.appendChild(ov);
  welcomeChime();
}

/* ---------- زر الرجوع في التليفون: يرجّع لصفحة المتصلين بدل ما يخرج من الموقع ---------- */
let backGuardOn = false, lastBackAt = 0;
function pushGuard() { try { history.pushState({ xg: 1 }, ""); } catch (_) {} }
function closeTopLayer() {
  const lb = $("imageLightbox");
  if (lb && !lb.hidden) { const x = $("closeLightboxBtn"); if (x) x.click(); else lb.hidden = true; return true; }
  if (playerOv) { closePlayer(); return true; }
  if ($("xSearch")) { closeConvSearch(); return true; }
  const cv = document.querySelector(".cv-overlay");
  if (cv) { cv.remove(); return true; }
  if (sh("privateChatPage")) { const b = $("backToPrivateBtn"); if (b) { b.click(); return true; } }
  if (curRoom && sh("roomsPage")) { closeRoom(); return true; }
  const k = activeKey();
  if (k && k !== "online") { const t = $("onlineTab"); if (t) { t.click(); return true; } }
  return false;
}
window.addEventListener("popstate", () => {
  if (!uid) return;
  if (closeTopLayer()) { pushGuard(); return; }
  const now = Date.now();
  if (now - lastBackAt < 2000) { lastBackAt = 0; history.back(); return; }   // ضغطة تانية بسرعة = خروج
  lastBackAt = now;
  toast("اضغط رجوع مرة تانية للخروج");
  pushGuard();
});
function tickBackGuard() {
  if (uid && !backGuardOn) { backGuardOn = true; pushGuard(); }
  else if (!uid) backGuardOn = false;
}

/* ---------- بحث عن عضو (الـ UID بتاعه) ---------- */
function buildMemberSearchCard() {
  if ($("xMemberSearch")) return;
  const page = $("settingsPage");
  if (!page) return;
  const card = cardHtml("xMemberSearch",
    '<h4>🔍 الأعضاء (الاسم والـ UID)</h4>' +
    '<input id="xMsQ" type="text" placeholder="اكتب اسم العضو أو الـ UID (أو سيبه فاضي لكل الأعضاء)">' +
    '<div id="xMsRes" style="font-size:13px;max-height:40dvh;overflow-y:auto;margin-top:6px"></div>');
  page.insertBefore(card, $("setBans"));
  $("xMsQ").addEventListener("input", renderMemberSearch);
  renderMemberSearch();
}
function renderMemberSearch() {
  const res = $("xMsRes");
  if (!res) return;
  const raw = val("xMsQ").trim();
  const q = norm(raw);
  res.innerHTML = "";
  // من غير كتابة: كل الأعضاء بالترتيب (بالاسم)، ومع الكتابة بيفلتر
  const all = Object.entries(profiles()).filter(([, d]) => d && typeof d === "object");
  const hits = (q ? all.filter(([u, d]) => norm(d.name).includes(q) || u.toLowerCase().includes(q)) : all)
    .sort((a, b) => String(a[1].name || "").localeCompare(String(b[1].name || ""), "ar"))
    .slice(0, q ? 60 : 300);
  const cnt = el("div", "", "عدد الأعضاء: " + all.length + (q ? " — النتايج: " + hits.length : ""));
  cnt.style.cssText = "font-size:12px;opacity:.85;margin-bottom:4px";
  res.appendChild(cnt);
  if (!hits.length) { res.appendChild(el("div", "", "مفيش نتايج.")); return; }
  hits.forEach(([u, d]) => {
    const row = el("div", "");
    row.style.cssText = "padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08);word-break:break-all";
    const nm = el("div", "", (d.name || "عضو") + (d.country ? " " + flagOf(d.country) : "") + (d.adminHidden ? " 👁‍🗨" : ""));
    nm.style.fontWeight = "700";
    const id = el("div", "", "UID: " + u);
    id.style.cssText = "font-size:11px;opacity:.8;user-select:all";
    const cp = el("button", "", "📋 نسخ UID");
    cp.type = "button";
    cp.style.cssText = "margin-top:4px;padding:4px 8px;font-size:11px";
    cp.onclick = async () => {
      try { await navigator.clipboard.writeText(u); cp.textContent = "✅ اتنسخ"; }
      catch (_) { cp.textContent = "تعذر النسخ، انسخه بإيدك"; }
      setTimeout(() => { cp.textContent = "📋 نسخ UID"; }, 1500);
    };
    row.append(nm, id, cp);
    res.appendChild(row);
  });
}

/* ---------- أقسام الإعدادات (كل قسم في تبويب) ---------- */
(function tabsCss() {
  const st = document.createElement("style");
  st.textContent =
    "#xSetTabs{display:flex;gap:6px;overflow-x:auto;margin:6px 0 12px;padding-bottom:4px}" +
    "#xSetTabs button{flex:0 0 auto;padding:8px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:#1b2236;color:#fff;font-size:13px;cursor:pointer}" +
    "#xSetTabs button.on{background:#7c6cff;border-color:#7c6cff}" +
    "#settingsPage > h3{order:-5!important}#xSetTabs{order:-4!important}" +
    "#xSubTabs{order:-3!important;display:flex;gap:6px;overflow-x:auto;margin:0 0 12px;padding-bottom:4px}" +
    "#xSubTabs[hidden]{display:none!important}" +
    "#xSubTabs button{flex:0 0 auto;padding:6px 11px;border-radius:999px;border:1px solid rgba(255,255,255,.15);background:transparent;color:#cfd6ee;font-size:12px;cursor:pointer}" +
    "#xSubTabs button.on{background:#2b3656;color:#fff;border-color:#7c6cff}" +
    ".x-off{display:none!important}";
  document.head.appendChild(st);
})();

const SET_GROUPS = {
  acc: ["xMeCard", "setAccount", "xPwdCard", "setModApply", "setSuggest", "setSuggestions", "setGeneral"],
  shop: ["xPointsCard", "xPtsAdmin"],
  priv: ["xPrivCard", "xSoundCard", "setPrivacy", "setSafety"],
  adm: ["xMemberSearch", "xModLog", "xChatViewer", "xDataCard", "xBgAdmin", "xAdAdmin", "xRole", "xGuide", "xRenameCard", "xStoryAdmin", "xRoomsAdmin", "setReports", "setModeration", "xMuteCard", "xPinCard", "setBans", "setLog", "setModApps", "setWords", "setBroadcast", "xAdminCtl"]
};
const SET_TITLES = { acc: "👤 حسابي", shop: "🪙 المتجر", priv: "🔐 الخصوصية", adm: "🛡️ الإدارة" };
let curTab = "acc";
// تبويبات فرعية جوه الإدارة عشان الصفحة ماتبقاش طويلة
const ADM_SUBS = [
  ["gen", "📋 عام", ["xRole", "xGuide", "setReports", "setModeration", "xStoryAdmin", "xModLog"]],
  ["mem", "👥 الأعضاء", ["xMemberSearch", "xRenameCard", "setBans", "xMuteCard", "setModApps"]],
  ["cnt", "💬 المحتوى", ["xChatViewer", "setWords", "xPinCard", "setBroadcast"]],
  ["look", "🎨 المظهر والإعلانات", ["xBgAdmin", "xAdAdmin"]],
  ["sys", "⚙️ النظام", ["xAdminCtl", "xDataCard"]]
];
const SUB_OF = {};
ADM_SUBS.forEach(([k, , ids]) => ids.forEach(id => { SUB_OF[id] = k; }));
let curSub = "gen";

function buildSetTabs() {
  const page = $("settingsPage");
  if (!page || $("xSetTabs")) return;
  const h = page.querySelector("h3");
  if (!h) return;
  const nav = el("div");
  nav.id = "xSetTabs";
  Object.keys(SET_TITLES).forEach(k => {
    const b = el("button", "", SET_TITLES[k]);
    b.type = "button";
    b.setAttribute("data-t", k);
    b.onclick = () => { curTab = k; applySetTabs(); };
    nav.appendChild(b);
  });
  h.after(nav);
  const sub = el("div");
  sub.id = "xSubTabs";
  sub.hidden = true;
  ADM_SUBS.forEach(([k, label]) => {
    const b = el("button", "", label);
    b.type = "button";
    b.setAttribute("data-s", k);
    b.onclick = () => { curSub = k; applySetTabs(); };
    sub.appendChild(b);
  });
  nav.after(sub);
}

function applySetTabs() {
  const nav = $("xSetTabs");
  const rc = $("xRenameCard");
  if (rc && rc.hidden === isOwner(uid)) rc.hidden = !isOwner(uid);
  const ms = $("xMemberSearch");
  if (ms && ms.hidden !== !isStaff(uid)) ms.hidden = !isStaff(uid);
  const cvw = $("xChatViewer");
  if (cvw) cvw.hidden = !isOwner(uid);   // كارت المراجعة للأدمن بس
  // كروت الإدارة اللي ما كانش ليها شرط ظهور: كل واحدة حسب صلاحيتها
  const cardRule = {
    xPwdCard: () => Boolean(uid),
    xRenameCard: () => isStaff(uid), xMuteCard: () => isStaff(uid), xPinCard: () => isStaff(uid),
    xStoryAdmin: () => isStaff(uid), xRoomsAdmin: () => isStaff(uid), setModApps: () => isStaff(uid),
    xBgAdmin: () => isOwner(uid), xAdAdmin: () => isOwner(uid), xChatViewer: () => isOwner(uid), xModLog: () => isOwner(uid),
    xPtsAdmin: () => isOwner(uid), xAdminCtl: () => isOwner(uid)
  };
  for (const id in cardRule) {
    const c = $(id);
    if (!c) continue;
    const want = Boolean(cardRule[id]());
    if (c.hidden === want) c.hidden = !want;
  }
  const ba = $("xBgAdmin");
  if (ba && ba.hidden === isOwner(uid)) ba.hidden = !isOwner(uid);
  const ad2 = $("xAdAdmin");
  if (ad2 && ad2.hidden === isOwner(uid)) ad2.hidden = !isOwner(uid);
  const dc2 = $("xDataCard");
  if (dc2 && dc2.hidden === isOwner(uid)) dc2.hidden = !isOwner(uid);
  const ra = $("xRoomsAdmin");
  if (ra && ra.hidden === isOwner(uid)) ra.hidden = !isOwner(uid);
  const sa = $("xStoryAdmin");
  if (sa && sa.hidden === isOwner(uid)) sa.hidden = !isOwner(uid);
  if (!nav) return;
  const staff = isStaff(uid);
  if (curTab === "adm" && !staff) curTab = "acc";
  nav.querySelectorAll("button").forEach(b => {
    const k = b.getAttribute("data-t");
    const show = k !== "adm" || staff;
    if (b.hidden === show) b.hidden = !show;
    b.classList.toggle("on", k === curTab);
  });
  const sub = $("xSubTabs");
  if (sub) {
    const showSub = curTab === "adm" && staff;
    if (sub.hidden === showSub) sub.hidden = !showSub;
    let firstVis = null, curOk = false;
    sub.querySelectorAll("button").forEach(b => {
      const k = b.getAttribute("data-s");
      const ids = ADM_SUBS.find(x => x[0] === k)[2];
      const any = ids.some(id => { const c = $(id); return c && !c.hidden; });
      if (b.hidden === any) b.hidden = !any;
      if (any && !firstVis) firstVis = k;
      if (any && k === curSub) curOk = true;
    });
    if (!curOk && firstVis) curSub = firstVis;
    sub.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.getAttribute("data-s") === curSub));
  }
  Object.keys(SET_GROUPS).forEach(g => SET_GROUPS[g].forEach(id => {
    const c = $(id);
    if (c) c.classList.toggle("x-off", g !== curTab || (g === "adm" && SUB_OF[id] !== curSub));
  }));
}

/* ---------- الشريط العلوي والسفلي ---------- */
const ICONS = {
  rooms: '<path d="M3 21h18"/><path d="M5 21V8l7-5 7 5v13"/><path d="M9 21v-6h6v6"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>'
};
const NAV = [
  ["online", "onlineTab", "أونلاين", "globe"],
  ["private", "privateTab", "الرسائل", "chat"],
  ["rooms", "roomsTab", "الغرف", "rooms"],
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
  if (sh("roomsPage")) return "rooms";
  if (sh("privateChatPage")) return "private";
  if (sh("settingsPage")) return "settings";
  if (sh("privatePage")) return "private";
  if (sh("publicPage")) return "rooms";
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
  try { buildChatViewer(); } catch (err) { console.error("chatViewer", err); }
  try { buildMemberSearchCard(); } catch (err) { if (!window.__memErrShown) { window.__memErrShown = 1; try { toast('خطأ كارت الأعضاء: ' + (err && err.message)); } catch (_) {} } }
  buildChrome();
  if (!$("xRole")) buildSettings();
  buildOlder();
  buildStoryBar();
  buildStoryAdminCard();
  buildRoomsTab();
  buildRoomsPage();
  buildRoomsAdminCard();
  syncPublicPresence();
  buildSysBgLayer();
  buildConvTools();
  buildBgAdminCard();
  buildSendersPanel();
  renderSenders();
  applyBgs();
  checkAdminNotify();
  const ptab = $("publicTab");
  if (ptab && ptab.style.display !== "none") ptab.style.display = "none";
  if (!$("xPrivCard")) buildPrivacyCards();
  if (!$("xPointsCard")) buildPointsCards();
  if (!$("xRenameCard")) buildRenameCard();
  watchChat();

  const chat = sh("chatSection");
  const conv = sh("privateChatPage");
  const showNav = chat && !conv;
  document.body.classList.toggle("x-in-conv", Boolean(chat && conv));
  fitConv();
  tickTyping();
  paintBackDot();
  buildDataCard();
  buildPwdCard();
  buildModLogCard();
  ensureOwnerHidden();
  ensureContactAdmin();
  buildAdAdminCard();
  fillAdAdmin();
  paintAd();
  tickAdStats();
  migrateLegacy();
  tickBackGuard();
  showWelcomeOnce();
  if (!(dataTick++ % 5)) { const sp = $("settingsPage"); if (sp && !sp.hidden && $("xDataCard") && !$("xDataCard").hidden) paintDataCard(); }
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
      setBadge(b, adminPending());
    }
  });

  const h1 = document.querySelector("header h1");
  if (h1) {
    let title = origTitle;
    if (chat) {
      title = { online: "أونلاين", private: "الرسائل", public: "الدردشة العامة" }[key] || origTitle;
      if (conv) title = "المحادثة الخاصة";
      if (sh("roomsPage")) title = "غرف الدردشة";
      if (key === "settings") title = isStaff(uid) ? "الإشراف" : "الإعدادات";
    }
    if (h1.textContent !== title) h1.textContent = title;
  }

  syncStaffUi();
  buildSetTabs();
  applySetTabs();
  orderCards();
  paintPrivacyCards();
  paintWallet();
  decorateAvatars();
  decoratePerks();
  decorateTags();
  decorateOwner();
  checkPresence();
  blurAll();
  ensureAppsSub();
  paintModApply(false);
  scheduleBadges();
}
tick();
setInterval(tick, 400);

/* ---------- الصورة على الشمال والاسم كله جنب بعضه ---------- */
(function avatarLeftCss() {
  const rule = (tail, body) => "#messages .message strong" + tail + ",#privateMessages .message strong" + tail + "{" + body + "}";
  const st = document.createElement("style");
  st.textContent =
    rule("", "display:block!important;position:relative;direction:rtl;text-align:right;min-height:40px;line-height:1.55;padding-left:46px!important;padding-top:2px;padding-bottom:2px") +
    rule(":has(>.x-fw)", "min-height:46px;padding-left:56px!important") +
    rule(">.x-av", "position:absolute;left:8px;top:50%;translate:0 -50%;margin:0!important;width:32px;height:32px") +
    rule(">.x-fw", "position:absolute;left:4px;top:50%;translate:0 -50%;scale:.62;transform-origin:left center;margin:0!important") +
    rule("", "font-size:17px!important;font-weight:900!important") +
    rule("[class*=x-orn-]", "font-size:19px!important;padding:0 6px!important") +
    rule(".x-owner-royal", "font-size:19px!important") +
    rule("[class*=x-orn-]:not([class*=x-nm-])", "color:#ffe9a3!important;-webkit-text-fill-color:#ffe9a3");
  // تخفيف التهنيج: من غير حركة ولا توهج تقيل على الأسماء جوه القوايم والشات
  const lists = ["#messages", "#privateMessages", ".online-name"];
  st.textContent +=
    lists.map(x => x + " *," + x + " *::before," + x + " *::after").join(",") + "{animation:none!important;transition:none!important}" +
    lists.map(x => (x === ".online-name" ? x + "[class*=x-orn-]," : "") + x + " [class*=x-nm-]," + x + " [class*=x-orn-]," + x + " .x-owner-royal").join(",") + "{animation:none!important;filter:none!important;text-shadow:none!important;box-shadow:none!important}";
  st.textContent += "#messages .message,#privateMessages .message{font-size:1.1rem!important;font-weight:500;color:#fff!important;line-height:1.55}";
  st.textContent += "#messages [class*=x-orn-],#privateMessages [class*=x-orn-]{font-weight:400!important}";
  const fl = document.createElement("link");
  fl.rel = "stylesheet";
  fl.href = "https://fonts.googleapis.com/css2?family=Lemonada&family=Aref+Ruqaa&family=Marhey&family=El+Messiri&family=Changa&family=Lalezar&family=Reem+Kufi&family=Rakkas&family=Mirza&family=Baloo+Bhaijaan+2&display=swap";
  document.head.appendChild(fl);
  document.head.appendChild(st);
})();
