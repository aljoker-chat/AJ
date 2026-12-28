// ملصقات العام والخاص: بحث فوري، تصنيفات، المستخدمة مؤخراً، المفضلة، وملصقاتي
(() => {
  const KEY = "aljoker_stickers", RECENT = "aljoker_sk_recent", FAV = "aljoker_sk_fav";
  const GIPHY_KEY = "XEzk3WH9yh8quNgUYQT20VCZ8T2Bxh3u";
  // الملصقات النصية القديمة اللي اتبعتت قبل كده
  const OLD = /^(☀️|🌙|🌹|👋|😂|😍|👏|🤝|☕|😴|🥺|😎|🎉|🤲|💔|✌️) (صباح الخير|مساء الخير|منورين|أنا جيت|ههههه|تحفة|برافو|حبيبي|تشرب قهوة؟|هنام|وحشتوني|الجوكر وصل|مبروك|ربنا معاك|زعلان|سلام)$/u;
  const load = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (_) { return []; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  const sel = tail => ["#messages", "#privateMessages"].map(l => "body #chatSection " + l + " " + tail).join(",");
  const css = el("style");
  css.textContent =
    ".sk-panel{display:flex;flex-direction:column;gap:6px;max-height:46vh;padding:6px 0;direction:rtl}" +
    ".sk-panel[hidden]{display:none!important}" +
    ".sk-panel .sk-row{display:flex;gap:6px;overflow-x:auto;flex-shrink:0}" +
    ".sk-panel .sk-row button{width:auto!important;flex-shrink:0;margin:0;padding:6px 11px!important;border:0;border-radius:999px;background:rgba(255,255,255,.08);color:#fff;font-size:13px}" +
    ".sk-panel .sk-row button.on{background:#4a55c8}" +
    ".sk-panel input[type=search]{width:100%!important;box-sizing:border-box;flex-shrink:0;padding:9px 14px;border-radius:999px;border:1px solid #333c66;background:#1b2240;color:#fff}" +
    ".sk-panel .sk-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;overflow-y:auto;min-height:90px;max-height:28vh}" +
    ".sk-panel .sk-grid button{width:auto!important;min-width:0!important;height:auto!important;margin:0;aspect-ratio:1;padding:4px!important;border:0;border-radius:14px;background:rgba(255,255,255,.07);color:#fff;font-size:28px;-webkit-touch-callout:none;user-select:none}" +
    ".sk-panel img{width:100%;height:100%;object-fit:contain;pointer-events:none}" +
    ".sk-panel .sk-note{grid-column:1/-1;color:#9aa6c5;font-size:12px;text-align:center}" +
    ".sk-panel .sk-grid .sk-more{grid-column:1/-1;aspect-ratio:auto;font-size:13px;padding:9px!important}" +
    sel('.message:has(>img[src$="#sk"])') + "," + sel('.message:has(>img[src^="data:image/webp"])') +
      "{background:transparent!important;box-shadow:none!important}" +
    sel('.message>img[src$="#sk"]') + "," + sel('.message>img[src^="data:image/webp"]') +
      "{width:96px!important;height:96px!important;max-width:96px!important;object-fit:contain!important;background:transparent!important}" +
    sel(".message .sk") + "{display:block;font-size:40px}";
  document.head.appendChild(css);

  // تصغير الصورة لمقاس ملصق مع الحفاظ على الشفافية
  async function toSticker(file) {
    const img = await createImageBitmap(file);
    const size = 320, k = Math.min(size / img.width, size / img.height);
    const canvas = el("canvas");
    canvas.width = canvas.height = size;
    const w = img.width * k, h = img.height * k;
    canvas.getContext("2d").drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    return canvas.toDataURL("image/webp", 0.8);
  }
  function dataToBlob(data) {
    const bytes = atob(data.split(",")[1]);
    return new Blob([Uint8Array.from(bytes, c => c.charCodeAt(0))], { type: "image/webp" });
  }

  // نتائج GIPHY بتتحفظ مؤقتاً عشان ما نكررش نفس الطلب
  const cache = {};
  async function fetchGiphy(q, offset) {
    const id = q + "|" + offset;
    if (cache[id]) return cache[id];
    let url = "https://api.giphy.com/v1/stickers/" + (q ? "search" : "trending") +
      "?rating=g&limit=24&offset=" + offset + "&api_key=" + GIPHY_KEY;
    if (q) url += "&lang=" + (/[\u0600-\u06FF]/.test(q) ? "ar" : "en") + "&q=" + encodeURIComponent(q);
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    return (cache[id] = (await r.json()).data.map(g => ({
      src: "https://media.giphy.com/media/" + g.id + "/200w.gif#sk",  // #sk علامة إن دي ملصق
      thumb: g.images.fixed_width.url
    })));
  }

  function setup(scope, pageId, listId, inputId) {
    const list = document.getElementById(listId);
    const bar = document.querySelector("#" + pageId + " .send");
    const input = document.getElementById(inputId);
    if (!list || !bar || !input) return;

    let tab = "gif", serial = 0, timer = null, sending = false;
    const panel = el("div", "sk-panel");
    panel.hidden = true;
    const search = el("input");
    search.type = "search";
    search.placeholder = "🔍 دور على ملصق: ضحك، حب، love...";
    const tabs = el("div", "sk-row"), chips = el("div", "sk-row"), grid = el("div", "sk-grid");
    const credit = el("div", "sk-note", "Powered By GIPHY");
    const picker = el("input");
    picker.type = "file";
    picker.accept = "image/*";
    picker.multiple = true;
    picker.hidden = true;
    panel.append(search, tabs, chips, grid, credit);

    async function send(src) {
      if (sending) return;
      sending = true;
      panel.hidden = true;
      try {
        if (!window.__jokerSticker) return alert("اقفل الشات وافتحه تاني.");
        const blob = src.startsWith("data:") ? dataToBlob(src) : null;
        const error = await window.__jokerSticker(src, blob, scope);
        if (error) return alert(error);
        if (error === "") save(RECENT, [src].concat(load(RECENT).filter(x => x !== src)).slice(0, src.startsWith("data:") ? 12 : 24));
      } catch (_) {
        alert("الملصق ما اتبعتش، حاول تاني.");
      } finally { sending = false; }
    }

    function hold(src) {
      if (tab === "mine") {
        if (confirm("تمسح الملصق ده؟")) { save(KEY, load(KEY).filter(x => x !== src)); show(); }
        return;
      }
      const favs = load(FAV), has = favs.includes(src);
      if (!confirm(has ? "تشيله من المفضلة؟" : "تضيفه للمفضلة؟")) return;
      if (!save(FAV, has ? favs.filter(x => x !== src) : [src].concat(favs).slice(0, 30))) alert("مساحة الملصقات اتملت.");
      show();
    }

    function tile(src, thumb) {
      const b = el("button");
      b.type = "button";
      const img = el("img");
      img.src = thumb || src;
      img.alt = "ملصق";
      img.loading = "lazy";
      b.appendChild(img);
      let held = false, t;
      const stop = () => clearTimeout(t);
      b.addEventListener("pointerdown", () => { held = false; t = setTimeout(() => { held = true; hold(src); }, 700); });
      ["pointerup", "pointerleave", "pointercancel"].forEach(ev => b.addEventListener(ev, stop));
      b.addEventListener("contextmenu", e => e.preventDefault());
      b.onclick = () => { if (!held) send(src); };
      return b;
    }

    async function giphy(q, offset, mine) {
      const note = el("div", "sk-note", "جاري التحميل...");
      grid.appendChild(note);
      try {
        const items = await fetchGiphy(q, offset);
        if (mine !== serial) return;
        note.remove();
        items.forEach(g => grid.appendChild(tile(g.src, g.thumb)));
        if (!items.length && !offset) grid.appendChild(el("div", "sk-note", "مفيش نتايج"));
        if (items.length === 24) {
          const more = el("button", "sk-more", "عرض المزيد ⬇️");
          more.type = "button";
          more.onclick = () => { more.remove(); giphy(q, offset + 24, mine); };
          grid.appendChild(more);
        }
      } catch (_) {
        if (mine === serial) note.textContent = "الملصقات مش متاحة دلوقتي، جرّب بعد شوية";
      }
    }

    function show() {
      const mine = ++serial;
      grid.textContent = "";
      grid.scrollTop = 0;
      Array.from(tabs.children).forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
      chips.style.display = tab === "gif" ? "" : "none";
      credit.hidden = tab === "mine";
      if (tab === "gif") return giphy(search.value.trim(), 0, mine);
      if (tab === "mine") {
        const add = el("button", "", "➕");
        add.type = "button";
        add.onclick = () => picker.click();
        grid.appendChild(add);
      }
      const items = load(tab === "mine" ? KEY : tab === "fav" ? FAV : RECENT);
      items.forEach(src => grid.appendChild(tile(src)));
      if (!items.length && tab !== "mine") {
        grid.appendChild(el("div", "sk-note", tab === "fav" ? "دوس مطوّل على أي ملصق عشان تضيفه للمفضلة" : "لسه ما بعتش ملصقات"));
      }
    }

    [["gif", "✨ متحركة"], ["recent", "🕘 الأخيرة"], ["fav", "⭐ المفضلة"], ["mine", "🖼️ ملصقاتي"]].forEach(([id, label]) => {
      const b = el("button", "", label);
      b.type = "button";
      b.dataset.tab = id;
      b.onclick = () => { tab = id; show(); };
      tabs.appendChild(b);
    });
    ["الأكثر رواجاً", "ضحك", "حب", "صباح الخير", "مساء الخير", "زعل", "سلام", "شكراً", "عيد ميلاد"].forEach((label, i) => {
      const b = el("button", "", label);
      b.type = "button";
      b.onclick = () => { search.value = i ? label : ""; show(); };
      chips.appendChild(b);
    });

    // البحث وانت بتكتب
    search.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => { tab = "gif"; show(); }, 600);
    });
    search.addEventListener("keydown", e => {
      if (e.key === "Enter") { clearTimeout(timer); tab = "gif"; show(); }
    });

    picker.onchange = async () => {
      const items = load(KEY);
      for (const file of picker.files) {
        try { items.unshift(await toSticker(file)); } catch (_) { alert("مقدرتش أفتح الصورة دي."); }
      }
      picker.value = "";
      if (!save(KEY, items.slice(0, 30))) alert("مساحة الملصقات اتملت، امسح شوية.");
      show();
    };

    bar.parentElement.insertBefore(panel, bar);
    bar.parentElement.appendChild(picker);

    const toggle = el("button", scope === "private" ? "icon-btn" : "", "😊");
    toggle.type = "button";
    toggle.setAttribute("aria-label", "ملصقات");
    toggle.onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden) show(); };
    bar.insertBefore(toggle, input);
    input.addEventListener("focus", () => { panel.hidden = true; });
    // لما تخرج من المحادثة اللوحة تتقفل
    new MutationObserver(() => { if (document.getElementById(pageId).hidden) panel.hidden = true; })
      .observe(document.getElementById(pageId), { attributes: true, attributeFilter: ["hidden"] });

    // بنفحص بس الرسايل الجديدة
    const fix = s => { if (OLD.test(s.textContent)) s.className = "sk"; };
    new MutationObserver(recs => recs.forEach(r => r.addedNodes.forEach(n => {
      if (n.nodeType === 1) n.querySelectorAll(".message > span:not([class])").forEach(fix);
    }))).observe(list, { childList: true, subtree: true });
  }

  setup("public", "publicPage", "messages", "messageInput");
  setup("private", "privateChatPage", "privateMessages", "privateMessageInput");
})();
