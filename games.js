// حجر ورقة مقص بين الأعضاء: عضو بيعمل تحدي، وعضو تاني بيقبل، وكل واحد يختار من غير ما يشوف اختيار التاني
import { getApp, getApps } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getDatabase, ref, get, set, update, remove, push, onValue } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

const CH = { rock: { icon: "🪨", name: "حجر" }, paper: { icon: "📄", name: "ورقة" }, scissors: { icon: "✂️", name: "مقص" } };
const BEATS = { rock: "scissors", paper: "rock", scissors: "paper" };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  while (!getApps().length) await sleep(300);
  const app = getApp();
  const db = getDatabase(app);
  const auth = getAuth(app);
  while (!auth.currentUser) await sleep(300);
  const me = auth.currentUser.uid;
  const myName = () => (window.__jokerCtx && window.__jokerCtx().currentName) || "عضو";
  const input = document.getElementById("messageInput");
  const send = document.getElementById("sendBtn");
  const bar = document.querySelector("#publicPage .send");
  if (!bar || !input || !send) return;

  let games = {};
  onValue(ref(db, "rpsGames"), s => { games = s.val() || {}; if (box && !box.hidden) paint(); }, () => {});

  const css = document.createElement("style");
  css.textContent = `
#gmBox{position:fixed;inset:0;z-index:300500;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;direction:rtl}
#gmBox[hidden]{display:none!important}
#gmBox .gm-card{width:min(94vw,380px);max-height:88vh;overflow-y:auto;padding:16px;border-radius:20px;background:linear-gradient(180deg,#171d3a,#0d1122);color:#fff;text-align:center}
#gmBox h3{margin:0 0 10px;font-size:18px}
#gmBox .gm-sec{margin:12px 0 6px;font-weight:700;color:#c9b8ff;text-align:right;font-size:14px}
#gmBox .gm-row{display:flex;gap:8px;justify-content:center;margin:8px 0;flex-wrap:wrap}
#gmBox .gm-row button{min-width:84px;padding:12px 8px;border-radius:16px;border:1px solid #6a4cff;background:#1b2240;color:#fff;font-size:28px}
#gmBox .gm-row button small{display:block;font-size:12px;margin-top:2px}
#gmBox .gm-item{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:14px;text-align:right}
#gmBox .gm-item span{flex:1}
#gmBox .gm-note{padding:10px;border-radius:12px;background:rgba(255,255,255,.06);font-size:14px;line-height:1.6;margin:8px 0}
#gmBox button.gm-b{padding:9px 14px;border-radius:999px;border:0;background:#6a4cff;color:#fff;font-size:13px;margin:4px}
#gmBox button.gm-g{background:none;border:1px solid #6a4cff}
#gmBtn{width:44px;height:44px;border-radius:50%;border:0;background:#6a4cff;color:#fff;font-size:20px;flex:0 0 44px}
`;
  document.head.appendChild(css);

  const box = document.createElement("div");
  box.id = "gmBox";
  box.hidden = true;
  box.innerHTML = `<div class="gm-card"><h3>🎮 حجر ورقة مقص</h3><div id="gmBody"></div>
    <div style="margin-top:12px"><button type="button" class="gm-b gm-g" id="gmClose">إغلاق</button></div></div>`;
  document.body.appendChild(box);
  const body = box.querySelector("#gmBody");
  box.querySelector("#gmClose").onclick = () => { box.hidden = true; };
  box.onclick = e => { if (e.target === box) box.hidden = true; };

  const btn = (t, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "gm-b" + (cls ? " " + cls : ""); b.textContent = t; b.onclick = fn; return b; };
  const mine = () => Object.keys(games).find(k => games[k] && games[k].p1 === me) || null;
  const matchOf = () => Object.keys(games).find(k => games[k] && (games[k].p1 === me || games[k].p2 === me) && games[k].p2) || null;

  function paint() {
    body.textContent = "";
    const gid = matchOf();
    if (gid) return paintMatch(gid);

    const myOpen = mine();
    if (myOpen && !games[myOpen].p2) {
      const n = document.createElement("div"); n.className = "gm-note";
      n.textContent = "تحديك مستني حد يقبله...";
      body.appendChild(n);
      body.appendChild(btn("❌ الغي التحدي", "gm-g", () => remove(ref(db, `rpsGames/${myOpen}`))));
    body.appendChild(btn("⚔️ اعمل تحدي", "", async () => {
  try {
    const k = push(ref(db, "rpsGames")).key;
    await set(ref(db, `rpsGames/${k}`), {
      p1: me,
      p1n: myName(),
      createdAt: Date.now()
    });
    alert("تم إنشاء التحدي بنجاح");
  } catch (e) {
    alert("فشل إنشاء التحدي: " + e.message);
  }
}));

    const sec = document.createElement("div"); sec.className = "gm-sec"; sec.textContent = "تحديات مفتوحة";
    body.appendChild(sec);
    const open = Object.keys(games).filter(k => games[k] && !games[k].p2 && games[k].p1 !== me);
    if (!open.length) { const e = document.createElement("div"); e.className = "gm-note"; e.textContent = "مفيش تحديات دلوقتي."; body.appendChild(e); }
    open.forEach(k => {
      const r = document.createElement("div"); r.className = "gm-item";
      const s = document.createElement("span"); s.textContent = games[k].p1n || "عضو";
      r.append(s, btn("✅ اقبل", "", async () => {
        try { await update(ref(db, `rpsGames/${k}`), { p2: me, p2n: myName() }); }
        catch (e) { alert("التحدي ده مش متاح دلوقتي."); }
      }));
      body.appendChild(r);
    });
  }

  async function paintMatch(gid) {
    const g = games[gid];
    const other = g.p1 === me ? g.p2 : g.p1;
    const otherName = g.p1 === me ? (g.p2n || "الخصم") : (g.p1n || "الخصم");
    const h = document.createElement("div"); h.className = "gm-note";
    h.textContent = `المباراة ضد ${otherName}`;
    body.appendChild(h);

    const my = (await get(ref(db, `rpsMoves/${gid}/${me}`))).val();
    if (!my) {
      const row = document.createElement("div"); row.className = "gm-row";
      Object.keys(CH).forEach(c => {
        const b = document.createElement("button"); b.type = "button";
        b.innerHTML = `${CH[c].icon}<small>${CH[c].name}</small>`;
        b.onclick = async () => {
          try { await set(ref(db, `rpsMoves/${gid}/${me}`), c); paint(); }
          catch (e) { alert("ماتقدرش تختار دلوقتي."); }
        };
        row.appendChild(b);
      });
      body.appendChild(row);
      const n = document.createElement("div"); n.className = "gm-note";
      n.textContent = "اختار، والخصم ما يشوفش اختيارك إلا لما يختار هو كمان.";
      body.appendChild(n);
    } else {
      let theirs = null;
      try { theirs = (await get(ref(db, `rpsMoves/${gid}/${other}`))).val(); } catch (_) {}
      if (!theirs) {
        const n = document.createElement("div"); n.className = "gm-note";
        n.textContent = `اخترت ${CH[my].icon} ${CH[my].name}. مستنيين ${otherName} يختار...`;
        body.appendChild(n);
      } else {
        const mineIsP1 = g.p1 === me;
        const a = mineIsP1 ? my : theirs, b = mineIsP1 ? theirs : my;
        let who;
        if (a === b) who = "تعادل 🤝";
        else if (BEATS[a] === b) who = `${g.p1n || "اللاعب الأول"} فاز 🎉`;
        else who = `${g.p2n || "اللاعب التاني"} فاز 🎉`;
        const r = document.createElement("div"); r.className = "gm-note";
        r.textContent = `${CH[g.p1 === me ? my : theirs].icon} ${g.p1n} ضد ${CH[g.p1 === me ? theirs : my].icon} ${g.p2n}: ${who}`;
        body.appendChild(r);
        body.appendChild(btn("📣 ابعت النتيجة للغرفة", "", () => {
          const draft = input.value;
          input.value = "🎮 " + r.textContent;
          send.click();
          input.value = draft;
        }));
      }
    }
    body.appendChild(btn("🏁 خلّص المباراة", "gm-g", () => remove(ref(db, `rpsGames/${gid}`))));
  }

  // المباراة الجارية بتتحدث كل ثانيتين عشان تشوف اختيار الخصم
  setInterval(() => {
  if (!box.hidden && matchOf()) paint();
}, 2000);

  const open = document.createElement("button");
  open.type = "button";
  open.id = "gmBtn";
  open.textContent = "🎮";
  open.setAttribute("aria-label", "حجر ورقة مقص");
  open.onclick = () => { box.hidden = false; paint(); };
  bar.insertBefore(open, input);
})();
