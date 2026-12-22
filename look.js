// شكل صفحة المتصلين والغرفة العامة
(() => {
  const $ = id => document.getElementById(id);
  const css = document.createElement("style");
  css.textContent = `
#onlinePage .members-box{background:none!important;border:0!important;padding:0!important;box-shadow:none!important}
#onlinePage .members-box>h3{display:none!important}
#lkRoom{display:block;width:100%;margin:4px 0 8px;padding:12px;border:0;border-radius:999px;background:#2563eb;color:#fff;font-size:16px;font-weight:700}
#onlineUsers .online-user-card{display:flex!important;width:auto!important;margin:0!important;padding:11px 10px!important;border:0!important;border-bottom:1px solid rgba(255,255,255,.08)!important;border-radius:0!important;background:rgba(30,39,58,.92)!important;box-shadow:none!important;min-height:0!important}
#onlineUsers .online-dot{display:none!important}
#onlineUsers .online-name{display:flex!important;flex:1;align-items:center;gap:8px;min-width:0;white-space:nowrap;overflow:hidden;border:0!important;background:none!important;box-shadow:none!important;padding:0!important;font-size:15px!important}
#onlineUsers .online-name .x-flag{order:9;margin-inline-start:auto!important;font-size:20px!important}
#onlineUsers .x-bio{display:none!important}
#publicPage:not([hidden]){position:fixed!important;inset:0;z-index:61;display:flex!important;flex-direction:column;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;max-width:none!important;background:#070d20!important}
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
  document.head.appendChild(css);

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
  head.appendChild(back);
  room.prepend(head);

  const small = head.querySelector("small");
  setInterval(() => {
    const n = document.querySelectorAll("#onlineUsers .online-user-card").length;
    small.textContent = "🟢 " + n + " متصلين الآن";
  }, 2000);
})();
