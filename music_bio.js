// موسيقى البايو: العضو يرفع مقطع قصير (لحد دقيقة و 1 ميجا، ويترفع على Cloudinary) يظهر في بروفايله
import { getApp, getApps } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getDatabase, ref, get, set, remove } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

const MAX_BYTES = 1048576;   // حجم الملف الأصلي
const MAX_SEC = 60.5;
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  while (!getApps().length) await sleep(300);
  const app = getApp();
  const db = getDatabase(app);
  const auth = getAuth(app);
  while (!auth.currentUser) await sleep(300);
  const myUid = auth.currentUser.uid;

  // خريطة الاسم -> UID من البروفايلات، بتتحمّل مرة واحدة
  let byName = null;
  const loadNames = async () => {
    if (byName) return byName;
    byName = {};
    const snap = await get(ref(db, "publicProfiles"));
    const v = snap.val() || {};
    Object.keys(v).forEach(u => {
      const n = (v[u] && v[u].name || "").trim();
      if (!n) return;
      (byName[n] = byName[n] || []).push(u);
    });
    return byName;
  };

  const css = document.createElement("style");
  css.textContent = `
#xpMusic{margin:10px 0;padding:10px;border-radius:14px;background:rgba(255,255,255,.06);direction:rtl}
#xpMusic audio{width:100%;height:36px}
#xpMusic .mb-row{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}
#xpMusic button{padding:7px 12px;border-radius:999px;border:0;background:#6a4cff;color:#fff;font-size:12px}
#xpMusic button.ghost{background:none;border:1px solid #6a4cff}
#xpMusic small{opacity:.7;font-size:11px;display:block;margin-top:4px}
`;
  document.head.appendChild(css);

  async function fillSheet(sheet) {
    const name = (sheet.querySelector(".xp-name") || {}).textContent || "";
    const names = await loadNames();
    const ids = names[name.trim()] || [];
    if (ids.length !== 1) return; // لو في أكتر من عضو بنفس الاسم مش نعرف نربطه
    const target = ids[0];
    const box = document.createElement("div");
    box.id = "xpMusic";
    const label = document.createElement("strong");
    label.textContent = "🎵 موسيقى البايو";
    box.appendChild(label);
    sheet.querySelector(".xp-box").insertBefore(box, sheet.querySelector(".xp-row"));

    const render = async () => {
      box.textContent = "";
      box.appendChild(label);
      const snap = await get(ref(db, `profileMusic/${target}`));
      const src = snap.val();
      if (src) {
        const a = document.createElement("audio");
        a.controls = true;
        a.preload = "none";   // ما يتحمّلش غير لما حد يشغّله
        a.src = src;
        box.appendChild(a);
      } else if (target !== myUid) {
        const s = document.createElement("small");
        s.textContent = "مفيش موسيقى في البايو.";
        box.appendChild(s);
      }
      if (target === myUid) {
        const row = document.createElement("div");
        row.className = "mb-row";
        const pick = document.createElement("input");
        pick.type = "file";
        pick.accept = "audio/*";
        pick.hidden = true;
        pick.onchange = () => upload(pick.files[0], render);
        const up = document.createElement("button");
        up.type = "button";
        up.textContent = src ? "🔁 غيّر المقطع" : "➕ ارفع مقطع";
        up.onclick = () => pick.click();
        row.append(up, pick);
        if (src) {
          const del = document.createElement("button");
          del.type = "button";
          del.className = "ghost";
          del.textContent = "🗑️ امسح";
          del.onclick = async () => { await remove(ref(db, `profileMusic/${myUid}`)); render(); };
          row.appendChild(del);
        }
        const note = document.createElement("small");
        note.textContent = "لحد دقيقة، وحجم الملف لحد 1 ميجا.";
        box.append(row, note);
      }
    };
    render();
  }

  function upload(file, done) {
    if (!file) return;
    if (file.size > MAX_BYTES) return alert("الملف كبير. الحد 1 ميجا.");
    const url = URL.createObjectURL(file);
    const probe = new Audio(url);
    probe.onloadedmetadata = () => {
      if (probe.duration > MAX_SEC) { URL.revokeObjectURL(url); return alert("المقطع أطول من دقيقة."); }
      URL.revokeObjectURL(url);
      (async () => {
        try {
          if (!window.__toCloud) throw new Error("استنى ثانية وجرّب تاني");
          const link = await window.__toCloud(file);
          await set(ref(db, `profileMusic/${myUid}`), link);
          done();
          alert("اترفع المقطع ✅");
        } catch (e) { alert("تعذر الرفع: " + e.message); }
      })();
    };
    probe.onerror = () => { URL.revokeObjectURL(url); alert("الملف ده مش صوت مدعوم."); };
  }

  // كل ما يتفتح بروفايل، نضيف قسم الموسيقى
  new MutationObserver(recs => recs.forEach(r => r.addedNodes.forEach(n => {
    if (n.nodeType === 1 && n.id === "xProfSheet") fillSheet(n);
  }))).observe(document.body, { childList: true });
})();
