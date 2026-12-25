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

const ADMIN = "lvaVSWtvi7Sde1zunqIEoKgo0s52", FOREVER = 4102444800000;
const $ = id => document.getElementById(id);
const el = (t, x, css) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (css) e.style.cssText = css; return e; };
const btn = (x, fn) => { const b = el("button", x, "background:#334155;color:#fff;border:0;border-radius:10px;padding:7px 10px;margin:3px;font:inherit"); b.type = "button"; b.onclick = () => Promise.resolve(fn()).catch(e => alert("❌ " + e.message)); return b; };
const week = () => Math.floor((Date.now() / 86400000 + 6) / 7);
const clean = t => String(t || "").replace(/[\u064B-\u0652]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
let pubMods = {}, myName = "عضو", leader = null;
let me = null, isMod = false, ctl = {}, ban = null, bans = {}, offs = [], timer;

async function punish(uid, name, kind) {
  let until = FOREVER;
  if (kind !== "ban") {
    const m = parseInt(prompt(`${kind === "mute" ? "كتم" : "طرد"} ${name} كام دقيقة؟`, "10"), 10);
    if (!m || m < 1) return;
    until = Date.now() + m * 60000;
  } else if (!confirm("حظر " + name + " من العام نهائياً؟")) return;
  await set(ref(db, "publicBans/" + uid), { name, kind, until });
  alert("✅ تم.");
}

window.__pubItems = d => {
  if (!d.uid || d.uid === ADMIN || d.uid === me || !(me === ADMIN || pubMods[me])) return [];
  if (me !== ADMIN && pubMods[d.uid]) return [];
  const n = d.name || "عضو";
  const items = [["🔇 كتم من العام", () => punish(d.uid, n, "mute")], ["👢 طرد من العام", () => punish(d.uid, n, "kick")]];
  if (me === ADMIN) items.push(["🚫 حظر من العام", () => punish(d.uid, n, "ban"), "danger"],
    pubMods[d.uid] ? ["➖ شيل إشراف العام", () => remove(ref(db, "publicMods/" + d.uid))]
      : ["⭐ خليه مشرف للعام", () => set(ref(db, "publicMods/" + d.uid), n)]);
  return items;
};

async function quiz() {
  if (ctl.quiz) { localStorage.removeItem("pubAnswer"); return remove(ref(db, "publicCtl/quiz")); }
  const q = prompt("اكتب السؤال:"); if (!q) return;
  const a = prompt("الإجابة الصحيحة (مش هتظهر لحد):"); if (!a) return;
  const p = parseInt(prompt("الجايزة كام نقطة؟", "10"), 10); if (!p || p < 1) return;
  localStorage.setItem("pubAnswer", clean(a));
  await set(ref(db, "publicCtl/quiz"), { q: q.slice(0, 200), points: p });
}

const addPoints = (uid, n) => update(ref(db, "wallet/" + uid), { points: increment(n) });

async function onMessage(m) {
  if (m.uid === me) {
    const r = ref(db, `publicWeek/${week()}/${me}`);
    const old = (await get(r)).val();
    await set(r, { name: myName, n: (old ? old.n : 0) + 1, at: serverTimestamp() }).catch(() => {});
  }
  const answer = localStorage.getItem("pubAnswer"), qz = ctl.quiz;
  if (me === ADMIN && qz && answer && m.uid !== ADMIN && clean(m.text) === answer) {
    localStorage.removeItem("pubAnswer");
    await addPoints(m.uid, qz.points);
    await remove(ref(db, "publicCtl/quiz"));
    await push(ref(db, "messages"), { uid: me, name: myName, type: "text", time: Date.now(),
      text: `🎉 ${m.name} جاوب صح وكسب ${qz.points} نقطة!` });
  }
}

const top = async (w, n) => Object.entries((await get(query(ref(db, "publicWeek/" + w), orderByChild("n"), limitToLast(n)))).val() || {}).sort((a, b) => b[1].n - a[1].n);
const rank = n => n >= 300 ? "💎 أسطورة العام" : n >= 150 ? "🔥 نشيط جداً" : n >= 50 ? "⭐ متفاعل" : "💬 عضو";

async function board() {
  const list = await top(week(), 10);
  alert("🏆 ترتيب الأسبوع\n" + (list.map(([, v], i) => `${i + 1}. ${v.name} (${v.n}) ${rank(v.n)}`).join("\n") || "لسه مفيش."));
}

async function prizes() {
  const w = week() - 1;
  if (ctl.paid === w) return alert("جوايز الأسبوع اللي فات اتوزعت.");
  const list = (await top(w, 200)).filter(([u]) => u !== ADMIN);
  if (!list.length) return alert("مفيش مشاركات في الأسبوع اللي فات.");
  if (!confirm(`توزّع الجوايز؟ النجم: ${list[0][1].name}`)) return;
  await set(ref(db, "publicCtl/paid"), w);
  for (let i = 0; i < list.length; i++) {
    const p = ([100, 60, 30][i] || 0) + Math.floor(list[i][1].n / 10);
    if (p) await addPoints(list[i][0], p);
  }
  await set(ref(db, "publicCtl/star"), { uid: list[0][0], name: list[0][1].name });
  alert("✅ الجوايز اتوزعت.");
}

function badges() {
  let st = $("pubBadges");
  if (!st) { st = el("style"); st.id = "pubBadges"; document.head.appendChild(st); }
  const tag = (uid, text) => uid ? `#messages .message-row[data-uid="${CSS.escape(uid)}"] .message>strong::after{content:" ${text}";color:#fbbf24}` : "";
  st.textContent = tag(leader && leader[0], "🔥 الأكثر كلاماً") + tag(ctl.star && ctl.star.uid, "👑 نجم الأسبوع");
}

function panel() {
  const box = el("div", null, "margin:6px 0");
  [["open", "🔓 مفتوح"], ["staff", "🛡 مشرفين بس"], ["closed", "🔒 مقفول"]].forEach(([k, v]) =>
    box.appendChild(btn((ctl.mode || "open") === k ? "✅ " + v : v, () => set(ref(db, "publicCtl/mode"), k))));
  box.appendChild(btn(ctl.noDm ? "✅ الخاص من العام ممنوع" : "منع الخاص من العام", () => set(ref(db, "publicCtl/noDm"), !ctl.noDm)));
  box.appendChild(btn("📌 موضوع اليوم", () => {
    const t = prompt("اكتب موضوع أو سؤال اليوم (فاضي = مسح):", ctl.topic || "");
    if (t !== null) return set(ref(db, "publicCtl/topic"), t.trim().slice(0, 200));
  }));
  box.appendChild(btn(ctl.quiz ? "⏹ وقف المسابقة" : "❓ مسابقة", quiz));
  box.appendChild(btn("🎁 وزّع جوايز الأسبوع اللي فات", prizes));
  Object.entries(bans).filter(([, b]) => b.until > Date.now()).forEach(([u, b]) =>
    box.appendChild(btn(`↩ فك ${b.kind === "mute" ? "كتم" : b.kind === "kick" ? "طرد" : "حظر"} ${b.name}`, () => remove(ref(db, "publicBans/" + u)))));
  return box;
}

function render() {
  clearTimeout(timer);
  window.__noDm = me !== ADMIN && !isMod && !pubMods[me] && !!ctl.noDm;
  badges();
  const page = $("publicPage"), msgs = $("messages"), input = $("messageInput");
  if (!page || !msgs || !input) { timer = setTimeout(render, 500); return; }
  let bar = $("pubCtl");
  if (!bar) { bar = el("div"); bar.id = "pubCtl"; bar.style.textAlign = "center"; page.prepend(bar); }
  bar.innerHTML = "";
  if (!me) return;
  const left = ban && ban.until > Date.now() ? ban : null;
  const mode = ctl.mode || "open";
  let note = "", hideMsgs = false, hideInput = false;
  if (me !== ADMIN) {
    if (left && left.kind !== "mute") { note = left.kind === "ban" ? "🚫 إنت محظور من العام." : "👢 اتطردت من العام مؤقتاً."; hideMsgs = hideInput = true; }
    else if (mode === "closed") { note = "🔒 العام مقفول دلوقتي."; hideMsgs = hideInput = true; }
    else if (left) { note = "🔇 إنت مكتوم في العام."; hideInput = true; }
    else if (mode === "staff" && !isMod && !pubMods[me]) { note = "🛡 الكتابة للمشرفين بس دلوقتي."; hideInput = true; }
  }
  if (ctl.topic && !hideMsgs) bar.appendChild(el("div", "📌 " + ctl.topic, "background:#1e3a8a;color:#fff;border-radius:12px;padding:8px;margin:4px"));
  if (!hideMsgs) {
    if (ctl.quiz) bar.appendChild(el("div", `❓ ${ctl.quiz.q} (${ctl.quiz.points} نقطة)`, "background:#854d0e;color:#fff;border-radius:12px;padding:8px;margin:4px"));
    if (ctl.star) bar.appendChild(el("div", "👑 نجم الأسبوع: " + ctl.star.name, "color:#fbbf24"));
    bar.appendChild(btn("🏆 ترتيب الأسبوع", board));
  }
  if (note) bar.appendChild(el("p", note, "color:#fbbf24"));
  if (me === ADMIN) bar.appendChild(panel());
  msgs.style.display = hideMsgs ? "none" : "";
  input.parentElement.style.display = hideInput ? "none" : "";
  if (left && left.until < FOREVER) timer = setTimeout(render, left.until - Date.now() + 500);
}

onAuthStateChanged(auth, u => {
  offs.forEach(f => f()); offs = [];
  me = u && u.uid; isMod = false; ctl = {}; ban = null; bans = {}; pubMods = {}; leader = null;
  if (!me) return render();
  const watch = (path, fn) => offs.push(onValue(ref(db, path), s => { fn(s.val()); render(); }, () => {}));
  watch("publicCtl", v => ctl = v || {});
  watch("publicMods", v => pubMods = v || {});
  watch("publicProfiles/" + me + "/name", v => myName = v || "عضو");
  offs.push(onValue(query(ref(db, "publicWeek/" + week()), orderByChild("n"), limitToLast(1)), s => {
    leader = Object.entries(s.val() || {})[0] || null; badges();
  }, () => {}));
  const since = Date.now();
  offs.push(onChildAdded(query(ref(db, "messages"), limitToLast(1)), s => {
    const m = s.val();
    if (m && Number(m.time) >= since) onMessage(m).catch(() => {});
  }, () => {}));
  watch("moderators/" + me, v => isMod = v === true);
  if (me === ADMIN) watch("publicBans", v => bans = v || {});
  else watch("publicBans/" + me, v => ban = v);
});
