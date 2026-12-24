// زراير شريط الكتابة في الغرفة العامة (❌ 🎮 😊 GIF 🎤 📷) بتتجمع في كارت واحد، والزرار ⋮ بيفتحه
(() => {
  const bar = document.querySelector("#publicPage .send");
  const send = document.getElementById("sendBtn");
  if (!bar || !send) return;

  const css = document.createElement("style");
  css.textContent = `
#pbMore{width:44px;height:44px;border-radius:50%;border:0;background:#6a4cff;color:#fff;font-size:22px;font-weight:900;flex:0 0 44px;line-height:1}
#pbCard{position:fixed;bottom:calc(74px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);z-index:300600;display:none;grid-template-columns:repeat(3,56px);gap:10px;padding:12px;border-radius:18px;background:#1b2240;box-shadow:0 8px 30px rgba(0,0,0,.5);direction:rtl}
#pbCard.on{display:grid}
#pbCard>*{width:56px!important;height:56px!important;min-width:0!important;margin:0!important;padding:0!important;border-radius:16px!important;font-size:22px!important;display:flex;align-items:center;justify-content:center}
`;
  document.head.appendChild(css);

  const card = document.createElement("div");
  card.id = "pbCard";
  document.body.appendChild(card);

  const more = document.createElement("button");
  more.type = "button";
  more.id = "pbMore";
  more.textContent = "⋮";
  more.setAttribute("aria-label", "المزيد");
  more.onclick = e => { e.stopPropagation(); card.classList.toggle("on"); };
  bar.insertBefore(more, send.nextSibling);

  // لما أي زرار يتضاف للشريط، ننقله للكارت
  const sweep = () => {
    [...bar.children].forEach(n => {
      if (n.tagName !== "BUTTON" || n === send || n === more) return;
      card.appendChild(n);
    });
  };
  new MutationObserver(sweep).observe(bar, { childList: true });
  sweep();

  // أي ضغطة جوه الكارت بتقفله، والأكشن بيشتغل
  card.addEventListener("click", () => card.classList.remove("on"));
  document.addEventListener("click", e => {
    if (!card.contains(e.target) && e.target !== more) card.classList.remove("on");
  });
})();
