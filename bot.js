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
  const css = (e, s) => { e.style.cssText = s; return e; };
  const make = (tag, style, text) => {
    const e = css(document.createElement(tag), style);
    if (text) e.textContent = text;
    return e;
  };

  function build() {
    const box = make("div", "position:fixed;left:10px;right:10px;bottom:90px;z-index:9999;background:#1b2236;color:#fff;border:1px solid #7c6cff;border-radius:16px;padding:12px;box-shadow:0 8px 30px rgba(0,0,0,.5)");
    box.dir = "rtl";
    const head = make("div", "display:flex;justify-content:space-between;margin-bottom:8px");
    const close = make("button", "background:none;border:0;color:#fff;font-size:18px", "✖");
    head.append(make("strong", "", "🤖 مساعد الجوكر (بوت)"), close);
    const log = make("div", "max-height:35vh;overflow-y:auto;display:flex;flex-direction:column;gap:6px");
    const say = (text, mine) => {
      log.appendChild(make("div", "padding:8px 11px;border-radius:12px;max-width:85%;background:" + (mine ? "#7c6cff;align-self:flex-start" : "#2b3656;align-self:flex-end"), text));
      log.scrollTop = log.scrollHeight;
    };
    const line = make("div", "display:flex;gap:6px;margin-top:8px");
    const input = make("input", "flex:1;min-width:0;padding:10px;border-radius:10px;border:0;background:#fff;color:#000");
    input.placeholder = "اكتب هنا...";
    const send = make("button", "padding:0 14px;border-radius:10px;border:0;background:#7c6cff;color:#fff", "إرسال");
    let waiting = false;
    const choices = list => {
      const row = make("div", "display:flex;flex-wrap:wrap;gap:6px");
      list.forEach(([label, fn]) => {
        const b = make("button", "padding:8px 12px;border-radius:999px;border:1px solid #7c6cff;background:none;color:#fff", label);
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

    const fab = make("button", "position:fixed;left:12px;bottom:90px;z-index:9998;width:48px;height:48px;border-radius:50%;border:0;background:#7c6cff;font-size:22px", "🤖");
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
