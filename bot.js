// مساعد الجوكر: بوت محادثة بردود جاهزة، على جهاز العضو بس
(() => {
  const KEY = "aljoker_bot_v3";
  // حط هنا لينك الـ Worker. لو فاضي البوت يرد بالردود الجاهزة
  const AI_URL = "https://joker-bot.mohamedsayed201452.workers.dev";
  const history = [];
  async function smart(t) {
    if (!AI_URL) return reply(t);
    history.push({ text: t, bot: false });
    try {
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), 12000);
      const r = await fetch(AI_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ history: history.slice(-7) }),
        signal: stop.signal
      });
      clearTimeout(timer);
      const data = await r.json();
      if (!r.ok || !data.text) throw new Error("ai");
      history.push({ text: data.text, bot: true });
      return data.text;
    } catch (_) {
      history.pop();
      return reply(t);
    }
  }
  const R = [
    [/فاضي|مفيش حد|فين الناس/, "فاضي علشان لسه جديد، وبيكون فيه الناس المحترمين اللي زيك 🌹 وتقدر تعزم صحابك."],
    [/بوت|انت مين|إنت مين|حقيقي|انسان|إنسان/, "أنا بوت مساعد مش شخص حقيقي 🤖 بس صاحب الشات ALJOKER موجود، ولو عايزه ابعتله في الخاص."],
    [/سلام|هاي|هلا|مرحب|صباح|مساء|ازيك|إزيك|عامل/, "أهلاً بيك يا غالي، منور شات الجوكر ♠ تحب تعرف إيه؟"],
    [/قص[ةه]|قصص|ستوري/, "دوس «➕ قصة» ونزّل صورة أو كلام. دي أحلى طريقة الناس تعرفك بيها 👌"],
    [/غرف|اوض|أوض/, "من «الغرف» تحت تدخل تتكلم مع الكل. ادخل وقول أنا جديد 👋"],
    [/قفل|اقفل|أقفل|خصوصي|وسائط/, "من الإعدادات ← 🔐 الخصوصية تقفل الخاص أو الوسائط. ولشخص واحد بس: من ⋮ جوه المحادثة."],
    [/حظر|بلوك|مضايق|بيضايق|شتم|ابلاغ|إبلاغ|بلغ/, "متسكتش على حد يضايقك. من ⋮ جوه المحادثة تقدر تحظره، وبلّغ الإدارة وهتراجع."],
    [/خاص|رسال|رساي|اكلم|أكلم/, "من «الرسائل» تكلم أي عضو لوحده. خليك ذوق وهو هيرد لما يفضى 😉"],
    [/نقط|نقاط|متجر|شراء|اشتري|أشتري|لون|اطار|إطار|ايموجي|إيموجي|زخرف/, "كل يوم دخول بنقطة وكل 10 رسايل بنقطة. من الإعدادات ← المتجر: الأسماء بـ100، الإطارات من 50 لـ150، الإيموجي بـ50، ولمدة شهر."],
    [/باسورد|كلمة السر|صور[ةه]|حسابي|نبذ/, "من الإعدادات ← 👤 حسابي تظبط صورتك ونبذتك وبيانات حسابك."],
    [/مشرف|اشراف|إشراف/, "لو حابب تبقى مشرف، قدّم من الإعدادات ← حسابي."],
    [/اقتراح|فكرة/, "عندك فكرة؟ من الإعدادات ← حسابي ← اقترح فكرة، وأكيد هتتقرا."],
    [/شكر|تسلم|حبيبي/, "تسلم يا غالي 🌹 مبسوطين إنك معانا."],
    [/باي|سلامات|ماشي هقفل/, "مع السلامة، مستنيينك تنورنا تاني 👋"]
  ];
  const UNKNOWN = "دي مش عارف أرد عليها 😅 ابعت لـALJOKER في الخاص وهو يساعدك.";
  const reply = t => (R.find(([re]) => re.test(t)) || [0, UNKNOWN])[1];
  const make = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const CSS = `
#jbBox{position:fixed;left:0;right:0;bottom:0;height:78vh;height:78dvh;z-index:9999;display:flex;flex-direction:column;direction:rtl;color:#fff;background:linear-gradient(180deg,#171d3a,#0d1122);border-radius:24px 24px 0 0;box-shadow:0 -10px 40px rgba(0,0,0,.6);overflow:hidden}
#jbBox[hidden],#jbFab[hidden],body.x-in-conv #jbFab{display:none!important}
.jb-head{display:flex;align-items:center;gap:10px;padding:14px;background:linear-gradient(90deg,#6a4cff,#9b6bff)}
.jb-ava{width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;font-size:22px}
.jb-title{flex:1;line-height:1.4}.jb-title small{display:block;opacity:.85;font-size:12px}
.jb-x{width:36px;height:36px;border-radius:50%;border:0;background:rgba(0,0,0,.2);color:#fff;font-size:16px}
.jb-log{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding:14px}
.jb-msg{max-width:82%;padding:10px 14px;line-height:1.7;font-size:15px;border-radius:18px;white-space:pre-wrap;overflow-wrap:anywhere}
.jb-bot{align-self:flex-start;background:#252d52;border-top-right-radius:6px}
.jb-me{align-self:flex-end;background:#6a4cff;border-top-left-radius:6px}
.jb-row{display:flex;flex-wrap:wrap;gap:8px}
.jb-chip{padding:9px 18px;border-radius:999px;border:1px solid #9b6bff;background:rgba(155,107,255,.12);color:#fff;font-size:14px}
.jb-line{display:flex;gap:8px;padding:10px 12px calc(12px + env(safe-area-inset-bottom,0px));background:#11162c}
.jb-input{flex:1;min-width:0;padding:12px 16px;border-radius:999px;border:1px solid #333c66;background:#1b2240;color:#fff;font-size:15px}
.jb-send{width:46px;height:46px;border-radius:50%;border:0;background:#6a4cff;color:#fff;font-size:18px}
#jbFab{position:fixed;left:12px;bottom:calc(130px + env(safe-area-inset-bottom,0px));z-index:60;width:48px;height:48px;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:linear-gradient(135deg,#6a4cff,#9b6bff);font-size:23px;box-shadow:0 6px 18px rgba(0,0,0,.45)}
`;

  function build() {
    document.head.appendChild(make("style", "", CSS));
    const box = make("div");
    box.id = "jbBox";
    const head = make("div", "jb-head");
    const title = make("div", "jb-title");
    title.append(make("strong", "", "مساعد الجوكر ♠"), make("small", "", "بوت · بيرد في أي وقت"));
    const close = make("button", "jb-x", "✖");
    head.append(make("div", "jb-ava", "🤖"), title, close);
    const log = make("div", "jb-log");
    const say = (text, mine) => {
      log.appendChild(make("div", "jb-msg " + (mine ? "jb-me" : "jb-bot"), text));
      log.scrollTop = log.scrollHeight;
    };
    const line = make("div", "jb-line");
    const input = make("input", "jb-input");
    input.placeholder = "اكتب رسالتك...";
    const send = make("button", "jb-send", "➤");
    send.setAttribute("aria-label", "إرسال");
    send.style.transform = "scaleX(-1)";
    let waiting = false;
    const choices = list => {
      const row = make("div", "jb-row");
      list.forEach(([label, fn]) => {
        const b = make("button", "jb-chip", label);
        b.type = "button";
        b.onclick = () => { row.remove(); say(label, true); setTimeout(fn, 500); };
        row.appendChild(b);
      });
      log.appendChild(row);
      log.scrollTop = log.scrollHeight;
    };
    // رسايل ورا بعض بفاصل صغير عشان تتقري
    const talk = (msgs, then) => msgs.forEach((m, i) => setTimeout(() => {
      say(m);
      if (then && i === msgs.length - 1) then();
    }, i * 1600));
    function welcome() {
      const hello = new Date().getHours() < 12 ? "صباح الخير ☀️" : "مساء الخير 🌙";
      talk([hello + " أهلاً بيك في شات الجوكر ♠", "الأول بس، أكلمك بصيغة ولد ولا بنت؟"],
        () => choices([["ولد", () => tour(false)], ["بنت", () => tour(true)]]));
    }
    function tour(girl) {
      talk([
        (girl ? "نورتي" : "نورت") + " المكان 🌹",
        "ممكن تسأل: ليه الشات فاضي؟ علشان لسه جديد، وبيكون فيه الناس المحترمين اللي " + (girl ? "زيِّك" : "زيَّك") + ".",
        "عندنا قصص، وغرف، وخاص، ونقاط تشتري بيها ألوان وزخارف وإطارات.",
        "والاحترام هنا أساس: أي شتيمة تقدر تبلغ عنها والإدارة تراجعها، وتقدر تحظر اللي يضايقك.",
        (girl ? "تحبي تعملي" : "تحب تعمل") + " اسمك مزخرف زي اسمي؟ من الإعدادات ← المتجر بـ100 نقطة. ولنقاط هدية ابعت لـALJOKER في الخاص 🎁",
        girl ? "قوليلي بقى، عاملة إيه وأخبارك إيه؟" : "قولي بقى، عامل إيه وأخبارك إيه؟"
      ], () => { waiting = true; });
    }
    function afterMood(t) {
      waiting = false;
      const sad = /زعلان|مخنوق|تعبان|وحش|مش كويس|مش تمام|حزين|متضايق/.test(t);
      talk([
        sad ? "ألف سلامة عليك، ربنا يروق البال 🤍" : "يا رب دايماً بخير 🌹",
        "لو ليك صحاب في مكان تاني، اعزمهم هنا وتتكلموا مع بعض."
      ], () => choices([["🔗 انسخ لينك الشات", () => {
        const url = location.origin + location.pathname;
        navigator.clipboard.writeText(url).then(
          () => say("اتنسخ ✅ ابعته لصحابك."),
          () => say("انسخ اللينك ده: " + url));
      }]]));
    }
    const submit = () => {
      const t = input.value.trim();
      if (!t) return;
      say(t, true);
      input.value = "";
      if (waiting) setTimeout(() => afterMood(t), 600);
      else smart(t).then(answer => say(answer));
    };
    send.onclick = submit;
    input.onkeydown = e => { if (e.key === "Enter") submit(); };
    line.append(input, send);
    box.append(head, log, line);
    box.hidden = true;

    const fab = make("button", "", "🤖");
    fab.id = "jbFab";
    const open = on => { box.hidden = !on; fab.hidden = on; };
    fab.onclick = () => open(true);
    close.onclick = () => {
      try { localStorage.setItem(KEY, "1"); } catch (_) {}
      open(false);
    };
    document.body.append(box, fab);
    let seen = false;
    try { seen = Boolean(localStorage.getItem(KEY)); } catch (_) {}
    if (seen) say("أهلاً بيك تاني 🌹 اسألني عن أي حاجة في الشات.");
    else welcome();
    if (AI_URL) say("ملحوظة: كلامك معايا بيتبعت لخدمة ذكاء اصطناعي من جوجل وممكن يستخدموه في تحسينها، فما تكتبش حاجات شخصية.");
    open(!seen);
  }
  // يستنى لحد ما العضو يدخل الشات
  const timer = setInterval(() => {
    const chat = document.getElementById("chatSection");
    if (chat && !chat.hidden) { clearInterval(timer); setTimeout(build, 1500); }
  }, 1000);
})();
