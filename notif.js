import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { equalTo } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";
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

const $ = id => document.getElementById(id);
const el = (t, x, css) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (css) e.style.cssText = css; return e; };
let me = null, offs = [], store = { list: [], last: {}, unread: 0 };
const save = () => { try { localStorage.setItem("notif:" + me, JSON.stringify(store)); } catch (_) {} };

let info = {}, isMod = false, isPub = false;
function bell() {
  const page = $("settingsPage"); let c = $("xMeCard");
  if (!me) { c?.remove(); $("notifSheet")?.remove(); return; }
  if (!page) return;
  if (!c) { c = el("div"); c.className = "set-card"; c.id = "xMeCard"; page.insertBefore(c, $("setAccount")); }
  const role = isMod ? "🛡 مشرف" : isPub ? "🛡 مشرف العام" : "";
  const key = JSON.stringify([info.name, info.age, (info.photo || "").length, role, store.unread]);
  if (c.dataset.k === key) return;
  c.dataset.k = key; c.innerHTML = "";
  const row = el("div", null, "display:flex;align-items:center;gap:10px");
  const pic = el(info.photo ? "img" : "span", info.photo ? null : "👤", "width:56px;height:56px;border-radius:50%;object-fit:cover;font-size:30px;text-align:center;line-height:56px");
  if (info.photo) pic.src = info.photo;
  const txt = el("div", null, "flex:1;min-width:0");
  txt.append(el("strong", info.name || "عضو", "display:block;font-size:17px"), el("small", info.age ? info.age + " سنة" : ""));
  const bt = (t, fn) => { const x = el("button", t, "background:#a8175a;color:#fff;border:0;border-radius:999px;padding:9px 13px;font:inherit"); x.type = "button"; x.onclick = fn; return x; };
  row.append(pic, txt); c.appendChild(row);
  if (role) {
    const line = el("div", null, "display:flex;justify-content:space-between;align-items:center;margin-top:10px");
    line.append(el("strong", role), bt("📒 السجل", myLog)); c.appendChild(line);
  }
}
function topBell() {
  let b = $("notifBell"); const tabs = $("xSetTabs");
  if (!me || !tabs) { b?.remove(); return; }
  if (!b) { b = el("button"); b.id = "notifBell"; b.type = "button"; b.onclick = open; tabs.appendChild(b); }
  const t = store.unread ? "🔔 " + store.unread : "🔔";
  if (b.textContent !== t) b.textContent = t;
}
setInterval(() => { bell(); topBell(); }, 1000);

function sheet(title) {
  $("notifSheet")?.remove();
  const s = el("div", null, "position:fixed;inset:0;z-index:9500;background:#05060d;color:#fff;direction:rtl;overflow-y:auto;padding:calc(12px + env(safe-area-inset-top,0px)) 12px 12px");
  s.id = "notifSheet";
  const close = el("button", "✕ قفل", "background:#a8175a;color:#fff;border:0;border-radius:10px;padding:8px 14px;font:inherit");
  close.type = "button"; close.onclick = () => s.remove();
  s.append(el("h3", title), close); document.body.appendChild(s); return s;
}
const line = (s, text, time) => {
  const row = el("div", null, "border:1px solid #3a1c2a;border-radius:14px;padding:10px;margin:8px 0");
  row.append(el("div", text), el("small", new Date(time).toLocaleString("ar-EG"), "opacity:.6")); s.appendChild(row);
};
async function myLog() {
  const s = sheet("📒 سجلي");
  try {
    const data = (await get(query(ref(db, "modLog"), orderByChild("by"), equalTo(me)))).val() || {};
    const rows = Object.values(data).filter(r => r.v === 2).sort((a, b) => b.time - a.time).slice(0, 100);
    if (!rows.length) s.appendChild(el("p", "مفيش إجراءات مسجلة لسه."));
    rows.forEach(r => line(s, r.action + (r.target ? " — " + r.target : ""), r.time));
  } catch (e) { s.appendChild(el("p", "تعذر تحميل السجل: " + e.message)); }
}

function open() {
  const s = sheet("🔔 الإشعارات");
  if (!store.list.length) s.appendChild(el("p", "مفيش إشعارات لسه."));
  store.list.forEach(n => line(s, n.text, n.time));
  store.unread = 0; save(); bell();
}

function notify(text) {
  store.list.unshift({ text, time: Date.now() });
  store.list = store.list.slice(0, 50); store.unread++; save(); bell();
}

// يقارن القيمة الجديدة بآخر قيمة شافها العضو (حتى لو كان قافل الموقع)
function watch(path, key, fn) {
  offs.push(onValue(ref(db, path), snap => {
    const val = snap.val(), had = key in store.last, old = store.last[key];
    if (had && JSON.stringify(old) !== JSON.stringify(val)) fn(val, old);
    store.last[key] = val; save();
  }, () => {}));
}

onAuthStateChanged(auth, u => {
  offs.forEach(f => f()); offs = [];
  me = u && u.uid; bell();
  if (!me) return;
  try { store = JSON.parse(localStorage.getItem("notif:" + me)) || { list: [], last: {}, unread: 0 }; }
  catch (_) { store = { list: [], last: {}, unread: 0 }; }
  bell(); isMod = isPub = false; info = {};
  offs.push(onValue(ref(db, "publicProfiles/" + me), x => { info = x.val() || {}; bell(); }, () => {}));
  offs.push(onValue(ref(db, "moderators/" + me), x => { isMod = x.val() === true; bell(); }, () => {}));
  offs.push(onValue(ref(db, "publicMods/" + me), x => { isPub = !!x.val(); bell(); }, () => {}));
  watch(`wallet/${me}/points`, "points", (v, old) => {
    const d = Number(v || 0) - Number(old || 0);
    if (d >= 2) notify(`💰 تم إضافة ${d} نقطة في حسابك من الإدارة.`);
    else if (d < -1) notify(`🧾 اتخصم ${-d} نقطة من حسابك.`);
  });
  watch("warnings/" + me, "warn", v => { if (v) notify("⚠️ جالك تحذير من الإدارة."); });
  watch("mutes/" + me, "mute", v => notify(Number(v || 0) > Date.now() ? "🔇 اتكتمت مؤقتاً في الشات." : "🔊 الكتم اتشال."));
  watch("publicBans/" + me, "pban", v => notify(!v ? "✅ العقوبة في العام اتشالت." : v.kind === "mute" ? "🔇 اتكتمت في العام." : v.kind === "kick" ? "👢 اتطردت من العام مؤقتاً." : "🚫 اتحظرت من العام."));
  watch("moderators/" + me, "mod", v => notify(v === true ? "🛡 بقيت مشرف في الشات." : "إشرافك في الشات اتشال."));
  watch("publicMods/" + me, "pmod", v => notify(v ? "⭐ بقيت مشرف للعام." : "إشرافك في العام اتشال."));
  watch("publicCtl/rename/" + me, "rename", v => { if (v) notify("✏️ الإدارة طالبة منك تغير اسمك."); });
  watch("publicCtl/star/uid", "star", v => { if (v === me) notify("👑 إنت نجم الأسبوع! مبروك."); });
  // لما صاحب غرفة يضيفك
  offs.push(onValue(ref(db, "uRooms"), async snap => {
    const rooms = snap.val() || {}, joined = [];
    for (const [id, r] of Object.entries(rooms))
      if (r.owner !== me && (await get(ref(db, `uRoomMembers/${id}/${me}`))).exists()) joined.push(id);
    if (store.last.rooms) joined.filter(id => !store.last.rooms.includes(id)).forEach(id => notify(`🚪 إنت دلوقتي عضو في غرفة «${rooms[id].name}».`));
    store.last.rooms = joined; save();
  }, () => {}));
});
