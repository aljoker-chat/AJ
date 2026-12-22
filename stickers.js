// ملصقات الغرفة العامة: صور زي الواتساب، العضو بيضيفها من الاستوديو وبتتحفظ على جهازه
(() => {
  const KEY = "aljoker_stickers";
  // الملصقات النصية القديمة اللي اتبعتت قبل كده
  const OLD = /^(☀️|🌙|🌹|👋|😂|😍|👏|🤝|☕|😴|🥺|😎|🎉|🤲|💔|✌️) (صباح الخير|مساء الخير|منورين|أنا جيت|ههههه|تحفة|برافو|حبيبي|تشرب قهوة؟|هنام|وحشتوني|الجوكر وصل|مبروك|ربنا معاك|زعلان|سلام)$/u;
  const list = document.getElementById("messages");
  const bar = document.querySelector("#publicPage .send");
  const input = document.getElementById("messageInput");
  if (!list || !bar || !input) return;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (_) { return []; } };
  const save = items => {
    try { localStorage.setItem(KEY, JSON.stringify(items)); return true; } catch (_) { return false; }
  };

  const css = document.createElement("style");
  css.textContent = `
#skPanel{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-height:38vh;overflow-y:auto;padding:8px 0;direction:rtl}
#skPanel[hidden]{display:none!important}
#skPanel button{width:auto;margin:0;aspect-ratio:1;padding:4px;border:0;border-radius:14px;background:rgba(255,255,255,.07);color:#fff;font-size:30px}
#skPanel img{width:100%;height:100%;object-fit:contain;pointer-events:none}
body #chatSection #messages .message:has(>img[src^="data:image/webp"]){background:transparent!important;box-shadow:none!important}
body #chatSection #messages .message>img[src^="data:image/webp"]{width:150px!important;height:150px!important;max-width:150px!important;object-fit:contain!important;background:transparent!important}
body #chatSection #messages .message .sk{display:block;font-size:40px}
`;
  document.head.appendChild(css);

  const panel = document.createElement("div");
  panel.id = "skPanel";
  panel.hidden = true;
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "image/*";
  picker.multiple = true;
  picker.hidden = true;

  // تصغير الصورة لمقاس ملصق مع الحفاظ على الشفافية
  async function toSticker(file) {
    const img = await createImageBitmap(file);
    const size = 320, k = Math.min(size / img.width, size / img.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const w = img.width * k, h = img.height * k;
    canvas.getContext("2d").drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    return canvas.toDataURL("image/webp", 0.8);
  }

  async function sendSticker(data) {
    panel.hidden = true;
    try {
      if (!window.__jokerSticker) return alert("اقفل الشات وافتحه تاني.");
      const blob = dataToBlob(data);
      const error = await window.__jokerSticker(data, blob);
      if (error) alert(error);
    } catch (e) {
      alert("الملصق ما اتبعتش، حاول تاني.");
    }
  }
  function dataToBlob(data) {
    const bytes = atob(data.split(",")[1]);
    return new Blob([Uint8Array.from(bytes, c => c.charCodeAt(0))], { type: "image/webp" });
  }

  // رسم شخصية الجوكر الكرتونية بتعبيرات مختلفة
  function jokerSvg(mood) {
    const k = "#24123f";
    const line = d => `<path d="${d}" fill="none" stroke="${k}" stroke-width="7" stroke-linecap="round"/>`;
    const dot = x => `<circle cx="${x}" cy="150" r="11" fill="${k}"/><circle cx="${x + 4}" cy="146" r="4" fill="#fff"/>`;
    const happy = x => line(`M${x - 15} 154 Q${x} 134 ${x + 15} 154`);
    const shut = x => line(`M${x - 15} 148 Q${x} 160 ${x + 15} 148`);
    const heart = (x, y, s, c) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 12C-30-8-14-30 0-14C14-30 30-8 0 12Z" fill="${c || "#ff3d6e"}"/>`;
    const smile = line("M122 190 Q150 214 178 190");
    const open = `<path d="M118 184 Q150 238 182 184 Z" fill="${k}"/><path d="M134 209 Q150 198 166 209 Q150 224 134 209Z" fill="#ff5d7a"/>`;
    const sad = line("M126 206 Q150 186 174 206");
    const faces = {
      hello: dot(123) + dot(177) + open,
      laugh: happy(123) + happy(177) + open + `<path d="M96 160q-20 22-6 32q18 6 6-32ZM204 160q20 22 6 32q-18 6-6-32Z" fill="#4fc3ff"/>`,
      love: heart(123, 152, 1.1) + heart(177, 152, 1.1) + smile,
      wink: dot(123) + happy(177) + smile,
      cool: `<path d="M96 136h48q0 34-24 34t-24-34ZM156 136h48q0 34-24 34t-24-34Z" fill="${k}"/>` + line("M144 142h12") + smile,
      sad: dot(123) + dot(177) + line("M106 132l30-10M194 132l-30-10") + sad + `<path d="M118 164q-16 24 0 28q16-4 0-28Z" fill="#4fc3ff"/>`,
      angry: dot(123) + dot(177) + line("M104 122l34 16M196 122l-34 16") + sad,
      sleep: shut(123) + shut(177) + `<circle cx="150" cy="198" r="11" fill="${k}"/><text x="222" y="120" font-size="34" font-weight="900" fill="#6a4cff">Z z</text>`,
      wow: dot(123) + dot(177) + `<ellipse cx="150" cy="200" rx="17" ry="22" fill="${k}"/>`,
      kiss: dot(123) + shut(177) + `<path d="M144 188q18 6 0 12q18 6 0 12" fill="none" stroke="${k}" stroke-width="6"/>` + heart(208, 196, .9),
      party: happy(123) + happy(177) + open + ["40 70 #ff3d6e", "262 62 #00c2a8", "30 190 #ffc42e", "270 190 #6a4cff"].map(v => { const [x, y, c] = v.split(" "); return `<rect x="${x}" y="${y}" width="14" height="14" transform="rotate(30 ${x} ${y})" fill="${c}"/>`; }).join(""),
      rose: happy(123) + happy(177) + smile + `<path d="M232 200q8 30-4 62" stroke="#1f9d55" stroke-width="8" fill="none"/><circle cx="234" cy="190" r="22" fill="#e11d48"/>` + line("M224 188q12-14 22 0q-6 14-18 6")
    };
    return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
<path d="M92 116C74 60 34 56 30 112C52 86 70 100 78 140Z" fill="#6a4cff"/><path d="M208 116C226 60 266 56 270 112C248 86 230 100 222 140Z" fill="#ff3d6e"/><path d="M90 116C100 66 128 22 150 20C172 22 200 66 210 116Z" fill="#8b5cf6"/>
<circle cx="30" cy="116" r="14" fill="#ffc42e"/><circle cx="270" cy="116" r="14" fill="#ffc42e"/><circle cx="150" cy="24" r="15" fill="#ffc42e"/>
<circle cx="150" cy="166" r="80" fill="#ffe1c2"/><path d="M76 128Q150 82 224 128L218 108Q150 62 82 108Z" fill="#ffc42e"/>
<circle cx="96" cy="182" r="13" fill="#ff8a9b" opacity=".65"/><circle cx="204" cy="182" r="13" fill="#ff8a9b" opacity=".65"/>${faces[mood]}</svg>`;
  }

  const PACK = [["hello", "أهلاً"], ["laugh", "هههههه"], ["love", "بحبكم"], ["wink", "ماشي يا عم"], ["cool", "الجوكر وصل"], ["sad", "زعلان"],
    ["angry", "على فكرة"], ["sleep", "تصبحوا على خير"], ["wow", "إيه ده!"], ["kiss", "تسلم"], ["party", "مبروك"], ["rose", "صباح الفل"]];
  const ready = [];
  // يحول الرسمة لملصق بحدود بيضا زي الواتساب
  async function draw(mood, caption) {
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(jokerSvg(mood));
    await img.decode();
    const make = () => { const c = document.createElement("canvas"); c.width = c.height = 320; return c; };
    const art = make(), a = art.getContext("2d");
    a.drawImage(img, 30, 0, 260, 260);
    a.direction = "rtl";
    a.textAlign = "center";
    a.font = "900 40px Lalezar, Changa, sans-serif";
    a.lineJoin = "round";
    a.lineWidth = 11;
    a.strokeStyle = "#24123f";
    a.strokeText(caption, 160, 292, 290);
    a.fillStyle = "#ffd84d";
    a.fillText(caption, 160, 292, 290);
    const edge = make(), e = edge.getContext("2d");
    for (let i = 0; i < 24; i++) e.drawImage(art, Math.cos(i * Math.PI / 12) * 8, Math.sin(i * Math.PI / 12) * 8);
    e.globalCompositeOperation = "source-in";
    e.fillStyle = "#fff";
    e.fillRect(0, 0, 320, 320);
    e.globalCompositeOperation = "source-over";
    e.drawImage(art, 0, 0);
    return edge.toDataURL("image/webp", 0.85);
  }
  async function drawPack() {
    for (const [mood, caption] of PACK) {
      try { ready.push(await draw(mood, caption)); } catch (_) {}
    }
    render();
  }

  function tile(data) {
    const b = document.createElement("button");
    b.type = "button";
    const img = document.createElement("img");
    img.src = data;
    img.alt = "ملصق";
    b.appendChild(img);
    b.onclick = () => sendSticker(data);
    return b;
  }

  function render() {
    panel.textContent = "";
    ready.forEach(data => panel.appendChild(tile(data)));
    const add = document.createElement("button");
    add.type = "button";
    add.textContent = "➕";
    add.onclick = () => picker.click();
    panel.appendChild(add);
    load().forEach((data, i) => {
      const b = document.createElement("button");
      b.type = "button";
      const img = document.createElement("img");
      img.src = data;
      img.alt = "ملصق";
      b.appendChild(img);
      let held = false, timer;
      b.addEventListener("touchstart", () => {
        held = false;
        timer = setTimeout(() => {
          held = true;
          if (confirm("تمسح الملصق ده؟")) { const items = load(); items.splice(i, 1); save(items); render(); }
        }, 700);
      }, { passive: true });
      ["touchend", "touchmove", "touchcancel"].forEach(ev => b.addEventListener(ev, () => clearTimeout(timer), { passive: true }));
      b.onclick = () => { if (!held) sendSticker(data); };
      panel.appendChild(b);
    });
  }

  picker.onchange = async () => {
    const items = load();
    for (const file of picker.files) {
      try { items.unshift(await toSticker(file)); } catch (_) { alert("مقدرتش أفتح الصورة دي."); }
    }
    picker.value = "";
    if (!save(items.slice(0, 30))) alert("مساحة الملصقات اتملت، امسح شوية.");
    render();
  };

  render();
  drawPack();
  bar.parentElement.insertBefore(panel, bar);
  bar.parentElement.appendChild(picker);

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = "😊";
  toggle.setAttribute("aria-label", "ملصقات");
  toggle.onclick = () => { panel.hidden = !panel.hidden; };
  bar.insertBefore(toggle, input);

  const paint = () => list.querySelectorAll(".message > span:not([class])").forEach(s => {
    if (OLD.test(s.textContent)) s.className = "sk";
  });
  new MutationObserver(paint).observe(list, { childList: true, subtree: true });
  paint();
})();
