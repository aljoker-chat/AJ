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

const ADMINS = ["lvaVSWtvi7Sde1zunqIEoKgo0s52", "HttZeRrp3AgIvIjP6u5vfDEmjQw2"], ADMIN = "lvaVSWtvi7Sde1zunqIEoKgo0s52", PRICE = 300, EXTRA = 100, MONTH = 2592000000;
const active = r => Number(r.expires || 0) > Date.now();
const fee = r => PRICE + (r.cap / 10 - 1) * EXTRA;
const until = r => new Date(r.expires || 0).toLocaleDateString("ar-EG");
const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const btn = (x, fn, c = "") => { const b = el("button", "ur-b " + c, x); b.type = "button"; b.onclick = () => Promise.resolve(fn()).catch(e => alert("❌ " + e.message)); return b; };
const TYPES = { public: "🌍 عامة (دخول مباشر)", approval: "👋 عامة بموافقة", private: "🔒 خاصة (بالدعوة)" };
let me = null, myName = "عضو", points = 0, rooms = {}, mine = {}, tab = "all", search = "", offs = [], open = [];

const css = el("style"); css.textContent = `
.ur-b{background:#3b82f6;color:#fff;border:0;border-radius:10px;padding:9px 14px;font:inherit;margin:3px}
.ur-b.g{background:#334155}.ur-b.r{background:#b91c1c}
.ur-card{display:flex;gap:10px;align-items:center;background:#0f172a;border:1px solid #2a3560;border-radius:16px;padding:10px;margin:8px 0;color:#fff}
.ur-card>div{flex:1;min-width:0}.ur-card small{display:block;opacity:.7}.ur-ic{font-size:30px}
.ur-in{width:100%;box-sizing:border-box;background:#0f172a;color:#fff;border:1px solid #2a3560;border-radius:12px;padding:11px;font:inherit;margin:6px 0}
.ur-full{position:fixed;inset:0;z-index:9000;background:#030718;color:#fff;direction:rtl;display:flex;flex-direction:column;padding:12px;overflow-y:auto}
#roomView:not([hidden])~#uRoomsSec{display:none}`;
document.head.appendChild(css);

function sheet(title) {
  const s = el("div", "ur-full"), top = el("div", "ur-card");
  top.append(el("div", "", title), btn("✕", () => { s.remove(); if (s.onclose) s.onclose(); }, "g"));
  s.appendChild(top); document.body.appendChild(s); return s;
}
const isBoss = r => ADMINS.includes(me) || r.owner === me;

function render() {
  const list = $("urList"); if (!list) return;
  list.innerHTML = "";
  Object.entries(rooms).forEach(([id, r]) => {
    const joined = r.owner === me || mine[id];
    if (tab === "mine" ? !joined : (r.access === "private" && !joined && !ADMINS.includes(me))) return;
    if (search && !(r.name || "").includes(search)) return;
    if (!active(r) && !joined && !ADMINS.includes(me)) return;
    const c = el("div", "ur-card"), info = el("div");
    info.append(el("strong", "", r.name), el("small", "", r.desc || ""), el("small", "", `👥 ${r.count}/${r.cap} · ${TYPES[r.access]}`),
      el("small", "", active(r) ? (r.owner === me ? "الاشتراك لحد " + until(r) : "") : "⛔ موقوفة لحد التجديد"));
    c.append(el("span", "ur-ic", r.icon), info);
    if (r.owner === me) c.append(btn(`🔄 جدد (${fee(r)})`, () => renew(id), "g"));
    if (!active(r) && !ADMINS.includes(me)) { /* موقوفة: مفيش دخول */ }
    else if (joined || ADMINS.includes(me)) c.append(btn("دخول", () => enter(id)));
    else if (r.count >= r.cap) c.append(el("span", "", "ممتلئة"));
    else c.append(btn(r.access === "public" ? "انضم" : "اطلب", () => join(id, r)));
    list.appendChild(c);
  });
  if (!list.children.length) list.appendChild(el("p", "", "مفيش غرف لسه."));
}

async function renew(id) {
  const r = rooms[id], cost = fee(r);
  if (points < cost) return alert(`التجديد ${cost} نقطة ورصيدك ${points}.`);
  if (!confirm(`تجديد الغرفة شهر بـ ${cost} نقطة؟`)) return;
  await update(ref(db), { [`wallet/${me}/points`]: points - cost, [`wallet/${me}/buy`]: id,
    [`uRooms/${id}/expires`]: Math.max(Date.now(), Number(r.expires || 0)) + MONTH });
  alert("✅ الغرفة اتجددت.");
}

async function join(id, r) {
  if (r.access !== "public") { await set(ref(db, `uRoomReqs/${id}/${me}`), myName); alert("✅ طلبك اتبعت لصاحب الغرفة."); return; }
  await update(ref(db), { [`uRoomMembers/${id}/${me}`]: myName, [`uRooms/${id}/count`]: increment(1) });
  mine[id] = true; render(); enter(id);
}

async function add(id, uid, name) {
  const r = rooms[id];
  if ((await get(ref(db, `uRoomMembers/${id}/${uid}`))).exists() || uid === r.owner) return alert("العضو موجود بالفعل.");
  if (r.count >= r.cap) return alert("الغرفة ممتلئة.");
  await update(ref(db), { [`uRoomMembers/${id}/${uid}`]: name, [`uRoomReqs/${id}/${uid}`]: null, [`uRooms/${id}/count`]: increment(1) });
  alert("✅ تمت إضافة " + name);
}

async function manage(id) {
  const r = rooms[id], s = sheet("⚙️ " + r.name);
  const q = el("input", "ur-in"); q.placeholder = "اكتب اسم العضو اللي عايز تضيفه";
  const found = el("div");
  s.append(q, btn("🔎 دوّر", async () => {
    const all = (await get(ref(db, "publicProfiles"))).val() || {};
    found.innerHTML = "";
    const t = q.value.trim(); if (!t) return;
    Object.entries(all).filter(([, p]) => (p.name || "").includes(t)).slice(0, 15)
      .forEach(([u, p]) => found.appendChild(btn("➕ " + p.name, () => add(id, u, p.name), "g")));
    if (!found.children.length) found.textContent = "مفيش نتيجة.";
  }), found);
  const people = async (path, title, actions) => {
    const data = (await get(ref(db, `${path}/${id}`))).val() || {};
    s.appendChild(el("h4", "", title));
    Object.entries(data).forEach(([u, n]) => {
      const row = el("div", "ur-card"); row.append(el("div", "", n), ...actions(u, n, row)); s.appendChild(row);
    });
  };
  await people("uRoomReqs", "طلبات الانضمام", (u, n, row) => [
    btn("قبول", () => add(id, u, n)),
    btn("رفض", async () => { await remove(ref(db, `uRoomReqs/${id}/${u}`)); row.remove(); }, "g")]);
  await people("uRoomMembers", "الأعضاء", (u, n, row) => [
    btn("طرد", async () => { await update(ref(db), { [`uRoomMembers/${id}/${u}`]: null, [`uRooms/${id}/count`]: increment(-1) }); row.remove(); }, "r")]);
  s.appendChild(el("h4", "", "نوع الغرفة"));
  Object.entries(TYPES).forEach(([k, v]) => s.appendChild(btn(v, async () => { await set(ref(db, `uRooms/${id}/access`), k); alert("✅ اتغيّر."); }, "g")));
  if (r.owner === me) s.appendChild(btn(`➕ 10 أشخاص كمان (${EXTRA} نقطة، وتتضاف على التجديد الشهري)`, async () => {
    if (points < EXTRA) return alert("رصيدك مش كفاية.");
    if (!confirm(`هيتخصم ${EXTRA} نقطة. موافق؟`)) return;
    await update(ref(db), { [`wallet/${me}/points`]: points - EXTRA, [`wallet/${me}/buy`]: id, [`uRooms/${id}/cap`]: rooms[id].cap + 10 });
    alert("✅ السعة زادت.");
  }));
  s.appendChild(btn("🗑 امسح الغرفة", async () => {
    if (!confirm("الغرفة هتتمسح نهائي من غير استرجاع نقاط. متأكد؟")) return;
    await update(ref(db), { [`uRooms/${id}`]: null, [`uRoomMembers/${id}`]: null, [`uRoomReqs/${id}`]: null, [`uRoomMsgs/${id}`]: null });
    s.remove(); closeChat();
  }, "r"));
}

function closeChat() { open.forEach(f => f()); open = []; $("urChat")?.remove(); }

function enter(id) {
  closeChat();
  if (!active(rooms[id]) && !ADMINS.includes(me)) return alert("الغرفة موقوفة لحد ما صاحبها يجدد.");
  const r = rooms[id], s = sheet(`${r.icon} ${r.name}`), box = el("div");
  s.id = "urChat"; s.onclose = closeChat;
  box.style.cssText = "flex:1;overflow-y:auto";
  if (isBoss(r)) s.firstChild.appendChild(btn("⚙️", () => manage(id), "g"));
  else s.firstChild.appendChild(btn("خروج", async () => {
    await update(ref(db), { [`uRoomMembers/${id}/${me}`]: null, [`uRooms/${id}/count`]: increment(-1) });
    delete mine[id]; closeChat(); render();
  }, "g"));
  const bar = el("div"), inp = el("input", "ur-in");
  bar.style.display = "flex"; inp.placeholder = "اكتب رسالة..."; inp.maxLength = 500;
  const send = async () => {
    const text = inp.value.trim(); if (!text) return;
    const mute = Number((await get(ref(db, "mutes/" + me))).val() || 0);
    if (mute > Date.now()) return alert("إنت مكتوم دلوقتي.");
    inp.value = "";
    await push(ref(db, "uRoomMsgs/" + id), { uid: me, name: myName, text, time: Date.now() });
  };
  inp.onkeydown = e => { if (e.key === "Enter") send().catch(x => alert(x.message)); };
  bar.append(inp, btn("إرسال", send)); s.append(box, bar);
  const q = query(ref(db, "uRoomMsgs/" + id), limitToLast(40));
  open.push(onChildAdded(q, m => {
    const v = m.val(), row = el("div", "ur-card"), t = el("div");
    row.dataset.mid = m.key; t.append(el("small", "", v.name), el("span", "", v.text)); row.appendChild(t);
    if (isBoss(r) || v.uid === me) row.appendChild(btn("🗑", () => remove(ref(db, `uRoomMsgs/${id}/${m.key}`)), "g"));
    box.appendChild(row); box.scrollTop = box.scrollHeight;
  }, () => alert("مش مسموح لك تقرأ الغرفة دي.")));
  open.push(onChildRemoved(q, m => box.querySelector(`[data-mid="${CSS.escape(m.key)}"]`)?.remove()));
}

function wizard() {
  const s = sheet("أنشئ غرفة جديدة"), body = el("div"); s.appendChild(body);
  const d = { icon: "☕", name: "", desc: "", access: "public" };
  const step = n => {
    body.innerHTML = ""; body.appendChild(el("small", "", `الخطوة ${n} من 3`));
    if (n === 1) {
      const icons = el("div");
      ["☕","🔥","⚽","🎶","⭐","💬","🎉","😎","🏆","🌹","💎","🎲","🌍","😂","💖","👑"].forEach(i => {
        const b = btn(i, () => { d.icon = i; [...icons.children].forEach(c => c.classList.toggle("g", c !== b)); }, i === d.icon ? "" : "g");
        icons.appendChild(b);
      });
      const nm = el("input", "ur-in"), ds = el("input", "ur-in");
      nm.placeholder = "اسم الغرفة"; nm.maxLength = 30; nm.value = d.name;
      ds.placeholder = "الوصف (اختياري)"; ds.maxLength = 80; ds.value = d.desc;
      body.append(icons, nm, ds, btn("التالي", () => { d.name = nm.value.trim(); d.desc = ds.value.trim(); if (d.name) step(2); else alert("اكتب اسم الغرفة."); }));
    } else if (n === 2) {
      Object.entries(TYPES).forEach(([k, v]) => body.appendChild(btn(v, () => { d.access = k; step(3); }, "g")));
      body.appendChild(btn("رجوع", () => step(1), "g"));
    } else {
      body.append(el("h2", "", d.icon + " " + d.name), el("p", "", TYPES[d.access]),
        el("p", "", `حتى 10 أشخاص · ${PRICE} نقطة في الشهر · رصيدك ${points}`));
      const ok = btn(points < PRICE ? "رصيدك لا يكفي" : "تأكيد الشراء", async () => {
        ok.disabled = true;
        const id = push(ref(db, "uRooms")).key;
        try {
          await update(ref(db), { [`wallet/${me}/points`]: points - PRICE, [`wallet/${me}/buy`]: id,
            [`uRooms/${id}`]: { ...d, owner: me, ownerName: myName, cap: 10, count: 1, createdAt: Date.now(), expires: Date.now() + MONTH } });
          s.remove();
        } finally { ok.disabled = false; }
      });
      ok.disabled = points < PRICE;
      body.append(ok, btn("رجوع", () => step(2), "g"));
    }
  };
  step(1);
}

function build() {
  const view = $("roomView");
  if (!view) return setTimeout(build, 500);
  if ($("uRoomsSec")) return;
  const sec = el("div"), search_ = el("input", "ur-in"), list = el("div");
  sec.id = "uRoomsSec"; list.id = "urList"; search_.placeholder = "ابحث عن غرفة";
  search_.oninput = () => { search = search_.value.trim(); render(); };
  sec.append(btn(`➕ أنشئ غرفتك (${PRICE} نقطة شهرياً)`, wizard),
    btn("غرف الأعضاء", () => { tab = "all"; render(); }, "g"),
    btn("غرفي", () => { tab = "mine"; render(); }, "g"), search_, list);
  view.parentElement.appendChild(sec);
  render();
}

onAuthStateChanged(auth, async u => {
  offs.forEach(f => f()); offs = []; closeChat();
  me = u && u.uid; rooms = {}; mine = {};
  if (!me) return;
  build();
  offs.push(onValue(ref(db, `publicProfiles/${me}/name`), s => myName = s.val() || "عضو", () => {}));
  offs.push(onValue(ref(db, `wallet/${me}/points`), s => points = Number(s.val() || 0), () => {}));
  offs.push(onValue(ref(db, "uRooms"), async s => {
    rooms = s.val() || {};
    await Promise.all(Object.keys(rooms).map(async id => mine[id] = (await get(ref(db, `uRoomMembers/${id}/${me}`))).exists()));
    render();
  }, () => {}));
});
