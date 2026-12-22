// ملصقات الغرفة العامة: بتتبعت كرسالة عادية (فالكتم والقواعد شغالين عليها)
(() => {
  const LIST = [
    ["☀️", "صباح الخير"], ["🌙", "مساء الخير"], ["🌹", "منورين"], ["👋", "أنا جيت"],
    ["😂", "ههههه"], ["😍", "تحفة"], ["👏", "برافو"], ["🤝", "حبيبي"],
    ["☕", "تشرب قهوة؟"], ["😴", "هنام"], ["🥺", "وحشتوني"], ["😎", "الجوكر وصل"],
    ["🎉", "مبروك"], ["🤲", "ربنا معاك"], ["💔", "زعلان"], ["✌️", "سلام"]
  ];
  const TEXTS = new Set(LIST.map(([e, t]) => e + "\n" + t));
  const list = document.getElementById("messages");
  const bar = document.querySelector("#publicPage .send");
  const input = document.getElementById("messageInput");
  const send = document.getElementById("sendBtn");
  if (!list || !bar || !input || !send) return;

  const css = document.createElement("style");
  css.textContent = `
#skPanel{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-height:36vh;overflow-y:auto;padding:8px 0;direction:rtl}
#skPanel[hidden]{display:none!important}
#skPanel button{width:auto;margin:0;padding:8px 2px;border:0;border-radius:16px;background:#252d52;color:#fff;font-size:11px;white-space:pre-line;line-height:1.5}
#skPanel button::first-line{font-size:30px}
body #chatSection #messages .message .sk{display:block;text-align:center;white-space:pre-line;font-size:17px;font-weight:700;line-height:1.5;min-width:110px}
body #chatSection #messages .message .sk::first-line{font-size:56px}
`;
  document.head.appendChild(css);

  const panel = document.createElement("div");
  panel.id = "skPanel";
  panel.hidden = true;
  LIST.forEach(([emoji, text]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = emoji + "\n" + text;
    b.onclick = () => {
      const draft = input.value;
      input.value = emoji + "\n" + text;
      // خانة الكتابة سطر واحد وبتشيل السطر الجديد
      if (!input.value.includes("\n")) input.value = emoji + " " + text;
      send.click();
      input.value = draft;
      panel.hidden = true;
    };
    panel.appendChild(b);
  });
  bar.parentElement.insertBefore(panel, bar);

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = "😊";
  toggle.setAttribute("aria-label", "ملصقات");
  toggle.onclick = () => { panel.hidden = !panel.hidden; };
  bar.insertBefore(toggle, input);

  // اعرض الملصقات بحجم كبير
  const ONE_LINE = new Map(LIST.map(([e, t]) => [e + " " + t, e + "\n" + t]));
  const paint = () => list.querySelectorAll(".message > span:not([class])").forEach(s => {
    const text = ONE_LINE.get(s.textContent) || s.textContent;
    if (!TEXTS.has(text)) return;
    s.textContent = text;
    s.className = "sk";
  });
  new MutationObserver(paint).observe(list, { childList: true, subtree: true });
  paint();
})();
