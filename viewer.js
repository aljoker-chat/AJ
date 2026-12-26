// تكبير الصور: ضغطة على صورة العضو + أزرار التكبير واللف
(() => {
  const box = document.getElementById("imageLightbox");
  const img = document.getElementById("lightboxImg");
  if (!box || !img) return;

  const css = document.createElement("style");
  css.textContent = `
    #lbTools{position:absolute;bottom:calc(20px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);
      display:flex;gap:4px;padding:6px;border-radius:10px;background:#2b2b2e;direction:ltr;z-index:2}
    #lbTools button{width:46px;height:42px;border:0;background:none;color:#fff;font-size:20px}
    #closeLightboxBtn{z-index:2}`;
  document.head.appendChild(css);

  let scale = 1, angle = 0, x = 0, y = 0, last = null;
  const draw = () => img.style.setProperty("transform",
    `translate(${x}px,${y}px) scale(${scale}) rotate(${angle}deg)`, "important");
  const reset = () => { scale = 1; angle = 0; x = y = 0; draw(); };

  const tools = document.createElement("div");
  tools.id = "lbTools";
  const save = async () => {
    try {
      const blob = await (await fetch(img.src)).blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "aljoker-" + Date.now() + "." + ((blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg"));
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    } catch (_) { window.open(img.src, "_blank", "noopener"); }
  };
  [["⬇️", "تحميل الصورة", save],
   ["↻", "لف يمين", () => angle += 90],
   ["↺", "لف شمال", () => angle -= 90],
   ["⤢", "الحجم الأصلي", reset],
   ["➖", "تصغير", () => { scale = Math.max(0.5, scale - 0.25); }],
   ["➕", "تكبير", () => { scale = Math.min(4, scale + 0.25); }]
  ].forEach(([icon, label, fn]) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = icon; b.setAttribute("aria-label", label);
    b.onclick = e => { e.stopPropagation(); fn(); draw(); };
    tools.appendChild(b);
  });
  box.appendChild(tools);
  new MutationObserver(reset).observe(img, { attributes: true, attributeFilter: ["src"] });

  // تحريك الصورة بالإصبع وهي مكبرة
  img.style.touchAction = "none";
  img.addEventListener("pointerdown", e => { last = [e.clientX, e.clientY]; img.setPointerCapture(e.pointerId); });
  img.addEventListener("pointermove", e => {
    if (!last || scale <= 1) return;
    x += e.clientX - last[0]; y += e.clientY - last[1];
    last = [e.clientX, e.clientY]; draw();
  });
  ["pointerup", "pointercancel"].forEach(n => img.addEventListener(n, () => last = null));

  // أي صورة صغيرة دائرية (أو اسمها avatar) تتكبر بالضغط
  document.addEventListener("click", e => {
    const el = e.target;
    if (!(el instanceof HTMLImageElement) || box.contains(el)) return;
    const round = getComputedStyle(el).borderRadius;
    const isAvatar = /avatar/i.test(el.className + " " + el.id + " " + (el.parentElement?.className || ""))
      || (round.includes("%") ? parseFloat(round) >= 40 : parseFloat(round) >= el.width * 0.4 && el.width > 0);
    if (!isAvatar || !el.src) return;
    e.preventDefault(); e.stopPropagation();
    img.src = el.src;
    box.hidden = false;
  }, true);
})();
