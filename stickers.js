// ملصقات الغرفة العامة: صور زي الواتساب، العضو بيضيفها من الاستوديو وبتتحفظ على جهازه
(() => {
  const KEY = "aljoker_stickers";
  // حط هنا مفتاح GIPHY بين القوسين (من developers.giphy.com)
  const GIPHY_KEY = "XEzk3WH9yh8quNgUYQT20VCZ8T2Bxh3u";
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
#skPanel{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;max-height:38vh;overflow-y:auto;padding:8px 0;direction:rtl}
#skPanel[hidden]{display:none!important}
#skPanel .sk-wide{grid-column:1/-1;display:flex;gap:8px;align-items:center;color:#9aa6c5;font-size:12px}
#skPanel .sk-wide input{flex:1;min-width:0;padding:9px 14px;border-radius:999px;border:1px solid #333c66;background:#1b2240;color:#fff}
body #chatSection #messages .message:has(>img[src$="#sk"]){background:transparent!important;box-shadow:none!important}
body #chatSection #messages .message>img[src$="#sk"]{width:96px!important;height:96px!important;max-width:96px!important;object-fit:contain!important;background:transparent!important}
#skPanel button{width:auto!important;min-width:0!important;height:auto!important;margin:0;aspect-ratio:1;padding:4px;border:0;border-radius:14px;background:rgba(255,255,255,.07);color:#fff;font-size:30px}
#skPanel img{width:100%;height:100%;object-fit:contain;pointer-events:none}
body #chatSection #messages .message:has(>img[src^="data:image/webp"]){background:transparent!important;box-shadow:none!important}
body #chatSection #messages .message>img[src^="data:image/webp"]{width:96px!important;height:96px!important;max-width:96px!important;object-fit:contain!important;background:transparent!important}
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
      const blob = data.startsWith("data:") ? dataToBlob(data) : null;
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

  // ملصقات GIPHY المتحركة
  const found = document.createElement("div");
  found.style.display = "contents";
  const search = document.createElement("div");
  search.className = "sk-wide";
  const query = document.createElement("input");
  query.placeholder = "دور على ملصق: ضحك، صباح الخير...";
  const credit = document.createElement("span");
  credit.textContent = "Powered By GIPHY";
  search.append(query, credit);
  let loaded = false;
  async function giphy(q) {
    if (!GIPHY_KEY) { found.innerHTML = '<div class="sk-wide">الملصقات المتحركة لسه محتاجة مفتاح GIPHY</div>'; return; }
    found.innerHTML = '<div class="sk-wide">جاري التحميل...</div>';
    try {
      const url = "https://api.giphy.com/v1/stickers/" + (q ? "search" : "trending") + "?rating=g&limit=24&lang=ar&api_key=" +
        GIPHY_KEY + (q ? "&q=" + encodeURIComponent(q) : "");
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status);
      const items = (await r.json()).data;
      found.textContent = "";
      items.forEach(g => {
        const im = g.images.fixed_width;
        const b = document.createElement("button");
        b.type = "button";
        const img = document.createElement("img");
        img.src = im.url;
        img.alt = g.title || "ملصق";
        img.loading = "lazy";
        b.appendChild(img);
        // #sk علامة إن دي ملصق مش صورة
        b.onclick = () => sendSticker("https://media.giphy.com/media/" + g.id + "/200w.gif#sk");
        found.appendChild(b);
      });
      if (!items.length) found.innerHTML = '<div class="sk-wide">مفيش نتايج</div>';
      loaded = true;
    } catch (_) {
      found.innerHTML = '<div class="sk-wide">الملصقات مش متاحة دلوقتي، جرّب بعد شوية</div>';
    }
  }
  query.addEventListener("keydown", e => { if (e.key === "Enter") giphy(query.value.trim()); });

  function render() {
    panel.textContent = "";
    panel.appendChild(search);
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
    panel.appendChild(found);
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
  bar.parentElement.insertBefore(panel, bar);
  bar.parentElement.appendChild(picker);

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = "😊";
  toggle.setAttribute("aria-label", "ملصقات");
  toggle.onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden && !loaded) giphy(""); };
  bar.insertBefore(toggle, input);

  // بنفحص بس الرسايل الجديدة، مش كل الرسايل في كل تغيير
  const fix = s => { if (OLD.test(s.textContent)) s.className = "sk"; };
  new MutationObserver(recs => recs.forEach(r => r.addedNodes.forEach(n => {
    if (n.nodeType === 1) n.querySelectorAll(".message > span:not([class])").forEach(fix);
  }))).observe(list, { childList: true, subtree: true });
})();
