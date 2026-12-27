// صورة الدخول، وصفحة المتصلين، وكروت المحتوى المطوية
(() => {
  const css = document.createElement("style");
  css.textContent = `
#authSection:not([hidden]){min-height:calc(100dvh - 120px);display:flex;flex-direction:column;justify-content:center;padding-top:4px !important;padding-bottom:4px !important;background:linear-gradient(rgba(0,0,0,.05) 20%,rgba(0,0,0,.85) 60%),url(login-bg.jpg) center top/cover no-repeat fixed !important}
#authSection input,#authSection select{background:rgba(10,10,16,.8) !important}
#setLog{display:none !important}
/* كل كروت الإعدادات مطوية: دوس على العنوان تفتح */
#settingsPage .set-card:has(>h4):not(#xMeCard){padding:10px 12px !important;margin:6px 0 !important}
#settingsPage .set-card:has(>h4):not(.ux-open):not(#xMeCard)>:not(h4){display:none !important}
#settingsPage .set-card>h4{cursor:pointer;margin:0 !important}
#settingsPage .set-card>h4::after{content:" ▾";opacity:.6}
#settingsPage .set-card.ux-open>h4{margin-bottom:8px !important}
#xSetTabs{gap:4px !important}
#xSetTabs button{padding:8px 8px !important;font-size:12px !important}
/* قايمة المحادثات مضغوطة */
#privateChatsList .private-chat-item{padding:6px 10px !important;margin:4px 0 !important;min-height:0 !important}
#privateChatsList .private-chat-top,#privateChatsList .private-chat-top>span:first-child{display:flex !important;flex-direction:row !important;align-items:center;gap:6px}
#privateChatsList .private-chat-top>span:first-child>*{margin:0 !important}
#privateChatsList .private-chat-last-msg{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:2px 0 0 !important}
/* الدخول: كله ظاهر من غير تمرير */
#authSection:not([hidden]) h2{font-size:16px !important;margin:0 0 6px !important;text-align:center}
#authSection:not([hidden]) input,#authSection:not([hidden]) select,#authSection:not([hidden]) button{margin:4px 0 !important;padding:8px 12px !important;min-height:0 !important;height:40px !important;font-size:14px !important}
#authSection #message{margin:2px 0 !important;font-size:12px}
#onlineUsers{display:grid !important;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;max-height:none !important;height:auto !important;overflow:visible !important}
#onlineUsers>:not(.online-user-card){grid-column:1/-1}
#onlineUsers .online-user-card{display:flex !important;flex-direction:column;align-items:center;gap:2px;padding:6px 2px !important;margin:0 !important;min-width:0;text-align:center}
#onlineUsers .online-user-card img{width:40px !important;height:40px !important}
#onlineUsers .online-user-card *{font-size:11px !important;max-width:100%}`;
  document.head.appendChild(css);
  document.addEventListener("click", e => {
    const h = e.target.closest && e.target.closest("#settingsPage .set-card > h4");
    if (h) h.parentElement.classList.toggle("ux-open");
    // فتح تبويب الرسائل يبدأ من أول محادثة
    const t = e.target.closest && e.target.closest('[data-k="private"], #privateTab');
    if (t) [60, 400].forEach(ms => setTimeout(() => {
      window.scrollTo(0, 0);
      for (let n = document.getElementById("privateChatsList"); n; n = n.parentElement) n.scrollTop = 0;
    }, ms));
  });
})();
