// حجر ورقة مقص بين الأعضاء: عضو بيعمل تحدي، وعضو تاني بيقبل، وكل واحد يختار من غير ما يشوف اختيار التاني
import { getApp, getApps } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getDatabase, ref, get, set, remove, push, onValue, runTransaction } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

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
  const getCtx = () => (typeof window.__jokerCtx === "function" ? window.__jokerCtx() : null);
  const myName = () => (getCtx() && getCtx().currentName) || "عضو";
  const input = document.getElementById("messageInput");
  const send = document.getElementById("sendBtn");
  const bar = document.querySelector("#publicPage .send");
  if (!bar || !input || !send) return;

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

  let games = {};
  let movesByGame = {};
  let watchedMatchId = null;
  let unsubMoves = null;
  let paintSeq = 0;

  const syncMovesListener = gid => {
    if (watchedMatchId === gid) return;
    if (unsubMoves) { unsubMoves(); unsubMoves = null; }
    watchedMatchId = gid;
    if (!gid) return;
    unsubMoves = onValue(ref(db, `rpsMoves/${gid}`), s => {
      movesByGame[gid] = s.val() || {};
      if (!box.hidden) paint();
    }, () => {});
  };

  onValue(ref(db, "rpsGames"), s => {
    games = s.val() || {};
    const gid = matchOf();
    syncMovesListener(gid);
    if (!box.hidden) paint();
  }, () => {});

  const btn = (t, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "gm-b" + (cls ? " " + cls : ""); b.textContent = t; b.onclick = fn; return b; };
  const mine = () => Object.keys(games).find(k => games[k] && games[k].p1 === me) || null;
  const matchOf = () => Object.keys(games).find(k => games[k] && (games[k].p1 === me || games[k].p2 === me) && games[k].p2) || null;

  async function sendResultToRoom(text) {
    const msg = "🎮 " + text;
    const ctx = getCtx();
    if (ctx && typeof ctx.sendMessage === "function") {
      await ctx.sendMessage(msg);
      return;
    }
    input.value = msg;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    send.click();
    setTimeout(() => { if (input.value === msg) input.value = ""; }, 50);
  }

  async function paint() {
    const seq = ++paintSeq;
    const gid = matchOf();
    syncMovesListener(gid);

    if (gid) {
      await paintMatch(gid, seq);
      return;
    }

    if (seq !== paintSeq) return;
    body.textContent = "";

    const myOpen = mine();
    if (myOpen && !games[myOpen].p2) {
      const n = document.createElement("div"); n.className = "gm-note";
      n.textContent = "تحديك مستني حد يقبله...";
      body.appendChild(n);
      body.appendChild(btn("❌ الغي التحدي", "gm-g", () => remove(ref(db, `rpsGames/${myOpen}`))));
    } else {
      body.appendChild(btn("⚔️ اعمل تحدي", "", async () => {
        const k = push(ref(db, "rpsGames")).key;
        await set(ref(db, `rpsGames/${k}`), { p1: me, p1n: myName(), createdAt: Date.now() });
      }));
    }

    const sec = document.createElement("div"); sec.className = "gm-sec"; sec.textContent = "تحديات مفتوحة";
    body.appendChild(sec);
    const open = Object.keys(games).filter(k => games[k] && !games[k].p2 && games[k].p1 !== me);
    if (!open.length) { const e = document.createElement("div"); e.className = "gm-note"; e.textContent = "مفيش تحديات دلوقتي."; body.appendChild(e); }
    open.forEach(k => {
      const r = document.createElement("div"); r.className = "gm-item";
      const s = document.createElement("span"); s.textContent = games[k].p1n || "عضو";
      r.append(s, btn("✅ اقبل", "", async () => {
        const res = await runTransaction(ref(db, `rpsGames/${k}`), cur => {
          if (!cur || cur.p2 || cur.p1 === me) return;
          return { ...cur, p2: me, p2n: myName() };
        });
        if (!res.committed) alert("التحدي ده مش متاح دلوقتي.");
      }));
      body.appendChild(r);
    });
  }

  async function paintMatch(gid, seq) {
    const g = games[gid];
    if (!g) return;
    const other = g.p1 === me ? g.p2 : g.p1;
    const otherName = g.p1 === me ? (g.p2n || "الخصم") : (g.p1n || "الخصم");

    let moves = movesByGame[gid];
    if (!moves) {
      moves = (await get(ref(db, `rpsMoves/${gid}`))).val() || {};
      movesByGame[gid] = moves;
    }
    if (seq !== paintSeq || matchOf() !== gid) return;

    body.textContent = "";
    const h = document.createElement("div"); h.className = "gm-note";
    h.textContent = `المباراة ضد ${otherName}`;
    body.appendChild(h);

    const my = moves[me] || null;
    if (!my) {
      const row = document.createElement("div"); row.className = "gm-row";
      Object.keys(CH).forEach(c => {
        const b = document.createElement("button"); b.type = "button";
        b.innerHTML = `${CH[c].icon}<small>${CH[c].name}</small>`;
        b.onclick = async () => {
          try {
            const tx = await runTransaction(ref(db, `rpsMoves/${gid}/${me}`), cur => cur || c);
            if (!tx.committed) return;
            movesByGame[gid] = { ...(movesByGame[gid] || {}), [me]: c };
            paint();
          } catch (e) { alert("ماتقدرش تختار دلوقتي."); }
        };
        row.appendChild(b);
      });
      body.appendChild(row);
      const n = document.createElement("div"); n.className = "gm-note";
      n.textContent = "اختار، والخصم ما يشوفش اختيارك إلا لما يختار هو كمان.";
      body.appendChild(n);
    } else {
      const theirs = other ? (moves[other] || null) : null;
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
        const resultText = `${CH[a].icon} ${g.p1n || "اللاعب الأول"} ضد ${CH[b].icon} ${g.p2n || "اللاعب التاني"}: ${who}`;
        const r = document.createElement("div"); r.className = "gm-note";
        r.textContent = resultText;
        body.appendChild(r);
        body.appendChild(btn("📣 ابعت النتيجة للغرفة", "", () => sendResultToRoom(resultText)));
      }
    }
    body.appendChild(btn("🏁 خلّص المباراة", "gm-g", async () => {
      await remove(ref(db, `rpsGames/${gid}`));
      await remove(ref(db, `rpsMoves/${gid}`)).catch(() => {});
    }));
  }

  setInterval(() => { if (!box.hidden && matchOf()) paint(); }, 3000);

  const open = document.createElement("button");
  open.type = "button";
  open.id = "gmBtn";
  open.textContent = "🎮";
  open.setAttribute("aria-label", "حجر ورقة مقص");
  open.onclick = () => { box.hidden = false; paint(); };
  bar.insertBefore(open, input);
})();
