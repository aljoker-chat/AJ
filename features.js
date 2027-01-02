import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut, GoogleAuthProvider, linkWithPopup } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  getDatabase, ref, push, set, get, update, remove, onValue, query, limitToLast, serverTimestamp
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
const isStaff = uid => Boolean(uid && (isOwner(uid) || (window.__modLocked !== uid && (ctx().moderatorsMap || {})[uid] === true)));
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
  // امسح كل سجلات الحظر المرتبطة بالعضو: بالحساب أو الاسم أو الجهاز
  const [ns, ds] = await Promise.all([get(ref(db, "nameBans")), get(ref(db, "deviceBans"))]);
  const names = ns.val() || {}, devs = ds.val() || {};
  const prof = profiles()[rec.uid] || {};
  const uids = new Set([rec.uid].filter(Boolean));
  const nameKeys = new Set([rec.name, prof.name].filter(Boolean).map(keyOf));
  const devIds = new Set([rec.deviceId, prof.deviceId].filter(Boolean));
  Object.entries(names).concat(Object.entries(devs)).forEach(([, x]) => {
    if (x && ((x.uid && uids.has(x.uid)) || (x.deviceId && devIds.has(x.deviceId)))) {
      if (x.uid) uids.add(x.uid);
      if (x.deviceId) devIds.add(x.deviceId);
    }
  });
  const hit = x => x && (uids.has(x.uid) || devIds.has(x.deviceId));
  Object.entries(names).forEach(([k, x]) => { if (hit(x)) nameKeys.add(k); });
  Object.entries(devs).forEach(([k, x]) => { if (hit(x)) devIds.add(k); });
  for (const k of nameKeys) if (names[k]) await remove(ref(db, "nameBans/" + k));
  for (const k of devIds) if (devs[k]) await remove(ref(db, "deviceBans/" + k));
  for (const id of uids) await remove(ref(db, "siteBans/" + id));
  await logAction("فك حظر", rec.name, "");
}

/* ---------- بناء صفحة الإعدادات ---------- */
let siteMap = {}, reportsMap = {}, adminReportsMap = {}, bansMap = {}, logMap = {}, suggestionsMap = {};
let reportFilter = "all";
let staffKey = null;
let unsubs = [];

/* ---------- حسابي: ربط جوجل + الصورة الشخصية ---------- */
const isGoogleLinked = u => Boolean(u && (u.providerData || []).some(p => p.providerId === "google.com"));
const googleInfo = u => ((u && u.providerData) || []).find(p => p.providerId === "google.com") || null;

function googleErr(e) {
  const c = (e && e.code) || "";
  if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return "نافذة جوجل اتقفلت قبل ما تخلص.";
  if (c === "auth/popup-blocked") return "المتصفح منع نافذة جوجل. اسمح بالنوافذ المنبثقة وجرّب تاني.";
  if (c === "auth/credential-already-in-use" || c === "auth/email-already-in-use") return "حساب جوجل ده مربوط بحساب تاني في الشات.";
  if (c === "auth/provider-already-linked") return "حسابك مربوط بجوجل فعلاً.";
  if (c === "auth/operation-not-allowed") return "تسجيل الدخول بجوجل لسه مش متفعّل (الأدمن يفعّله من Firebase).";
  if (c === "auth/unauthorized-domain") return "الدومين ده مش مضاف في Firebase (Authorized domains).";
  if (c === "auth/operation-not-supported-in-this-environment") return "المتصفح ده مش بيدعم تسجيل جوجل. افتح الموقع من Chrome.";
  return "تعذر الربط: " + ((e && e.message) || c);
}

function avatarFromFile(file) {
  return new Promise((resolve, reject) => {
    readFileAsDataURL(file).then(src => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(img.width, img.height);
        const sx = (img.width - s) / 2, sy = (img.height - s) / 2;
        const cv = document.createElement("canvas");
        cv.width = cv.height = 96;
        cv.getContext("2d").drawImage(img, sx, sy, s, s, 0, 0, 96, 96);
        resolve(cv.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = () => reject(new Error("تعذر قراءة الصورة"));
      img.src = src;
    }).catch(reject);
  });
}

function paintAccount() {
  if (!$("setAccount")) return;
  const u = auth.currentUser;
  const prof = (u && profiles()[u.uid]) || {};
  const photo = typeof prof.photo === "string" && prof.photo.startsWith("data:image/") ? prof.photo : "";
  const name = prof.name || myName();
  const av = $("accAvatar");
  const sig = photo ? "p" + photo.length : "default";
  if (av && av.dataset.sig !== sig) {
    av.dataset.sig = sig;
    av.textContent = "";
    if (true) {
      const i = document.createElement("img");
      i.src = photo || "joker.jpg";
      i.alt = "";
      i.style.cssText = "width:100%;height:100%;object-fit:cover";
      av.appendChild(i);
    } else {
      av.textContent = (String(name).trim().charAt(0) || "?");
    }
  }
  if ($("accName")) $("accName").textContent = name + (prof.age ? " • " + prof.age + " سنة" : "");
  const linked = isGoogleLinked(u);
  const g = googleInfo(u);
  if ($("accGoogle")) {
    $("accGoogle").textContent = linked
      ? "✅ مربوط بجوجل" + (g && g.email ? " (" + g.email + ")" : "")
      : "⚠️ حسابك مش مربوط بجوجل. اربطه عشان تحط صورة شخصية.";
  }
  if ($("accLinkBtn")) $("accLinkBtn").hidden = linked;
  if ($("accPhotoDel")) $("accPhotoDel").hidden = !photo;
  const bioEl = $("accBio");
  const bioNow = typeof prof.bio === "string" ? prof.bio : "";
  if (bioEl && document.activeElement !== bioEl && bioEl.dataset.v !== bioNow) {
    bioEl.value = bioNow;
    bioEl.dataset.v = bioNow;
  }
}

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
    <div class="set-card" id="setAccount">
      <h4>👤 حسابي</h4>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
        <div id="accAvatar" style="width:56px;height:56px;border-radius:50%;background:#2b3552;display:flex;align-items:center;justify-content:center;font-size:24px;overflow:hidden;flex-shrink:0"></div>
        <div style="min-width:0">
          <div id="accName" style="font-weight:700"></div>
          <div id="accGoogle" style="font-size:12px;opacity:.85;word-break:break-all"></div>
        </div>
      </div>
      <div class="set-row">
        <button type="button" class="set-btn" id="accLinkBtn">🔗 اربط حسابك بجوجل</button>
        <button type="button" class="set-btn" id="accPhotoBtn">📷 صورتك الشخصية</button>
        <button type="button" class="set-btn danger" id="accPhotoDel" hidden>🗑️ شيل الصورة</button>
      </div>
      <textarea id="accBio" rows="2" maxlength="120" style="width:100%;margin-top:8px" placeholder="نبذة عنك (اختياري، 120 حرف)"></textarea>
      <div class="set-row"><button type="button" class="set-btn" id="accBioSave">💾 حفظ النبذة</button></div>
      <input type="file" id="accPhotoInput" accept="image/*" hidden>
      <p id="accStatus" style="margin:6px 0 0;font-size:12px"></p>
    </div>
    <div class="set-card"><h4>عام</h4><div id="setGeneralBtns" class="set-row"></div></div>
    <div class="set-card" id="setSuggest">
      <h4>💡 اقترح فكرة</h4>
      <p style="margin:0 0 6px;font-size:12px;opacity:.8">عندك فكرة تخلي شات الجوكر أحسن؟ اكتبها هنا وهتظهر لكل الأعضاء يقولوا رأيهم فيها.</p>
      <textarea id="suggestInput" rows="3" maxlength="300" style="width:100%" placeholder="اكتب فكرتك هنا..."></textarea>
      <div class="set-row">
        <button type="button" class="set-btn" id="sendSuggestBtn">📨 إرسال الفكرة</button>
        <span id="suggestCount" style="font-size:12px;opacity:.7">0/300</span>
      </div>
      <p id="suggestStatus" style="margin:4px 0 0;font-size:12px"></p>
    </div>
    <div class="set-card" id="setPrivacy">
      <h4>🔒 الخصوصية</h4>
      <p style="margin:0 0 6px;font-size:12px;opacity:.8">قفل الخاص أو الوسائط هنا بيمنع الكل. وجوه أي محادثة، من القايمة ⋮، تقدر تقفل أو تفتح مع الشخص ده بس.</p>
      <div class="set-row">
        <button type="button" class="set-btn" id="setLockPrivateBtn">...</button>
        <button type="button" class="set-btn" id="setLockMediaBtn">...</button>
      </div>
    </div>
    <div class="set-card" id="setSuggestions" hidden>
      <h4>💡 أفكار الأعضاء <span id="sugCount" class="red-badge" hidden>0</span></h4>
      <div id="suggestionsList"></div>
    </div>
    <div class="set-card" id="setReports" hidden>
      <h4>🚩 البلاغات <span id="repCount" class="red-badge" hidden>0</span></h4>
      <div class="rep-filters">
        <button type="button" class="chip on" data-f="all">الكل</button>
        <button type="button" class="chip" data-f="private">خاص</button>
        <button type="button" class="chip" data-f="public">عامة</button>
        <button type="button" class="chip" data-f="done">تمت مراجعتها</button>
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
    <div class="set-card" id="setWords" hidden>
      <h4>🚫 الكلمات الممنوعة</h4>
      <p style="margin:0 0 6px;font-size:12px;opacity:.8">فيه قايمة جاهزة بتتحجب تلقائي. اكتب هنا كلمات إضافية (كل كلمة أو عبارة في سطر).</p>
      <textarea id="badWordsInput" rows="5" style="width:100%"></textarea>
      <div class="set-row"><button type="button" class="set-btn" id="saveBadWordsBtn">💾 حفظ</button></div>
      <p id="badWordsStatus" style="margin:4px 0 0;font-size:12px"></p>
    </div>
    <div class="set-card" id="setBroadcast"></div>`;
  chat.insertBefore(page, $("chatNotice"));

  const gen = $("setGeneralBtns");
  if ($("toggleSoundBtn")) gen.appendChild($("toggleSoundBtn"));
  if ($("logoutBtn")) gen.appendChild($("logoutBtn"));
  const nsfwBtn = mkBtn("🧪 اختبار فحص الصور", "", async () => {
    nsfwBtn.disabled = true;
    try {
      const model = await loadNsfwModel();
      const cv = document.createElement("canvas");
      cv.width = 224; cv.height = 224;
      const out = tf.tidy(() => model.predict(tf.browser.fromPixels(cv).toFloat().div(255).expandDims(0)));
      await out.data();
      out.dispose();
      alert("✅ فحص الصور شغال.");
    } catch (e) { alert("❌ فحص الصور مش شغال: " + e.message); }
    finally { nsfwBtn.disabled = false; }
  });
  nsfwBtn.id = "nsfwTestBtn";
  nsfwBtn.hidden = true;
  gen.appendChild(nsfwBtn);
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

  // حفظ الكلمات الممنوعة الإضافية (للأدمن فقط)
  const saveWords = $("saveBadWordsBtn");
  if (saveWords) {
    saveWords.onclick = async () => {
      const u = auth.currentUser;
      if (!u || !isOwner(u.uid)) return;
      const st = $("badWordsStatus");
      try {
        await set(ref(db, "settings/badWords"), ($("badWordsInput").value || "").slice(0, 5000));
        if (st) st.textContent = "تم الحفظ ✅";
      } catch (e) { if (st) st.textContent = "تعذر الحفظ: " + e.message; }
    };
  }

  // قفل الخاص / الوسائط للشخص نفسه (من الإعدادات)
  const priv = { priv: false, media: false };
  const paintPrivacy = () => {
    if ($("setLockPrivateBtn")) $("setLockPrivateBtn").textContent = priv.priv ? "🔓 فتح الخاص للكل (مقفول حالياً)" : "🔒 قفل الخاص (مفتوح حالياً)";
    if ($("setLockMediaBtn")) $("setLockMediaBtn").textContent = priv.media ? "🔓 فتح الوسائط للكل (مقفولة حالياً)" : "🖼️ قفل الوسائط (مفتوحة حالياً)";
  };
  paintPrivacy();
  const togglePriv = (path, key) => async () => {
    const u = auth.currentUser;
    if (!u) return;
    try { await set(ref(db, path + "/" + u.uid), !priv[key]); }
    catch (e) { alert("تعذر التحديث: " + e.message); }
  };
  if ($("setLockPrivateBtn")) $("setLockPrivateBtn").onclick = togglePriv("privateLock", "priv");
  if ($("setLockMediaBtn")) $("setLockMediaBtn").onclick = togglePriv("mediaLock", "media");
  let privUnsubs = [];
  onAuthStateChanged(auth, u => {
    privUnsubs.forEach(fn => { try { fn(); } catch (_) {} });
    privUnsubs = [];
    priv.priv = false; priv.media = false;
    paintPrivacy();
    if (!u) return;
    privUnsubs.push(onValue(ref(db, "privateLock/" + u.uid), s => { priv.priv = Boolean(s.val()); paintPrivacy(); }, () => {}));
    privUnsubs.push(onValue(ref(db, "mediaLock/" + u.uid), s => { priv.media = Boolean(s.val()); paintPrivacy(); }, () => {}));
  });

  // ربط جوجل + الصورة الشخصية
  const accSay = t => { if ($("accStatus")) $("accStatus").textContent = t; };
  if ($("accLinkBtn")) {
    $("accLinkBtn").onclick = async () => {
      const u = auth.currentUser;
      if (!u) return;
      const b = $("accLinkBtn");
      b.disabled = true;
      accSay("جاري فتح نافذة جوجل...");
      try {
        await linkWithPopup(u, new GoogleAuthProvider());
        accSay("تم ربط حسابك بجوجل ✅ تقدر تحط صورتك الشخصية.");
      } catch (e) { accSay(googleErr(e)); }
      finally { b.disabled = false; paintAccount(); }
    };
  }
  if ($("accPhotoBtn")) {
    $("accPhotoBtn").onclick = () => {
      const u = auth.currentUser;
      if (!u) return;
      if (!isGoogleLinked(u)) { accSay("لازم تربط حسابك بجوجل الأول عشان تحط صورة شخصية."); return; }
      $("accPhotoInput").click();
    };
  }
  if ($("accPhotoInput")) {
    $("accPhotoInput").onchange = async e => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      const u = auth.currentUser;
      if (!file || !u) return;
      if (!isGoogleLinked(u)) { accSay("لازم تربط حسابك بجوجل الأول."); return; }
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { accSay("اختار صورة JPG أو PNG."); return; }
      $("accPhotoBtn").disabled = true;
      accSay("جاري فحص الصورة...");
      try {
        if (!(await checkImageAllowed(file, "public"))) { accSay("الصورة دي اتمنعت لأنها غير لائقة."); return; }
        const photo = await avatarFromFile(file);
        if (photo.length > 20000) throw new Error("الصورة كبيرة");
        await update(ref(db, "publicProfiles/" + u.uid), { photo });
        accSay("تم تغيير صورتك ✅");
      } catch (err) { accSay("تعذر تغيير الصورة: " + err.message); }
      finally { $("accPhotoBtn").disabled = false; paintAccount(); }
    };
  }
  if ($("accBioSave")) {
    $("accBioSave").onclick = async () => {
      const u = auth.currentUser;
      if (!u) return;
      const bio = ($("accBio").value || "").trim().replace(/\s+/g, " ").slice(0, 120);
      if (bio && findBadWord(bio)) { accSay("النبذة فيها ألفاظ ممنوعة."); return; }
      try {
        await update(ref(db, "publicProfiles/" + u.uid), { bio: bio || null });
        accSay(bio ? "اتحفظت النبذة ✅" : "اتشالت النبذة.");
      } catch (err) { accSay("تعذر الحفظ: " + err.message); }
    };
  }
  if ($("accPhotoDel")) {
    $("accPhotoDel").onclick = async () => {
      const u = auth.currentUser;
      if (!u) return;
      try { await update(ref(db, "publicProfiles/" + u.uid), { photo: null }); accSay("اتشالت الصورة."); }
      catch (err) { accSay("تعذر الحذف: " + err.message); }
      paintAccount();
    };
  }

  // إرسال اقتراح من العضو
  const sugInput = $("suggestInput");
  const sugBtn = $("sendSuggestBtn");
  if (sugInput) {
    sugInput.addEventListener("input", () => {
      if ($("suggestCount")) $("suggestCount").textContent = sugInput.value.length + "/300";
    });
  }
  if (sugBtn) {
    sugBtn.onclick = async () => {
      const u = auth.currentUser;
      const st = $("suggestStatus");
      const say = t => { if (st) st.textContent = t; };
      if (!u) { say("سجّل دخولك الأول."); return; }
      const text = (sugInput.value || "").trim().slice(0, 300);
      if (text.length < 5) { say("اكتب فكرتك بشكل أوضح (5 حروف على الأقل)."); return; }
      let last = 0;
      try { last = Number(localStorage.getItem("aljoker_last_suggest") || 0); } catch (_) {}
      const wait = 60000 - (Date.now() - last);
      if (wait > 0) { say("استنى " + Math.ceil(wait / 1000) + " ثانية قبل ما تبعت فكرة تانية."); return; }
      sugBtn.disabled = true;
      try {
        await push(ref(db, "suggestions"), {
          uid: u.uid, name: myName(), text, createdAt: Date.now(), public: true
        });
        try { localStorage.setItem("aljoker_last_suggest", String(Date.now())); } catch (_) {}
        sugInput.value = "";
        if ($("suggestCount")) $("suggestCount").textContent = "0/300";
        say("فكرتك اتنشرت 🙏 شكراً ليك!");
      } catch (e) {
        say("تعذر الإرسال: " + e.message);
      } finally {
        sugBtn.disabled = false;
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
  // القوايم الرئيسية بتعرض الجديد بس، والمراجَع/المرفوض في تبويب "تمت مراجعتها"
  const isDone = r => (r.status || "pending") !== "pending";
  const shown = entries.filter(([, r]) => {
    if (reportFilter === "done") return isDone(r);
    if (isDone(r)) return false;
    return reportFilter === "all" ||
      (reportFilter === "private" ? (r.scope === "private" || r.chatId) : r.scope === "public");
  });
  list.innerHTML = "";
  if (!shown.length) {
    list.appendChild(el("p", "empty-search-notice", reportFilter === "done" ? "مفيش بلاغات متراجعة." : "لا توجد بلاغات جديدة 🎉"));
    return;
  }
  shown.forEach(([id, r, base]) => list.appendChild(reportCard(id, r, base)));
}

function renderBans() {
  const l = $("bansList");
  if (!l) return;
  l.innerHTML = "";
  const arr = Object.values(bansMap).filter(activeBan);
  // المحظورين من قائمة الرسالة متسجلين في siteBans بس
  const listed = new Set(arr.map(x => x.uid));
  Object.entries(siteMap).forEach(([uid, b]) => {
    if (!listed.has(uid)) arr.push({ uid, name: (profiles()[uid] || {}).name || uid, reason: (b && b.reason) || "", until: 0 });
  });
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
  const arr = Object.values(logMap).sort((a, b) => (b.at || b.time || 0) - (a.at || a.time || 0));
  if (!arr.length) { l.appendChild(el("p", "empty-search-notice", "لا يوجد سجل بعد.")); return; }
  arr.forEach(x => {
    l.appendChild(el("div", "set-item",
      new Date(x.at || x.time || 0).toLocaleString("ar-EG", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" }) +
      " • " + (x.byName || x.name || "?") + ": " + (x.action || "") + " " + (x.target || "") + (x.detail ? " (" + x.detail + ")" : "")));
  });
}

/* ---------- اقتراحات الأعضاء (ظاهرة للكل بالتصويت) ---------- */
function renderSuggestions() {
  const list = $("suggestionsList");
  if (!list) return;
  const me = auth.currentUser ? auth.currentUser.uid : "";
  const owner = isOwner(me);
  // الأفكار القديمة (قبل التصويت) كانت للإدارة بس، فبتفضل ظاهرة للأدمن فقط
  const arr = Object.entries(suggestionsMap)
    .filter(([, x]) => x && x.text && (owner || x.public === true))
    .sort((a, b) => ((b[1].createdAt) || 0) - ((a[1].createdAt) || 0));
  const badge = $("sugCount");
  if (badge) { badge.textContent = String(arr.length); badge.hidden = !owner || !arr.length; }
  list.innerHTML = "";
  if (!arr.length) {
    list.appendChild(el("p", "empty-search-notice", "لسه مفيش أفكار من الأعضاء."));
    return;
  }
  arr.forEach(([id, x]) => {
    const card = el("div", "rep-card");
    const head = el("div", "rep-head");
    head.append(
      el("strong", "", (x.liked ? "⭐ " : "") + (x.name || "عضو")),
      el("span", "rep-time", x.createdAt
        ? new Date(x.createdAt).toLocaleString("ar-EG", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" })
        : "")
    );
    const body = el("div", "rep-reason", x.text);
    body.style.whiteSpace = "pre-wrap";
    body.style.wordBreak = "break-word";
    const acts = el("div", "rep-acts");
    const votes = x.votes || {};
    const mine = votes[me] || 0;
    const count = v => Object.values(votes).filter(n => n === v).length;
    const vote = v => {
      const r = ref(db, "suggestions/" + id + "/votes/" + me);
      (mine === v ? remove(r) : set(r, v)).catch(e => alert("تعذر التصويت: " + e.message));
    };
    if (x.public === true) acts.append(
      mkBtn((mine === 1 ? "✅ " : "") + "👍 عجبتني " + count(1), "", () => vote(1)),
      mkBtn((mine === -1 ? "✅ " : "") + "👎 لأ " + count(-1), "", () => vote(-1))
    );
    if (owner) acts.append(
      mkBtn(x.liked ? "⭐ شيل التمييز" : "⭐ أعجبتني", "", () =>
        update(ref(db, "suggestions/" + id), { liked: !x.liked }).catch(e => alert(e.message))),
      mkBtn("🗑️", "danger", async () => {
        if (!confirm("حذف الفكرة؟")) return;
        try { await remove(ref(db, "suggestions/" + id)); } catch (e) { alert(e.message); }
      })
    );
    card.append(head, body, acts);
    list.appendChild(card);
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
  if ($("nsfwTestBtn")) $("nsfwTestBtn").hidden = !(staff && isOwner(u.uid));
  if ($("setWords")) $("setWords").hidden = !(staff && isOwner(u.uid));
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
  unsubs.push(onValue(ref(db, "siteBans"), s => { siteMap = s.val() || {}; renderBans(); }, () => {}));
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
  if (!text && bubble.querySelector("audio")) text = "🎤 رسالة صوتية";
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

/* ---------- رفع الصور والصوت والفيديو على Cloudinary (بدل ما تتخزن في Firebase) ---------- */
const CLOUD_NAME = "sgmejn1x";
const CLOUD_PRESET = "aljoker_media";
async function toCloud(input) {
  if (typeof input === "string" && input.indexOf("data:") !== 0) return input;   // رابط جاهز
  // الصوت والصور اللي جاية كنص base64 بنحوّلها لملف (Blob) قبل الرفع، عشان Cloudinary يقبلها صح
  let blob = input;
  let name = "upload.bin";
  if (typeof input === "string") {
    const m = /^data:([^;,]+)/.exec(input);
    const mime = m ? m[1] : "application/octet-stream";
    blob = await (await fetch(input)).blob();
    name = "upload." + ((mime.split("/")[1] || "bin").split(";")[0]);
  } else if (input && input.name) {
    name = input.name;
  }
  const fd = new FormData();
  fd.append("file", blob, name);
  fd.append("upload_preset", CLOUD_PRESET);
  let resp, j;
  try {
    resp = await fetch("https://api.cloudinary.com/v1_1/" + CLOUD_NAME + "/auto/upload", { method: "POST", body: fd });
    j = await resp.json();
  } catch (_) { throw new Error("تعذر رفع الملف، اتأكد من النت"); }
  if (!resp.ok || !j.secure_url) throw new Error("تعذر رفع الملف: " + ((j.error && j.error.message) || resp.status));
  let u = j.secure_url;
  if (u.indexOf("/image/upload/") > -1 && !/\.gif($|\?)/i.test(u)) u = u.replace("/image/upload/", "/image/upload/q_auto,f_auto,w_900/");
  return u;
}
window.__toCloud = toCloud;

/* ---------- الصور المتحركة (GIF) ---------- */
const MAX_GIF = 10 * 1024 * 1024; // 10 ميجا
function readFileAsDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(new Error("فشل قراءة الملف"));
    r.readAsDataURL(file);
  });
}
async function readGif(file) {
  if (file.size > MAX_GIF) throw new Error("الـ GIF كبير، الحد الأقصى 10 ميجا.");
  return toCloud(file);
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
        toCloud(cv.toDataURL("image/jpeg", quality)).then(resolve, reject);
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
      if (!(await checkImageAllowed(f, "private"))) return;
      const imageData = await readGif(f);
      const input = $("privateMessageInput");
      const payload = {
        uid: c.currentUser.uid, name: c.currentName || "عضو", type: "image",
        imageData, to: c.currentPrivateOtherUid, text: input ? input.value.trim() : "", time: window.__now ? window.__now() : Date.now()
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
  const imgBtn = el("button", "icon-btn", "📷");
  imgBtn.title = "إرسال صورة (كاميرا أو المعرض)";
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
      if (!(await checkImageAllowed(f, "public"))) return;
      const imageData = f.type === "image/gif" ? await readGif(f) : await compressJpeg(f);
      const input = $("messageInput");
      await push(ref(db, "messages"), {
        uid: c.currentUser.uid, name: c.currentName || "عضو", type: "image",
        imageData, text: input ? input.value.trim() : "", time: window.__now ? window.__now() : Date.now()
      });
      if (input) input.value = "";
    } catch (err) {
      if ($("chatNotice")) $("chatNotice").textContent = "تعذر إرسال الصورة: " + err.message;
    } finally { imgBtn.disabled = false; }
  };
}

/* ---------- رسائل صوتية (ريكورد) ---------- */
const MAX_REC_SEC = 90;        // أقصى مدة للتسجيل
const MAX_REC_BYTES = 1.5 * 1024 * 1024;

(function injectVoiceCss() {
  const st = document.createElement("style");
  st.textContent =
    ".mic-btn.recording{background:#c0392b !important;color:#fff !important;min-width:74px}" +
    ".mic-cancel{background:#555 !important;color:#fff !important}" +
    ".chat-audio{display:block;width:230px;max-width:100%;height:38px;margin:4px 0}";
  document.head.appendChild(st);
})();

function pickAudioMime() {
  if (!window.MediaRecorder) return "";
  const list = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  for (const m of list) {
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (_) {}
  }
  return "";
}
function voiceNotice(scope, text) {
  const c = ctx();
  if (scope === "private" && c.showPrivateStatus) c.showPrivateStatus(text);
  else if ($("chatNotice")) $("chatNotice").textContent = text;
}

async function sendVoice(scope, audioData, duration, transcript) {
  audioData = await toCloud(audioData);
  const text = transcript ? "📝 " + transcript.slice(0, 300) : "";
  return sendMedia(scope, { type: "audio", audioData, duration, text });
}

async function sendMedia(scope, fields) {
  if (fields.text && !checkTextAllowed(fields.text, scope)) throw new Error("التعليق فيه ألفاظ ممنوعة.");
  const c = ctx();
  const base = Object.assign({
    uid: c.currentUser.uid, name: c.currentName || "عضو", time: window.__now ? window.__now() : Date.now()
  }, fields);
  // نسجّل الميديا الجديدة (روابط Cloudinary بس) في قايمة صور وتسجيلات العضو
  const indexMedia = (kind) => {
    const u = fields.imageData || fields.audioData;
    if (typeof u !== "string" || !/^https:\/\//.test(u)) return;
    push(ref(db, "userMedia/" + c.currentUser.uid), { type: kind, url: u, time: base.time, dur: fields.duration || 0 }).catch(() => {});
  };
  // ميديا الخاص ما تتسجلش في userMedia لأن أي عضو يقدر يقراها
  // ميديا العام مش بتتسجل في صفحة العضو
  if (scope === "private") {
    const other = c.currentPrivateOtherUid;
    if (base.imageData) base.to = other;
    if (c.privateReplyTo) base.replyTo = c.privateReplyTo;
    await push(ref(db, "privateChats/" + c.currentPrivateChat + "/messages"), base);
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
    if (c.clearReply) c.clearReply("private");
  } else {
    await push(ref(db, "messages"), base);
  }
}

function attachRecorder(container, scope) {
  if (!container || container.querySelector(".mic-btn")) return;
  const anchor = container.querySelector(".icon-btn");
  const mic = el("button", "icon-btn mic-btn", "🎤");
  mic.type = "button";
  mic.title = "تسجيل رسالة صوتية";
  const cancel = el("button", "icon-btn mic-cancel", "✖");
  cancel.type = "button";
  cancel.title = "إلغاء التسجيل";
  cancel.hidden = true;
  if (anchor && anchor.nextSibling) {
    container.insertBefore(mic, anchor.nextSibling);
    container.insertBefore(cancel, mic.nextSibling);
  } else {
    container.insertBefore(mic, container.firstChild);
    container.insertBefore(cancel, mic.nextSibling);
  }

  let rec = null, chunks = [], stream = null, timer = null, t0 = 0;
  let cancelled = false, starting = false;
  const fmt = s => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

  function cleanup() {
    clearInterval(timer);
    timer = null;
    mic.textContent = "🎤";
    mic.classList.remove("recording");
    cancel.hidden = true;
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  }
  function stop() { if (rec && rec.state === "recording") rec.stop(); }

  async function start() {
    if (starting || rec) return;
    const c = ctx();
    if (!c.currentUser) return;
    starting = true;
    try {
      if (scope === "private") {
        if (!c.currentPrivateChat || !c.currentPrivateOtherUid) return;
        const ok = await (c.canSendPrivateMedia || c.canSendPrivateMessage)(c.currentUser.uid, c.currentPrivateOtherUid);
        if (!ok) return;
      } else if (c.isMutedNow) {
        const until = await c.isMutedNow(c.currentUser.uid);
        if (until) { voiceNotice(scope, "أنت مكتوم حالياً."); return; }
      }
      if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        voiceNotice(scope, "المتصفح ده مش بيدعم التسجيل الصوتي.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (_) {
        voiceNotice(scope, "اسمح للمتصفح باستخدام الميكروفون (إعدادات الموقع) وجرّب تاني.");
        return;
      }
      const mime = pickAudioMime();
      chunks = [];
      cancelled = false;
      try {
        rec = new MediaRecorder(stream, Object.assign({ audioBitsPerSecond: 24000 }, mime ? { mimeType: mime } : {}));
      } catch (_) {
        cleanup();
        rec = null;
        voiceNotice(scope, "تعذر بدء التسجيل على الجهاز ده.");
        return;
      }
      const mine = rec;
      // تحويل الكلام لنص أثناء التسجيل (لو المتصفح بيدعمه)
      let tr = "";
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        try {
          const rc = new SR();
          rc.lang = "ar-EG";
          rc.continuous = true;
          rc.interimResults = false;
          rc.onresult = ev => { for (let i = ev.resultIndex; i < ev.results.length; i++) { if (ev.results[i].isFinal) tr += ev.results[i][0].transcript + " "; } };
          rc.onerror = () => {};
          rc.start();
          mine.recog = rc;
        } catch (_) {}
      }
      mine.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
      mine.onstop = async () => {
        if (mine.recog) { try { mine.recog.stop(); } catch (_) {} await new Promise(r => setTimeout(r, 500)); }
        const transcript = tr.trim();
        const dur = Math.max(1, Math.round((Date.now() - t0) / 1000));
        const type = mine.mimeType || mime || "audio/webm";
        const parts = chunks;
        chunks = [];
        rec = null;
        cleanup();
        if (cancelled || !parts.length) return;
        mic.disabled = true;
        try {
          const blob = new Blob(parts, { type });
          if (blob.size > MAX_REC_BYTES) throw new Error("التسجيل كبير، قصّر المدة.");
          const audioData = await readFileAsDataURL(blob);
          await sendVoice(scope, audioData, dur, transcript);
          voiceNotice(scope, "");
        } catch (err) {
          voiceNotice(scope, "تعذر إرسال التسجيل: " + err.message);
        } finally { mic.disabled = false; }
      };
      t0 = Date.now();
      mine.start();
      mic.textContent = "⏹ 0:00";
      mic.classList.add("recording");
      cancel.hidden = false;
      timer = setInterval(() => {
        const s = Math.round((Date.now() - t0) / 1000);
        mic.textContent = "⏹ " + fmt(s);
        if (s >= MAX_REC_SEC) stop();
      }, 250);
    } finally { starting = false; }
  }

  mic.onclick = () => { if (rec) stop(); else start(); };
  cancel.onclick = () => { cancelled = true; stop(); };
}

attachRecorder(document.querySelector("#publicPage .send"), "public");
attachRecorder(document.querySelector("#privateChatPage .send"), "private");

/* ---------- إرسال GIF برابط (من غير حد للحجم) ---------- */
function normalizeGifUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return { error: "" };
  let u;
  try { u = new URL(s); } catch (_) { return { error: "الرابط مش صحيح." }; }
  if (u.protocol !== "https:") return { error: "لازم الرابط يبدأ بـ https." };
  const host = u.hostname.toLowerCase();
  // صفحة Giphy العادية -> رابط الصورة المباشر
  if (/(^|\.)giphy\.com$/.test(host) && /\/(gifs|stickers|embed)\//.test(u.pathname)) {
    const last = u.pathname.split("/").filter(Boolean).pop() || "";
    const id = last.split("-").pop();
    if (/^[A-Za-z0-9]+$/.test(id)) return { url: "https://media.giphy.com/media/" + id + "/giphy.gif" };
  }
  if (/\.(gif|webp|png|jpe?g)$/i.test(u.pathname) && u.href.length <= 600) return { url: u.href };
  return { error: "لازم يكون رابط صورة مباشر بينتهي بـ .gif (اضغط مطوّل على الـ GIF واختار نسخ رابط الصورة)، أو رابط صفحة من Giphy." };
}

function attachGifLink(container, scope) {
  if (!container || container.querySelector(".gif-link-btn")) return;
  const btn = el("button", "icon-btn gif-link-btn", "GIF");
  btn.type = "button";
  btn.title = "إرسال GIF برابط";
  const anchor = container.querySelector(".mic-cancel") || container.querySelector(".icon-btn");
  if (anchor && anchor.nextSibling) container.insertBefore(btn, anchor.nextSibling);
  else container.insertBefore(btn, container.firstChild);

  btn.onclick = async () => {
    const c = ctx();
    if (!c.currentUser) return;
    const raw = prompt("الصق رابط الـ GIF (Giphy / Tenor / أي رابط صورة مباشر):");
    if (raw == null || !raw.trim()) return;
    const r = normalizeGifUrl(raw);
    if (r.error) { alert(r.error); return; }
    btn.disabled = true;
    try {
      const input = $(scope === "private" ? "privateMessageInput" : "messageInput");
      if (scope === "private") {
        if (!c.currentPrivateChat || !c.currentPrivateOtherUid) return;
        const ok = await (c.canSendPrivateMedia || c.canSendPrivateMessage)(c.currentUser.uid, c.currentPrivateOtherUid);
        if (!ok) return;
      } else if (c.isMutedNow && (await c.isMutedNow(c.currentUser.uid))) {
        voiceNotice(scope, "أنت مكتوم حالياً.");
        return;
      }
      if (!(await checkImageAllowed({ url: r.url }, scope))) return;
      await sendMedia(scope, { type: "image", imageData: r.url, text: input ? input.value.trim() : "" });
      if (input) input.value = "";
    } catch (err) {
      voiceNotice(scope, "تعذر إرسال الـ GIF: " + err.message);
    } finally { btn.disabled = false; }
  };
}

attachGifLink(document.querySelector("#publicPage .send"), "public");
attachGifLink(document.querySelector("#privateChatPage .send"), "private");

/* ---------- فحص الصور (منع الصور الجنسية) ---------- */
// بيتم الفحص جوه متصفح المرسل قبل الإرسال (نموذج NSFWJS على TensorFlow.js)
const TFJS_URL = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
const NSFW_MODEL_URL = "https://cdn.jsdelivr.net/gh/infinitered/nsfwjs@master/models/mobilenet_v2/model.json";
const NSFW_CACHE = "indexeddb://aljoker-nsfw-v1";
const TRUSTED_GIF_HOSTS = /(^|\.)(giphy\.com|tenor\.com|tenor\.co)$/;
let nsfwModelP = null;

function loadTfScript() {
  return new Promise((res, rej) => {
    if (window.tf) return res();
    const sc = document.createElement("script");
    sc.src = TFJS_URL;
    sc.onload = () => res();
    sc.onerror = () => rej(new Error("تعذر تحميل TensorFlow"));
    document.head.appendChild(sc);
  });
}
function loadNsfwModel() {
  if (!nsfwModelP) {
    nsfwModelP = (async () => {
      await loadTfScript();
      try { return await tf.loadLayersModel(NSFW_CACHE); } catch (_) {}
      // لو رابط الموديل وقع، جرّب اللي بعده
      const urls = [NSFW_MODEL_URL,
        "https://nsfwjs.com/quant_nsfw_mobilenet/model.json",
        "https://cdn.jsdelivr.net/gh/infinitered/nsfwjs@v2.4.2/example/nsfw_demo/public/quant_nsfw_mobilenet/model.json"];
      let m = null, lastErr = null;
      for (const url of urls) {
        try { m = await tf.loadLayersModel(url); break; } catch (e) { lastErr = e; }
      }
      if (!m) throw lastErr;
      try { await m.save(NSFW_CACHE); } catch (_) {}
      return m;
    })().catch(e => { nsfwModelP = null; throw e; });
  }
  return nsfwModelP;
}
function loadImg(src, cors) {
  return new Promise((res, rej) => {
    const i = new Image();
    if (cors) i.crossOrigin = "anonymous";
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("img"));
    i.src = src;
  });
}
async function scanImage(img) {
  const model = await loadNsfwModel();
  const cv = document.createElement("canvas");
  cv.width = 224; cv.height = 224;
  cv.getContext("2d").drawImage(img, 0, 0, 224, 224);
  const out = tf.tidy(() => model.predict(tf.browser.fromPixels(cv).toFloat().div(255).expandDims(0)));
  const a = await out.data();
  out.dispose();
  return { drawing: a[0], hentai: a[1], neutral: a[2], porn: a[3], sexy: a[4] };
}
// الحدود (غيّرها لو الفحص بيمنع زيادة أو بيفوّت)
function isBadScan(p) {
  return p.porn >= 0.5 || p.hentai >= 0.6 || (p.porn + p.hentai) >= 0.6 || p.sexy >= 0.9;
}

async function autoReport(scope, reason, key, extra) {
  const u = auth.currentUser;
  if (!u) return;
  let last = 0;
  const lk = key || "aljoker_nsfw_rep";
  try { last = Number(localStorage.getItem(lk) || 0); } catch (_) {}
  if (Date.now() - last < 5 * 60 * 1000) return;   // بلاغ آلي واحد كل 5 دقايق
  try { localStorage.setItem(lk, String(Date.now())); } catch (_) {}
  const payload = {
    reporterUid: u.uid, reporterName: "🤖 فحص آلي",
    reportedUid: u.uid, reportedName: myName(),
    reason: reason || "حاول يبعت صورة جنسية (اتمنعت بالفحص الآلي)",
    status: "pending", createdAt: Date.now(), scope: scope === "public" ? "public" : "private"
  };
  if (extra && extra.messageText) payload.messageText = String(extra.messageText).slice(0, 300);
  await push(ref(db, reportedIsStaff(u.uid, myName()) ? "reportsAdmin" : "reports"), payload);
}

// source: ملف صورة (File) أو { url } لرابط GIF
async function checkImageAllowed(source, scope) {
  const u = auth.currentUser;
  if (u && isOwner(u.uid)) return true;
  const isUrl = !(source instanceof Blob);
  let objUrl = null;
  try {
    if (isUrl) {
      let host = "";
      try { host = new URL(source.url).hostname.toLowerCase(); } catch (_) {}
      if (TRUSTED_GIF_HOSTS.test(host)) return true;
    }
    voiceNotice(scope, "⏳ جاري فحص الصورة...");
    let img;
    try {
      if (isUrl) img = await loadImg(source.url, true);
      else { objUrl = URL.createObjectURL(source); img = await loadImg(objUrl, false); }
    } catch (_) {
      voiceNotice(scope, isUrl ? "الرابط ده مش قابل للفحص، استخدم رابط من Giphy أو ارفع الصورة." : "تعذر فحص الصورة، جرّب صورة تانية.");
      return false;
    }
    let p;
    try { p = await scanImage(img); }
    catch (err) {
      console.warn("فحص الصور مش متاح:", err);
      voiceNotice(scope, "تعذر فحص الصورة دلوقتي، جرّب تاني بعد شوية.");
      return false;
    }
    if (isBadScan(p)) {
      voiceNotice(scope, "🚫 الصورة دي اتمنعت لأنها غير لائقة.");
      autoReport(scope).catch(() => {});
      return false;
    }
    voiceNotice(scope, "");
    return true;
  } finally { if (objUrl) URL.revokeObjectURL(objUrl); }
}
window.__jokerCheckImage = (file, scope) => checkImageAllowed(file, scope || "private");
// إرسال ملصق للعام أو الخاص: نفس فحوصات الصور (كتم + قفل الوسائط + منع الصور المخلة)
window.__jokerSticker = async (dataUrl, blob, scope = "public") => {
  const c = ctx();
  if (!c.currentUser) return "سجّل دخول الأول.";
  if (c.isMutedNow && (await c.isMutedNow(c.currentUser.uid))) return "أنت مكتوم حالياً.";
  const chat = c.currentPrivateChat;
  if (scope === "private") {
    if (!chat || !c.currentPrivateOtherUid) return "افتح المحادثة الأول.";
    // لو الخاص أو الوسائط مقفولين، السبب بيظهر في المحادثة نفسها
    if (!(await (c.canSendPrivateMedia || c.canSendPrivateMessage)(c.currentUser.uid, c.currentPrivateOtherUid))) return "مش مسموح تبعت ملصقات في المحادثة دي دلوقتي.";
  }
  if (!(await checkImageAllowed(blob || { url: dataUrl }, scope))) return "الصورة دي مش مسموحة.";
  // ملصقات الاستوديو تترفع على Cloudinary بدل ما تتخزن في Firebase
  let data = dataUrl;
  if (data.startsWith("data:") && window.__toCloud) {
    data = await window.__toCloud(data);
    if (data.startsWith("https://")) data += "#sk";
  }
  if (scope === "private" && ctx().currentPrivateChat !== chat) return "غيّرت المحادثة قبل ما الملصق يتبعت.";
  await sendMedia(scope, { type: "image", imageData: data, text: "" });
  return "";
};

// تحميل مسبق للنموذج في الخلفية عشان أول فحص يبقى سريع
setTimeout(() => { loadNsfwModel().catch(() => {}); }, 6000);

/* ---------- فلتر الشتائم ---------- */
// قايمة جاهزة (بتتحجب تلقائي). الأدمن يقدر يضيف كلمات من الإعدادات.
const BUILTIN_BAD = [
  "كسمك","كسمين","كسم","كس امك","كس اختك","كسختك","كسامك","كسمه",
  "متناك","متناكه","منيوك","منيوكه","ينيك","نيكك","نيك امك",
  "شرموط","شرموطه","شراميط","عرص","معرص","عرصه","قحبه","قحاب","خول","خولات",
  "زب","زبي","طيز","طيزك","ديوث","ديوس",
  "ابن المتناكه","ابن الشرموطه","ابن الوسخه","ابن القحبه","ابن الكلب","ابن المرا","ابن ستين كلب",
  "يلعن ابوك","يلعن ابو","يلعن امك","يلعن دينك","يلعن دين","دين امك","دين ابوك",
  "يا كلب","يا حمار","يا حيوان","يا غبي","يا وسخ","يا زباله","يا حقير","يا عبيط","يا ابن الكلب",
  "kosomak","ksomak","sharmoot","sharmouta","sharmota","fuck","bitch","pussy","asshole"
];
let extraBadRaw = "";
let badEntries = [];

function normText(s) {
  return String(s || "").toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/(.)\1+/g, "$1")            // حماااار -> حمار (بنفس الطريقة على القايمة)
    .replace(/\s+/g, " ").trim();
}
const WORD_SPLIT = /[^\u0600-\u06FFa-z0-9]+/;
function escRe(x) { return x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function rebuildBadWords() {
  const extra = String(extraBadRaw || "").split(/[\n,،]+/);
  const seen = new Set();
  badEntries = [];
  BUILTIN_BAD.concat(extra).forEach(raw => {
    const w = normText(raw);
    if (!w || w.length < 2 || seen.has(w)) return;
    seen.add(w);
    // الكلمة لازم تكون كاملة: مسموح بس بحرف زيادة في الأول أو ضمير في الآخر
    const body = w.split(WORD_SPLIT).filter(Boolean).map(escRe).join(" ?");
    if (!body) return;
    badEntries.push({ w, re: new RegExp("(?:^| )(?:وال|ال|يا|[وفبل])?" + body + "(?:كم|ها|هم|نا|ني|ين|ات|ك|ي|ه)?(?= |$)") });
  });
}
rebuildBadWords();

function findBadWord(text) {
  if (/هنيكك/.test(String(text))) return "هنيكك";
  const tokens = normText(text).split(WORD_SPLIT).filter(Boolean);
  if (!tokens.length) return null;
  // الحروف المتفرقة (ك س م) بتتجمع عشان محدش يلف على الفلتر
  const words = [];
  let run = "";
  tokens.forEach(tk => {
    if (tk.length === 1) { run += tk; return; }
    if (run) { words.push(run); run = ""; }
    words.push(tk);
  });
  if (run) words.push(run);
  const t = words.join(" ").replace(/(^| )يابن(?= |$)/g, "$1يا ابن");
  const hit = badEntries.find(e => e.re.test(t));
  return hit ? hit.w : null;
}

let wordStrikes = [];   // [{ t, text, word }]
function checkTextAllowed(text, scope) {
  const u = auth.currentUser;
  if (u && isOwner(u.uid)) return true;
  const bad = findBadWord(text);
  if (!bad) return true;
  voiceNotice(scope, "🚫 رسالتك فيها ألفاظ ممنوعة ومش هتتبعت. عدّلها وجرّب تاني.");
  const now = Date.now();
  wordStrikes = wordStrikes.filter(x => now - x.t < 10 * 60 * 1000);
  wordStrikes.push({ t: now, text: String(text || "").trim().slice(0, 90), word: bad });
  if (wordStrikes.length >= 3) {      // 3 محاولات في 10 دقايق = بلاغ آلي للإدارة
    const hits = wordStrikes;
    wordStrikes = [];
    const words = Array.from(new Set(hits.map(x => x.word))).join("، ");
    const said = hits.map(x => "«" + x.text + "»").join(" | ");
    autoReport(
      scope,
      "شتائم متكررة (اتمنعت بالفحص الآلي) — الكلمات اللي اتمسكت: " + words,
      "aljoker_words_rep",
      { messageText: said }
    ).catch(() => {});
  }
  return false;
}
window.__jokerCheckText = (text, scope) => checkTextAllowed(text, scope || "public");

// تحميل الكلمات الإضافية اللي الأدمن ضافها (بعد تسجيل الدخول)
let stopWordsWatch = null;
onAuthStateChanged(auth, user => {
  if (stopWordsWatch) { stopWordsWatch(); stopWordsWatch = null; }
  extraBadRaw = "";
  rebuildBadWords();
  if (!user) return;
  stopWordsWatch = onValue(ref(db, "settings/badWords"), s => {
    extraBadRaw = String(s.val() || "");
    rebuildBadWords();
    const ta = $("badWordsInput");
    if (ta && document.activeElement !== ta) ta.value = extraBadRaw;
  }, () => {});
});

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
  setInterval(probe, 30000);
  paint();
})();

/* ---------- تشغيل ---------- */
buildSettings();
let stopIdeas = null;
onAuthStateChanged(auth, u => {
  if (stopIdeas) { stopIdeas(); stopIdeas = null; }
  suggestionsMap = {};
  renderSuggestions();
  if ($("setSuggestions")) $("setSuggestions").hidden = !u;
  if (!u) return;
  stopIdeas = onValue(query(ref(db, "suggestions"), limitToLast(50)),
    s => { suggestionsMap = s.val() || {}; renderSuggestions(); },
    e => { if ($("suggestionsList")) $("suggestionsList").textContent = "تعذر تحميل الأفكار: " + e.message; });
});
setInterval(() => { syncStaff(false); paintAccount(); }, 1500);

/* ---------- طلب تغيير الاسم ---------- */
window.__jokerAskRename = async (uid, name) => {
  const me = auth.currentUser;
  if (!me) return;
  const msg = prompt("رسالتك لـ " + (name || "العضو") + ":", "من فضلك غيّر اسمك.");
  if (msg === null) return;
  try {
    await set(ref(db, "nameRequests/" + uid), {
      text: msg.trim().slice(0, 200), by: me.uid, old: profiles()[uid]?.name || name || "", at: Date.now()
    });
    logAction("طلب تغيير اسم", name || uid, msg.trim());
    alert("✅ الطلب اتبعت.");
  } catch (err) { alert("❌ تعذر الإرسال: " + err.message); }
};

let renameBox = null, stopRename = null;
function closeRename() { if (renameBox) renameBox.remove(); renameBox = null; }

function showRename(uid, req) {
  closeRename();
  renameBox = el("div");
  renameBox.style.cssText = "position:fixed;inset:0;z-index:100000;background:rgba(5,8,22,.96);display:flex;align-items:center;justify-content:center;padding:20px";
  const card = el("div");
  card.dir = "rtl";
  card.style.cssText = "width:100%;max-width:340px;background:#121a36;color:#fff;border-radius:16px;padding:20px;text-align:center";
  const input = el("input");
  input.maxLength = 20;
  input.placeholder = "الاسم الجديد";
  input.style.cssText = "width:100%;box-sizing:border-box;margin:14px 0 8px;padding:12px;border-radius:10px;border:1px solid #3a4676;background:#0b1028;color:#fff;font-size:16px";
  const note = el("div");
  note.style.cssText = "color:#ff8a8a;min-height:22px;font-size:14px";
  const save = mkBtn("حفظ الاسم", "", async () => {
    const picked = input.value.trim().replace(/\s+/g, " ");
    const say = t => { note.textContent = t; };
    if (!/\p{L}/u.test(picked)) return say("اكتب اسم فيه حروف.");
    if (/[اأإ]دمن|admin|joker|الجوكر|عبيط/i.test(picked)) return say("الاسم ده غير مسموح.");
    if (norm(picked) === norm(req.old)) return say("لازم اسم مختلف عن القديم.");
    if (Object.entries(profiles()).some(([id, d]) => id !== uid && d && norm(d.name) === norm(picked))) return say("الاسم مستخدم.");
    save.disabled = true;
    try {
      const ban = await get(ref(db, "nameBans/" + keyOf(picked)));
      if (ban.exists() && activeBan(ban.val())) { save.disabled = false; return say("الاسم ده محظور."); }
      await update(ref(db), { ["publicProfiles/" + uid + "/name"]: picked, ["nameRequests/" + uid]: null });
      alert("✅ اسمك بقى: " + picked + "\nمهم: تسجيل الدخول لسه بالاسم القديم (" + req.old + ") ونفس كلمة السر.");
      location.reload();
    } catch (err) { save.disabled = false; say("تعذر الحفظ: " + err.message); }
  });
  save.style.width = "100%";
  card.append(el("h3", "", "لازم تغيّر اسمك"), el("p", "", req.text || ""), input, note, save);
  renameBox.appendChild(card);
  document.body.appendChild(renameBox);
}

onAuthStateChanged(auth, user => {
  if (stopRename) stopRename();
  stopRename = null;
  closeRename();
  if (!user) return;
  stopRename = onValue(ref(db, "nameRequests/" + user.uid), s => {
    if (s.exists()) showRename(user.uid, s.val()); else closeRename();
  }, () => {});
});

/* ---------- استكمال السن والنوع ---------- */
let infoBox = null, stopInfo = null;
function closeInfo() { if (infoBox) infoBox.remove(); infoBox = null; }

function showInfo(uid, data) {
  if (infoBox) return;
  infoBox = el("div");
  infoBox.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(5,8,22,.96);display:flex;align-items:center;justify-content:center;padding:20px";
  const card = el("div");
  card.dir = "rtl";
  card.style.cssText = "width:100%;max-width:340px;background:#121a36;color:#fff;border-radius:16px;padding:20px;text-align:center";
  const css = "width:100%;box-sizing:border-box;margin:8px 0;padding:12px;border-radius:10px;border:1px solid #3a4676;background:#0b1028;color:#fff;font-size:16px";
  const age = el("input");
  age.type = "number";
  age.placeholder = "السن";
  age.value = data.age || "";
  age.style.cssText = css;
  const gender = el("select");
  gender.style.cssText = css;
  [["", "النوع"], ["male", "👦 ولد"], ["female", "👧 بنت"]].forEach(([v, t]) => {
    const o = el("option", "", t);
    o.value = v;
    gender.appendChild(o);
  });
  gender.value = ["male", "female"].includes(data.gender) ? data.gender : "";
  const note = el("div");
  note.style.cssText = "color:#ff8a8a;min-height:22px;font-size:14px";
  const save = mkBtn("حفظ", "", async () => {
    const a = Number(age.value);
    if (!Number.isInteger(a) || a < 1 || a > 120) { note.textContent = "اكتب سنك بشكل صحيح."; return; }
    if (!gender.value) { note.textContent = "اختار ولد أو بنت."; return; }
    save.disabled = true;
    try {
      await update(ref(db), {
        ["publicProfiles/" + uid + "/age"]: a,
        ["publicProfiles/" + uid + "/gender"]: gender.value,
        ["privateUsers/" + uid + "/age"]: a,
        ["privateUsers/" + uid + "/gender"]: gender.value
      });
    } catch (err) { save.disabled = false; note.textContent = "تعذر الحفظ: " + err.message; }
  });
  save.style.width = "100%";
  card.append(el("h3", "", "كمّل بياناتك"), age, gender, note, save);
  infoBox.appendChild(card);
  document.body.appendChild(infoBox);
}

onAuthStateChanged(auth, user => {
  if (stopInfo) stopInfo();
  stopInfo = null;
  closeInfo();
  if (!user) return;
  stopInfo = onValue(ref(db, "publicProfiles/" + user.uid), s => {
    const d = s.val();
    if (d && d.name && (!d.age || !["male", "female"].includes(d.gender))) showInfo(user.uid, d);
    else closeInfo();
  }, () => {});
});

/* ---------- احتفال رأس السنة (شغال على طول وبيقف لوحده يوم ٣ يناير) ---------- */
(() => {
  const stopAt = new Date(2027, 0, 3).getTime(), midnight = new Date(2027, 0, 1).getTime();
  if (Date.now() >= stopAt) return;

  const banner = document.createElement("div");
  banner.style.cssText = "position:fixed;top:calc(env(safe-area-inset-top,0px) + 6px);left:50%;transform:translateX(-50%);z-index:99990;white-space:nowrap;direction:rtl;padding:8px 18px;border-radius:30px;background:linear-gradient(90deg,#ff4d8d,#8b5cff,#1fb6ff);color:#fff;font-weight:bold;font-size:14px;opacity:.9;pointer-events:none;box-shadow:0 0 22px #ff4dd2";
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:99989;pointer-events:none";
  const resize = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
  resize();
  addEventListener("resize", resize);
  document.body.append(canvas, banner);

  const g = canvas.getContext("2d");
  const rnd = (a, b) => a + Math.random() * (b - a);
  const color = () => "hsl(" + Math.floor(Math.random() * 360) + ",100%,62%)";
  const confetti = Array.from({ length: 45 }, () => ({ x: Math.random(), y: Math.random(), v: rnd(0.001, 0.003), s: rnd(4, 9), c: color() }));
  const balloons = Array.from({ length: 6 }, (_, i) => ({ x: (i + 0.5) / 6, y: rnd(0, 1.3), v: rnd(0.0008, 0.0016), e: ["🎈", "🎉", "✨", "🎈", "🎊", "⭐"][i] }));
  let parts = [], last = 0, big = 0, wasBefore = Date.now() < midnight;

  function burst() {
    const x = rnd(0.1, 0.9) * canvas.width, y = rnd(0.1, 0.6) * canvas.height, c = color();
    for (let i = 0; i < 70; i++) {
      const a = Math.PI * 2 * i / 70, v = i % 2 ? rnd(3.5, 6) : rnd(1.5, 3);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 70, c });
    }
  }

  function text() {
    const left = midnight - Date.now();
    if (left <= 0) return "🎆 كل سنة وأنتم طيبين — 2027 🎆";
    const two = n => String(n).padStart(2, "0");
    return "⏳ باقي على 2027: " + two(Math.floor(left / 3600000)) + ":" + two(Math.floor(left / 60000) % 60) + ":" + two(Math.floor(left / 1000) % 60);
  }

  function frame(now) {
    if (Date.now() >= stopAt) { canvas.remove(); banner.remove(); return; }
    const t = text();
    if (banner.textContent !== t) banner.textContent = t;
    // جوه المحادثة: نخفي الشريط ونهدّي الفرقعات عشان الاسم والرسايل يبانوا
    const inChat = ["privateChatPage", "publicPage"].some(id => {
      const p = document.getElementById(id);
      return p && p.offsetHeight > 0;
    });
    banner.style.display = inChat ? "none" : "";
    canvas.style.opacity = inChat ? "0.25" : "1";
    if (wasBefore && Date.now() >= midnight) { wasBefore = false; big = now + 30000; }
    const gap = now < big ? 180 : 700;
    if (now - last > gap && parts.length < 700) { burst(); if (Math.random() < 0.5) burst(); last = now; }

    g.clearRect(0, 0, canvas.width, canvas.height);
    parts = parts.filter(p => p.life-- > 0);
    parts.forEach(p => {
      p.x += p.vx; p.y += p.vy; p.vx *= 0.98; p.vy = p.vy * 0.98 + 0.05;
      g.globalAlpha = p.life / 70;
      g.strokeStyle = p.c; g.lineWidth = 3;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 3, p.y - p.vy * 3); g.stroke();
    });
    g.globalAlpha = 0.8;
    confetti.forEach(q => {
      q.y = (q.y + q.v) % 1;
      g.fillStyle = q.c;
      g.fillRect(q.x * canvas.width + Math.sin(now / 500 + q.s) * 12, q.y * canvas.height, q.s, q.s / 2);
    });
    g.globalAlpha = 0.85;
    g.font = "30px sans-serif";
    balloons.forEach(b => {
      b.y -= b.v;
      if (b.y < -0.1) b.y = 1.1;
      g.fillText(b.e, b.x * canvas.width - 15 + Math.sin(now / 900 + b.x * 9) * 14, b.y * canvas.height);
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

/* ---------- اسم المرسل ظاهر على كل رسالة ---------- */
(() => {
  const st = document.createElement("style");
  // عنصر خاص بينا عشان أي تنسيق قديم مخفي الاسم مايأثرش عليه
  st.textContent = "#privateChatPage .message-row .message>.jname{display:block!important;visibility:visible!important;opacity:1!important;font-size:13px!important;font-weight:bold!important;line-height:1.6!important;color:#ff6fae!important;text-align:start!important;width:auto!important;height:auto!important}#privateChatPage .message-row .message>strong{display:none!important}";
  document.head.appendChild(st);

  function addNames() {
    const c = window.__jokerCtx ? window.__jokerCtx() : {};
    document.querySelectorAll("#privateChatPage .message-row .message").forEach(bubble => {
      if (bubble.querySelector(":scope>.jname")) return;
      const uid = bubble.parentElement.getAttribute("data-uid");
      const old = bubble.querySelector(":scope>strong");
      const name = (old && old.textContent.trim()) ||
        (c.currentUser && uid === c.currentUser.uid ? c.currentName : "") ||
        (c.latestUsersMap && c.latestUsersMap[uid] && c.latestUsersMap[uid].name) || "عضو";
      const tag = document.createElement("div");
      tag.className = "jname";
      tag.textContent = name;
      bubble.prepend(tag);
    });
  }
  let waiting = false;
  new MutationObserver(() => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; addNames(); });
  }).observe(document.body, { childList: true, subtree: true });
  addNames();
})();

/* ---------- شكل الغرفة العامة ---------- */
(() => {
  const P = "#publicPage", R = P + ' .message-row:not([style*="display: none"])';
  const st = document.createElement("style");
  st.textContent = `
${P}, ${P} #messages{background:#081022!important}
${R}{display:flex!important;flex-direction:row!important;direction:ltr!important;align-items:flex-start!important;gap:8px!important;margin:10px 0!important;width:100%!important}
${R}.sent{justify-content:flex-end!important}
${R}.received{justify-content:flex-start!important}
${P} .message-row .message{direction:rtl!important;text-align:right!important;background:#1c283d!important;border:0!important;border-radius:18px!important;padding:9px 13px!important;max-width:80%!important;min-width:140px;margin:0!important;color:#fff!important;box-shadow:none!important}
${P} .message-row .message>strong{display:none!important}
${P} .pj-av{width:40px;height:40px;border-radius:50%;object-fit:cover;flex:0 0 40px;background:#1d3566;color:#6fb1ff;display:flex;align-items:center;justify-content:center;font-size:22px}
${P} .pj-head{display:flex;gap:6px;align-items:center;font-weight:bold;font-size:15px;margin-bottom:3px}
${P} .pj-badge{font-size:11px;background:#5b5ff0;color:#fff;border-radius:20px;padding:1px 9px}
${P} .quoted-reply-box{background:#17233a!important;border:0!important;border-inline-start:3px solid #5aa2ff!important;border-radius:10px!important}
${P} .quoted-reply-sender{color:#7db7ff!important}
${P} #messageInput{background:#1c283d!important;border:0!important;border-radius:30px!important;color:#fff!important}
`;
  document.head.appendChild(st);

  const flag = cc => /^[a-z]{2}$/i.test(cc || "") ? String.fromCodePoint(...[...cc.toUpperCase()].map(ch => 127397 + ch.charCodeAt(0))) : "";

  function paint() {
    const c = window.__jokerCtx ? window.__jokerCtx() : {};
    document.querySelectorAll("#publicPage .message-row").forEach(row => {
      const bubble = row.querySelector(":scope>.message");
      const uid = row.getAttribute("data-uid");
      const u = c.latestUsersMap && c.latestUsersMap[uid];
      if (!bubble) return;
      // السطر القديم بكل زخارفه يتخفي مباشرة عشان الاسم مايتكررش
      bubble.querySelectorAll("strong").forEach(n => n.style.setProperty("display", "none", "important"));
      bubble.style.setProperty("background", "#1c283d", "important");
      bubble.style.setProperty("border", "0", "important");
      if (row.dataset.pj === "full") return;
      row.querySelectorAll(".pj-av,.pj-head").forEach(n => n.remove());
      const old = bubble.querySelector(":scope>strong");
      const head = document.createElement("div");
      head.className = "pj-head";
      const name = document.createElement("span");
      name.textContent = (u && u.name) || (old && old.textContent.trim()) || "عضو";
      name.style.color = u && u.gender === "female" ? "#ff9aab" : "#8cc4ff";
      head.append(name, document.createTextNode(flag(u && u.country)));
      const owner = c.ownerUids && c.ownerUids.includes(uid);
      if (owner || (c.moderatorsMap && c.moderatorsMap[uid])) {
        const badge = document.createElement("span");
        badge.className = "pj-badge";
        badge.textContent = owner ? "👑 أدمن" : "🛡️ مشرف";
        head.appendChild(badge);
      }
      bubble.prepend(head);
      if (row.classList.contains("received")) {
        const av = document.createElement(u && u.photo ? "img" : "div");
        av.className = "pj-av";
        if (u && u.photo) av.src = u.photo;
        else av.textContent = u && u.gender === "female" ? "♀" : "♂";
        row.prepend(av);
      }
      row.dataset.pj = u ? "full" : "partial";
    });
  }
  let waiting = false;
  new MutationObserver(muts => {
    // نتجاهل التغييرات اللي إحنا عملناها
    if (waiting || muts.every(m => [...m.addedNodes].every(n => n.classList && (n.classList.contains("pj-av") || n.classList.contains("pj-head"))))) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; paint(); });
  }).observe(document.body, { childList: true, subtree: true });
  paint();
})();

/* ---------- منع الزووم وقت الكتابة ---------- */
(() => {
  let meta = document.querySelector('meta[name="viewport"]');
  if (!meta) { meta = document.createElement("meta"); meta.name = "viewport"; document.head.appendChild(meta); }
  meta.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
  const st = document.createElement("style");
  st.textContent = "input,textarea,select{font-size:16px!important}html,body{max-width:100%;overflow-x:hidden;-webkit-text-size-adjust:100%}";
  document.head.appendChild(st);
})();

/* ---------- مسابقة العام ---------- */
(() => {
  const now = () => Date.now() + offset;
  let offset = 0, quiz = null, me = null, card = null, unsub = null, running = false, stopped = false;
  const ctx = () => window.__jokerCtx ? window.__jokerCtx() : {};
  const isHost = () => !!(me && ctx().ownerUids && ctx().ownerUids.includes(me.uid));
  const clean = t => String(t || "").trim().toLowerCase()
    .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/[\u064B-\u0652ـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/(^|\s)ال/g, "$1").replace(/\s+/g, " ");
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const put = data => set(ref(db, "quiz"), data);

  async function waitUntil(time, check) {
    while (now() < time && !stopped) {
      if (check && await check()) return;
      await wait(700);
    }
  }

  async function host() {
    if (running) return;
    running = true; stopped = false;
    try {
      const { QUESTIONS } = await import("./questions.js?v=1");
      const list = [...QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 10);
      const scores = {};
      let until = now() + 60000;
      await put({ state: "lobby", until });
      await waitUntil(until);
      for (let i = 0; i < list.length && !stopped; i++) {
        const [text, answer] = list[i], qid = "q" + Date.now();
        await remove(ref(db, "quizAnswers"));
        until = now() + 30000;
        await put({ state: "q", qid, n: i + 1, total: list.length, text, until });
        let winner = null;
        await waitUntil(until, async () => {
          const all = (await get(ref(db, "quizAnswers/" + qid))).val() || {};
          const right = Object.entries(all).filter(([, a]) => clean(a.text) === clean(answer)).sort((a, b) => a[1].at - b[1].at);
          if (right.length) winner = right[0];
          return !!winner;
        });
        if (stopped) break;
        if (winner) {
          const [id, a] = winner;
          scores[id] = { name: a.name, n: (scores[id]?.n || 0) + 1 };
        }
        until = now() + 6000;
        await put({ state: "reveal", until, text: (winner ? "🎉 " + winner[1].name + " جاوب صح" : "⏰ محدش جاوب") + " — الإجابة: " + answer });
        await waitUntil(until);
      }
      if (!stopped) {
        const top = Object.entries(scores).sort((a, b) => b[1].n - a[1].n).slice(0, 3);
        const prizes = [50, 30, 20];
        for (let i = 0; i < top.length; i++)
          await set(ref(db, "wallet/" + top[i][0] + "/points"), { ".sv": { increment: prizes[i] } });
        await put({ state: "end", until: now() + 60000, text: top.length
          ? top.map(([, s], i) => ["🥇", "🥈", "🥉"][i] + " " + s.name + " (" + s.n + ") +" + prizes[i]).join("\n")
          : "محدش كسب المرة دي" });
      }
    } catch (err) { alert("المسابقة وقفت: " + err.message); }
    running = false;
  }

  function build() {
    const page = document.getElementById("publicPage"), msgs = document.getElementById("messages");
    if (!page || !msgs || !msgs.parentElement) return false;
    card = el("div");
    card.dir = "rtl";
    card.style.cssText = "flex-shrink:0;margin:6px;padding:10px 12px;border-radius:16px;background:linear-gradient(120deg,#8b1e55,#1e3a8a);color:#fff;text-align:center";
    card.innerHTML = '<div style="font-weight:bold"></div><div style="white-space:pre-line;margin:6px 0"></div><div style="display:flex;gap:6px"><input maxlength="60" placeholder="اكتب إجابتك" style="flex:1;min-width:0;padding:9px;border:0;border-radius:10px;background:#fff;color:#000"><button type="button" style="border:0;border-radius:10px;padding:9px 16px;background:#fbbf24;color:#000;font-weight:bold">جاوب</button></div><button type="button" style="margin-top:6px;border:0;border-radius:10px;padding:7px 16px;background:#fff;color:#000"></button>';
    const [, , row, hostBtn] = card.children, [input, send] = row.children;
    const answer = async () => {
      const text = input.value.trim();
      if (!text || !quiz || quiz.state !== "q" || !me) return;
      input.value = "";
      try {
        await set(ref(db, "quizAnswers/" + quiz.qid + "/" + me.uid), { name: (ctx().currentName || "عضو").slice(0, 60), text, at: { ".sv": "timestamp" } });
      } catch (err) { alert("الإجابة ماوصلتش: " + err.message); }
    };
    send.onclick = answer;
    input.onkeydown = e => { if (e.key === "Enter") answer(); };
    hostBtn.onclick = async () => {
      if (running) { stopped = true; await put({ state: "off" }); }
      else host();
    };
    msgs.parentElement.insertBefore(card, msgs);
    return true;
  }

  function draw() {
    if (!me || (!card || !card.isConnected) && !build()) return;
    const [title, body, row, hostBtn] = card.children;
    const left = quiz ? Math.ceil((quiz.until - now()) / 1000) : 0;
    const live = !!quiz && quiz.state !== "off" && left > -5;
    card.style.display = live || isHost() ? "" : "none";
    title.textContent = !live ? "🏆 مسابقة الأسئلة"
      : quiz.state === "lobby" ? "🏆 المسابقة هتبدأ بعد " + Math.max(left, 0) + " ثانية"
      : quiz.state === "q" ? "❓ سؤال " + quiz.n + "/" + quiz.total + " — ⏳ " + Math.max(left, 0)
      : quiz.state === "end" ? "🏁 النتيجة" : "✅";
    body.textContent = !live ? "" : quiz.state === "lobby" ? "10 أسئلة، وأسرع إجابة صح تاخد نقطة. الجوايز 50 و30 و20 نقطة." : quiz.text || "";
    row.style.display = live && quiz.state === "q" ? "flex" : "none";
    hostBtn.style.display = isHost() ? "" : "none";
    hostBtn.textContent = running ? "⛔ إيقاف المسابقة" : "▶️ ابدأ المسابقة";
  }

  onAuthStateChanged(auth, user => {
    me = user;
    if (unsub) unsub.forEach(f => f());
    unsub = null;
    if (!user) { stopped = true; if (card) card.style.display = "none"; return; }
    unsub = [
      onValue(ref(db, ".info/serverTimeOffset"), s => { offset = s.val() || 0; }),
      onValue(ref(db, "quiz"), s => { quiz = s.val(); draw(); }, () => {})
    ];
  });
  setInterval(draw, 1000);
})();
