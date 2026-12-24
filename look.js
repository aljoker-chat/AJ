// شكل صفحة المتصلين والغرفة العامة
(() => {
  const theme = document.createElement("style");
  theme.textContent = "body #chatSection{background:linear-gradient(180deg,#0b2a3a,#1d1442)!important}";
  document.head.appendChild(theme);
  const $ = id => document.getElementById(id);
  const css = document.createElement("style");
  css.textContent = `
#onlinePage .members-box{background:none!important;border:0!important;padding:0!important;box-shadow:none!important}
#onlinePage .members-box>h3{display:none!important}
#lkRoom{display:block;width:100%;margin:4px 0 8px;padding:12px;border:0;border-radius:999px;background:#2563eb;color:#fff;font-size:16px;font-weight:700}
#onlineUsers .online-user-card{display:flex!important;width:auto!important;margin:0!important;padding:11px 10px!important;border:0!important;border-bottom:1px solid rgba(255,255,255,.08)!important;border-radius:0!important;background:rgba(30,39,58,.92)!important;box-shadow:none!important;min-height:0!important}
#onlineUsers .online-dot{display:none!important}
#onlineUsers .online-name{display:flex!important;flex:1;align-items:center;gap:8px;min-width:0;white-space:nowrap;overflow:hidden;border:0!important;box-shadow:none!important;padding:0!important;font-size:15px!important}
#onlineUsers .online-name .x-flag{order:9;margin-inline-start:auto!important;font-size:20px!important}
#onlineUsers .x-bio{display:none!important}
body #chatSection #publicPage#publicPage:not([hidden]){position:fixed!important;inset:0;z-index:61;display:flex!important;flex-direction:column;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;max-width:none!important;background:#070d20!important}
#publicPage .messages-title{display:none!important}
.lk-head{flex:0 0 auto;display:flex;align-items:center;gap:12px;direction:rtl;padding:12px 14px;background:#111a33;color:#fff;border-bottom:1px solid rgba(255,255,255,.1)}
.lk-back{border:0;background:none;color:#fff;font-size:24px;padding:0 6px}
.lk-ico{width:46px;height:46px;border-radius:14px;background:#1b2a57;display:flex;align-items:center;justify-content:center;font-size:22px}
.lk-title{flex:1;line-height:1.4;text-align:right}.lk-title small{display:block;color:#9aa6c5;font-size:12px}
#publicPage #messages{flex:1 1 auto!important;min-height:0!important;height:auto!important;max-height:none!important;overflow-y:auto;margin:0!important;padding:10px!important;border:0!important;background:transparent!important}
#publicPage #messages .message{background:#1e2942!important;border:0!important;border-radius:18px!important;box-shadow:none!important}
#publicPage #messages .quoted-reply-box{background:#141d33!important;border-radius:12px!important;border-inline-start:3px solid #60a5fa!important}
#publicPage .composer-wrapper{flex:0 0 auto;margin:0!important;padding:8px 10px calc(10px + env(safe-area-inset-bottom,0px))!important;background:#070d20!important}
#publicPage #messageInput{border-radius:999px!important;background:#1e2942!important;border:0!important;color:#fff!important;padding:13px 16px!important}
#publicPage #sendBtn{border-radius:999px!important}
`;
  const M = "body #chatSection :is(#messages,#privateMessages)";
  css.textContent += `
body #imageLightbox{z-index:200000!important}
body #imageLightbox:not([hidden]){position:fixed!important;inset:0;display:flex!important;align-items:center;justify-content:center;background:rgba(0,0,0,.95)!important}
body #imageLightbox img{max-width:100%;max-height:100%;object-fit:contain}
#xSenders{display:none!important}
.lk-head #clearPublicChatBtn:not([hidden]){width:auto!important;margin:0!important;padding:6px 10px!important;font-size:12px!important}
${M}{gap:8px!important}
${M} .message-row{flex:0 0 auto!important;height:auto!important}
${M} .message{max-width:82%!important;padding:8px 12px!important;font-size:15px!important;line-height:1.6!important;border-radius:18px!important;box-shadow:none!important;overflow:hidden}
${M} .message strong{display:flex!important;flex-wrap:wrap;align-items:center;gap:5px;direction:rtl;min-height:0!important;padding:0!important;margin:0 0 3px!important;border:0!important;box-shadow:none!important;font-size:14px!important;line-height:1.5!important}
${M} .message strong *{font-size:13px!important;line-height:1.4!important}
${M} .message strong::before,${M} .message strong::after{font-size:12px!important}
${M} .message strong>.x-av{position:static!important;translate:none!important;order:-1;width:28px!important;height:28px!important;margin:0!important}
${M} .message strong>.x-fw{position:static!important;translate:none!important;scale:1!important;order:-1;width:28px!important;height:28px!important;margin:0!important}
${M} .message strong>.x-fw>.x-av{width:26px!important;height:26px!important;border-width:2px!important}
${M} .message strong>.x-fw>:not(.x-av){display:none!important}
${M} .chat-image{max-width:220px!important;max-height:260px!important;object-fit:cover;cursor:pointer}
`;
  // نفس شكل محادثة البوت
  const P = "body #chatSection #publicPage#publicPage";
  css.textContent += `
${P}:not([hidden]){background:linear-gradient(180deg,#171d3a,#0d1122)!important}
${P} .lk-head{background:linear-gradient(90deg,#6a4cff,#9b6bff);border:0}
${P} .lk-head small{color:#fff;opacity:.85}
${P} .lk-ico{border-radius:50%;background:rgba(255,255,255,.2)}
${P} #messages{direction:rtl}
${P} #messages .message-row{display:flex!important;direction:rtl;align-self:stretch!important;justify-content:flex-start!important;width:100%!important;margin:0!important}
${P} #messages .message-row.sent{justify-content:flex-end!important}
${P} #messages .message{margin:0!important;background:#252d52!important;border-top-right-radius:6px!important}
${P} #messages .message-row.sent .message{background:#6a4cff!important;border-radius:18px!important;border-top-left-radius:6px!important}
${P} .composer-wrapper{background:#11162c!important}
${P} #messageInput{background:#1b2240!important;border:1px solid #333c66!important;min-width:0}
${P} .send button{width:44px!important;height:44px!important;min-width:44px!important;flex:0 0 44px!important;padding:0!important;border-radius:50%!important;background:#6a4cff!important}
${P} #sendBtn{font-size:0!important}
${P} #sendBtn::after{content:"➤";display:inline-block;font-size:19px;transform:scaleX(-1)}
`;
  document.head.appendChild(css);

  // يفضل عند آخر رسالة، إلا لو انت طلعت تقرا القديم
  ["messages", "privateMessages"].forEach(id => {
    const list = $(id);
    if (!list) return;
    const boxes = [list, id === "privateMessages" ? $("privateMessagesContainer") : null].filter(Boolean);
    let stick = true, touched = 0;
    const down = () => { if (stick) requestAnimationFrame(() => boxes.forEach(b => { b.scrollTop = b.scrollHeight; })); };
    boxes.forEach(b => {
      ["touchstart", "touchmove", "wheel"].forEach(ev => b.addEventListener(ev, () => { touched = Date.now(); }, { passive: true }));
      b.addEventListener("scroll", () => {
        if (Date.now() - touched < 1500) stick = b.scrollHeight - b.scrollTop - b.clientHeight < 120;
      }, { passive: true });
    });
    new MutationObserver(down).observe(list, { childList: true });
    list.addEventListener("load", down, true);
    const page = $(id === "messages" ? "publicPage" : "privateChatPage");
    if (page) new MutationObserver(() => { if (!page.hidden) { stick = true; setTimeout(down, 100); } })
      .observe(page, { attributes: true, attributeFilter: ["hidden"] });
  });

  const button = (cls, text) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.textContent = text;
    return b;
  };
  const page = $("onlinePage"), room = $("publicPage");
  if (!page || !room) return;

  const open = button("", "👥 الغرفة العامة");
  open.id = "lkRoom";
  open.onclick = () => $("publicTab") && $("publicTab").click();
  page.prepend(open);

  const head = document.createElement("div");
  head.className = "lk-head";
  head.innerHTML = '<div class="lk-ico">👥</div><div class="lk-title"><strong>الغرفة العامة</strong><small></small></div>';
  const back = button("lk-back", "←");
  back.setAttribute("aria-label", "رجوع");
  back.onclick = () => $("onlineTab") && $("onlineTab").click();
  head.prepend(back); // السهم على اليمين
  room.prepend(head);

  const small = head.querySelector("small");
  const clear = $("clearPublicChatBtn");
  if (clear) head.appendChild(clear);
  // العدد الحقيقي للي في الغرفة دلوقتي
  setInterval(() => {
    const bar = $("xSenders");
    const found = bar && bar.textContent.match(/\((\d+)\)/);
    small.textContent = found ? "🟢 " + found[1] + " هنا الآن" : "";
  }, 6000);
})();
