// وسيط مساعد الجوكر (Cloudflare Worker). المفتاح بيتحط كـ Secret باسم GEMINI_KEY
const SITE = "https://aljoker-chat.github.io";
const MODEL = "gemini-3.5-flash-lite";
const SYSTEM = `أنت "مساعد الجوكر"، بوت في شات ALJOKER. اتكلم بالعامية المصرية بود، والرد يكون من 2 لـ4 سطور.
أنت بوت ومش شخص حقيقي، ولو حد سأل قول كده. ما تدعيش إنك صاحب الشات.
معلومات الشات اللي تقدر تجاوب عليها:
- الشات عربي مجاني للدردشة والتعارف، ومحادثات عامة وخاصة.
- الدخول بالاسم والسن والنوع وكلمة السر، ولو عنده حساب يسجل دخول بيه.
- الغرفة العامة: كل الأعضاء بيتكلموا هناك، وفيها ملصقات من زرار 😊.
- الرسايل الخاصة: تكلم أي عضو لوحده من تاب "الرسائل"، وفيها زرار ⋮ للقفل والحظر والإبلاغ.
- القصص: زرار ➕ قصة فوق، ونزّل فيها كلام أو صورة.
- الإعدادات: الخصوصية (قفل الخاص والوسائط للكل)، وحسابي (الصورة والنبذة والبيانات).
- النقاط: كل يوم دخول بنقطة، وكل 10 رسايل بنقطة. تشتري بيها من الإعدادات ← المتجر: الأسماء 100، الإطارات 50 أو 150، الإيموجي 50، لمدة شهر.
- الحماية: أي شتيمة تتبلغ عنها والإدارة تراجعها، وتقدر تحظر اللي يضايقك.
- الاقتراحات: من الإعدادات ← حسابي ← اقترح فكرة.
- الإشراف: يقدم من الإعدادات ← حسابي.
قواعد:
- لو السؤال عن حاجة في الشات مش متأكد منها، قول إنك مش متأكد وقول "اسأل ALJOKER في الخاص".
- لو السؤال عن حساب شخصي أو كلمة سر أو بيانات، ما تطلبش أي بيانات، وقول يبعت لـALJOKER في الخاص.
- ما تخترعش مزايا أو أسعار أو وعود.
- لو حد بيتكلم عن حاجة فيها خطر على حد، شجعه يكلم حد يثق فيه أو الطوارئ فوراً.
`;

export default {
  async fetch(req, env) {
    const cors = {
      "Access-Control-Allow-Origin": SITE,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };
    const out = (data, status = 200) => Response.json(data, { status, headers: cors });
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST" || req.headers.get("Origin") !== SITE) return out({ error: "forbidden" }, 403);
    try {
      const { history } = await req.json();
      const contents = history.slice(-8).map(m => ({
        role: m.bot ? "model" : "user",
        parts: [{ text: String(m.text).slice(0, 400) }]
      }));
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_KEY.trim() },
        body: JSON.stringify({ system_instruction: { parts: [{ text: SYSTEM }] }, contents })
      });
      const data = await r.json();
      const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
      if (!r.ok || !text) return out({ error: "ai" }, 502);
      return out({ text });
    } catch (_) {
      return out({ error: "bad request" }, 400);
    }
  }
};
