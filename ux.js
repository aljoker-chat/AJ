// صورة الدخول، وصفحة المتصلين، وكروت المحتوى المطوية
(() => {
  const css = document.createElement("style");
  css.textContent = `
#authSection:not([hidden]){min-height:100dvh;padding-top:38vh;background:linear-gradient(rgba(0,0,0,.05) 20%,rgba(0,0,0,.85) 60%),url(login-bg.jpg) center top/cover no-repeat fixed !important}
#authSection input,#authSection select{background:rgba(10,10,16,.8) !important}
#setLog{display:none !important}
.set-card.ux-col>:not(h4){display:none !important}
.set-card.ux-can>h4{cursor:pointer;margin:0}
.set-card.ux-can>h4::after{content:" ▾"}
#onlineUsers{display:grid !important;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;max-height:none !important;height:auto !important;overflow:visible !important}
#onlineUsers>:not(.online-user-card){grid-column:1/-1}
#onlineUsers .online-user-card{display:flex !important;flex-direction:column;align-items:center;gap:2px;padding:6px 2px !important;margin:0 !important;min-width:0;text-align:center}
#onlineUsers .online-user-card img{width:40px !important;height:40px !important}
#onlineUsers .online-user-card *{font-size:11px !important;max-width:100%}`;
  document.head.appendChild(css);
  setInterval(() => ["xChatViewer", "setWords", "xPinCard", "setBroadcast", "setModeration", "xStoryAdmin", "xModLog"].forEach(id => {
    const c = document.getElementById(id), h = c && c.querySelector(":scope > h4");
    if (!h || h.dataset.ux) return;
    h.dataset.ux = "1"; c.classList.add("ux-can", "ux-col");
    h.addEventListener("click", () => c.classList.toggle("ux-col"));
  }), 1500);
})();
