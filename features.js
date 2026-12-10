import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  getDatabase, ref, push, set, get, update, remove, onValue, query, limitToLast, serverTimestamp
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
// نفس الإعدادات اللي في script.js، فبترجّع نفس التطبيق ومش بتعتمد على الترتيب
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const $ = id => document.getElementById(id);
const ctx = () => (window.__jokerCtx ? window.__jokerCtx() : {});

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function mkBtn(text, cls, fn) {
  const b = el("button", "set-btn " + (cls || ""), text);
  b.type = "button";
  b.onclick = fn;
  return b;
}

/* ---------- أدوات مساعدة ---------- */
const isOwner = uid => Boolean(uid && (ctx().ownerUids || []).includes(uid));
const isStaff = uid => Boolean(uid && (isOwner(uid) || (ctx().moderatorsMap || {})[uid] === true));
const profiles = () => ctx().latestUsersMap || {};
const myName = () => ctx().currentName || "عضو";

function norm(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, " ")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[\u064B-\u065F]/g, "");
}
function keyOf(name) {
  return encodeURIComponent(norm(name)).replace(/\./g, "%2E") || "_";
}
function deviceId() {
  let id = null;
  try { id = localStorage.getItem("aljoker_device_id"); } catch (_) {}
  if (!id) {
    id = "d" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { localStorage.setItem("aljoker_device_id", id); } catch (_) {}
  }
  return id;
}
const activeBan = b => Boolean(b && (!b.until || Number(b.until) > Date.now()));
function banText(b) {
  return "تم حظرك من الشات." +
    (b.reason ? " السبب: " + b.reason + "." : "") +
    (b.until ? " ينتهي الحظر: " + new Date(b.until).toLocaleString("ar-EG") : " (حظر دائم)");
}
function findUidByName(name) {
  const w = norm(name);
  const m = Object.entries(profiles()).filter(([, d]) => d && norm(d.name) === w);
  return m.length === 1 ? m[0][0] : null;
}
function resolveUid(input) {
  const raw = (input || "").trim();
  if (!raw) return { error: "اكتب اسم العضو أو الـ UID." };
  const p = profiles();
  if (p[raw]) return { uid: raw };
  const uid = findUidByName(raw);
  if (uid) return { uid };
  const many = Object.values(p).filter(d => d && norm(d.name) === norm(raw)).length;
  if (many > 1) return { error: "فيه أكتر من عضو بنفس الاسم، استخدم الـ UID." };
  if (raw.length >= 20 && !raw.includes(" ")) return { uid: raw };
  return { error: "مفيش عضو بالاسم ده." };
}
function setModStatus(t) { if ($("moderationStatus")) $("moderationStatus").textContent = t; }

// هل المُبلَّغ عنه مشرف أو أدمن؟ (بالـ UID، ولو مش معروف بالاسم)
function reportedIsStaff(uid, name) {
  if (uid && uid !== "unknown" && isStaff(uid)) return true;
  const w = norm(name);
  if (!w) return false;
  return Object.entries(profiles()).some(([id, d]) => d && norm(d.name) === w && isStaff(id));
}

async function logAction(action, target, detail) {
  const u = auth.currentUser;
  if (!u) return;
  try {
    await push(ref(db, "modLog"), {
      by: u.uid, byName: myName(), action, target: target || "", detail: detail || "", at: Date.now()
    });
  } catch (_) {}
}

/* ---------- منع الدخول للمحظور (بالنيم أو بالجهاز) ---------- */
let bypass = false;
["loginBtn", "saveProfileBtn"].forEach(id => {
  const btn = $(id);
  if (!btn) return;
  btn.addEventListener("click", async e => {
    if (bypass || btn.disabled) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const name = ($("name") && $("name").value) || "";
    let banned = null;
    if (name.trim()) {
      try {
        const [a, b] = await Promise.all([
          get(ref(db, "nameBans/" + keyOf(name))),
          get(ref(db, "deviceBans/" + deviceId()))
        ]);
        if (a.exists() && activeBan(a.val())) banned = a.val();
        else if (b.exists() && activeBan(b.val())) banned = b.val();
      } catch (err) { console.warn("ban check failed", err); }
    }
    if (banned) {
      if ($("message")) $("message").textContent = banText(banned);
      return;
    }
    bypass = true;
    try { btn.click(); } finally { bypass = false; }
  }, true);
});

let stopBanWatch = [];
async function kick(b) {
  alert(banText(b));
  const u = auth.currentUser;
  try { if (u) await update(ref(db, "publicProfiles/" + u.uid), { online: false, lastSeen: serverTimestamp() }); } catch (_) {}
  try { await signOut(auth); } catch (_) {}
}
onAuthStateChanged(auth, async user => {
  stopBanWatch.forEach(f => f());
  stopBanWatch = [];
  syncStaff(true);
  if (!user) return;
  let name = null;
  try {
    const s = await get(ref(db, "publicProfiles/" + user.uid));
    if (s.exists()) name = s.val().name;
  } catch (_) {}
  try { await update(ref(db, "publicProfiles/" + user.uid), { deviceId: deviceId() }); } catch (_) {}
  if (isOwner(user.uid)) return;
  const handler = snap => {
    if (snap.exists() && activeBan(snap.val()) && !isOwner(user.uid)) kick(snap.val());
  };
  if (name) stopBanWatch.push(onValue(ref(db, "nameBans/" + keyOf(name)), handler, () => {}));
  stopBanWatch.push(onValue(ref(db, "deviceBans/" + deviceId()), handler, () => {}));
});

/* ---------- الحظر وفك الحظر ---------- */
async function banUser(input, reason, durMs) {
  const u = auth.currentUser;
  if (!u || !isStaff(u.uid)) throw new Error("ليس لديك صلاحية الحظر.");
  const r = resolveUid(input);
  if (r.error) throw new Error(r.error);
  const uid = r.uid;
  if (isOwner(uid)) throw new Error("لا يمكن حظر الأدمن.");
  if (!isOwner(u.uid) && (ctx().moderatorsMap || {})[uid] === true) {
    throw new Error("المشرف لا يمكنه حظر مشرف آخر؛ تواصل مع الأدمن.");
  }
  const prof = profiles()[uid] || {};
  const name = prof.name || "";
  const rec = {
    uid, name, deviceId: prof.deviceId || "", reason: (reason || "").trim(),
    until: durMs ? Date.now() + durMs : 0, by: u.uid, byName: myName(), at: Date.now()
  };
  if (!name && !rec.deviceId) throw new Error("مش لاقي بيانات العضو.");
  if (name) await set(ref(db, "nameBans/" + keyOf(name)), rec);
  if (rec.deviceId) await set(ref(db, "deviceBans/" + rec.deviceId), rec);
  if (!durMs) await set(ref(db, "siteBans/" + uid), { reason: rec.reason, bannedBy: u.uid, bannedAt: Date.now() });
  try { await update(ref(db, "publicProfiles/" + uid), { online: false, lastSeen: serverTimestamp() }); } catch (_) {}
  await logAction("حظر", name, (rec.reason || "بدون سبب") + (durMs ? " (مؤقت)" : " (دائم)"));
  return rec;
}
async function unbanRecord(rec) {
  const u = auth.currentUser;
  if (!u || !isStaff(u.uid)) throw new Error("ليس لديك صلاحية فك الحظر.");
  if (rec.name) await remove(ref(db, "nameBans/" + keyOf(rec.name)));
  if (rec.deviceId) await remove(ref(db, "deviceBans/" + rec.deviceId));
  if (rec.uid) await remove(ref(db, "siteBans/" + rec.uid));
  await logAction("فك حظر", rec.name, "");
}

/* ---------- بناء صفحة الإعدادات ---------- */
let reportsMap = {}, adminReportsMap = {}, bansMap = {}, logMap = {};
let reportFilter = "all";
let staffKey = null;
let unsubs = [];

function buildSettings() {
  const nav = document.querySelector(".main-tabs");
  const chat = $("chatSection");
  if (!nav || !chat || $("settingsTab")) return;

  const tab = el("button");
  tab.id = "settingsTab";
  tab.type = "button";
  tab.append("⚙️ الإعدادات ", Object.assign(el("span", "red-badge", "0"), { id: "settingsBadge", hidden: true }));
  nav.appendChild(tab);

  const page = el("div");
  page.id = "settingsPage";
  page.hidden = true;
  page.style.display = "none";
  page.innerHTML = `
    <h3>⚙️ الإعدادات</h3>
    <div class="set-card"><h4>عام</h4><div id="setGeneralBtns" class="set-row"></div></div>
    <div class="set-card" id="setReports" hidden>
      <h4>🚩 البلاغات <span id="repCount" class="red-badge" hidden>0</span></h4>
      <div class="rep-filters">
        <button type="button" class="chip on" data-f="all">الكل</button>
        <button type="button" class="chip" data-f="private">خاص</button>
        <button type="button" class="chip" data-f="public">عامة</button>
      </div>
      <div id="reportsList"></div>
    </div>
    <div class="set-card" id="setModeration" hidden></div>
    <div class="set-card" id="setBans" hidden><h4>🚫 المحظورين</h4><div id="bansList"></div></div>
    <div class="set-card" id="setLog" hidden>
      <h4>📜 سجل الإجراءات</h4>
      <div class="set-row"><button type="button" class="set-btn danger" id="clearLogBtn" hidden>🗑️ مسح السجل</button></div>
      <div id="logList"></div>
    </div>
    <div class="set-card" id="setBroadcast"></div>`;
  chat.insertBefore(page, $("chatNotice"));

  const gen = $("setGeneralBtns");
  if ($("toggleSoundBtn")) gen.appendChild($("toggleSoundBtn"));
  if ($("logoutBtn")) gen.appendChild($("logoutBtn"));
  const row = document.querySelector(".top-utility-row");
  if (row) row.remove();
  if ($("moderationPanel")) $("setModeration").appendChild($("moderationPanel"));
  if ($("broadcastBox")) $("setBroadcast").appendChild($("broadcastBox"));

  const sel = el("select");
  sel.id = "banDurationSelect";
  [["0", "حظر دائم"], ["3600000", "ساعة"], ["86400000", "يوم"], ["604800000", "أسبوع"]].forEach(([v, t]) => {
    const o = el("option", "", t);
    o.value = v;
    sel.appendChild(o);
  });
  const banBox = document.querySelector(".mod-ban-box");
  if (banBox) banBox.insertBefore(sel, banBox.querySelector(".mod-actions-row"));

  const pageIds = ["onlinePage", "privatePage", "privateChatPage", "publicPage"];
  tab.onclick = () => {
    pageIds.forEach(id => { const p = $(id); if (p) { p.hidden = true; p.style.display = "none"; } });
    if ($("privateMenu")) $("privateMenu").hidden = true;
    page.hidden = false;
    page.style.display = "block";
  };
  const mo = new MutationObserver(() => {
    if (page.hidden) return;
    if (pageIds.some(id => { const p = $(id); return p && !p.hidden; })) {
      page.hidden = true;
      page.style.display = "none";
    }
  });
  pageIds.forEach(id => { const p = $(id); if (p) mo.observe(p, { attributes: true, attributeFilter: ["hidden"] }); });

  page.querySelectorAll(".chip").forEach(chip => {
    chip.onclick = () => {
      reportFilter = chip.getAttribute("data-f");
      page.querySelectorAll(".chip").forEach(c => c.classList.toggle("on", c === chip));
      renderReports();
    };
  });

  // زر مسح سجل الإجراءات (للأدمن فقط)
  const clearBtn = $("clearLogBtn");
  if (clearBtn) {
    clearBtn.onclick = async () => {
      const u = auth.currentUser;
      if (!u || !isOwner(u.uid)) return;
      if (!confirm("تمسح كل سجل الإجراءات؟ مش هيرجع تاني.")) return;
      try {
        await remove(ref(db, "modLog"));
      } catch (e) {
        alert("تعذر المسح: " + e.message);
      }
    };
  }

  // الحظر وفك الحظر من اللوحة (بالنيم + الجهاز + مدة)
  if ($("banSiteUserBtn")) {
    $("banSiteUserBtn").addEventListener("click", async e => {
      e.stopImmediatePropagation();
      e.preventDefault();
      try {
        const rec = await banUser($("banUidInput").value, $("banReasonInput").value, Number(sel.value) || 0);
        setModStatus("تم حظر " + (rec.name || "العضو") + " ✅");
      } catch (err) { setModStatus(err.message); }
    }, true);
  }
  if ($("unbanSiteUserBtn")) {
    $("unbanSiteUserBtn").addEventListener("click", async e => {
      e.stopImmediatePropagation();
      e.preventDefault();
      try {
        const raw = $("banUidInput").value;
        const r = resolveUid(raw);
        if (r.error) throw new Error(r.error);
        const prof = profiles()[r.uid] || {};
        const rec = Object.values(bansMap).find(b => b && (b.uid === r.uid || norm(b.name) === norm(prof.name))) ||
          { uid: r.uid, name: prof.name || "", deviceId: prof.deviceId || "" };
        await unbanRecord(rec);
        setModStatus("تم فك الحظر عن " + (rec.name || "العضو") + " ✅");
      } catch (err) { setModStatus(err.message); }
    }, true);
  }
}

function setBadge(n) {
  [$("settingsBadge"), $("repCount")].forEach(b => {
    if (!b) return;
    b.textContent = String(n);
    b.hidden = !n;
  });
}

/* ---------- البلاغات ---------- */
const STATUS_LABEL = { pending: "جديد", reviewed: "تمت المراجعة", rejected: "مرفوض" };

// base = "reports" (العادية) أو "reportsAdmin" (بلاغات على مشرف، للأدمن بس)
async function setReportStatus(id, status, r, base) {
  const u = auth.currentUser;
  if (!u) return;
  await update(ref(db, (base || "reports") + "/" + id), {
    status, reviewedBy: u.uid, reviewedByName: myName(), reviewedAt: Date.now()
  });
  await logAction(status === "reviewed" ? "مراجعة بلاغ" : "رفض بلاغ", (r && r.reportedName) || "", (r && r.reason) || "");
}

function reportCard(id, r, base) {
  const u = auth.currentUser;
  const st = r.status || "pending";
  const card = el("div", "rep-card st-" + st);
  const head = el("div", "rep-head");
  head.append(
    el("strong", "", (base === "reportsAdmin" ? "🔒 " : "") + (r.scope === "public" ? "🌐 عامة" : "💬 خاص") + " • " + (STATUS_LABEL[st] || st)),
    el("span", "rep-time", r.createdAt
      ? new Date(r.createdAt).toLocaleString("ar-EG", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" })
      : "")
  );
  card.append(
    head,
    el("div", "rep-line", "المُبلِّغ: " + (r.reporterName || "-")),
    el("div", "rep-line", "المُبلَّغ عنه: " + (r.reportedName || "-")),
    el("div", "rep-reason", "السبب: " + (r.reason || "-"))
  );
  if (r.messageText) card.append(el("div", "rep-msg", "الرسالة: " + r.messageText));

  const acts = el("div", "rep-acts");
  if (r.chatId) acts.append(mkBtn("👁️ عرض المحادثة", "", () => openChatViewer(r)));
  if (st === "pending") {
    acts.append(
      mkBtn("✅ تمت المراجعة", "", () => setReportStatus(id, "reviewed", r, base).catch(e => alert(e.message))),
      mkBtn("❌ رفض", "", () => setReportStatus(id, "rejected", r, base).catch(e => alert(e.message)))
    );
  }
  if (u && isOwner(u.uid) && r.reportedUid && r.reportedUid !== "unknown") {
    acts.append(mkBtn("⚠️ تحذير", "warn", async () => {
      try {
        await push(ref(db, "warnings/" + r.reportedUid), {
          text: "تم توجيه تحذير لك من الإدارة بسبب مخالفة. التكرار قد يؤدي للحظر.",
          by: u.uid, at: Date.now()
        });
        await logAction("تحذير", r.reportedName, r.reason);
        alert("تم إرسال التحذير ⚠️");
      } catch (e) { alert(e.message); }
    }));
  }
  if (r.reportedUid && r.reportedUid !== "unknown") {
    acts.append(mkBtn("🚫 حظر", "danger", async () => {
      const a = String(prompt("مدة الحظر لـ " + (r.reportedName || "العضو") + ":\n1 = ساعة\n2 = يوم\n3 = أسبوع\n4 = دائم", "4"));
      const map = { "1": 3600000, "2": 86400000, "3": 604800000, "4": 0 };
      if (!(a in map)) return;
      try {
        await banUser(r.reportedUid, r.reason, map[a]);
        await setReportStatus(id, "reviewed", r, base);
      } catch (e) { alert(e.message); }
    }));
  }
  acts.append(mkBtn("🗑️", "danger", async () => {
    if (!confirm("حذف البلاغ؟")) return;
    try { await remove(ref(db, (base || "reports") + "/" + id)); } catch (e) { alert(e.message); }
  }));
  card.append(acts);
  return card;
}

function renderReports() {
  const list = $("reportsList");
  if (!list) return;
  const u = auth.currentUser;
  const owner = Boolean(u && isOwner(u.uid));

  // [id, report, base]
  const entries = [];
  Object.entries(reportsMap).forEach(([id, r]) => {
    if (!r) return;
    // المشرف ما يشوفش أي بلاغ على مشرف/أدمن (حتى القديم)
    if (!owner && reportedIsStaff(r.reportedUid, r.reportedName)) return;
    entries.push([id, r, "reports"]);
  });
  if (owner) {
    Object.entries(adminReportsMap).forEach(([id, r]) => { if (r) entries.push([id, r, "reportsAdmin"]); });
  }
  entries.sort((a, b) => ((b[1] && b[1].createdAt) || 0) - ((a[1] && a[1].createdAt) || 0));

  setBadge(entries.filter(([, r]) => (r.status || "pending") === "pending").length);
  const shown = entries.filter(([, r]) => (
    reportFilter === "all" ||
    (reportFilter === "private" ? (r.scope === "private" || r.chatId) : r.scope === "public")
  ));
  list.innerHTML = "";
  if (!shown.length) {
    list.appendChild(el("p", "empty-search-notice", "لا توجد بلاغات هنا 🎉"));
    return;
  }
  shown.forEach(([id, r, base]) => list.appendChild(reportCard(id, r, base)));
}

function renderBans() {
  const l = $("bansList");
  if (!l) return;
  l.innerHTML = "";
  const arr = Object.values(bansMap).filter(activeBan);
  if (!arr.length) { l.appendChild(el("p", "empty-search-notice", "لا يوجد محظورين.")); return; }
  arr.forEach(rec => {
    const row = el("div", "set-item");
    row.append(
      el("span", "", (rec.name || "?") + " — " + (rec.reason || "بدون سبب") + " — " +
        (rec.until ? "حتى " + new Date(rec.until).toLocaleString("ar-EG") : "دائم")),
      mkBtn("فك الحظر", "", () => unbanRecord(rec).catch(e => alert(e.message)))
    );
    l.appendChild(row);
  });
}

function renderLog() {
  const l = $("logList");
  if (!l) return;
  l.innerHTML = "";
  const arr = Object.values(logMap).sort((a, b) => (b.at || 0) - (a.at || 0));
  if (!arr.length) { l.appendChild(el("p", "empty-search-notice", "لا يوجد سجل بعد.")); return; }
  arr.forEach(x => {
    l.appendChild(el("div", "set-item",
      new Date(x.at || 0).toLocaleString("ar-EG", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" }) +
      " • " + (x.byName || "?") + ": " + (x.action || "") + " " + (x.target || "") + (x.detail ? " (" + x.detail + ")" : "")));
  });
}

function syncStaff(force) {
  const u = auth.currentUser;
  const staff = Boolean(u && isStaff(u.uid));
  const k = staff ? u.uid : "";
  if (!force && k === staffKey) return;
  staffKey = k;
  unsubs.forEach(f => f());
  unsubs = [];
  ["setReports", "setModeration", "setBans", "setLog"].forEach(id => { if ($(id)) $(id).hidden = !staff; });
  if ($("clearLogBtn")) $("clearLogBtn").hidden = !(staff && isOwner(u.uid));
  if (!staff) { reportsMap = {}; adminReportsMap = {}; setBadge(0); return; }
  unsubs.push(onValue(ref(db, "reports"), s => { reportsMap = s.val() || {}; renderReports(); },
    e => { if ($("reportsList")) $("reportsList").textContent = "تعذر تحميل البلاغات: " + e.message; }));
  // بلاغات المشرفين: للأدمن فقط
  if (isOwner(u.uid)) {
    unsubs.push(onValue(ref(db, "reportsAdmin"), s => { adminReportsMap = s.val() || {}; renderReports(); }, () => {}));
  } else {
    adminReportsMap = {};
  }
  unsubs.push(onValue(ref(db, "nameBans"), s => { bansMap = s.val() || {}; renderBans(); }, () => {}));
  unsubs.push(onValue(query(ref(db, "modLog"), limitToLast(30)), s => { logMap = s.val() || {}; renderLog(); }, () => {}));
}

/* ---------- عرض المحادثة المتبلغ عنها ---------- */
async function openChatViewer(r) {
  const ov = el("div", "cv-overlay");
  const box = el("div", "cv-box");
  const head = el("div", "cv-head");
  const close = mkBtn("✕", "", () => ov.remove());
  head.append(el("strong", "", "محادثة: " + (r.reporterName || "?") + " ↔ " + (r.reportedName || "?")), close);
  const body = el("div", "cv-body", "جاري التحميل...");
  box.append(head, body);
  ov.appendChild(box);
  document.body.appendChild(ov);
  try {
    const snap = await get(ref(db, "privateChats/" + r.chatId + "/messages"));
    const arr = [];
    snap.forEach(ch => { arr.push([ch.key, ch.val()]); });
    arr.sort((a, b) => ((a[1] && a[1].time) || 0) - ((b[1] && b[1].time) || 0));
    body.textContent = "";
    if (!arr.length) { body.textContent = "المحادثة فاضية (ممكن تكون اتمسحت)."; return; }
    let target = null;
    arr.slice(-300).forEach(([key, m]) => {
      if (!m) return;
      const d = el("div", "cv-msg" + (m.uid === r.reportedUid ? " cv-reported" : "") + (key === r.messageId ? " cv-target" : ""));
      d.appendChild(el("div", "cv-meta", (m.name || "عضو") + " • " + new Date(m.time || 0).toLocaleString("ar-EG")));
      if (m.type === "image" && m.imageData) {
        const img = el("img", "cv-img");
        img.src = m.imageData;
        d.appendChild(img);
      }
      if (m.text) d.appendChild(el("div", "", m.text));
      body.appendChild(d);
      if (key === r.messageId) target = d;
    });
    (target || body.lastElementChild).scrollIntoView({ block: "center" });
  } catch (err) {
    body.textContent = "تعذر فتح المحادثة: " + err.message + " — لازم تضيف صلاحية قراءة المحادثات الخاصة للإدارة في قواعد Firebase.";
  }
}

/* ---------- إرسال بلاغ ---------- */
async function submitReport(info) {
  const u = auth.currentUser;
  if (!u) { alert("سجل دخول الأول عشان تبعت بلاغ."); return; }
  const dk = "aljoker_reported";
  let done = {};
  try { done = JSON.parse(localStorage.getItem(dk) || "{}"); } catch (_) {}
  const key = [u.uid, info.reportedUid, info.messageId || info.chatId || "acct"].join("|");
  if (done[key]) { alert("سبق وأبلغت عن ده، والإدارة هتراجعه."); return; }
  const reason = prompt("اكتب سبب الإبلاغ عن (" + (info.reportedName || "مستخدم") + "):");
  if (!reason || !reason.trim()) return;
  const payload = {
    reporterUid: u.uid, reporterName: myName(),
    reportedUid: info.reportedUid || "unknown", reportedName: info.reportedName || "مستخدم",
    reason: reason.trim(), status: "pending", createdAt: Date.now(), scope: info.scope || "private"
  };
  if (info.chatId) payload.chatId = info.chatId;
  if (info.messageId) payload.messageId = info.messageId;
  if (info.messageText) payload.messageText = info.messageText.slice(0, 300);
  try {
    // البلاغ على مشرف/أدمن يروح مسار منفصل ما يقراه غير الأدمن
    const toAdmin = reportedIsStaff(payload.reportedUid, payload.reportedName);
    await push(ref(db, toAdmin ? "reportsAdmin" : "reports"), payload);
    done[key] = 1;
    try { localStorage.setItem(dk, JSON.stringify(done)); } catch (_) {}
    alert("✅ تم إرسال البلاغ للإدارة بنجاح.");
  } catch (err) { alert("❌ تعذر إرسال البلاغ: " + err.message); }
}

// بلاغ المحادثة من قائمة ⋮ (يحفظ رقم المحادثة عشان الإدارة تشوفها)
if ($("reportPrivateUserBtn")) {
  $("reportPrivateUserBtn").addEventListener("click", e => {
    e.stopImmediatePropagation();
    const c = ctx();
    if (!c.currentUser || !c.currentPrivateOtherUid) return;
    const chatId = [c.currentUser.uid, c.currentPrivateOtherUid].sort().join("_");
    if ($("privateMenu")) $("privateMenu").hidden = true;
    submitReport({ reportedUid: c.currentPrivateOtherUid, reportedName: c.currentPrivateOtherName, scope: "private", chatId });
  }, true);
}

// زر 🚩 على كل رسالة مستقبَلة (خاص + عام)
function reportMessage(row, scope) {
  const c = ctx();
  const bubble = row.querySelector(".message");
  if (!bubble) return;
  const nameEl = bubble.querySelector("strong");
  let name = (nameEl ? nameEl.textContent : "").replace(" 👑 (أدمن)", "").replace(" 🛡️ (مشرف)", "").trim();
  let uid = null, chatId;
  if (scope === "private") {
    uid = c.currentPrivateOtherUid;
    name = c.currentPrivateOtherName || name;
    if (c.currentUser && uid) chatId = [c.currentUser.uid, uid].sort().join("_");
  } else {
    uid = findUidByName(name);
  }
  const clone = bubble.cloneNode(true);
  clone.querySelectorAll(".quoted-reply-box,strong,.message-meta").forEach(n => n.remove());
  let text = clone.textContent.trim();
  if (!text && bubble.querySelector("img")) text = "📷 صورة";
  submitReport({
    reportedUid: uid, reportedName: name, scope, chatId,
    messageId: row.getAttribute("data-msg-id") || "", messageText: text
  });
}
function decorate(container, scope) {
  container.querySelectorAll(".message-row.received:not([data-rep])").forEach(row => {
    row.setAttribute("data-rep", "1");
    if (row.querySelector(".rep-btn")) return;
    const meta = row.querySelector(".message-meta");
    if (!meta) return;
    const b = el("button", "rep-btn", "🚩");
    b.type = "button";
    b.title = "إبلاغ عن الرسالة";
    b.addEventListener("click", e => { e.stopPropagation(); reportMessage(row, scope); });
    ["touchstart", "mousedown"].forEach(ev => b.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
    meta.appendChild(b);
  });
}
[["privateMessages", "private"], ["messages", "public"]].forEach(([id, scope]) => {
  const c = $(id);
  if (c) { let t = 0; new MutationObserver(() => { if (t) return; t = setTimeout(() => { t = 0; decorate(c, scope); }, 150); }).observe(c, { childList: true }); }
});

/* ---------- الصور المتحركة (GIF) ---------- */
const MAX_GIF = 900 * 1024;
function readFileAsDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(new Error("فشل قراءة الملف"));
    r.readAsDataURL(file);
  });
}
async function readGif(file) {
  if (file.size > MAX_GIF) throw new Error("الـ GIF كبير، الحد الأقصى 900 كيلوبايت.");
  return readFileAsDataURL(file);
}
function compressJpeg(file, maxWidth = 700, quality = 0.6) {
  return new Promise((resolve, reject) => {
    readFileAsDataURL(file).then(src => {
      const img = new Image();
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        cv.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(cv.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("تعذر قراءة الصورة"));
      img.src = src;
    }).catch(reject);
  });
}

// الخاص: الـ GIF يتبعت زي ما هو، وباقي الصور يكمل على الكود القديم
const privInput = $("privateImageInput");
if (privInput) {
  privInput.addEventListener("change", async e => {
    const f = e.target.files && e.target.files[0];
    if (!f || f.type !== "image/gif") return;
    e.stopImmediatePropagation();
    e.target.value = "";
    const c = ctx();
    if (!c.currentUser || !c.currentPrivateChat || !c.currentPrivateOtherUid) return;
    try {
      if (!(await (c.canSendPrivateMedia || c.canSendPrivateMessage)(c.currentUser.uid, c.currentPrivateOtherUid))) return;
      const imageData = await readGif(f);
      const input = $("privateMessageInput");
      const payload = {
        uid: c.currentUser.uid, name: c.currentName || "عضو", type: "image",
        imageData, text: input ? input.value.trim() : "", time: Date.now()
      };
      if (c.privateReplyTo) payload.replyTo = c.privateReplyTo;
      await push(ref(db, "privateChats/" + c.currentPrivateChat + "/messages"), payload);
      const other = c.currentPrivateOtherUid;
      await Promise.all([
        update(ref(db, "userChats/" + c.currentUser.uid + "/" + c.currentPrivateChat), {
          otherUid: other,
          otherName: (profiles()[other] && profiles()[other].name) || c.currentPrivateOtherName || "عضو",
          updatedAt: Date.now()
        }),
        update(ref(db, "userChats/" + other + "/" + c.currentPrivateChat), {
          otherUid: c.currentUser.uid, otherName: c.currentName || "عضو", updatedAt: Date.now()
        })
      ]);
      if (input) input.value = "";
      c.clearReply("private");
    } catch (err) { c.showPrivateStatus("تعذر إرسال الـ GIF: " + err.message); }
  }, true);
}

// العام: زر صور جديد (يدعم GIF)
const pubSend = document.querySelector("#publicPage .send");
if (pubSend) {
  const fileIn = el("input");
  fileIn.type = "file";
  fileIn.accept = "image/*";
  fileIn.style.display = "none";
  const imgBtn = el("button", "icon-btn", "🖼️");
  imgBtn.type = "button";
  imgBtn.onclick = () => fileIn.click();
  pubSend.insertBefore(fileIn, pubSend.firstChild);
  pubSend.insertBefore(imgBtn, fileIn.nextSibling);
  fileIn.onchange = async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    const c = ctx();
    if (!f || !c.currentUser) return;
    imgBtn.disabled = true;
    try {
      const imageData = f.type === "image/gif" ? await readGif(f) : await compressJpeg(f);
      const input = $("messageInput");
      await push(ref(db, "messages"), {
        uid: c.currentUser.uid, name: c.currentName || "عضو", type: "image",
        imageData, text: input ? input.value.trim() : "", time: Date.now()
      });
      if (input) input.value = "";
    } catch (err) {
      if ($("chatNotice")) $("chatNotice").textContent = "تعذر إرسال الصورة: " + err.message;
    } finally { imgBtn.disabled = false; }
  };
}

/* ---------- ألوان المتصلين (بنت / ولد) ---------- */
function colorUsers() {
  const p = profiles();
  document.querySelectorAll("#onlineUsers .online-user-card").forEach(row => {
    const g = (p[row.getAttribute("data-user-id")] || {}).gender;
    row.classList.toggle("gender-female", g === "female");
    row.classList.toggle("gender-male", g === "male");
  });
}
if ($("onlineUsers")) new MutationObserver(colorUsers).observe($("onlineUsers"), { childList: true });

/* ---------- مؤشر ضعف النت ---------- */
(function netWatch() {
  const bar = el("div");
  bar.id = "netBar";
  bar.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:99999;padding:6px 10px;text-align:center;" +
    "font-size:13px;font-weight:700;color:#fff;display:none;pointer-events:none";
  document.body.appendChild(bar);

  const st = { offline: !navigator.onLine, fbDown: false, ms: 0, type: "" };

  function paint() {
    let t = "", c = "";
    if (st.offline) { t = "📵 مفيش إنترنت"; c = "#c0392b"; }
    else if (st.fbDown) { t = "⚠️ الاتصال بالسيرفر مقطوع، بيحاول يرجّع..."; c = "#c0392b"; }
    else if (st.ms > 1500 || st.type === "slow-2g" || st.type === "2g") {
      t = "🐢 النت عندك ضعيف" + (st.ms > 1500 ? " (" + st.ms + "ms)" : "");
      c = "#d68910";
    }
    bar.textContent = t;
    bar.style.background = c;
    bar.style.display = t ? "block" : "none";
  }

  addEventListener("offline", () => { st.offline = true; paint(); });
  addEventListener("online", () => { st.offline = false; probe(); paint(); });

  // نوع الشبكة اللي المتصفح بيبلّغ عنه (كروم أندرويد)
  const nc = navigator.connection;
  if (nc) {
    st.type = nc.effectiveType || "";
    nc.addEventListener("change", () => { st.type = nc.effectiveType || ""; paint(); });
  }

  // اتصال Firebase (مع مهلة 4 ثواني عشان ما يطلعش تنبيه كذب وقت الفتح)
  let fbTimer = null;
  onValue(ref(db, ".info/connected"), s => {
    clearTimeout(fbTimer);
    if (s.val() === true) { st.fbDown = false; paint(); }
    else fbTimer = setTimeout(() => { st.fbDown = true; paint(); }, 4000);
  });

  // قياس سرعة الاستجابة كل 10 ثواني
  async function probe() {
    if (document.hidden || !navigator.onLine) return;
    const t0 = Date.now();
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 8000);
    try {
      await fetch("https://www.gstatic.com/generate_204?_=" + t0, { mode: "no-cors", cache: "no-store", signal: ctl.signal });
      st.ms = Date.now() - t0;
    } catch (_) { st.ms = 8000; }
    clearTimeout(to);
    paint();
  }
  probe();
  setInterval(probe, 10000);
  paint();
})();

/* ---------- تشغيل ---------- */
buildSettings();
setInterval(() => syncStaff(false), 1500);
