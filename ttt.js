// إكس أو بين عضوين: عضو يعمل تحدي، والتاني يقبل، ولعب بالدور
import { getApp, getApps } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getDatabase, ref, set, remove, push, onValue, runTransaction } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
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
#tttBox{position:fixed;inset:0;z-index:300500;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;direction:rtl}
#tttBox[hidden]{display:none!important}
#tttBox .tt-card{width:min(94vw,360px);max-height:88vh;overflow-y:auto;padding:16px;border-radius:20px;background:linear-gradient(180deg,#171d3a,#0d1122);color:#fff;text-align:center}
#tttBox h3{margin:0 0 10px;font-size:18px}
#tttBox .tt-sec{margin:12px 0 6px;font-weight:700;color:#c9b8ff;text-align:right;font-size:14px}
#tttBox .tt-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-width:260px;margin:10px auto}
#tttBox .tt-grid button{aspect-ratio:1;border-radius:12px;border:1px solid #6a4cff;background:#1b2240;color:#fff;font-size:30px;font-weight:700}
#tttBox .tt-item{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:14px;text-align:right}
#tttBox .tt-item span{flex:1}
#tttBox .tt-note{padding:10px;border-radius:12px;background:rgba(255,255,255,.06);font-size:14px;line-height:1.6;margin:8px 0}
#tttBox button.tt-b{padding:9px 14px;border-radius:999px;border:0;background:#6a4cff;color:#fff;font-size:13px;margin:4px}
#tttBox button.tt-g{background:none;border:1px solid #6a4cff}
#tttBtn{width:44px;height:44px;border-radius:50%;border:0;background:#6a4cff;color:#fff;font-size:18px;flex:0 0 44px}
`;
  document.head.appendChild(css);

  const box = document.createElement("div");
  box.id = "tttBox";
  box.hidden = true;
  box.innerHTML = `<div class="tt-card"><h3>❌⭕ إكس أو</h3><div id="ttBody"></div>
    <div style="margin-top:12px"><button type="button" class="tt-b tt-g" id="ttClose">إغلاق</button></div></div>`;
  document.body.appendChild(box);
  const body = box.querySelector("#ttBody");
  box.querySelector("#ttClose").onclick = () => { box.hidden = true; };
  box.onclick = e => { if (e.target === box) box.hidden = true; };

  let games = {};
  let paintSeq = 0;

  onValue(ref(db, "tttGames"), s => {
    games = s.val() || {};
    if (!box.hidden) paint();
  }, () => {});

  const btn = (t, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "tt-b" + (cls ? " " + cls : ""); b.textContent = t; b.onclick = fn; return b; };
  const note = t => { const n = document.createElement("div"); n.className = "tt-note"; n.textContent = t; body.appendChild(n); return n; };
  const mine = () => Object.keys(games).find(k => games[k] && games[k].p1 === me && !games[k].p2) || null;
  const matchOf = () => Object.keys(games).find(k => games[k] && (games[k].p1 === me || games[k].p2 === me) && games[k].p2) || null;

  function winnerOf(cells) {
    for (const [a, b, c] of LINES) if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c]) return cells[a];
    if ([0,1,2,3,4,5,6,7,8].every(i => cells[i])) return "draw";
    return null;
  }

  async function sendResultToRoom(text) {
    const msg = `❌⭕ ${text}`;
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

  function paint() {
    const seq = ++paintSeq;
    const gid = matchOf();
    if (gid) {
      paintMatch(gid, seq);
      return;
    }

    if (seq !== paintSeq) return;
    body.textContent = "";

    const open = mine();
    if (open) {
      note("تحديك مستني حد يقبله...");
      body.appendChild(btn("❌ الغي التحدي", "tt-g", () => remove(ref(db, `tttGames/${open}`))));
    } else {
      body.appendChild(btn("⚔️ اعمل تحدي", "", async () => {
        const k = push(ref(db, "tttGames")).key;
        await set(ref(db, `tttGames/${k}`), { p1: me, p1n: myName(), turn: "p1", board: {} });
      }));
    }

    const sec = document.createElement("div"); sec.className = "tt-sec"; sec.textContent = "تحديات مفتوحة";
    body.appendChild(sec);
    const list = Object.keys(games).filter(k => games[k] && !games[k].p2 && games[k].p1 !== me);
    if (!list.length) note("مفيش تحديات دلوقتي.");
    list.forEach(k => {
      const r = document.createElement("div"); r.className = "tt-item";
      const s = document.createElement("span"); s.textContent = games[k].p1n || "عضو";
      r.append(s, btn("✅ اقبل", "", async () => {
        const res = await runTransaction(ref(db, `tttGames/${k}`), cur => {
          if (!cur || cur.p2 || cur.p1 === me) return;
          return { ...cur, p2: me, p2n: myName(), turn: cur.turn || "p1", board: cur.board || {} };
        });
        if (!res.committed) alert("التحدي ده مش متاح دلوقتي.");
      }));
      body.appendChild(r);
    });
  }

  function paintMatch(gid, seq) {
    if (seq !== paintSeq) return;
    const g = games[gid];
    if (!g) return;
    const isP1 = g.p1 === me;
    const turnKey = isP1 ? "p1" : "p2";
    const mark = isP1 ? "x" : "o";
    const otherName = isP1 ? (g.p2n || "الخصم") : (g.p1n || "الخصم");
    const boardSnap = g.board || {};
    const cells = [0,1,2,3,4,5,6,7,8].map(i => boardSnap[i] || "");
    const result = winnerOf(cells);
    const myTurn = g.turn === turnKey;

    body.textContent = "";
    note(`المباراة ضد ${otherName} · ${result ? "" : (myTurn ? "دورك ✋" : "دور الخصم...")}`);

    const grid = document.createElement("div"); grid.className = "tt-grid";
    cells.forEach((c, i) => {
      const b = document.createElement("button"); b.type = "button";
      b.textContent = c === "x" ? "❌" : c === "o" ? "⭕" : "";
      b.disabled = !!c || !myTurn || !!result;
      b.onclick = async () => {
        b.disabled = true;
        try {
          const tx = await runTransaction(ref(db, `tttGames/${gid}`), cur => {
            if (!cur || cur.turn !== turnKey) return;
            const board = { ...(cur.board || {}) };
            if (board[i]) return;
            if (winnerOf([0,1,2,3,4,5,6,7,8].map(idx => board[idx] || ""))) return;
            board[i] = mark;
            return { ...cur, board, turn: isP1 ? "p2" : "p1" };
          });
          if (!tx.committed) {
            alert("مش دورك، أو الخانة اتاخدت.");
            paint();
          }
        } catch (e) {
          alert("مش دورك، أو الخانة اتاخدت.");
          paint();
        }
      };
      grid.appendChild(b);
    });
    body.appendChild(grid);

    if (result) {
      const text = result === "draw" ? "تعادل 🤝" : (result === mark ? "إنت فزت 🎉" : `${otherName} فاز`);
      const fullResult = `${g.p1n || "اللاعب الأول"} ضد ${g.p2n || "اللاعب التاني"}: ${text}`;
      note(text);
      body.appendChild(btn("📣 ابعت النتيجة للغرفة", "", () => sendResultToRoom(fullResult)));
    }
    body.appendChild(btn("🏁 خلّص المباراة", "tt-g", () => remove(ref(db, `tttGames/${gid}`))));
  }

  const open = document.createElement("button");
  open.type = "button";
  open.id = "tttBtn";
  open.textContent = "❌";
  open.setAttribute("aria-label", "إكس أو");
  open.onclick = () => { box.hidden = false; paint(); };
  bar.insertBefore(open, input);
})();
