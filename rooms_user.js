// غرف الأعضاء: أي عضو يشتري غرفة بالنقاط، والدخول بموافقة المالك، والأدمن يتحكم في كل حاجة
import { getApp, getApps } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getDatabase, ref, get, set, push, update, remove, onValue, onChildAdded, query, limitToLast } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

const ADMIN = "lvaVSWtvi7Sde1zunqIEoKgo0s52";
const DAY = 86400000;
const price = n => 300 + n * 10;
const ICONS = ["🏠", "☕", "🎵", "🎮", "🌹", "💎", "🔥", "⭐"];
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // انتظر Firebase App + Auth
  while (!getApps().length) await sleep(300);
  const app = getApp();
  const db = getDatabase(app);
  const auth = getAuth(app);
  const uid = await new Promise(res => onAuthStateChanged(auth, u => { if (u) res(u.uid); }));
  if (!uid) return;

  const isAdmin = uid === ADMIN;
  const myName = () => {
    try {
      const ctx = window.__jokerCtx && window.__jokerCtx();
      return (ctx && ctx.currentName) || "عضو";
    } catch (_) { return "عضو"; }
  };

  const rooms = {};
  const state = {};
  const subbed = new Set();
  const offs = [];

  // ---------- واجهة القايمة (تُنشأ بعد ما نتأكد إن الـ host موجود) ----------
  let host = null;

  function ensureHost() {
    if (host && host.isConnected) return host;
    const list = document.getElementById("roomsList");
    if (!list) return null;
    host = document.getElementById("uRooms");
    if (!host) {
      host = document.createElement("div");
      host.id = "uRooms";
      host.style.cssText = "padding:0 4px;direction:rtl";
      list.appendChild(host);
    }
    return host;
  }

  const css = document.createElement("style");
  css.textContent = `
#uRooms .ur-card{display:flex;gap:10px;align-items:center;padding:10px;margin:8px 0;border-radius:16px;background:rgba(30,39,58,.92);color:#fff}
#uRooms .ur-ico{width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;font-size:22px;flex:0 0 44px}
#uRooms .ur-body{flex:1;min-width:0}
#uRooms .ur-name{font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#uRooms .ur-sub{font-size:12px;color:#9aa6c5;margin-top:2px}
#uRooms .ur-btn{padding:7px 12px;border-radius:999px;border:0;background:#6a4cff;color:#fff;font-size:13px;white-space:nowrap;cursor:pointer}
#uRooms .ur-btn.ghost{background:none;border:1px solid #6a4cff}
#uRooms .ur-btn[disabled]{opacity:.5;cursor:not-allowed}
#uRooms .ur-top{display:flex;gap:8px;align-items:center;justify-content:space-between;margin:6px 0}
.ur-ov{position:fixed;inset:0;z-index:300000;background:#0d1122;color:#fff;display:flex;flex-direction:column;direction:rtl}
.ur-ov .ur-hd{display:flex;gap:10px;align-items:center;padding:12px 14px;background:linear-gradient(90deg,#6a4cff,#9b6bff)}
.ur-ov .ur-hd strong{flex:1}
.ur-ov .ur-bd{flex:1;overflow-y:auto;padding:12px}
.ur-ov .ur-field{width:100%;box-sizing:border-box;padding:11px 14px;margin:6px 0;border-radius:12px;border:1px solid #333c66;background:#1b2240;color:#fff;font-size:15px}
.ur-ov .ur-sec{margin:14px 0 6px;font-weight:700;color:#c9b8ff}
.ur-ov .ur-row{display:flex;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:14px}
.ur-ov .ur-row span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ur-msg{background:#1e2942;border-radius:14px;padding:8px 12px;margin:6px 0;max-width:85%}
.ur-msg.me{margin-inline-start:auto;background:#6a4cff}
.ur-msg small{display:block;opacity:.7;font-size:11px}
.ur-line{display:flex;gap:8px;padding:10px;background:#11162c}
.ur-line input{flex:1;min-width:0;padding:12px 14px;border-radius:999px;border:1px solid #333c66;background:#1b2240;color:#fff}
.ur-line button{padding:0 18px;border-radius:999px;border:0;background:#6a4cff;color:#fff;font-weight:700;font-size:15px;cursor:pointer}
.ur-line button[disabled]{opacity:.4}
.ur-note{padding:8px 12px;margin:0 0 8px;border-radius:12px;background:rgba(255,200,80,.15);color:#ffd27a;font-size:13px}
.ur-icons{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
.ur-icons button{width:42px;height:42px;border-radius:12px;border:1px solid #333c66;background:#1b2240;font-size:20px;cursor:pointer}
.ur-icons button.on{border-color:#9b6bff;background:#2d2358}
`;
  document.head.appendChild(css);

  function mountLoop() {
    const h = ensureHost();
    if (h && !h.dataset.init) {
      h.dataset.init = "1";
      renderList();
    }
  }
  const mountTimer = setInterval(mountLoop, 800);
  // نظّف المؤقت لما الصفحة تقفل (اختياري)
  window.addEventListener("beforeunload", () => {
    clearInterval(mountTimer);
    offs.forEach(f => { try { f(); } catch (_) {} });
  });

  const btn = (text, cls, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ur-btn" + (cls ? " " + cls : "");
    b.textContent = text;
    b.onclick = fn;
    return b;
  };
  const expired = m => Number(m.expiresAt || 0) <= Date.now();
  const isOwner = (m, u) => m && m.owner === u;

  // ---------- قائمة الغرف ----------
  function renderList() {
    if (!uid) return;
    const h = ensureHost();
    if (!h) return;
    h.textContent = "";
    const top = document.createElement("div");
    top.className = "ur-top";
    const t = document.createElement("strong");
    t.textContent = "🏠 غرف الأعضاء";
    top.append(t, btn("➕ اعمل غرفتك", "", openCreate));
    h.appendChild(top);

    if (!state.__loaded) {
      const w = document.createElement("div");
      w.className = "ur-sub";
      w.textContent = "جاري تحميل الغرف...";
      h.appendChild(w);
      return;
    }

    const ids = Object.keys(rooms).sort((a, b) => (rooms[b].createdAt || 0) - (rooms[a].createdAt || 0));
    if (!ids.length) {
      const e = document.createElement("div");
      e.className = "ur-sub";
      e.textContent = "مفيش غرف للأعضاء لسه. كن أول واحد يعملها.";
      h.appendChild(e);
    }
    ids.forEach(rid => {
      const m = rooms[rid];
      const st = state[rid] || {};
      const card = document.createElement("div");
      card.className = "ur-card";
      const ico = document.createElement("div");
      ico.className = "ur-ico";
      ico.textContent = m.icon || "🏠";
      const body = document.createElement("div");
      body.className = "ur-body";
      const nm = document.createElement("div");
      nm.className = "ur-name";
      nm.textContent = m.name || "غرفة";
      const sub = document.createElement("div");
      sub.className = "ur-sub";
      sub.textContent = (m.desc || "") + " · " + (m.memberCount || 0) + "/" + (m.maxMembers || 0) + " عضو" + (expired(m) ? " · منتهية" : "");
      body.append(nm, sub);
      card.append(ico, body);
      if (isOwner(m, uid) || isAdmin) card.appendChild(btn("⚙️ إدارة", "ghost", () => openManage(rid)));
      if (st.member || isOwner(m, uid) || isAdmin) card.appendChild(btn("💬 دخول", "", () => enterRoom(rid)));
      else if (st.req) card.appendChild(btn("⏳ مستني", "ghost", () => {}));
      else card.appendChild(btn("اطلب", "", () => requestJoin(rid)));
      h.appendChild(card);
    });
  }

  // ---------- تحميل الغرف ----------
  onValue(ref(db, "userRooms"), snap => {
    const v = snap.val() || {};
    Object.keys(rooms).forEach(k => {
      if (!v[k]) {
        delete rooms[k];
        delete state[k];
        subbed.delete(k);
      }
    });
    Object.assign(rooms, v);
    state.__loaded = true;
    Object.keys(v).forEach(rid => {
      if (subbed.has(rid)) return;
      subbed.add(rid);
      state[rid] = { member: false, req: false };
      onValue(ref(db, `roomMembers/${rid}/${uid}`), s => { state[rid].member = s.exists(); renderList(); }, () => {});
      onValue(ref(db, `roomRequests/${rid}/${uid}`), s => { state[rid].req = s.exists(); renderList(); }, () => {});
    });
    renderList();
  }, err => {
    state.__loaded = true;
    const h = ensureHost();
    if (h) {
      h.textContent = "";
      const e = document.createElement("div");
      e.className = "ur-note";
      e.textContent = "الغرف مش متاحة دلوقتي: " + err.message;
      h.appendChild(e);
    }
  });

  // ---------- الانضمام ----------
  async function requestJoin(rid) {
    try {
      await set(ref(db, `roomRequests/${rid}/${uid}`), { name: myName(), at: Date.now() });
      alert("اتبعت طلبك، مستني موافقة صاحب الغرفة.");
    } catch (e) { alert("تعذر إرسال الطلب: " + e.message); }
  }

  // ---------- overlay ----------
  function overlay() {
    const ov = document.createElement("div");
    ov.className = "ur-ov";
    document.body.appendChild(ov);
    return ov;
  }
  function header(ov, title) {
    const hd = document.createElement("div");
    hd.className = "ur-hd";
    const x = btn("✖", "", () => ov.remove());
    x.style.background = "rgba(0,0,0,.2)";
    const s = document.createElement("strong");
    s.textContent = title;
    hd.append(s, x);
    ov.appendChild(hd);
    return hd;
  }

  // ---------- إنشاء غرفة ----------
  async function openCreate() {
    const ov = overlay();
    header(ov, "🏠 اعمل غرفتك");
    const bd = document.createElement("div");
    bd.className = "ur-bd";
    ov.appendChild(bd);

    const note = document.createElement("div");
    note.className = "ur-note";
    note.textContent = "الغرفة بتتدفع بالنقاط لمدة شهر. المالك بيوافق على الأعضاء، والأدمن بيتحكم في كل حاجة.";
    bd.appendChild(note);

    const name = document.createElement("input");
    name.className = "ur-field";
    name.placeholder = "اسم الغرفة (لحد 30 حرف)";
    name.maxLength = 30;

    const desc = document.createElement("input");
    desc.className = "ur-field";
    desc.placeholder = "وصف قصير (اختياري)";
    desc.maxLength = 120;

    bd.append(name, desc);

    let icon = ICONS[0];
    const iconRow = document.createElement("div");
    iconRow.className = "ur-icons";
    ICONS.forEach(e => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = e;
      b.onclick = () => { icon = e; iconRow.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); };
      if (e === icon) b.classList.add("on");
      iconRow.appendChild(b);
    });
    bd.append(Object.assign(document.createElement("div"), { className: "ur-sec", textContent: "الأيقونة" }), iconRow);

    let size = 10;
    const sel = document.createElement("select");
    sel.className = "ur-field";
    [10, 20, 30, 40, 50].forEach(n => { const o = document.createElement("option"); o.value = n; o.textContent = n + " عضو"; sel.appendChild(o); });
    const priceLine = document.createElement("div");
    priceLine.className = "ur-sub";
    const refresh = () => { size = Number(sel.value); priceLine.textContent = "السعر: " + price(size) + " نقطة لمدة شهر"; };
    sel.onchange = refresh;
    refresh();
    bd.append(Object.assign(document.createElement("div"), { className: "ur-sec", textContent: "عدد الأعضاء" }), sel, priceLine);

    const go = btn("ادفع وأنشئ الغرفة", "", async () => {
      const n = name.value.trim();
      if (!n) return alert("اكتب اسم الغرفة.");
      go.disabled = true;
      try {
        // تحقق من عدم وجود غرفة بنفس الاسم لنفس المالك
        const existing = Object.values(rooms).some(m => m.owner === uid && (m.name || "").trim() === n);
        if (existing) { go.disabled = false; return alert("عندك غرفة بنفس الاسم بالفعل."); }

        const points = Number((await get(ref(db, `wallet/${uid}/points`))).val()) || 0;
        if (points < price(size)) { go.disabled = false; return alert(`رصيدك ${points} نقطة، والغرفة بـ ${price(size)}.`); }

        const rid = push(ref(db, "userRooms")).key;
        const now = Date.now();
        await update(ref(db), {
          [`userRooms/${rid}`]: { owner: uid, name: n, desc: desc.value.trim(), icon, maxMembers: size, memberCount: 0, expiresAt: now + 30 * DAY, createdAt: now },
          [`wallet/${uid}/points`]: points - price(size)
        });
        ov.remove();
        alert("اتعملت الغرفة ✅");
      } catch (e) { go.disabled = false; alert("تعذر إنشاء الغرفة: " + e.message); }
    });
    go.style.cssText = "width:100%;padding:13px;margin-top:14px;font-size:15px";
    bd.appendChild(go);
  }

  // ---------- إدارة الغرفة ----------
  function openManage(rid) {
    const m = rooms[rid] || {};
    const owner = isOwner(m, uid);
    const ov = overlay();
    header(ov, "⚙️ " + (m.name || "الغرفة"));
    const bd = document.createElement("div");
    bd.className = "ur-bd";
    ov.appendChild(bd);

    const offsLocal = [];
    const section = t => {
      const d = document.createElement("div");
      d.className = "ur-sec";
      d.textContent = t;
      bd.appendChild(d);
      const box = document.createElement("div");
      bd.appendChild(box);
      return box;
    };
    const row = (box, label, actions) => {
      const r = document.createElement("div");
      r.className = "ur-row";
      const s = document.createElement("span");
      s.textContent = label;
      r.appendChild(s);
      actions.forEach(a => r.appendChild(a));
      box.appendChild(r);
    };

    const reqBox = section("طلبات الانضمام");
    offsLocal.push(onValue(ref(db, `roomRequests/${rid}`), snap => {
      reqBox.textContent = "";
      const v = snap.val() || {};
      const keys = Object.keys(v);
      if (!keys.length) reqBox.textContent = "مفيش طلبات.";
      keys.forEach(u => row(reqBox, v[u].name || "عضو", [
        btn("✅ وافق", "", () => approve(rid, u)),
        btn("❌", "ghost", () => set(ref(db, `roomRequests/${rid}/${u}`), null))
      ]));
    }, () => {}));

    const memBox = section("الأعضاء");
    offsLocal.push(onValue(ref(db, `roomMembers/${rid}`), snap => {
      memBox.textContent = "";
      const v = snap.val() || {};
      const keys = Object.keys(v);
      if (!keys.length) memBox.textContent = "مفيش أعضاء لسه.";
      keys.forEach(u => row(memBox, v[u].name || "عضو", [
        btn("🚫 اطرد", "ghost", () => kick(rid, u))
      ]));
    }, () => {}));

    const modBox = section("المشرفين");
    const addMod = btn("➕ أضف مشرف (بالـ UID)", "", () => {
      const u = prompt("اكتب UID العضو:");
      if (u) set(ref(db, `roomMods/${rid}/${u.trim()}`), true).catch(e => alert(e.message));
    });
    addMod.style.margin = "6px 0";
    modBox.parentNode.insertBefore(addMod, modBox);
    offsLocal.push(onValue(ref(db, `roomMods/${rid}`), snap => {
      modBox.textContent = "";
      const v = snap.val() || {};
      const keys = Object.keys(v);
      if (!keys.length) modBox.textContent = "مفيش مشرفين.";
      keys.forEach(u => row(modBox, u, [btn("إزالة", "ghost", () => set(ref(db, `roomMods/${rid}/${u}`), null))]));
    }, () => {}));

    if (owner || isAdmin) {
      const ren = btn("🔁 جدّد الغرفة (شهر)", "", () => renew(rid, m));
      ren.style.cssText = "margin:14px 0 0;width:100%;padding:12px";
      bd.appendChild(ren);
    }
    if (isAdmin) {
      const del = btn("🗑️ امسح الغرفة نهائياً", "ghost", async () => {
        if (!confirm("متأكد؟ الغرفة هتتمسح.")) return;
        await set(ref(db, `userRooms/${rid}`), null).catch(e => alert(e.message));
        ov.remove();
      });
      del.style.cssText = "margin:18px 0;color:#ff8a8a;border-color:#ff8a8a";
      bd.appendChild(del);
    }

    const clean = () => offsLocal.forEach(f => { try { f(); } catch (_) {} });
    const hd = ov.querySelector(".ur-hd button");
    if (hd) hd.onclick = () => { clean(); ov.remove(); };
  }

  async function renew(rid, m) {
    const now = Date.now();
    const start = Number(m.expiresAt) > now ? Number(m.expiresAt) : now;
    const cost = price(Number(m.maxMembers) || 10);
    try {
      const points = Number((await get(ref(db, `wallet/${uid}/points`))).val()) || 0;
      if (!isAdmin && points < cost) return alert(`رصيدك ${points} نقطة، والتجديد بـ ${cost}.`);
      const upd = isAdmin
        ? { [`userRooms/${rid}/expiresAt`]: start + 30 * DAY }
        : { [`userRooms/${rid}/expiresAt`]: start + 30 * DAY, [`wallet/${uid}/points`]: points - cost };
      await update(ref(db), upd);
      alert("اتجددت الغرفة لمدة شهر ✅");
    } catch (e) { alert("تعذر التجديد: " + e.message); }
  }

  async function approve(rid, u) {
    try {
      const meta = rooms[rid] || {};
      const maxM = Number(meta.maxMembers) || 0;
      const membersSnap = await get(ref(db, `roomMembers/${rid}`));
      const currentCount = membersSnap.exists() ? Object.keys(membersSnap.val()).length : 0;
      if (maxM && currentCount >= maxM) {
        alert("الغرفة وصلت للحد الأقصى من الأعضاء.");
        return;
      }
      const reqSnap = await get(ref(db, `roomRequests/${rid}/${u}`));
      const reqName = (reqSnap.val() && reqSnap.val().name) || "عضو";
      await update(ref(db), {
        [`roomMembers/${rid}/${u}`]: { name: reqName, at: Date.now() },
        [`userRooms/${rid}/memberCount`]: currentCount + 1,
        [`roomRequests/${rid}/${u}`]: null
      });
    } catch (e) { alert("تعذر الموافقة: " + e.message); }
  }

  async function kick(rid, u) {
    if (!confirm("تطرد العضو ده؟")) return;
    try {
      const membersSnap = await get(ref(db, `roomMembers/${rid}`));
      const currentCount = membersSnap.exists() ? Object.keys(membersSnap.val()).length : 0;
      await update(ref(db), {
        [`roomMembers/${rid}/${u}`]: null,
        [`userRooms/${rid}/memberCount`]: Math.max(0, currentCount - 1),
        [`roomMods/${rid}/${u}`]: null,
        [`roomRequests/${rid}/${u}`]: null
      });
    } catch (e) { alert("تعذر الطرد: " + e.message); }
  }

  // ---------- دخول الغرفة ----------
  function enterRoom(rid) {
    const m = rooms[rid] || {};
    const admin = isAdmin;
    const owner = isOwner(m, uid);
    const st = state[rid] || {};
    if (!st.member && !owner && !admin) {
      alert("لازم موافقة صاحب الغرفة الأول.");
      return;
    }
    const ov = overlay();
    header(ov, (m.icon || "🏠") + " " + (m.name || "غرفة"));
    const bd = document.createElement("div");
    bd.className = "ur-bd";
    ov.appendChild(bd);
    const off = [];
    const closeAll = () => off.forEach(f => { try { f(); } catch (_) {} });
    const hd = ov.querySelector(".ur-hd button");
    if (hd) hd.onclick = () => { closeAll(); ov.remove(); };

    const isExpired = expired(m);
    if (isExpired) {
      const n = document.createElement("div");
      n.className = "ur-note";
      n.textContent = "الغرفة منتهية. الكتابة مقفولة، والرسايل القديمة فاضلة.";
      bd.appendChild(n);
    }

    const list = document.createElement("div");
    list.style.cssText = "display:flex;flex-direction:column";
    bd.appendChild(list);

    const canDelete = (msgUid) => admin || owner || msgUid === uid;
    const addMsg = (mid, v) => {
      if (!v || !v.text) return;
      if (list.querySelector(`[data-mid="${mid}"]`)) return; // منع التكرار
      const d = document.createElement("div");
      d.className = "ur-msg" + (v.uid === uid ? " me" : "");
      d.dataset.mid = mid;
      const meta = document.createElement("small");
      meta.textContent = (v.name || "عضو") + " · " + new Date(v.time || 0).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
      const t = document.createElement("div");
      t.textContent = v.text;
      t.style.whiteSpace = "pre-wrap";
      d.append(meta, t);
      if (canDelete(v.uid)) {
        const x = btn("🗑️", "ghost", () => remove(ref(db, `roomMsgs/${rid}/${mid}`)).catch(e => alert(e.message)));
        x.style.cssText = "padding:2px 8px;margin-top:4px;font-size:12px";
        d.appendChild(x);
      }
      list.appendChild(d);
      bd.scrollTop = bd.scrollHeight;
    };

    off.push(onChildAdded(query(ref(db, `roomMsgs/${rid}`), limitToLast(40)), s => addMsg(s.key, s.val()), () => {
      const n = document.createElement("div");
      n.className = 
